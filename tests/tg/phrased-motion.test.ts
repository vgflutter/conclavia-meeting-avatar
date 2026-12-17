import assert from 'node:assert/strict';
import test from 'node:test';
import {directDailyCueMotion} from '../../src/lib/tg/performance-direction';
import type {TgCue} from '../../src/lib/tg/types';

const clock=[0,1.5,3,4.5,6,6.4,6.7,7.2,8,8.4,8.7,9.4];
function direct(terms:string[],storyId='test',motion?:'phrased',overrides:Partial<TgCue>={}){
 const words=terms.map((text,i)=>({text,start:clock[i]+7,end:clock[i]+7.25}));
 const cue:TgCue={start:7,end:18,storyId,speaker:0,text:terms.join(' '),intent:'explain',mood:'attention',intensity:.6,
  sourceIds:['sample'],nuance:'focused',gestureWord:terms[1],...overrides};
 return directDailyCueMotion([cue],'2026-01-01',{delivery:'conversational',style:'expressive',words,motion})[0];
}
const terms='La differenza riguarda il dieci per cento contro nove per cento oggi.'.split(' ');

test('only the requested news take uses alternate motion and preserves the spoken accent and bookends',()=>{
 const old=direct(terms),take=direct(terms,'test','phrased');
 assert.deepEqual({...take,choreography:old.choreography},old);
 assert.equal(take.gestureAccent,1.5);
 assert.ok(old.choreography?.strokes.every(s=>!s.dynamics));
 assert.ok(take.choreography?.strokes.every(s=>s.dynamics));
 for(const story of ['intro','outro'])assert.deepEqual(direct(terms,story,'phrased'),direct(terms,story));
 const frozen=structuredClone(take);
 directDailyCueMotion([take],'2026-01-02',{delivery:'conversational',style:'expressive',words:[]});
 assert.deepEqual(take,frozen);
});

test('comparison requires two matching units within the recorded sentence, without counting on the fingers',()=>{
 const beats=(text:string[],overrides?:Partial<TgCue>)=>direct(text,'test','phrased',overrides).choreography!.strokes;
 const compare=beats(terms).find(s=>s.kind==='compare'||s.kind==='balance')!;
 assert.equal(compare.apex,6);
 assert.equal(compare.apex+compare.hold+.08,8);
 for(const [index,value] of [[6,'cento.'],[7,'virgola'],[8,'dieci'],[9,'euro']] as const){
  const modified=terms.slice();modified[index]=value;
  assert.ok(beats(modified).every(s=>s.kind!=='compare'&&s.kind!=='balance'&&!s.kind.startsWith('count-')));
 }
 assert.ok(beats(terms,{mood:'empathy',nuance:'concerned'}).every(s=>s.dynamics==='compact'));
});
