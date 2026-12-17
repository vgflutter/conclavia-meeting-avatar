import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {alignAlex2Pcm,Alex2TerminalRecoveryError} from '../../src/lib/tg/alex2-alignment';
import {ProviderHttpError,classifyProviderFailure} from '../../src/lib/podcast/provider-failure';

const marker='{"startedAt":"original-uncertain-full-ASR"}';
function fixture(seconds=3){
 const text='Il governo cerca risorse.',prefix=[{text:'Il',start:0,end:.2},{text:'governo',start:.2,end:.5},{text:'cerca',start:.5,end:1}],onset={text:'risorse.',start:1.3};
 const pcm=Buffer.alloc(seconds*48000);for(let i=Math.ceil(1.3*24000);i<Math.floor(1.8*24000);i++)pcm.writeInt16LE(4000,i*2);
 const targeted={text:'cerca risorse.',words:[{word:'cerca',start:.08,end:.58},{word:'risorse',start:.78,end:1.38}]};
 const full={text,words:[...prefix,{...onset,end:1.8}].map(word=>({word:word.text,start:word.start,end:word.end}))};
 return{text,prefix,onset,pcm,targeted,full};
}
async function setup(t:{after:(callback:()=>Promise<void>|void)=>void}){
 const directory=await mkdtemp(path.join(tmpdir(),'asr-targeted-first-')),key=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-only';
 t.after(async()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(directory,{recursive:true,force:true});});
 return path.join(directory,'take');
}

test('an exact native prefix plus final onset measures only the narrow original tail and reuses its receipt before full ASR',async t=>{
 const file=await setup(t),f=fixture();let calls=0;await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/audio/transcriptions');
  const form=init!.body as FormData;assert.equal(form.get('prompt'),'Trascrivi fedelmente il parlato italiano.');
  const audio=Buffer.from(await (form.get('file') as File).arrayBuffer());assert.deepEqual(audio.subarray(44),f.pcm.subarray(10080*2));
  assert.ok(audio.length<f.pcm.length+44);return Response.json(f.targeted);
 });
 const align=()=>alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);
 const result=await align();assert.deepEqual(result.words,[...f.prefix,{...f.onset,end:1.7999999999999998}]);assert.deepEqual(result.pcm,f.pcm);
 assert.equal(result.timingSource,'elevenlabs-native-characters+whisper-1-verified-anchors');assert.deepEqual(await align(),result);assert.equal(calls,1);
 assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker,'uncertain full-ASR marker is never removed or rewritten');
 const attempt=JSON.parse(await readFile(file+'.asr-targeted-attempt.json','utf8')),receipt=JSON.parse(await readFile(file+'.asr-targeted-response.json','utf8'));
 assert.equal(receipt.binding,attempt.binding);assert.deepEqual(JSON.parse(receipt.body),f.targeted);
 assert.equal(await readFile(file+'.asr-response.json','utf8').catch(()=>undefined),undefined);
});

test('a previously completed full-ASR response or derived cache wins over a new targeted request',async t=>{
 const file=await setup(t),f=fixture();t.mock.method(globalThis,'fetch',async()=>assert.fail('Completed ASR must be reused'));
 for(const suffix of ['.asr-response.json','.asr.json']){
  const target=file+suffix.replaceAll('.','-');
  await writeFile(target+suffix,JSON.stringify(suffix==='.asr-response.json'?f.full:f.full.words.map(word=>({text:word.word,start:word.start,end:word.end}))));
  const result=await alignAlex2Pcm(target,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);
  assert.deepEqual(result.words,[...f.prefix,{...f.onset,end:1.8}]);
  assert.equal(await readFile(target+'.asr-targeted-attempt.json','utf8').catch(()=>undefined),undefined);
 }
});

test('an initial DNS failure recovers on the original narrow attempt, then only reuses its receipt',async t=>{
 const file=await setup(t),f=fixture(),markers:string[]=[];
 await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async()=>{
  markers.push(await readFile(file+'.asr-targeted-attempt.json','utf8'));
  if(markers.length===1)throw new TypeError('fetch failed',{cause:Object.assign(new Error(),{code:'EAI_AGAIN',syscall:'getaddrinfo'})});
  return Response.json(f.targeted);
 });
 const align=()=>alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);
 const result=await align();
 assert.deepEqual(result.pcm,f.pcm);
 assert.deepEqual(await align(),result);
 assert.equal(markers.length,2);
 assert.equal(markers[0],markers[1]);
 assert.equal(JSON.parse(await readFile(file+'.asr-targeted-response.json','utf8')).binding,JSON.parse(markers[0]).binding);
 assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);
});

