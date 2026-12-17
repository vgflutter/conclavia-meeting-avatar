import {test} from 'node:test';
import assert from 'node:assert/strict';
import {podcastPerformanceFrame,recordedPerformanceProgress} from '../../src/lib/podcast/performance-playback';
import {parseGeneratedPerformance} from '../../src/lib/podcast/performance';
import {directDailyCueMotion} from '../../src/lib/tg/performance-direction';
import type {TgCue} from '../../src/lib/tg/types';

const sentences=[
 {text:'Abbiamo qui tre esempi concreti.',mood:'attention',intensity:.72,listenerMood:'curiosity',listenerIntensity:.47,
  intent:'explain',nuance:'focused',listenerNuance:'inquiring',gestureWord:'tre',itemCount:3},
 {text:'A te quale sembra importante?',mood:'curiosity',intensity:.8,listenerMood:'doubt',listenerIntensity:.6,
  intent:'question',nuance:'inquiring',listenerNuance:'reflective',gestureWord:'quale',itemCount:0},
] as const;
const message={...parseGeneratedPerformance({sentences}),sequence:6,participantIndex:1,origin:'ai' as const,estimatedAirtimeSeconds:11};
const texts=sentences.map(s=>s.text);
const words=texts.flatMap((t,j)=>t.split(' ').map((text,i)=>({text,start:j*5+i*.85,end:j*5+i*.85+.5})));
const cues=[{index:0,start:0,end:5},{index:1,start:5,end:10}];
const progress={seconds:1.7,bufferedSeconds:3,complete:false,sentenceCues:cues,words,sentenceIndex:0,sentenceProgress:1.7/5};

test('live, recorded and Daily use the same original word and numerical gesture',()=>{
 const live=podcastPerformanceFrame(message,progress)!;
 const recorded=podcastPerformanceFrame(message,recordedPerformanceProgress(texts,words,10,1.7))!;
 assert.equal(live.timing,'sentence-pcm');
 assert.deepEqual(live,recorded);
 const first=sentences[0];
 const daily:TgCue={...first,start:0,end:5,speaker:0,storyId:'a',sourceIds:['s']};
 directDailyCueMotion([daily],'2026-12-14',{delivery:'conversational',style:'expressive',words});
 for(const plan of [daily.choreography!,live.cue.choreography!]){
  assert.equal(plan.style,'expressive');
  assert.equal(plan.strokes[0].kind,'count-three');
  assert.equal(plan.strokes[0].apex,words[2].start);
  assert.equal(plan.inflections?.[0].nuance,'focused');
 }
 assert.equal(live.cue.listenerNuance,'inquiring');
 assert.equal(live.cue.itemCount,3);
 assert.equal(live.cue.gestureAccent,1.7);
 assert.equal(live.cue.durationSeconds,5);
});

test('a second sentence uses its own local accent, including repeated seeks and complete word-only streams',()=>{
 const recording=(seconds:number)=>podcastPerformanceFrame(message,recordedPerformanceProgress(texts,words,10,seconds))!;
 const frame=recording(6.7);
 assert.equal(frame.index,1);
 assert.equal(frame.cue.listenerNuance,'reflective');
 assert.equal(frame.cue.nuance,'inquiring');
 assert.ok(Math.abs(frame.cue.gestureAccent!-1.7)<1e-8);
 assert.deepEqual(podcastPerformanceFrame(message,{seconds:6.7,bufferedSeconds:10,complete:true,words}),frame);
 assert.equal(recording(10).cue.progress,1);
 assert.equal(recording(-2).cue.progress,0);
 assert.deepEqual(recording(6.7),frame);
});

test('wrong, incomplete or estimated transcripts keep AI moods without numerical gestures or invented anchors',()=>{
 for(const invalid of [[],words.slice(1),words.map((w,i)=>i===2?{...w,text:'due'}:w)]){
  const frame=podcastPerformanceFrame(message,recordedPerformanceProgress(texts,invalid,10,1.7))!;
  assert.equal(frame.timing,'estimated');
  assert.equal(frame.cue.mood,'attention');
  assert.equal(frame.cue.gestureAccent,undefined);
  assert.equal(frame.cue.itemCount,undefined);
  assert.ok(frame.cue.choreography?.strokes.every(s=>!s.kind.startsWith('count-')));
 }
 const pcm=podcastPerformanceFrame(message,{...progress,words:[]})!;
 assert.equal(pcm.timing,'sentence-pcm');assert.equal(pcm.cue.itemCount,undefined);
 const neutral=podcastPerformanceFrame({...message,performance:undefined},progress)!;
 assert.equal(neutral.cue.choreography,undefined);assert.equal(neutral.cue.mood,'attention');
 assert.equal(podcastPerformanceFrame({...message,origin:'human'},progress),undefined);
});

test('a live score is stable across frames and invalidated by new timing, actor, or text',()=>{
 const first=podcastPerformanceFrame(message,progress)!.cue.choreography!;
 const next=podcastPerformanceFrame(message,{...progress,seconds:1.9,sentenceProgress:.38})!;
 assert.equal(next.cue.choreography,first);
 const shifted=words.map((w,i)=>i===2?{...w,start:2.1}:w);
 assert.equal(podcastPerformanceFrame(message,{...progress,words:shifted})!.cue.choreography!.strokes[0].apex,2.1);
 assert.notEqual(podcastPerformanceFrame({...message,participantIndex:0},progress)!.cue.choreography!.key,first.key);
 assert.equal(podcastPerformanceFrame({...message,content:'Un altro testo.'},progress)!.cue.choreography,undefined);
});
