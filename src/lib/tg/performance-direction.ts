import {resolvePerformanceAccent,planPerformancePhrases,type PerformanceContact,type PerformancePhraseSpec} from '@conclavia/avatar-kit/performance';
import type {TgCue} from './types';
import {italianCardinalValue,type SpeechWord} from '@conclavia/avatar-kit/speech';
/** CDaily direction only. Reusable timing, anatomy and contact live in the kit. */
export function dailyPerformanceForPosture(posture:'standing'|'desk'='standing'){
 return {articulated:true,vitality:.9,phrasing:'connected',variety:'semantic',expressions:['palms-joined','chin-touch'],contactStyles:(posture==='desk'?['overlap','steeple','interlace']:['overlap','steeple']) as readonly PerformanceContact[]} as const;
}
export const dailyPerformanceDirection=dailyPerformanceForPosture();
/** Editorial clauses feed a shared thought clock. No story title, topic,
 * literal keyword or fixed timestamp selects a physical gesture. */
export function directDailyCueMotion(cues:TgCue[],date:string,options?:{delivery:'conversational';words:SpeechWord[];style?:'expressive';motion?:'phrased'}){
 const groups:TgCue[][]=[];
 const expressive=options?.style==='expressive';
 let adjacent=false;
 for(const cue of cues){
  if(!cue.intent||cue.choreography){adjacent=false;continue;}
  const last=groups.at(-1),prior=last?.at(-1),special=cue.intent==='point-down'||cue.intent==='point-up'||cue.intent==='fold-hands';
  // Let the app-owned pointer settle into the follow-up line without
  // extending the audio, changing its word anchor or borrowing a news cue.
  const followThrough=expressive&&cue.storyId==='outro'&&prior?.intent==='point-down'&&cue.intent==='explain';
  if(adjacent&&last&&prior&&prior.speaker===cue.speaker&&prior.storyId===cue.storyId&&cue.end-last[0].start<=60&&cue.start>=prior.end&&cue.start-prior.end<1.5&&!special
   &&(followThrough||last[0].intent!=='point-down'&&!['point-down','point-up','fold-hands'].includes(prior.intent??'')))last.push(cue);
  else groups.push([cue]);
  adjacent=true;
 }
 for(const speaker of new Set(groups.map(g=>g[0].speaker))){
  const local=groups.filter(g=>g[0].speaker===speaker),phrases:PerformancePhraseSpec[]=local.map(group=>{
   const first=group[0],last=group.at(-1)!;
   const phrased=expressive&&options.motion==='phrased'&&first.storyId!=='intro'&&first.storyId!=='outro';
   return {motion:phrased?'phrased':undefined,cueId:`${date}:${first.start}:${speaker}`,mood:first.mood,intensity:first.intensity,intent:first.intent,startSeconds:first.start,durationSeconds:last.end-first.start,
    segments:group.map(c=>({cueId:String(c.start),startSeconds:c.start-first.start,endSeconds:c.end-first.start,mood:c.mood,intensity:c.intensity,intent:c.intent,
     ...(phrased?measuredBeats(c,options.words):{}),
     ...(expressive?{nuance:c.nuance,...expressiveAccents(c,options.words)}:
       {accents:c.gestureAccent!==undefined?[c.gestureAccent]:options?speechAccents(c,options.words):undefined})}))};
  });
  const plans=planPerformancePhrases(phrases,{seed:`tg:${date}`,actorId:`presenter:${speaker}`,...dailyPerformanceDirection,...(options?{delivery:options.delivery,style:options.style}:{})});
  local.forEach((group,index)=>group.forEach(cue=>{cue.choreography=plans[index];cue.performanceWindow={start:group[0].start,end:group.at(-1)!.end};}));
 }
 return cues;
}

/** Only pass timings to the engine. A spoken pair needs two unambiguous
 * values with the same explicit unit in one sentence, never dates or
 * fragments of decimal quantities. The engine still decides whether it fits. */
function measuredBeats(cue:TgCue,words:SpeechWord[]){
 const local=words.filter(w=>w.start>=cue.start&&w.end<=cue.end);
 const wordBeats=local.filter(w=>w.end-w.start>=.16&&/\p{L}{4}|\p{N}/u.test(w.text)).map(w=>w.start-cue.start);
 const text=local.map(w=>w.text.toLowerCase().replace(/[,;:.!?]+$/u,''));
 const measures=local.flatMap((w,i)=>{
  const unit=text[i+1]==='per'&&text[i+2]==='cento'?'%':text[i+1];
  if(!['%','euro','dollari','anni','mesi','giorni'].includes(unit)||/[.!?,;:]$/u.test(w.text))return [];
  const value=/^\d+$/u.test(text[i])?Number(text[i]):italianCardinalValue(text[i]);
  return value===undefined?[]:[{i,unit,value,at:w.start-cue.start}];
 });
 const [a,b]=measures;
 if(measures.length!==2||a.unit!==b.unit||a.value===b.value||text.includes('virgola')||
    local.slice(a.i,b.i).some(w=>/[.!?;]$/u.test(w.text)))return {wordBeats};
 return {wordBeats,comparison:[a.at,b.at] as const};
}

/** Persist only verified word accents on the edition's existing clock. */
function expressiveAccents(cue:TgCue,words:SpeechWord[]){
 const {gestureAccent,...plan}=resolvePerformanceAccent(cue,words);
 if(gestureAccent!==undefined){
  cue.gestureAccent=gestureAccent;
  cue.gestureAlignment='word';
 }else if(cue.intent!=='point-down'&&cue.intent!=='point-up'){
  delete cue.gestureAccent;
  cue.gestureAlignment='phrase';
 }
 return plan;
}
/** Reuse measured numeric contrasts or sentence closures; otherwise the word
 * nearest the clause's emphasis position. No language model or topic rules. */
function speechAccents(cue:TgCue,words:SpeechWord[]){
 const local=words.filter(w=>w.start>=cue.start+.85&&w.end<=cue.end-1.65);
 const figures=local.filter(w=>/\d/u.test(w.text));
 const endings=local.filter(w=>/[.!?][”"'»)]*$/u.test(w.text));
 const chosen=(figures.length?figures:endings.length?endings:[...local].sort((a,b)=>Math.abs(a.start-cue.start-(cue.end-cue.start)*.42)-Math.abs(b.start-cue.start-(cue.end-cue.start)*.42))).slice(0,2).sort((a,b)=>a.start-b.start);
 return chosen.map(w=>w.start-cue.start);
}
