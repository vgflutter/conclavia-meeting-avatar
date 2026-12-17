import {planPerformancePhrases,resolvePerformanceAccent,type PerformanceChoreography,type PerformanceDirection,
  type PerformanceNuance,type PodcastEmotion} from "@conclavia/avatar-kit/performance";
import {alignSpeechSegments,punctuateSpeechWordAnchors,type SpeechCue,type SpeechWord} from "@conclavia/avatar-kit/speech";
import type { SpeechPlaybackProgress } from "@conclavia/avatar-kit/speech/browser";
import type { TalkRunMessageResponse, TalkRunSentencePerformance } from "@/types/podcast-run";
import { resolveMessagePerformance } from "./performance";

type PerformanceMessage = Pick<TalkRunMessageResponse,
 "origin"|"participantIndex"|"sequence"|"content"|"performance"|"estimatedAirtimeSeconds">;

export interface PodcastPerformance extends PerformanceDirection {
  listenerNuance?:PerformanceNuance;
  durationSeconds?:number;
  choreography?:PerformanceChoreography;
  gestureAccent?:number;
  speakerIndex: number;
  mood: PodcastEmotion;
  intensity: number;
  listenerMood: PodcastEmotion;
  listenerIntensity: number;
  phase?: "anticipation" | "delivery" | "settle";
  progress?: number;
  cueId?: string;
}
export interface PodcastPerformanceFrame {
  cue: PodcastPerformance;
  sentence: TalkRunSentencePerformance;
  index: number;
  timing: "sentence-pcm" | "estimated";
}

const clamp=(value:number)=>Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;
const noWords:readonly SpeechWord[]=[];
type Clock={sentenceCues?:readonly SpeechCue[];words?:readonly SpeechWord[]};

/** The same recording can be scrubbed in the Lab and rendered off-line.
 * A partial transcript never acquires word-level authority. */
const recordings=new WeakMap<readonly SpeechWord[],{texts:readonly string[];duration:number;clock:Clock}>();
function recordingClock(texts:readonly string[],words:readonly SpeechWord[],duration:number):Clock {
  if(!texts.length||!words.length||!(duration>0))return {};
  const saved=recordings.get(words);
  if(saved?.texts===texts&&saved.duration===duration)return saved.clock;
  let clock:Clock={};
  try{
    const matched=punctuateSpeechWordAnchors([...texts],[...words]);
    const segments=alignSpeechSegments([...texts],matched,duration);
    if(matched.at(-1)!.end<=duration+.03&&segments.every(s=>s.alignment!=='estimated')){
      clock={words:matched,sentenceCues:segments.map(({start,end},index)=>({index,start,end}))};
    }
  }catch{/* Keep the original audio and the bounded estimated clock below. */}
  recordings.set(words,{texts,duration,clock});
  return clock;
}

export function recordedPerformanceProgress(texts:readonly string[],words:readonly SpeechWord[],durationSeconds:number,seconds:number):SpeechPlaybackProgress {
  const clock=recordingClock(texts,words,durationSeconds);
  const at=clamp(seconds/durationSeconds)*durationSeconds;
  const cue=clock.sentenceCues?.find(c=>at>=c.start&&at<c.end)??(at>=durationSeconds?clock.sentenceCues?.at(-1):undefined);
  return {seconds:at,bufferedSeconds:durationSeconds,complete:true,...clock,
    ...(cue?{sentenceIndex:cue.index,sentenceProgress:clamp((at-cue.start)/(cue.end-cue.start))}:{})};
}

