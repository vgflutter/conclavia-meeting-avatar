import type {SpeechPlaybackProgress} from '@conclavia/avatar-kit/speech/browser';
import type {TalkRunResponse} from '@/types/podcast-run';
import type {RehearsalVoice} from './rehearsal-player';
import {MAX_PERFORMANCE_SENTENCES} from './performance';

/** Ephemeral, same-browser output. Send the playback clock, never an
 * executable pose, a private message object, the audio or a guest stream. */
type VoiceClock=Pick<RehearsalVoice,'viseme'|'level'|'progress'> & {sequence:number;participantIndex:number};
export interface BroadcastVoices {runId:string;voices:VoiceClock[]}

export function broadcastVoices(voices:readonly RehearsalVoice[]):VoiceClock[]{
 return voices.flatMap(({message,viseme,level,progress})=>{
  if(message.origin!=='ai'||message.participantIndex===undefined)return [];
  const clock=progress&&{
   seconds:progress.seconds,bufferedSeconds:progress.bufferedSeconds,complete:progress.complete,
   sentenceIndex:progress.sentenceIndex,sentenceProgress:progress.sentenceProgress,
   sentenceCues:progress.sentenceCues,words:progress.words,
  };
  return [{sequence:message.sequence,participantIndex:message.participantIndex,viseme,level,progress:clock}];
 });
}

const unit=(value:number)=>Number.isFinite(value)&&value>=0&&value<=1;
const position=(value:number)=>Number.isFinite(value)&&value>=0&&value<=300;
const interval=(entry:{start:number;end:number})=>entry&&position(entry.start)&&position(entry.end)&&entry.end>entry.start;
const validClock=(clock:SpeechPlaybackProgress)=>clock&&position(clock.seconds)&&position(clock.bufferedSeconds)
 &&typeof clock.complete==='boolean'
 &&(clock.sentenceIndex===undefined||Number.isInteger(clock.sentenceIndex)&&clock.sentenceIndex>=0&&clock.sentenceIndex<MAX_PERFORMANCE_SENTENCES)
 &&(clock.sentenceProgress===undefined||unit(clock.sentenceProgress))
 &&(clock.sentenceCues===undefined||Array.isArray(clock.sentenceCues)&&clock.sentenceCues.length<=MAX_PERFORMANCE_SENTENCES
   &&clock.sentenceCues.every((cue,i,all)=>interval(cue)&&Number.isInteger(cue.index)&&cue.index>=0&&cue.index<MAX_PERFORMANCE_SENTENCES
     &&(!i||cue.index>all[i-1].index&&cue.start>=all[i-1].end-.000001)))
 &&(clock.words===undefined||Array.isArray(clock.words)&&clock.words.length<=4000
   &&clock.words.every((word,i,all)=>interval(word)&&typeof word.text==='string'&&word.text.trim()&&word.text.length<=500
     &&(!i||word.start>=all[i-1].end-.03)));

// BroadcastChannel clones every frame, including unchanged alignment. Keep
// stable snapshots for the shared planner until the stream adds or revises a cue.
function reuseAlignment(voice:VoiceClock,previous:VoiceClock[]):VoiceClock{
 const clock=voice.progress;
 if(!clock)return voice;
 const prior=previous.find(v=>v.sequence===voice.sequence&&v.participantIndex===voice.participantIndex)?.progress;
 if(!prior)return voice;
 const {words,sentenceCues}=prior;
 return {...voice,progress:{...clock,
  ...(words&&words.length===clock.words?.length&&clock.words.every((w,i)=>w.text===words[i].text&&w.start===words[i].start&&w.end===words[i].end)?{words}:{}),
  ...(sentenceCues&&sentenceCues.length===clock.sentenceCues?.length&&clock.sentenceCues.every((c,i)=>c.index===sentenceCues[i].index&&c.start===sentenceCues[i].start&&c.end===sentenceCues[i].end)?{sentenceCues}:{}),
 }};
}

/** The receiver binds each voice to an AI turn of its own saved run.
 * Invalid or stale channel data must not grant speech to any participant. */
export function readBroadcastVoices(runId:unknown,voices:unknown,prior?:BroadcastVoices):BroadcastVoices|undefined{
 if(typeof runId!=='string'||!/^[a-f\d]{24}$/iu.test(runId)||!Array.isArray(voices)||voices.length>2)return;
 const seen=new Set<number>();
 for(const voice of voices){
  if(!voice||!Number.isInteger(voice.sequence)||!Number.isInteger(voice.participantIndex)||seen.has(voice.participantIndex)
   ||!['rest','mbp','fv','a','e','o','u','consonant'].includes(voice.viseme)||!unit(voice.level)
   ||voice.progress!==undefined&&!validClock(voice.progress))return;
  seen.add(voice.participantIndex);
 }
 return {runId,voices:prior?.runId===runId?voices.map(voice=>reuseAlignment(voice,prior.voices)):voices};
}

export function boundBroadcastVoices(data:BroadcastVoices|undefined,run:Pick<TalkRunResponse,'id'|'messages'>|null):RehearsalVoice[]|undefined{
 if(!data||run?.id!==data.runId)return;
 return data.voices.flatMap(({sequence,participantIndex,viseme,level,progress})=>{
  const message=run.messages.find(turn=>turn.origin==='ai'&&turn.sequence===sequence&&turn.participantIndex===participantIndex);
  return message?[{message,viseme,level,progress}]:[];
 });
}
