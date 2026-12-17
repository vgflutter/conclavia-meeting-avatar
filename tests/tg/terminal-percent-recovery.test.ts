import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {alignAlex2Pcm,Alex2TerminalRecoveryError} from '../../src/lib/tg/alex2-alignment';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {replaceAlex2Terminal} from '../../src/lib/tg/alex2-terminal-replacement';
import type {TgSentence} from '../../src/lib/tg/types';

const text='L’aumento è del 3,2 per cento.';
const prefix=[{text:'L’aumento',start:0,end:.5},{text:'è',start:.6,end:.7},{text:'del',start:.8,end:.9},{text:'3,2',start:1,end:1.9},{text:'per',start:2.08,end:2.24}];
const onset={text:'cento.',start:2.4};
const full={text:"L'aumento è del 3,2%.",words:[...prefix.slice(0,3).map(w=>({word:w.text,start:w.start,end:w.end})),{word:'3',start:1,end:1.3},{word:'2',start:1.3,end:2.6}]};
const narrow={text:'per cento. Il',words:[{word:'per',start:0,end:.16},{word:'cento',start:.16,end:.74},{word:'Il',start:.76,end:1.34}]};
const pcm=Buffer.alloc(3.36*48000);
for(let i=2.4*24000;i<2.6*24000;i++)pcm.writeInt16LE(i%2?1500:-1500,i*2);
const spans=[...prefix,{...onset,end:3.6}].flatMap(({text,start,end},i)=>[
 ...(i?[{character:' ',start,end:start}]:[]),
 ...[...text].map((character,j)=>({character,start:start+(end-start)*j/text.length,end:start+(end-start)*(j+1)/text.length})),
]);
const speech=JSON.stringify({audio_base64:pcm.toString('base64'),alignment:{characters:spans.map(s=>s.character),character_start_times_seconds:spans.map(s=>s.start),character_end_times_seconds:spans.map(s=>s.end)}});
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');

test('percentage recognition permits one independent measurement, never a timed expansion or repeated uncertain request',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-percent-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const key=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-only';t.after(()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;});
 let calls=0,interrupted=false;
 t.mock.method(globalThis,'fetch',async(input:unknown,init:RequestInit)=>{
  calls++;assert.equal(String(input),'https://api.openai.com/v1/audio/transcriptions');
  const form=init.body as FormData,wav=Buffer.from(await (form.get('file') as File).arrayBuffer());
  assert.deepEqual(wav.subarray(44),pcm.subarray(2*48000));
  assert.equal(form.get('prompt'),'Trascrivi fedelmente il parlato italiano.');
  if(interrupted)throw Error('Unknown charged result');return Response.json(narrow);
 });
 const verify=(file:string,enabled=true)=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(10000),prefix,onset,true,enabled);
 const file=path.join(dir,'take');await writeFile(file+'.asr-response.json',JSON.stringify(full));
 await assert.rejects(verify(file,false),/completo e univoco/u);assert.equal(calls,0);
 const result=await verify(file);
 assert.deepEqual(result.words,[...prefix,{...onset,end:2.74}]);assert.equal(result.pcm!.length,2.75*48000);
 assert.deepEqual(await verify(file),result);assert.equal(calls,1);
 assert.equal(await readFile(file+'.asr-response.json','utf8'),JSON.stringify(full));
 for(const transcript of ["L'aumento è del 3,3%.","L'aumento è del 32%.","L'aumento è del 3,2. Dopo."]){
  const wrong=path.join(dir,hash(transcript));await writeFile(wrong+'.asr-response.json',JSON.stringify({...full,text:transcript}));
  await assert.rejects(verify(wrong),/completo e univoco/u);
 }assert.equal(calls,1);
 interrupted=true;const unknown=path.join(dir,'unknown');await writeFile(unknown+'.asr-response.json',JSON.stringify(full));
 for(let i=0;i<2;i++)await assert.rejects(verify(unknown),e=>{assert.ok(!(e instanceof Alex2TerminalRecoveryError));return true;});
 assert.equal(calls,2);await assert.rejects(readFile(unknown+'.asr-targeted-response.json'),{code:'ENOENT'});
 const receipt=JSON.parse(await readFile(file+'.asr-targeted-response.json','utf8'));receipt.binding='changed';await writeFile(file+'.asr-targeted-response.json',JSON.stringify(receipt));
 await assert.rejects(verify(file),/non corrispondente/u);assert.equal(calls,2);
});