test('an uncertain targeted request retains both markers and cannot trigger another ASR or authorize replacement TTS',async t=>{
 const file=await setup(t),f=fixture();let calls=0;await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw new TypeError('Synthetic connection interrupted after submission');});
 const align=()=>alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);
 for(let i=0;i<2;i++)await assert.rejects(align(),error=>{
  assert.ok(error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));assert.match(error.message,/senza risposta confermata|esito incerto/u);return true;
 });
 assert.equal(calls,1);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);
 assert.ok(JSON.parse(await readFile(file+'.asr-targeted-attempt.json','utf8')).binding);
 assert.equal(await readFile(file+'.asr-targeted-response.json','utf8').catch(()=>undefined),undefined);
});

test('a completed targeted contradiction cannot repeat an uncertain full-ASR request or authorize replacement TTS',async t=>{
 const file=await setup(t),f=fixture();let calls=0;await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({text:'cerca altro.',words:[f.targeted.words[0],{word:'altro',start:.78,end:1.38}]});});
 for(let i=0;i<2;i++)await assert.rejects(alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true),error=>{
  assert.ok(error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));assert.match(error.message,/esito incerto/u);return true;
 });
 assert.equal(calls,1);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);
 assert.ok(await readFile(file+'.asr-targeted-response.json','utf8'));
});

test('default/manual flags and a longer or unproved native suffix retain the existing full-ASR path',async t=>{
 const file=await setup(t);let calls=0;
 for(const [label,recover,retry,prefixCount,seconds] of [['default',false,false,3,3],['manual',true,false,3,3],['no-onset-mode',false,true,3,3],['two-missing',true,true,2,3],['long-tail',true,true,3,20]] as const){
  const f=fixture(seconds),target=file+'-'+label;
  t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
   calls++;const form=init!.body as FormData;assert.equal(form.get('prompt'),f.text);assert.equal((form.get('file') as File).size,f.pcm.length+44);return Response.json(f.full);
  });
  const attempt=alignAlex2Pcm(target,[f.text],f.pcm,new AbortController().signal,f.prefix.slice(0,prefixCount),f.onset,recover,retry);
  if(label==='two-missing')await assert.rejects(attempt,Alex2TerminalRecoveryError);else await attempt;
  assert.equal(await readFile(target+'.asr-targeted-attempt.json','utf8').catch(()=>undefined),undefined);
 }
 assert.equal(calls,5);
});

test('a mismatched native prefix stops before measurement and changed PCM cannot reuse a targeted receipt',async t=>{
 const file=await setup(t),f=fixture();let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(f.targeted);});
 await assert.rejects(alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,[...f.prefix.slice(0,2),{...f.prefix[2],text:'trovava'}],f.onset,true,true),/Prefisso nativo diverso/u);
 assert.equal(calls,0);await alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);
 const changed=Buffer.from(f.pcm);changed.writeInt16LE(1,0);
 await assert.rejects(alignAlex2Pcm(file,[f.text],changed,new AbortController().signal,f.prefix,f.onset,true,true),/Riscontro ASR mirato non corrispondente/u);assert.equal(calls,1);
});

test('an aborted eligible recovery leaves the original marker and creates no additional request',async t=>{
 const file=await setup(t),f=fixture(),reason=new DOMException('Synthetic shutdown','AbortError');await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No request after abort'));
 await assert.rejects(alignAlex2Pcm(file,[f.text],f.pcm,AbortSignal.abort(reason),f.prefix,f.onset,true,true),error=>error===reason);
 assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);assert.deepEqual(await readdir(path.dirname(file)),[path.basename(file)+'.asr-attempt.json']);
});

test('a definitive ASR quota response remains a billing stop and does not modify the uncertain full-ASR marker',async t=>{
 const file=await setup(t),f=fixture();let calls=0;await writeFile(file+'.asr-attempt.json',marker);
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{code:'insufficient_quota'}},{status:429});});
 await assert.rejects(alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true),error=>{
  assert.ok(error instanceof ProviderHttpError);assert.equal(classifyProviderFailure(error).kind,'credits_exhausted');assert.equal(classifyProviderFailure(error).retryable,false);return true;
 });
 assert.equal(calls,1);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),marker);
});
