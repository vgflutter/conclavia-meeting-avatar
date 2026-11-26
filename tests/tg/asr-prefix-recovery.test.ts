import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {elevenLabsSpeechPcm,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import {alignAlex2Pcm} from '../../src/lib/tg/alex2-alignment';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import type {TgSentence} from '../../src/lib/tg/types';

test('the explicit final-word recovery uses both recorded anchors and stops on mismatched text or a larger timing gap',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-asr-final-word-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 globalThis.fetch=async()=>assert.fail('No provider request permitted');process.env.OPENAI_API_KEY='synthetic';
 try{
  const file=path.join(dir,'take'),text='nel consiglio di sorveglianza.',pcm=Buffer.alloc(20*48000);
  const prefix=[{text:'nel',start:17.98,end:18.24},{text:'consiglio',start:18.24,end:18.65},{text:'di',start:18.703,end:18.743}];
  const onset={text:'sorveglianza.',start:18.783};
  const words=[{word:'nel',start:17.98,end:18.24},{word:'consiglio',start:18.24,end:18.6},{word:'di',start:18.6,end:18.8},{word:'sorveglianza',start:18.8,end:19.38}];
  const save=(asrWords:typeof words)=>writeFile(file+'.asr-response.json',JSON.stringify({text:asrWords.map(w=>w.word).join(' '),words:asrWords}));
  const verify=(recover=false)=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(10000),prefix,onset,recover);
  await save(words);
  await assert.rejects(verify(),/completo e univoco/u);
  assert.deepEqual((await verify(true)).words,[...prefix,{...onset,end:19.38}]);
  for(const invalid of [{word:'vigilanza',start:18.8,end:19.38},{word:'sorveglianza',start:18.81,end:19.38}]){
   await save([...words.slice(0,-1),invalid]);
   await assert.rejects(verify(true),/completo e univoco/u);
  }
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('real 14 November: preserve the exact native prefix and repair only the last word from the saved ASR, offline',async()=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/alex2-asr-prefix-overlap-real-20261114.json',import.meta.url),'utf8'));
 const texts=f.sentences.map((s:TgSentence)=>s.text),text=texts.join(' '),pcm=Buffer.alloc(f.pcmBytes);
 let prefix:SpeechWord[]=[],wordStart:{text:string;start:number}|undefined;
 await assert.rejects(elevenLabsSpeechPcm({text,voiceId:'synthetic-voice',model:'eleven_v4',language:'it',audioTags:f.audioTags,signal:AbortSignal.timeout(10000)},
  {apiKey:'synthetic',fetcher:async()=>Response.json({audio_base64:pcm.toString('base64'),alignment:f.alignment})}),e=>{
   assert.ok(e instanceof ElevenLabsSpeechError);prefix=e.alignedPrefix!;wordStart=e.unalignedWordStart;return true;
  });
 assert.ok(prefix.length>290);assert.deepEqual(wordStart,{text:'approvato.',start:116.758});
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-asr-prefix-')),fetcher=globalThis.fetch,key=process.env.OPENAI_API_KEY;
 globalThis.fetch=async()=>assert.fail('No provider request permitted');process.env.OPENAI_API_KEY='synthetic';
 try{
  const file=path.join(dir,'take'),receipt=JSON.stringify(f.asrResponse);await writeFile(file+'.asr-response.json',receipt);
  const fixed=await alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix,wordStart);
  assert.deepEqual(fixed.words.slice(0,prefix.length),prefix);
  assert.deepEqual(fixed.words.at(-1),{text:'approvato.',start:116.758,end:117.13999938964844});
  assert.equal(fixed.words.map(w=>w.text).join(' '),text);
  assert.equal(fixed.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
  assert.equal(await readFile(file+'.asr-response.json','utf8'),receipt);
  assert.equal(pcm.length/48000,117.92);
  assert.ok(fixed.words.every((w,i)=>w.end<=117.92+.02&&(!i||w.start>=fixed.words[i-1].end-.03)));
  // The ASR defect is never accepted without independent native coverage.
  await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000)),/fase timing/);
  await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix.slice(0,10)),/completo e univoco/);
  for(const [index,change] of [
   (r:typeof f.asrResponse)=>{r.words.at(-1)!.word='respinto';},
   (r:typeof f.asrResponse)=>{r.words.pop();},
   (r:typeof f.asrResponse)=>{r.words.push({word:'aggiunta',start:117.2,end:117.4});},
   (r:typeof f.asrResponse)=>{r.words.at(-1)!.end=116.74;},
   (r:typeof f.asrResponse)=>{[r.words[r.words.length-1].word,r.words[r.words.length-2].word]=[r.words[r.words.length-2].word,r.words[r.words.length-1].word];},
   (r:typeof f.asrResponse)=>{r.words[2].start=-1;},
  ].entries()){
   const bad=structuredClone(f.asrResponse);change(bad);await writeFile(file+'.asr-response.json',JSON.stringify(bad));
   await assert.rejects(alignAlex2Pcm(file,texts,pcm,AbortSignal.timeout(10000),prefix,wordStart),()=>true,`Invalid alignment case ${index}`);
  }
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('the normal voice producer repairs the 26 November boundary from the saved take and ASR',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-automatic-final-word-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const env={TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only'};
 for(const [name,value] of Object.entries(env)){
  const previous=process.env[name];process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const id='6'.repeat(24),directory=path.join(root,id,'.speech/alex2'),pcm=Buffer.alloc(20*48000);
 await mkdir(directory,{recursive:true});
 const text='nel consiglio di sorveglianza.';
 const prefix=[{text:'nel',start:18.103,end:18.263},{text:'consiglio',start:18.383,end:18.663},{text:'di',start:18.703,end:18.743}];
 const native=[...prefix,{text:'sorveglianza.',start:18.783,end:18.823}];
 const spans=native.flatMap(({text,start,end},i)=>[
  ...(i?[{character:' ',start,end:start}]:[]),
  ...[...text].map((character,j)=>({character,start,end:i===3&&j>=text.length-2?20.023:end})),
 ]);
 const alignment={characters:spans.map(x=>x.character),character_start_times_seconds:spans.map(x=>x.start),character_end_times_seconds:spans.map(x=>x.end)};
 const file=path.join(directory,createHash('sha256').update(JSON.stringify({version:1,config:alex2ConfigDigest(alex2Config()),text})).digest('hex'));
 const speech=JSON.stringify({audio_base64:pcm.toString('base64'),alignment});
 const asr=JSON.stringify({text,words:[
  {word:'nel',start:17.98,end:18.24},{word:'consiglio',start:18.24,end:18.6},{word:'di',start:18.6,end:18.8},{word:'sorveglianza',start:18.8,end:19.38},
 ]});
 await writeFile(file+'.response.json',speech);
 await writeFile(file+'.asr-response.json',asr);
 t.mock.method(globalThis,'fetch',async(url:unknown)=>{
  assert.equal(String(url),'https://api.elevenlabs.io/v1/voices/synthetic-voice','Only the read-only voice identity check is mocked');
  return Response.json({voice_id:'synthetic-voice',name:'Alex 2 - daily'});
 });
 const [take]=await recordAlex2Passages(id,[{text,storyId:'test',speaker:0,mood:'attention',intensity:.5,sourceIds:[]}],AbortSignal.timeout(10000),{editionDate:'2026-11-26'});
 assert.deepEqual(take.pcm,pcm);
 assert.deepEqual(take.words,[...prefix,{text:'sorveglianza.',start:18.783,end:19.38}]);
 assert.equal(await readFile(file+'.response.json','utf8'),speech);
 assert.equal(await readFile(file+'.asr-response.json','utf8'),asr);
});