test('normal producer uses at most one same-copy replacement, saves trimmed PCM/proof and reuses completed cache',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-percent-producer-'));t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [name,value] of Object.entries({TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'synthetic-voice',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only'})){
  const previous=process.env[name];process.env[name]=value;t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 let asr=0,tts=0,mode:'same-take'|'replacement'|'uncertain'|'exhausted'='replacement';
 t.mock.method(globalThis,'fetch',async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url==='https://api.elevenlabs.io/v1/voices/synthetic-voice')return Response.json({voice_id:'synthetic-voice',name:'Alex 2 - daily'});
  if(url==='https://api.openai.com/v1/audio/transcriptions'){
   asr++;if(mode==='uncertain')throw Error('Uncertain ASR');
   const isReplacement=tts>0;
   return Response.json(mode==='same-take'||isReplacement&&mode!=='exhausted'?narrow:{...narrow,text:'per centinaio.',words:[{word:'per',start:0,end:.16},{word:'centinaio',start:.16,end:.74}]});
  }
  assert.match(url,/^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\/synthetic-voice\/with-timestamps/u);
  tts++;const body=JSON.parse(init!.body as string);assert.equal(body.text,text);return new Response(speech,{headers:{'Content-Type':'application/json'}});
 });
 const sentence:TgSentence={text,storyId:'test',speaker:0,mood:'attention',intensity:.5,sourceIds:[]};
 async function prepare(id:string){
  const dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
  const key=hash(JSON.stringify({version:1,config:alex2ConfigDigest(alex2Config()),text})),file=path.join(dir,key);
  await writeFile(file+'.response.json',speech);await writeFile(file+'.asr-response.json',JSON.stringify(full));return file;
 }
 const id='7'.repeat(24),file=await prepare(id);
 const run=(jobId:string)=>recordAlex2Passages(jobId,[sentence],AbortSignal.timeout(10000),{editionDate:'2026-12-08',retryRefusedVoice:true});
 const [take]=await run(id);assert.equal(tts,1);assert.equal(asr,2);assert.equal(take.pcm.length,2.75*48000);
 assert.equal(take.words.at(-1)!.start,onset.start);assert.equal(await readFile(file+'.response.json','utf8'),speech);
 const metadata=JSON.parse(await readFile(file+'.json','utf8'));assert.ok(metadata.recovery.replacement);assert.ok(metadata.recovery.terminal.quiet);
 assert.equal(metadata.pcmSha256,createHash('sha256').update(take.pcm).digest('hex'));
 assert.deepEqual((await run(id))[0].pcm,take.pcm);assert.equal(tts,1);assert.equal(asr,2);
 mode='same-take';tts=0;asr=0;const same='8'.repeat(24);await prepare(same);await run(same);assert.equal(tts,0);assert.equal(asr,1);
 mode='uncertain';tts=0;asr=0;const uncertain='9'.repeat(24);await prepare(uncertain);
 await assert.rejects(run(uncertain));await assert.rejects(run(uncertain));assert.equal(tts,0);assert.equal(asr,1);
 mode='exhausted';tts=0;asr=0;const exhausted='a'.repeat(24);await prepare(exhausted);
 await assert.rejects(run(exhausted),/esaurito/u);await assert.rejects(run(exhausted),/esaurito/u);assert.equal(tts,1);assert.equal(asr,2);
});

test('real original 8 December receipts now enter the missing-word measurement path, offline',async t=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/terminal-percent-original-20261208.json',import.meta.url),'utf8'));
 const root=await mkdtemp(path.join(os.tmpdir(),'daily-percent-real-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-only';t.after(()=>{if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old;});
 const file=path.join(root,'take');await writeFile(file+'.asr-response.json',JSON.stringify(f.asr));
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({text:'per centinaio',words:[{word:'per',start:0,end:.2},{word:'centinaio',start:.2,end:.7}]});});
 await assert.rejects(alignAlex2Pcm(file,[f.text],Buffer.alloc(f.seconds*48000),AbortSignal.timeout(10000),f.prefix,f.onset,true,true),Alex2TerminalRecoveryError);
 assert.equal(calls,1,'The original % receipt no longer prevents independent last-word measurement');
});

test('an uncertain replacement is never billed twice; a mismatched saved replacement cannot be reused',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'daily-replacement-guard-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'take'),request={text,voiceId:'synthetic-voice',model:'eleven_v4' as const,language:'it' as const,signal:AbortSignal.timeout(10000)};
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Interrupted after submission');});
 const run=()=>replaceAlex2Terminal(file,'original-request',speech,request,'offline-only',[text]);
 await assert.rejects(run(),/non completata/u);await assert.rejects(run(),/esito incerto/u);assert.equal(calls,1);
 await writeFile(file+'.terminal-replacement-v1.response.json',JSON.stringify({binding:'unrelated-take',body:speech}));
 await assert.rejects(run(),/non corrispondente/u);assert.equal(calls,1);
});
