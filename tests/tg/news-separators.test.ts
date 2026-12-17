import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {insertNewsSeparators,assertNewsSeparatorAudio} from '../../src/lib/tg/news-separators';
import {NEWS_SEPARATOR,newsSeparatorsEnabled,newsSeparatorsAreBound} from '../../src/lib/tg/news-separator-policy';
import type {TgManifest,TgCue} from '../../src/lib/tg/types';
import {mediaCommand} from '../../src/lib/tg/final-review-media';
import {inspectFinalMedia} from '../../src/lib/tg/final-review-media';
import {readDailyBookends} from '../../src/lib/tg/alex2-speech';
import {joinDailyVideo,mixDailyBookends} from '../../src/lib/tg/media';
import {wave} from '../../src/lib/tg/wave';
import type {TgJob} from '../../src/lib/tg/types';

const rate=24000;
function voice(pcm:Buffer,from:number,to:number){for(let n=Math.round(from*rate);n<Math.round(to*rate);n++)pcm.writeInt16LE(Math.round(Math.sin(n*.17)*5000),n*2);}
function fixture(){
 const pcm=Buffer.alloc(3*rate*2);voice(pcm,.10,.70);voice(pcm,1.20,1.80);
 // The first timestamp extends beyond the true release, into the next voice.
 const words=[{text:'Prima.',start:.10,end:1.24},{text:'Dopo.',start:1.27,end:1.80}];
 const boundary={beforeStoryId:'a',afterStoryId:'b',beforeWord:0,afterWord:1};
 return {pcm,words,boundary};
}
test('one story needs an explicit empty receipt and leaves every sample and word unchanged',()=>{
 const {pcm,words}=fixture(),result=insertNewsSeparators(pcm,words,rate,[]);
 assert.equal(result.receipt.transitions.length,0);assert.deepEqual(result.pcm,pcm);assert.deepEqual(result.words,words);
});
test('acoustics fix a false timestamp gap without clipping either boundary word',()=>{
 const {pcm,words,boundary}=fixture(),before=Buffer.from(pcm),copy=structuredClone(words);
 const result=insertNewsSeparators(pcm,words,rate,[boundary]),t=result.receipt.transitions[0];
 assert.ok(Math.abs(t.voiceEnd-.70)<.006);assert.ok(Math.abs(t.nextVoiceStart-1.80)<.006);
 assert.ok(Math.abs(t.start-t.voiceEnd-.10)<1/rate);
 assert.ok(Math.abs(t.nextVoiceStart-t.start-.46-.54)<1/rate);
 assert.deepEqual(result.pcm.subarray(Math.round(.10*rate)*2,Math.round(.70*rate)*2),pcm.subarray(Math.round(.10*rate)*2,Math.round(.70*rate)*2));
 const shift=Math.round(t.addedSeconds*rate)*2;
 assert.deepEqual(result.pcm.subarray(Math.round(1.20*rate)*2+shift,Math.round(1.80*rate)*2+shift),pcm.subarray(Math.round(1.20*rate)*2,Math.round(1.80*rate)*2));
 assert.deepEqual(pcm,before);assert.deepEqual(words,copy);
 assert.ok(result.words[0].end<=t.start&&result.words[1].start>=t.start+.46);
});
test('a final word stamped inside the pause is bounded by the preceding word and measured silence',()=>{
 const pcm=Buffer.alloc(3*rate*2);voice(pcm,.1,.81);voice(pcm,1.38,2.4);
 const words=[{text:'alcune',start:.1,end:.49},{text:'case.',start:.97,end:1.46},
  {text:'In',start:1.61,end:1.62},{text:'Serbia',start:1.74,end:2.4}];
 const boundary={beforeStoryId:'a',afterStoryId:'b',beforeWord:1,afterWord:2};
 const result=insertNewsSeparators(pcm,words,rate,[boundary]),t=result.receipt.transitions[0];
 assert.equal(result.words[1].start,words[0].end);
 assert.ok(Math.abs(result.words[1].end-.81)<.006);
 assert.ok(Math.abs(t.nextVoiceStart-1.38-t.addedSeconds)<.006);
 assert.deepEqual(result.words[0],words[0]);assert.equal(words[1].start,.97);
 const shifted=Math.round(t.addedSeconds*rate)*2;
 assert.deepEqual(result.pcm.subarray(0,.81*rate*2),pcm.subarray(0,.81*rate*2));
 assert.deepEqual(result.pcm.subarray(1.38*rate*2+shifted),pcm.subarray(1.38*rate*2));
 for(const [left,right] of [[.52,1.38],[.81,1.02],[.81,1.6],[.81,1.75]]){
  const bad=Buffer.alloc(pcm.length);voice(bad,.1,left);voice(bad,right,2.4);
  assert.throws(()=>insertNewsSeparators(bad,words,rate,[boundary]),/silenzio acustico/u);
 }
 const ambiguous=Buffer.from(pcm);ambiguous.fill(0,Math.round(.56*rate)*2,Math.round(.64*rate)*2);
 assert.throws(()=>insertNewsSeparators(ambiguous,words,rate,[boundary]),/ambiguo/u);
});
test('continuous speech or ambiguous silence stops production rather than omitting or overlapping the cue',()=>{
 const {pcm,words,boundary}=fixture();voice(pcm,.1,1.8);
 assert.throws(()=>insertNewsSeparators(pcm,words,rate,[boundary]),/silenzio acustico assente o ambiguo/);
 const ambiguous=Buffer.alloc(3*rate*2);voice(ambiguous,.1,.4);voice(ambiguous,.7,1);voice(ambiguous,1.3,1.8);
 assert.throws(()=>insertNewsSeparators(ambiguous,words,rate,[boundary]),/ambiguo/);
});
test('long gaps remove verified silence only, preserving every non-silent sample',()=>{
 const pcm=Buffer.alloc(5*rate*2);voice(pcm,.1,.7);voice(pcm,3.2,3.8);
 const result=insertNewsSeparators(pcm,[{text:'Prima.',start:.1,end:.8},{text:'Dopo.',start:3.2,end:3.8}],rate,[{beforeStoryId:'a',afterStoryId:'b',beforeWord:0,afterWord:1}]);
 assert.ok(result.receipt.transitions[0].addedSeconds<0);
 const audible=(b:Buffer)=>{const values=[];for(let n=0;n<b.length;n+=2)if(b.readInt16LE(n)!==0)values.push(b.readInt16LE(n));return values;};
 assert.deepEqual(audible(result.pcm),audible(pcm));
});
test('eight news items yield seven measured separators, with all following word clocks shifted',()=>{
 const pcm=Buffer.alloc(18*rate*2),words=Array.from({length:8},(_,i)=>({text:`Notizia${i}`,start:.1+i*2,end:.8+i*2}));
 words.forEach(w=>voice(pcm,w.start,w.end));
 const result=insertNewsSeparators(pcm,words,rate,words.slice(1).map((_,i)=>({beforeStoryId:String(i),afterStoryId:String(i+1),beforeWord:i,afterWord:i+1})));
 assert.equal(result.receipt.transitions.length,7);
 assert.equal(result.words.length,words.length);
 result.receipt.transitions.forEach((t,i)=>{assert.equal(t.beforeStoryId,String(i));assert.ok(Math.abs(result.words[i+1].start-result.words[i].end-1.1)<2/rate);});
});
test('approved asset, date cutover and actual encoded-audio check reject a metadata-only or wrong-gain separator',async()=>{
 assert.equal(newsSeparatorsEnabled({productionStandard:'cdaily-v1'},'2026-11-12'),false);
 assert.equal(newsSeparatorsEnabled({productionStandard:'cdaily-v1'},'2026-11-13'),true);
 assert.equal(createHash('sha256').update(await readFile(NEWS_SEPARATOR.file)).digest('hex'),NEWS_SEPARATOR.sha256);
 const {pcm,words,boundary}=fixture(),result=insertNewsSeparators(pcm,words,rate,[boundary]);
 const cue=(storyId:string,start:number,end:number)=>({storyId,start,end,text:storyId}) as TgCue;
 const manifest={date:'2026-11-13',product:{productionStandard:'cdaily-v1'},cues:[cue('a',.1,result.words[0].end),cue('b',result.words[1].start,result.words[1].end)],bookends:{stingStarts:result.receipt.transitions.map(t=>t.start),newsSeparators:result.receipt}} as TgManifest;
 assert.equal(newsSeparatorsAreBound(manifest),true);
 const reference=await mediaCommand('ffmpeg',['-v','error','-i',NEWS_SEPARATOR.file,'-ar',String(rate),'-ac','1','-f','s16le','pipe:1'],AbortSignal.timeout(10000),100000);
 assert.throws(()=>assertNewsSeparatorAudio(result.pcm,reference,rate,manifest),/assente/);
 const mixed=Buffer.from(result.pcm),start=Math.round(result.receipt.transitions[0].start*rate)*2;reference.copy(mixed,start);
 assert.doesNotThrow(()=>assertNewsSeparatorAudio(mixed,reference,rate,manifest));
 const quiet=Buffer.from(mixed);for(let i=start;i<start+reference.length;i+=2)quiet.writeInt16LE(Math.round(quiet.readInt16LE(i)*.42),i);
 assert.throws(()=>assertNewsSeparatorAudio(quiet,reference,rate,manifest),/alterato/);
});

