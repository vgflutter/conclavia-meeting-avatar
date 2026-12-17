import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {elevenLabsSpeechPcm,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import {alignAlex2Pcm,Alex2TerminalRecoveryError} from '../../src/lib/tg/alex2-alignment';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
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
  // The 28 November take had a measured onset discrepancy of 30 ms.
  await save([...words.slice(0,-1),{...words.at(-1)!,start:18.813}]);
  assert.deepEqual((await verify(true)).words,[...prefix,{...onset,end:19.38}]);
  for(const invalid of [{word:'vigilanza',start:18.8,end:19.38},{word:'sorveglianza',start:18.83,end:19.38}]){
   await save([...words.slice(0,-1),invalid]);
   await assert.rejects(verify(true),/completo e univoco/u);
  }
  const point={word:'sorveglianza',start:18.92,end:18.92};
  await save([...words.slice(0,-1),point]);
  await assert.rejects(verify(true),/completo e univoco/u);
  // Voice through 19.2 s, then the quiet tail captured in the original take.
  for(let i=Math.ceil(onset.start*24000);i<19.2*24000;i++)pcm.writeInt16LE(i%2?1500:-1500,i*2);
  assert.deepEqual((await verify(true)).words,[...prefix,{...onset,end:19.2}]);
  for(const invalid of [{...point,word:'vigilanza'},{...point,start:19.3,end:19.3}]){
   await save([...words.slice(0,-1),invalid]);
   await assert.rejects(verify(true),/completo e univoco/u);
  }
  await save([...words.slice(0,-1),point]);
  pcm.writeInt16LE(1500,pcm.length-2);
  await assert.rejects(verify(true),/completo e univoco/u);
  const tail=[{word:'nel',start:17.98,end:18.24},{word:'consiglio',start:18.24,end:18.6},{word:'di',start:18.6,end:18.65},{word:'sorveglianza',start:18.65,end:18.733}];
  await save(tail);
  const recovered=await verify(true);
  assert.equal(recovered.words.map(word=>word.text).join(' '),text);
  assert.deepEqual(recovered.words.at(-1),{text:'sorveglianza.',start:18.65,end:18.733});
  await save([...tail.slice(0,-1),{...tail.at(-1)!,word:'vigilanza'}]);
  await assert.rejects(verify(true),/completo e univoco/u);
 }finally{globalThis.fetch=fetcher;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});}
});

test('4 December: the last word can use the measured quiet tail when ASR starts 59 ms later',async t=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-asr-december-4-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='offline-only';
 t.after(()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No provider request permitted'));
 const file=path.join(directory,'take');
 const text='persistere fino a marzo.';
 const prefix=[{text:'persistere',start:139.15,end:139.501},{text:'fino',start:139.541,end:139.661},{text:'a',start:139.701,end:139.741}];
 const onset={text:'marzo.',start:139.821};
 const words=[
  {word:'persistere',start:138.84,end:139.34},{word:'fino',start:139.34,end:139.52},
  {word:'a',start:139.52,end:139.88},{word:'marzo',start:139.88,end:139.98},
 ];
 const pcm=Buffer.alloc(Math.round(140.48*24000)*2);
 const save=(asrWords:typeof words)=>writeFile(file+'.asr-response.json',JSON.stringify({text:asrWords.map(w=>w.word).join(' '),words:asrWords}));
 const verify=()=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(10000),prefix,onset,true);
 await save(words);
 await assert.rejects(verify(),/completo e univoco/u);
 for(let i=Math.ceil(139.88*24000);i<Math.round(140.07*24000);i++)pcm.writeInt16LE(i%2?1500:-1500,i*2);
 assert.deepEqual((await verify()).words,[...prefix,{...onset,end:140.07}]);
 for(const last of [{word:'maggio',start:139.88,end:139.98},{word:'marzo',start:139.90,end:139.98}]){
  await save([...words.slice(0,-1),last]);
  await assert.rejects(verify(),/completo e univoco/u);
 }
});

