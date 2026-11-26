import type {TgPromoSequence,TgPromoScene} from '@conclavia/avatar-kit/formats/tg';
import type {TgManifest} from './types';
import {dailyApprovedAvatar,dailyApprovedStyleRevision} from '../../components/tg/daily-avatar-preset';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import {dailyRenderDirection} from './daily-render-direction';
import {directDailyCueMotion} from './performance-direction';
import {DAILY_SEATED_STUDIO_STYLE,dailyStudioStyle} from './bookend-revision';

const studioKickers={world:'MONDO',economy:'ECONOMIA',society:'SOCIETÀ',science:'SCIENZA',culture:'CULTURA'} as const;

/** Product composition only. Avatar, typography layout and motion stay in the
 * canonical kit renderer used by the approved presentation. */
export function dailyRenderSequence(manifest:TgManifest,options?:{direction?:'semantic'|'adaptive';performance?:'conversational';words:SpeechWord[];cardLabels?:Record<string,string>}):TgPromoSequence{
 const studio=dailyStudioStyle(manifest.bookends?.revision);
 const cues=manifest.cues.map(c=>({...c}));
 if(options?.performance==='conversational'){
  for(const c of cues){if(manifest.bookends&&(c.start<manifest.bookends.openingSeconds||c.start>=manifest.bookends.closingStart))continue;delete c.choreography;delete c.performanceWindow;}
  directDailyCueMotion(cues,manifest.date,{delivery:'conversational',words:options.words});
 }
 const ids=[...new Set(manifest.cues.map(c=>c.storyId))];
 const scenes:TgPromoScene[]=ids.map((id,index)=>{
  const cue=manifest.cues.find(c=>c.storyId===id)!,next=manifest.cues.find(c=>c.storyId===ids[index+1]),story=manifest.stories.find(s=>s.id===id);
  const intro=id==='intro',outro=id==='outro';
  const direction=options?.direction&&story?dailyRenderDirection(manifest,story,manifest.cues.filter(c=>c.storyId===id),options.words,next?.start??manifest.seconds):undefined;
  if(direction&&options?.direction==='adaptive'){
   direction.composition='adaptive';
   direction.inserts=direction.inserts?.filter(card=>options.cardLabels===undefined||Boolean(options.cardLabels[card.text]))
    .map(card=>({...card,displayText:options.cardLabels?.[card.text]??(studio?card.text:card.displayText)}));
  }
  return {id,kind:'host',start:index===0?0:cue.start,end:next?.start??manifest.seconds,
   kicker:studio?(story?studioKickers[story.category]:intro?'EDIZIONE ITALIA':'CONCLAVIA DAILY'):manifest.date+' · '+(manifest.product.edition==='it'?'ITALIA':'WORLD'),
   lines:[intro&&manifest.bookends?new Intl.DateTimeFormat('it',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(manifest.date+'T12:00:00Z')):intro?'Le notizie per iniziare la giornata.':outro?'Cosa vuoi approfondire?':story?.headline??manifest.product.name],
   support:intro?'Meno rumore. Più contesto.':outro?'Scrivici nei commenti.':story?.whyItMatters??'',
   ...(story?{source:manifest.sources.filter(s=>story.sourceIds.includes(s.id)).map(s=>s.publisher).filter((s,i,a)=>a.indexOf(s)===i).slice(0,3).join(' · ')}:{}),...(intro&&manifest.bookends?{direction:{composition:'adaptive' as const,titleEnd:next?.start??manifest.seconds}}:direction?{direction}:{})};
 });
 return {version:1,duration:manifest.seconds,brandLabel:'CDaily',claim:'Meno rumore. Più contesto.',cta:'Seguici per notizie e approfondimenti',url:'daily.conclavia.me',disclosure:'',
  voice:'Alex 2 - daily',title:manifest.product.name,description:'',words:[],scenes,
  cues:cues.map(c=>({...c,scene:c.storyId,frameSeconds:c.frameSeconds??.02,levels:c.levels??[],phones:c.phones??[]})),
  ...{visualStyle:studio?'studio':'clean',captionMode:'separate',styleReference:studio??dailyApprovedStyleRevision,
   avatarFinish:studio?'studio':dailyApprovedAvatar.finish,avatarPosture:studio===DAILY_SEATED_STUDIO_STYLE?'desk':dailyApprovedAvatar.posture,avatarHands:dailyApprovedAvatar.handStyle}};
}
