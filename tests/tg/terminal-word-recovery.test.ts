import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,writeFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {recordAlex2Passages} from '../../src/lib/tg/alex2-speech';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import type {TgSentence} from '../../src/lib/tg/types';

test('ordinary automatic recorder recovers the 9 December clipped context, replaces a definitive unusable word once, and preserves uncertain/manual stops',async t=>{
 const f=JSON.parse(await readFile(new URL('./fixtures/terminal-word-20261209.json',import.meta.url),'utf8'));
 const root=await mkdtemp(path.join(tmpdir(),'daily-terminal-word-'));t.after(()=>rm(root,{recursive:true,force:true}));
 for(const [key,value] of Object.entries({TG_ARTIFACT_DIR:root,TG_ELEVENLABS_API_KEY:'offline-only',TG_IT_ELEVENLABS_VOICE_ID:'offline-voice-id',TG_ELEVENLABS_MODEL_ID:'eleven_v4',OPENAI_API_KEY:'offline-only'})){
  const previous=process.env[key];process.env[key]=value;t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
 }
 const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
 const pcm=Buffer.alloc(f.seconds*48000);
 const response=(valid=false)=>{
  const words=[...f.prefix,{...f.onset,end:valid?2.6:3.5}];
  const spans=words.flatMap(({text,start,end},i)=>[
   ...(i?[{character:' ',start,end:start}]:[]),
   ...[...text].map((character,j)=>({character,start:start+(end-start)*j/text.length,end:start+(end-start)*(j+1)/text.length})),
  ]);
  return JSON.stringify({audio_base64:pcm.toString('base64'),alignment:{characters:spans.map(s=>s.character),character_start_times_seconds:spans.map(s=>s.start),character_end_times_seconds:spans.map(s=>s.end)}});
 };
 const original=response();let tts=0,asr=0;
 t.mock.method(globalThis,'fetch',async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url==='https://api.elevenlabs.io/v1/voices/offline-voice-id')return Response.json({voice_id:'offline-voice-id',name:'Alex 2 - daily'});
  if(url==='https://api.openai.com/v1/audio/transcriptions'){asr++;throw Error('Saved receipts must be reused');}
  assert.match(url,/text-to-speech\/offline-voice-id\/with-timestamps/u);
  tts++;assert.equal(JSON.parse(init!.body as string).text,f.text);return new Response(response(true));
 });
 const sentence:TgSentence={text:f.text,storyId:'test',speaker:0,mood:'attention',intensity:.5,sourceIds:[]};
 async function prepare(id:string,body:unknown,uncertain=false){
  const dir=path.join(root,id,'.speech/alex2');await mkdir(dir,{recursive:true});
  const file=path.join(dir,hash(JSON.stringify({version:1,config:alex2ConfigDigest(alex2Config()),text:f.text})));
  await writeFile(file+'.response.json',original);await writeFile(file+'.asr-response.json',JSON.stringify(f.full));
  const context=f.prefix.slice(-4).map((w:{text:string})=>w.text);
  const plan={version:1,offsetSamples:Math.floor(f.prefix.at(-4).start*24000),context,token:f.onset.text};
  const binding=createHash('sha256').update(JSON.stringify(plan)).update(pcm).digest('hex');
  await writeFile(file+'.asr-targeted-attempt.json',JSON.stringify({binding,startedAt:new Date().toISOString()}));
  if(!uncertain)await writeFile(file+'.asr-targeted-response.json',JSON.stringify({binding,body:JSON.stringify(body)}));
  return file;
 }
 const run=(id:string,enabled=true)=>recordAlex2Passages(id,[sentence],AbortSignal.timeout(10000),{editionDate:'2026-12-09',retryRefusedVoice:enabled});
 const id='1'.repeat(24),file=await prepare(id,f.narrow);
 const [take]=await run(id);
 assert.equal(take.words.length,7);assert.deepEqual(take.words.slice(0,-1),f.prefix);
 assert.ok(Math.abs(take.words.at(-1)!.start-f.onset.start)<1e-6);
 assert.ok(Math.abs(take.words.at(-1)!.end-2.491)<1e-6);
 assert.deepEqual((await run(id))[0].pcm,pcm);assert.equal(tts,0);assert.equal(asr,0);
 assert.equal(await readFile(file+'.response.json','utf8'),original);
 // The native prefix already certifies this context. Imperfect ASR clocks
 // there must not invalidate a complete, ordered measurement of the target.
 const imperfectContext=[
  {...f.narrow,words:f.narrow.words.map((word:{word:string;start:number;end:number},i:number)=>i===1?{...word,end:word.start}:word)},
  {...f.narrow,words:f.narrow.words.map((word:{word:string;start:number;end:number},i:number)=>i===1?{...word,end:.7}:word)},
  {...f.narrow,text:'che '+f.narrow.text,words:[{word:'che',start:0,end:0},...f.narrow.words]},
 ];
 for(const [i,narrow] of imperfectContext.entries()){
  const next=String(i+6).repeat(24),cached=await prepare(next,narrow);
  const [recovered]=await run(next);
  assert.deepEqual(recovered.words,take.words,'Known context cannot disqualify independently measured target times');
  assert.deepEqual(recovered.pcm,pcm);await run(next);
  assert.equal(tts,0);assert.equal(asr,0);
  assert.equal(await readFile(cached+'.response.json','utf8'),original);
 }
 for(const [i,narrow] of [
  {...f.narrow,text:'Altro Governo sta cercando le risorse.',words:[{...f.narrow.words[0],word:'Altro'},...f.narrow.words.slice(1)]},
  {...f.narrow,words:[...f.narrow.words.slice(0,-1),{...f.narrow.words.at(-1),end:f.narrow.words.at(-1).start}]},
 ].entries()){
  const next=String(i+2).repeat(24),ttsBeforeReplacement:number=tts;const cached=await prepare(next,narrow);
  await run(next);assert.equal(tts,ttsBeforeReplacement+1,'Definitive unusable non-percent word gets one identical replacement');
  await run(next);assert.equal(tts,ttsBeforeReplacement+1,'Restart reuses the replacement cache');
  assert.equal(await readFile(cached+'.response.json','utf8'),original);
 }
 const unknown='4'.repeat(24);await prepare(unknown,f.narrow,true);const before=tts;
 await assert.rejects(run(unknown));await assert.rejects(run(unknown));assert.equal(tts,before);assert.equal(asr,0);
 const manual='5'.repeat(24);await prepare(manual,f.narrow);
 await assert.rejects(run(manual,false));assert.equal(tts,before);assert.equal(asr,0);
 const altered='f'.repeat(24),alteredFile=await prepare(altered,f.narrow);
 const receipt=JSON.parse(await readFile(alteredFile+'.asr-targeted-response.json','utf8'));
 receipt.binding='another-take';await writeFile(alteredFile+'.asr-targeted-response.json',JSON.stringify(receipt));
 await assert.rejects(run(altered),/non corrispondente/u);await assert.rejects(run(altered));
 assert.equal(tts,before,'A corrupt receipt is not a timing failure that authorizes another recording');assert.equal(asr,0);
});