test('actual horizontal/vertical AAC and MP3 contain the approved cue at gain one on the same clock',async()=>{
 const assets=await readDailyBookends('2026-11-13'),dir=await mkdtemp(path.join(os.tmpdir(),'daily-future-separator-')),signal=AbortSignal.timeout(60000);
 try{
  const {pcm,words,boundary}=fixture(),result=insertNewsSeparators(pcm,words,rate,[boundary]),opening=assets.opening.seconds;
  const dynamicSeconds=Math.ceil(result.pcm.length/(rate*2)*50)/50,seconds=opening+dynamicSeconds+assets.closing.seconds;
  const transitions=result.receipt.transitions.map(t=>({...t,voiceEnd:t.voiceEnd+opening,nextVoiceStart:t.nextVoiceStart+opening,start:t.start+opening}));
  const newsSeparators={...result.receipt,transitions},cue=(storyId:string,start:number,end:number)=>({storyId,start,end,text:storyId}) as TgCue;
  const manifest={date:'2026-11-13',seconds,product:{productionStandard:'cdaily-v1'},cues:[cue('a',opening+.1,transitions[0].voiceEnd),cue('b',transitions[0].nextVoiceStart,opening+result.words[1].end)],bookends:{revision:assets.revision,openingSeconds:opening,closingStart:opening+dynamicSeconds,stingStarts:transitions.map(t=>t.start),newsSeparators}} as TgManifest;
  const raw=Buffer.concat([Buffer.alloc(Math.round(opening*rate)*2),result.pcm,Buffer.alloc(Math.round(dynamicSeconds*rate)*2-result.pcm.length),Buffer.alloc(Math.round(assets.closing.seconds*rate)*2)]);
  await writeFile(path.join(dir,'raw.wav'),wave(raw));
  await mixDailyBookends(dir,assets,manifest.bookends!,signal);
  const reference=await mediaCommand('ffmpeg',['-v','error','-i',NEWS_SEPARATOR.file,'-ar','16000','-ac','1','-f','s16le','pipe:1'],signal,100000);
  const decode=(file:string)=>mediaCommand('ffmpeg',['-v','error','-i',file,'-ar','16000','-ac','1','-f','s16le','pipe:1'],signal,2000000);
  const hashes=[];
  for(const format of ['landscape','portrait'] as const){
   const size=format==='landscape'?'1920x1080':'1080x1920';
   await mediaCommand('ffmpeg',['-y','-v','error','-f','lavfi','-i',`color=c=0xfafbfc:s=${size}:r=50:d=${dynamicSeconds}`,'-an','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',path.join(dir,`dynamic-${format}.mp4`)],signal,1000);
   await joinDailyVideo(dir,format,manifest,assets,signal);
   const actual=await decode(path.join(dir,format+'.mp4.partial.mp4'));
   assertNewsSeparatorAudio(actual,reference,16000,manifest);hashes.push(createHash('sha256').update(actual).digest('hex'));
  }
  assert.equal(hashes[0],hashes[1],'both formats use the same encoded audio');
  await mediaCommand('ffmpeg',['-y','-v','error','-i',path.join(dir,'track.wav'),'-c:a','libmp3lame','-b:a','160k',path.join(dir,'audio.mp3')],signal,1000);
  assertNewsSeparatorAudio(await decode(path.join(dir,'audio.mp3')),reference,16000,manifest);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('final media inspection blocks a future edition missing separators before any provider or media work',async()=>{
 const job={date:'2026-11-13',product:{productionStandard:'cdaily-v1'},manifest:{date:'2026-11-13',product:{productionStandard:'cdaily-v1'},cues:[]},assets:[]} as unknown as TgJob;
 await assert.rejects(inspectFinalMedia(job,AbortSignal.timeout(1000),{bundle:false}),/Stacchi fra notizie mancanti/);
});