test('5 December: exact measured expansion of the terminal year range preserves all 323 native words',async t=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-asr-december-5-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='offline-only';
 t.after(()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No provider request permitted'));
 const file=path.join(directory,'take');
 // Shorten the recorded passage to its exact boundary and keep its prefix size and clock.
 const prefix=[
  ...Array.from({length:320},(_,i)=>({text:'parola',start:i*.39,end:i*.39+.3})),
  {text:'per',start:128.607,end:128.647},
  {text:'il',start:128.727,end:128.807},
  {text:'periodo',start:128.887,end:129.207},
 ];
 const onset={text:'2025-2027.',start:129.287};
 const text=[...prefix,onset].map(word=>word.text).join(' ');
 const words=[
  {word:'per',start:128.27999877929688,end:128.5399932861328},
  {word:'il',start:128.5399932861328,end:128.72000122070312},
  {word:'periodo',start:128.72000122070312,end:129.02000427246094},
  {word:'dal',start:129.02000427246094,end:129.24000549316406},
  {word:'2025',start:129.24000549316406,end:130.16000366210938},
  {word:'al',start:130.16000366210938,end:130.5},
  {word:'2027',start:130.5,end:131.3800048828125},
 ];
 const pcm=Buffer.alloc(Math.round(132.08*48000));
 // The actual PCM has a burst at its end, so this path cannot infer a quiet tail.
 pcm.writeInt16LE(1500,pcm.length-2);
 const save=(asrWords:typeof words)=>writeFile(file+'.asr-response.json',JSON.stringify({text:asrWords.map(w=>w.word).join(' ')+'.',words:asrWords}));
 const verify=()=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(10000),prefix,onset,true);
 await save(words);
 const fixed=await verify();
 assert.deepEqual(fixed.words,[...prefix,{...onset,end:131.3800048828125}]);
 assert.equal(fixed.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');
 for(const [first,last] of [['2025','2028'],['2027','2025']]){
  await save(words.map(word=>word.word==='2025'?{...word,word:first}:word.word==='2027'?{...word,word:last}:word));
  await assert.rejects(verify(),/completo e univoco/u);
 }

 // The second recorded take has the same terminal text, but a 91 ms onset delta.
 const revisedPrefix=[
  ...prefix.slice(0,-3),
  {text:'per',start:125.791,end:125.831},
  {text:'il',start:125.911,end:125.991},
  {text:'periodo',start:126.151,end:126.391},
 ];
 const revisedWords=[
  {word:'per',start:125.45999908447266,end:125.68000030517578},
  {word:'il',start:125.68000030517578,end:125.86000061035156},
  {word:'periodo',start:125.86000061035156,end:126.19999694824219},
  {word:'dal',start:126.19999694824219,end:126.37999725341797},
  {word:'2025',start:126.37999725341797,end:127.27999877929688},
  {word:'al',start:127.27999877929688,end:127.62000274658203},
  {word:'2027',start:127.62000274658203,end:128.52000427246094},
 ];
 const revisedPcm=Buffer.alloc(Math.round(129.04*48000));
 const verifyRevised=(start:number)=>alignAlex2Pcm(file,[text],revisedPcm,AbortSignal.timeout(10000),revisedPrefix,{...onset,start},true);
 await save(revisedWords);
 const second=await verifyRevised(126.471);
 assert.deepEqual(second.words,[...revisedPrefix,{...onset,start:126.471,end:128.52000427246094}]);
 await assert.rejects(verifyRevised(revisedWords[4].end),/completo e univoco/u);
});

