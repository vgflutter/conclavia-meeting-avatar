import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {alignAlex2Pcm,Alex2TerminalRecoveryError} from '../../src/lib/tg/alex2-alignment';
import {ProviderHttpError,classifyProviderFailure} from '../../src/lib/podcast/provider-failure';

const unknownFull='Existing full-ASR charge is still uncertain';
function fixture(){
 const prefix=[{text:'Oggi',start:0,end:.3},{text:'il',start:.35,end:.5},{text:'governo',start:.6,end:1},{text:'cerca',start:1.1,end:1.5}],onset={text:'risorse.',start:1.8};
 const pcm=Buffer.alloc(4*48000);for(let i=Math.ceil(1.8*24000);i<Math.floor(2.4*24000);i++)pcm.writeInt16LE(4000,i*2);
 const text='Oggi il governo cerca risorse.',full={text,words:[...prefix,{...onset,end:2.4}].map(w=>({word:w.text,start:w.start,end:w.end}))};
 return{prefix,onset,pcm,text,full};
}
async function setup(t:{after:(callback:()=>Promise<void>|void)=>void}){
 const dir=await mkdtemp(path.join(tmpdir(),'asr-first-full-')),key=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-only';
 t.after(async()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});});return path.join(dir,'take');
}
const negative={text:'Sottotitoli QTSS',words:[{word:'Sottotitoli',start:0,end:.2},{word:'QTSS',start:.2,end:.5}]};
async function seedNegative(file:string,f:ReturnType<typeof fixture>){
 const plan={version:3,offsetSamples:0,context:f.prefix.map(w=>w.text),token:f.onset.text,nativeStart:f.onset.start,prefixEnd:f.prefix.at(-1)!.end};
 const binding=createHash('sha256').update(JSON.stringify(plan)).update(f.pcm).digest('hex'),receipt=JSON.stringify({binding,plan,body:JSON.stringify(negative)});
 await writeFile(file+'.asr-targeted-v3-attempt.json',JSON.stringify({binding,startedAt:'Previously completed target'}));
 await writeFile(file+'.asr-targeted-v3-response.json',receipt);return receipt;
}
const measure=(file:string,f:ReturnType<typeof fixture>)=>alignAlex2Pcm(file,[f.text],f.pcm,new AbortController().signal,f.prefix,f.onset,true,true);

test('a bound completed unmeasured target reaches one first full-ASR request, then reuses the saved full result',async t=>{
 const file=await setup(t),f=fixture(),old=await seedNegative(file,f);let full=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  full++;assert.equal(String(url),'https://api.openai.com/v1/audio/transcriptions');const form=init!.body as FormData;
  assert.equal(form.get('prompt'),f.text);assert.equal((form.get('file') as File).size,f.pcm.length+44);return Response.json(f.full);
 });
 const result=await measure(file,f);assert.deepEqual(result.words,[...f.prefix,{...f.onset,end:2.4}]);assert.deepEqual(await measure(file,f),result);assert.equal(full,1);
 assert.equal(await readFile(file+'.asr-targeted-v3-response.json','utf8'),old);assert.ok(await readFile(file+'.asr-attempt.json','utf8'));
 assert.deepEqual(JSON.parse(await readFile(file+'.asr-response.json','utf8')),f.full);
});

test('a fresh targeted hallucination falls through only to the ordinary full-ASR port, never another target or TTS',async t=>{
 const file=await setup(t),f=fixture();const prompts:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const prompt=String((init!.body as FormData).get('prompt'));prompts.push(prompt);
  return Response.json(prompt===f.text?f.full:negative);
 });
 await measure(file,f);assert.deepEqual(prompts,['Trascrivi fedelmente il parlato italiano.',f.text]);
 await measure(file,f);assert.equal(prompts.length,2);
});

test('an existing uncertain full-ASR marker refuses fallback before any send and is preserved byte-for-byte',async t=>{
 const file=await setup(t),f=fixture(),old=await seedNegative(file,f);await writeFile(file+'.asr-attempt.json',unknownFull);let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('The first full request was already submitted');});
 await assert.rejects(measure(file,f),/esito incerto/u);assert.equal(calls,0);
 assert.equal(await readFile(file+'.asr-attempt.json','utf8'),unknownFull);assert.equal(await readFile(file+'.asr-targeted-v3-response.json','utf8'),old);
});

test('an uncertain or corrupt targeted receipt never reaches the full-ASR fallback',async t=>{
 const file=await setup(t),f=fixture();let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('No full fallback for uncertain or corrupt target');});
 const uncertain=file+'-unknown';await writeFile(uncertain+'.asr-targeted-v3-attempt.json','Existing uncertain targeted request');
 await assert.rejects(measure(uncertain,f),/esito incerto/u);
 const corrupt=file+'-corrupt';await writeFile(corrupt+'.asr-targeted-v3-response.json','');await assert.rejects(measure(corrupt,f),SyntaxError);
 assert.equal(calls,0);assert.ok(!(await readdir(path.dirname(file))).some(name=>name.endsWith('.asr-attempt.json')));
});

test('targeted authentication and credits failures retain their stop and never submit full ASR',async t=>{
 const file=await setup(t),f=fixture();let calls=0;
 for(const [label,status,code] of [['auth',401,'invalid_api_key'],['credits',429,'insufficient_quota']] as const){
  t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
   calls++;assert.equal((init!.body as FormData).get('prompt'),'Trascrivi fedelmente il parlato italiano.');return Response.json({error:{code}},{status});
  });
  await assert.rejects(measure(file+'-'+label,f),error=>label==='credits'?error instanceof ProviderHttpError&&classifyProviderFailure(error).kind==='credits_exhausted':error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
 }
 assert.equal(calls,2);assert.ok(!(await readdir(path.dirname(file))).some(name=>name.endsWith('.asr-attempt.json')));
});

test('an uncertain first full-ASR response cannot be sent again on the next entry',async t=>{
 const file=await setup(t),f=fixture();await seedNegative(file,f);let full=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{full++;assert.equal((init!.body as FormData).get('prompt'),f.text);throw new TypeError('Synthetic lost full-ASR response');});
 for(let i=0;i<2;i++)await assert.rejects(measure(file,f),error=>error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
 assert.equal(full,1);assert.ok(await readFile(file+'.asr-attempt.json','utf8'));
});

test('only the completed exact full-ASR copy retains the pre-existing same-copy timing-replacement rule',async t=>{
 const file=await setup(t),f=fixture();let calls=0;
 for(const exactCopy of [true,false]){
  const target=file+'-'+exactCopy;await seedNegative(target,f);
  const malformed={text:exactCopy?f.text:'Oggi il governo cerca altro.',words:f.full.words.map((word,i)=>i===0?{...word,start:-1}:!exactCopy&&i===f.full.words.length-1?{...word,word:'altro.'}:word)};
  t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(malformed);});
  await assert.rejects(measure(target,f),error=>exactCopy?error instanceof Alex2TerminalRecoveryError:error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
  assert.deepEqual(JSON.parse(await readFile(target+'.asr-response.json','utf8')),malformed);
 }
 assert.equal(calls,2);
});