function prepare(message:PerformanceMessage,progress:SpeechPlaybackProgress|undefined,duration:number){
  const score=resolveMessagePerformance(message);
  const sentences=score?.sentences??[];
  const texts=sentences.map(s=>s.text);
  const weights=texts.map(t=>Math.max(1,t.trim().split(/\s+/u).length));
  const total=weights.reduce((sum,n)=>sum+n,0);
  const measured=progress?.sentenceCues;
  // ElevenLabs supplies cues before the PCM. Other streams can provide
  // sentence bounds progressively, or only deliver words at completion.
  const derived=!measured?.length&&progress?.complete&&progress.words?.length
    ?recordingClock(texts,progress.words,duration):undefined;
  const cues=measured?.length?measured:derived?.sentenceCues;
  const words=derived?.words??(measured?.length?progress?.words:undefined)??noWords;
  let cursor=0;
  const windows=sentences.map((sentence,index)=>{
    const cue=cues?.find(c=>c.index===index);
    const start=cue?.start??cursor;
    const end=cue?.end??start+duration*weights[index]/total;
    cursor=end;
    let anchors:SpeechWord[]=[];
    if(cue&&words.length){
      const local=words.filter(w=>w.start>=start-.001&&w.end<=end+.001);
      try{anchors=punctuateSpeechWordAnchors([sentence.text],local);}catch{/* Unmeasured emphasis stays implicit. */}
    }
    const accent=resolvePerformanceAccent({...sentence,start,end},anchors);
    return {start,end,measured:Boolean(cue),accent};
  });
  const plans=score?.source==='ai'?planPerformancePhrases(sentences.map((s,index)=>{
    const {start,end,accent}=windows[index];
    return {cueId:String(index),mood:s.mood,intensity:s.intensity,intent:s.intent,nuance:s.nuance,
      startSeconds:start,durationSeconds:end-start,accents:accent.accents,itemCount:accent.itemCount};
  }),{actorId:String(message.participantIndex),seed:'podcast:'+message.sequence,articulated:true,style:'expressive',
      phrasing:'connected',variety:'semantic',delivery:'conversational',vitality:.9}):[];
  return {sentences,windows,plans};
}

// One immutable message score and PCM metadata snapshot serve every frame,
// including repeat seeks. A new voice or revised transcript invalidates it.
const prepared=new WeakMap<object,{
  sequence:number; actor:number; content:string; duration:number; cues?:readonly SpeechCue[]; words?:readonly SpeechWord[];
  result:ReturnType<typeof prepare>;
}>();
export function podcastPerformanceFrame(message:PerformanceMessage,progress?:SpeechPlaybackProgress):PodcastPerformanceFrame|undefined {
  const actor=message.participantIndex;
  if(message.origin!=='ai'||actor===undefined)return;
  const key=message.performance&&typeof message.performance==='object'?message.performance:message;
  const duration=progress?.complete&&progress.bufferedSeconds>0?progress.bufferedSeconds:
    Math.max(1,(message.estimatedAirtimeSeconds||3)-2);
  const prior=prepared.get(key),cues=progress?.sentenceCues,words=progress?.words;
  let result=prior?.result;
  if(!prior||!result||prior.content!==message.content||prior.actor!==actor||prior.sequence!==message.sequence||
     prior.duration!==duration||prior.cues!==cues||prior.words!==words){
    result=prepare(message,progress,duration);
    prepared.set(key,{actor,sequence:message.sequence,content:message.content,duration,cues,words,result});
  }
  const {sentences,windows,plans}=result;
  if(!sentences.length)return;
  const at=Math.max(0,progress?.seconds??0);
  const supplied=progress?.sentenceIndex;
  const explicit=supplied!==undefined&&Number.isInteger(supplied)&&supplied>=0&&supplied<sentences.length;
  let index=explicit?supplied:windows.findIndex(w=>at<w.end);
  if(index<0)index=sentences.length-1;
  const {start,end,measured,accent}=windows[index];
  const fraction=clamp(explicit?progress?.sentenceProgress??0:(at-start)/(end-start));
  const sentence=sentences[index],plan=plans[index];
  const {mood,intensity,listenerMood,listenerIntensity,nuance,listenerNuance,intent,gestureWord}=sentence;
  return {sentence,index,timing:explicit||measured?'sentence-pcm':'estimated',cue:{
    mood,intensity,listenerMood,listenerIntensity,
    ...(nuance?{nuance}:{}),...(listenerNuance?{listenerNuance}:{}),
    ...(intent?{intent}:{}),...(gestureWord?{gestureWord}:{}),
    speakerIndex:actor,progress:fraction,phase:!progress||!at?'anticipation':fraction>.9?'settle':'delivery',
    cueId:message.sequence+':'+index,
    ...(plan?{durationSeconds:plan.durationSeconds,choreography:plan}:{}),
    ...(accent.gestureAccent===undefined?{}:{gestureAccent:accent.gestureAccent}),
    ...(accent.itemCount?{itemCount:accent.itemCount}:{}),
  }};
}