test('a timing-only split terminal word gets one separately stored ASR on clipped original PCM',async t=>{
 const directory=await mkdtemp(path.join(os.tmpdir(),'daily-asr-targeted-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const key=process.env.OPENAI_API_KEY;
 process.env.OPENAI_API_KEY='offline-only';
 t.after(()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;});
 const text='Come già nel documento d’offerta.';
 const prefix=[
  {text:'Come',start:3,end:3.3},{text:'già',start:3.4,end:3.7},{text:'nel',start:8,end:8.3},{text:'documento',start:8.4,end:9.6},
 ];
 const onset={text:'d’offerta.',start:9.77};
 const pcm=Buffer.alloc(14*48000);
 pcm.writeInt16LE(1500,3*48000+4);
 const response=(words:{word:string;start:number;end:number}[])=>({text:words.map(word=>word.word).join(' ')+'.',words});
 const full=response([
  {word:'Come',start:3,end:3.3},{word:'già',start:3.4,end:3.7},{word:'nel',start:8,end:8.3},{word:'documento',start:8.4,end:9.6},
  {word:'d',start:12,end:12.3},{word:'offerta',start:12.3,end:12.8},
 ]);
 const targetedWords=[
  {word:'Come',start:0,end:.3},{word:'già',start:.4,end:.7},{word:'nel',start:5,end:5.3},{word:'documento',start:5.4,end:6.6},
  {word:'d',start:6.8,end:7},{word:'offerta',start:7,end:7.8},
 ];
 let targeted=response(targetedWords),requests=0,interrupted=false,refusalCode:string|undefined;
 t.mock.method(globalThis,'fetch',async(input:URL|string,init:RequestInit)=>{
  requests++;
  assert.equal(String(input),'https://api.openai.com/v1/audio/transcriptions');
  const form=init.body as FormData;
  assert.equal(form.get('prompt'),'Trascrivi fedelmente il parlato italiano.');
  const wav=Buffer.from(await (form.get('file') as File).arrayBuffer());
  assert.deepEqual(wav.subarray(44),pcm.subarray(3*48000));
  if(interrupted)throw Error('Connection interrupted after submission');
  if(refusalCode)return Response.json({error:{code:refusalCode}},{status:429,headers:{'retry-after':'360'}});
  return Response.json(targeted);
 });
 const writeFull=(file:string,value=full)=>writeFile(file+'.asr-response.json',JSON.stringify(value));
 const verify=(file:string,enabled=true)=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(10000),prefix,onset,true,enabled);
 const file=path.join(directory,'timing');
 await writeFull(file);
 await assert.rejects(verify(file,false),/completo e univoco/u);
 const fixed=await verify(file);
 assert.deepEqual(fixed.words,[...prefix,{text:onset.text,start:9.8,end:10.8}]);
 assert.deepEqual(await verify(file),fixed);
 assert.equal(requests,1);
 assert.equal(await readFile(file+'.asr-response.json','utf8'),JSON.stringify(full));
 const attempt=JSON.parse(await readFile(file+'.asr-targeted-attempt.json','utf8'));
 const receipt=JSON.parse(await readFile(file+'.asr-targeted-response.json','utf8'));
 assert.equal(receipt.binding,attempt.binding);
 assert.deepEqual(JSON.parse(receipt.body),targeted);
 const disagreement=path.join(directory,'wrong-word-in-full');
 await writeFull(disagreement,response([...full.words.slice(0,-1),{...full.words.at(-1)!,word:'consegna'}]));
 await assert.rejects(verify(disagreement),/completo e univoco/u);
 assert.equal(requests,1);
 for(const [label,words] of [
  ['different-word',[...targetedWords.slice(0,-1),{...targetedWords.at(-1)!,word:'consegna'}]],
  ['past-clip-end',[...targetedWords.slice(0,-1),{...targetedWords.at(-1)!,end:11.2}]],
  ['unapproved-extra',[{word:'Fuori',start:0,end:.1},{...targetedWords[0],start:.15},...targetedWords.slice(1)]],
 ] as const){
  const failed=path.join(directory,label);
  await writeFull(failed);
  targeted=response([...words]);
  await assert.rejects(verify(failed),Alex2TerminalRecoveryError);
  await assert.rejects(verify(failed),Alex2TerminalRecoveryError);
 }
 assert.equal(requests,4);
 const uncertain=path.join(directory,'uncertain');
 await writeFull(uncertain);
 interrupted=true;
 for(let i=0;i<2;i++)await assert.rejects(verify(uncertain),error=>{
  assert.ok(error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
  assert.match(error.message,/esito incerto|senza risposta confermata/u);
  return true;
 });
 assert.equal(requests,5);
 assert.match(await readFile(uncertain+'.asr-targeted-attempt.json','utf8'),/binding/u);
 await assert.rejects(readFile(uncertain+'.asr-targeted-response.json','utf8'),{code:'ENOENT'});

 interrupted=false;
 targeted=response(targetedWords);
 const rateLimited=path.join(directory,'rate-limited');
 await writeFull(rateLimited);
 const now=new Date('2026-12-05T05:30:00Z');
 refusalCode='rate_limit_exceeded';
 await assert.rejects(verify(rateLimited),error=>{
  const decision=technicalRetryDecision(error,1,now,true);
  assert.equal(decision.failure.kind,'rate_limit');
  assert.equal(decision.retry,true);
  assert.equal(decision.nextProductionAttemptAt,'2026-12-05T05:36:00.000Z');
  return true;
 });
 await assert.rejects(readFile(rateLimited+'.asr-targeted-attempt.json','utf8'),{code:'ENOENT'});
 refusalCode=undefined;
 assert.deepEqual(await verify(rateLimited),fixed);
 assert.deepEqual(await verify(rateLimited),fixed);
 assert.equal(requests,7);

 const unclear=path.join(directory,'unclear-refusal');
 await writeFull(unclear);
 refusalCode='unspecified_limit';
 for(let i=0;i<2;i++)await assert.rejects(verify(unclear),error=>{
  assert.ok(error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
  assert.match(error.message,/esito incerto|senza risposta confermata/u);
  return true;
 });
 assert.equal(requests,8);
 assert.match(await readFile(unclear+'.asr-targeted-attempt.json','utf8'),/binding/u);

 const quota=path.join(directory,'quota');
 await writeFull(quota);
 refusalCode='insufficient_quota';
 await assert.rejects(verify(quota),error=>{
  const decision=technicalRetryDecision(error,1,now,true);
  assert.equal(decision.failure.kind,'credits_exhausted');
  assert.equal(decision.retry,false);
  return true;
 });
 assert.equal(requests,9);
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
