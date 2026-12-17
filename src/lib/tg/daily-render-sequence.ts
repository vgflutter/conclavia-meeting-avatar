import type {TgPromoSequence,TgPromoScene} from '@conclavia/avatar-kit/formats/tg';
import type {TgManifest} from './types';
import {dailyApprovedAvatar,dailyApprovedStyleRevision} from '../../components/tg/daily-avatar-preset';
import {italianCardinalValue,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {dailyRenderDirection} from './daily-render-direction';
import {directDailyCueMotion} from './performance-direction';
import {usesBriefDaily} from './source-based-brief';
import {BRIEF_DAILY_CLAIM,BRIEF_DAILY_CLOSING} from './narrative-policy';
import {isBriefDailyBookendRevision,DAILY_SEATED_STUDIO_STYLE,programmeStudioStyle} from './bookend-revision';

const studioKickers={world:'MONDO',economy:'ECONOMIA',society:'SOCIETÀ',science:'SCIENZA',culture:'CULTURA'} as const;

/** A single amount with its unit can receive the existing title accent.
 * Never reformat the title, introduce a standalone figure or time a number
 * from another sentence. Missing or ambiguous matches keep ordinary styling. */
function amountAccent(title:string,words:SpeechWord[]){
 const amounts=[...title.matchAll(/(?<!\S)(?:(?:circa|oltre|almeno|fino a|al massimo|più di|meno di) )?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?(?: ?%| per cento| (?:(?:milioni|miliardi) di )?(?:euro|dollari))(?=$|[\s,;:.!?])/giu)];
 const uncertain=/\b(?:non|forse|potrebbe|potrebbero|sarebbe|sarebbero)\b/iu;
 if(amounts.length!==1||uncertain.test(title)||words.some(w=>uncertain.test(w.text)))return;
 const [amount]=amounts,from=amount.index!,to=from+amount[0].length;
 // Ranges, signs and compounds must never lose their first operand.
 const partial=/(?:\d|[+\-−–]|(?:^|\s)(?:da|a|tra|fra|e|virgola|meno|più|non|circa|oltre|almeno|fino a|al massimo|più di|meno di))\s*$/iu;
 if(partial.test(title.slice(0,from))||/^\s*(?:[+\-−–/]|(?:a|e)\s+\d)/u.test(title.slice(to)))return;
 const normalize=(s:string)=>s.toLocaleLowerCase('it').replace(/[.,;:!?]+$/u,'').replace(/ ?%$/u,' per cento')
  .replace(/(?<=\d)\.(?=\d{3}(?:\D|$))/gu,'').split(' ').map(t=>italianCardinalValue(t)??t).join(' ');
 const target=normalize(amount[0]);
 const spoken=words.map(w=>normalize(w.text));
 let result;
 for(let i=0;i<words.length;i++){
  if(i&&partial.test(spoken.slice(Math.max(0,i-2),i).join(' ')))continue;
  let phrase=spoken[i],j=i;
  while(j+1<spoken.length&&target.startsWith(phrase+' ')&&!/[.,;:!?]$/u.test(words[j].text))phrase+=' '+spoken[++j];
  if(phrase!==target)continue;
  if(result)return;
  result={from,to,start:words[i].start,end:words[j].end};
 }
 return result;
}

/** Emphasise just one literal phrase of the approved title. Do not extract
 * numbers, infer synonyms, or invent anchors for words the presenter omitted. */
function headlineAccent(title:string,words:SpeechWord[]){
 const spans=Array.from(title.matchAll(/\S+/gu));
 const clean=(s:string)=>s.toLocaleLowerCase('it').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,'');
 const headline=spans.map(m=>clean(m[0])),spoken=words.map(w=>clean(w.text));
 for(let n=Math.min(4,headline.length);n>=2;n--){
  for(let i=0;i<=headline.length-n;i++){
   const phrase=headline.slice(i,i+n);
   if(phrase.some(w=>!w||/\d/u.test(w))||phrase.join('').length<7||phrase.at(-1)!.length<3)continue;
   const j=spoken.findIndex((_,k)=>phrase.every((w,u)=>spoken[k+u]===w));
   if(j<0)continue;
   const start=words[j].start,end=words[j+n-1].end;
   if(end-start<.25||end-start>2.8)continue;
   const last=spans[i+n-1];
   return {from:spans[i].index!,to:last.index!+last[0].replace(/[^\p{L}\p{N}]+$/u,'').length,start,end};
  }
 }
}

/** Product composition only. Avatar, typography layout and motion stay in the
 * canonical kit renderer used by the approved presentation. */
export function dailyRenderSequence(manifest:TgManifest,options?:{direction?:'semantic'|'adaptive';performance?:'conversational';words:SpeechWord[];cardLabels?:Record<string,string>;presentation?:'broadcast';motion?:'phrased'}):TgPromoSequence{
 const studio=programmeStudioStyle(manifest),explainer=manifest.product.programme==='ma-quindi';
 const brief=usesBriefDaily(manifest.product,manifest.date)&&(!manifest.bookends||isBriefDailyBookendRevision(manifest.bookends.revision));
 const claim=brief?BRIEF_DAILY_CLAIM:'Meno rumore. Più contesto.';
 const question=brief?BRIEF_DAILY_CLOSING[0].text:'Cosa vuoi approfondire?';
 const invitation=brief?BRIEF_DAILY_CLOSING[1].text:'Scrivici nei commenti.';
 const introTitle=manifest.bookends
  ?new Intl.DateTimeFormat('it',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(manifest.date+'T12:00:00Z'))
  :brief?claim:'Le notizie per iniziare la giornata.';
 const cues=manifest.cues.map(c=>({...c}));
 if(options?.performance==='conversational'){
  for(const c of cues){if(manifest.bookends&&(c.start<manifest.bookends.openingSeconds||c.start>=manifest.bookends.closingStart))continue;delete c.choreography;delete c.performanceWindow;}
  directDailyCueMotion(cues,manifest.date,{delivery:'conversational',words:options.words,...(brief?{style:'expressive',motion:options.motion}:{})});
 }
 const ids=[...new Set(manifest.cues.map(c=>c.storyId))];
 const chapters=brief&&studio&&isBriefDailyBookendRevision(manifest.bookends?.revision)&&options?.presentation==='broadcast'&&options.direction==='adaptive';
 const ordered=ids.filter(id=>manifest.stories.some(s=>s.id===id));
 // Cut on the existing sound mark, never in spoken material. Missing or
 // inconsistent timing falls back to the normal first frame of the cue.
 const cuts=ids.map((id,index)=>{
  if(!index)return 0;
  const start=manifest.cues.find(c=>c.storyId===id)!.start;
  if(!chapters||!ordered.includes(id)||!ordered.includes(ids[index-1]))return start;
  const mark=manifest.bookends?.newsSeparators?.transitions.find(t=>t.beforeStoryId===ids[index-1]&&t.afterStoryId===id);
  const last=manifest.cues.findLast(c=>c.storyId===ids[index-1])!;
  return mark&&mark.start>=Math.max(last.end,mark.voiceEnd)&&mark.start+.42<=start&&Math.abs(mark.nextVoiceStart-start)<.04?mark.start:start;
 });
 const scenes:TgPromoScene[]=ids.map((id,index)=>{
  const end=cuts[index+1]??manifest.seconds,story=manifest.stories.find(s=>s.id===id);
  const intro=id==='intro',outro=id==='outro';
  const direction=options?.direction&&story?dailyRenderDirection(manifest,story,manifest.cues.filter(c=>c.storyId===id),options.words,end):undefined;
  let chapter:TgPromoScene['chapter'];
  if(chapters&&intro){
   const [day,month,year]=introTitle.split(' ');
   chapter={kind:'edition',day,month,year,reveal:manifest.bookends!.openingSeconds};
  }else if(chapters&&story&&direction){
   // Cut at the next thought, with a measured word edge as the fallback.
   const first=manifest.cues.find(c=>c.storyId===id)!;
   const nearby=options.words.filter(w=>w.start>=first.start-.001&&w.end<=Math.min(end,direction.titleEnd+2.5));
   const breaks=nearby.filter((w,i)=>w.start>=first.start+4.5&&w.start<Math.min(end,direction.titleEnd+1.8)
    &&i>0&&/[.!?][»”"']?$/u.test(nearby[i-1].text));
   const split=breaks.sort((a,b)=>Math.abs(a.start-direction.titleEnd)-Math.abs(b.start-direction.titleEnd))[0]
    ??nearby.find(w=>w.start>=direction.titleEnd);
   if(split&&split.start<(direction.inserts?.[0]?.start??end))direction.titleEnd=split.start;
   const opening=nearby.filter(w=>w.end<=direction.titleEnd+.001);
   const amount=amountAccent(story.headline,opening);
   const lead=amount?story.headline.slice(amount.from,amount.to):/^[^,.:;!?]{2,22},(?=\s)/u.exec(story.headline)?.[0];
   const emphasis=amount??headlineAccent(story.headline,opening);
   chapter={kind:'story',ordinal:ordered.indexOf(id)+1,total:ordered.length,...(lead?{lead}:{}),...(emphasis?{emphasis}:{})};
  }
  // Only the on-screen label changes. The original story, speech citations
  // and source list remain available to the site and release receiver.
  if(brief&&story&&direction?.inserts)direction.inserts=direction.inserts.map(card=>({...card,source:studioKickers[story.category]}));
  if(direction&&options?.direction==='adaptive'){
   direction.composition='adaptive';
   direction.inserts=direction.inserts?.filter(card=>options.cardLabels===undefined||Boolean(options.cardLabels[card.text]))
    .map(card=>({...card,displayText:options.cardLabels?.[card.text]??(studio?card.text:card.displayText)}));
  }
  return {id,kind:'host',start:cuts[index],end,...(chapter?{chapter}:{}),
   kicker:explainer?'MA QUINDI?':studio?(story?studioKickers[story.category]:intro?'EDIZIONE ITALIA':'CONCLAVIA DAILY'):manifest.date+' · '+(manifest.product.edition==='it'?'ITALIA':'WORLD'),
   lines:[intro?introTitle:outro?question:story?.headline??manifest.product.name],
   support:intro?(brief&&!manifest.bookends?'':claim):outro?invitation:story?.whyItMatters??'',
   ...(story&&!brief?{source:manifest.sources.filter(s=>story.sourceIds.includes(s.id)).map(s=>s.publisher).filter((s,i,a)=>a.indexOf(s)===i).slice(0,3).join(' · ')}:{}),...(intro&&manifest.bookends?{direction:{composition:'adaptive' as const,titleEnd:end}}:direction?{direction}:{})};
 });
 return {version:1,duration:manifest.seconds,brandLabel:'CDaily',claim,cta:brief?invitation:'Seguici per notizie e approfondimenti',url:'daily.conclavia.me',disclosure:'',
  voice:'Alex 2 - daily',title:manifest.product.name,description:'',words:[],scenes,
  ...(options?.presentation?{presentation:options.presentation}:{}),
  ...(brief&&manifest.bookends&&options?.performance==='conversational'?{neutralCutAt:manifest.bookends.closingStart}:{}),
  cues:cues.map(c=>({...c,scene:c.storyId,frameSeconds:c.frameSeconds??.02,levels:c.levels??[],phones:c.phones??[]})),
  ...{visualStyle:studio?'studio':'clean',captionMode:'separate',styleReference:studio??dailyApprovedStyleRevision,
   avatarFinish:studio?'studio':dailyApprovedAvatar.finish,avatarPosture:studio===DAILY_SEATED_STUDIO_STYLE?'desk':dailyApprovedAvatar.posture,avatarHands:dailyApprovedAvatar.handStyle}};
}
