import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {alignAlex2Pcm,Alex2TerminalRecoveryError} from '../../src/lib/tg/alex2-alignment';
import {ProviderHttpError,classifyProviderFailure} from '../../src/lib/podcast/provider-failure';

const fullMarker='Original full-ASR request remains unconfirmed';
function fixture(long=false){
 const prefix=[{text:'Oggi',start:0,end:.3},{text:'il',start:.35,end:.5},{text:'governo',start:.6,end:1},{text:'cerca',start:long?18.1:1.1,end:long?18.5:1.5}];
 const onset={text:'risorse.',start:long?18.8:1.8},pcm=Buffer.alloc((long?21:4)*48000),end=long?19.4:2.4;
 for(let i=Math.ceil(onset.start*24000);i<Math.floor(end*24000);i++)pcm.writeInt16LE(4000,i*2);
 const context=prefix.map(word=>({word:word.text,start:0,end:0}));
 const body={text:'Oggi il governo cerca risorse.',words:[...context,{word:'risorse',start:onset.start-.1,end}]};
 return{prefix,onset,pcm,text:'Oggi il governo cerca risorse.',body};
}
async function setup(t:{after:(callback:()=>Promise<void>|void)=>void}){
 const dir=await mkdtemp(path.join(tmpdir(),'asr-context-v3-')),key=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='offline-only';
 t.after(async()=>{if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;await rm(dir,{recursive:true,force:true});});return path.join(dir,'take');
}
async function seedV2(file:string,f:ReturnType<typeof fixture>,body:unknown){
 const plan={version:2,offsetSamples:Math.round(Math.max(0,f.prefix.at(-1)!.start-.08)*24000),context:[f.prefix.at(-1)!.text],token:f.onset.text,nativeStart:f.onset.start,prefixEnd:f.prefix.at(-1)!.end};
 const binding=createHash('sha256').update(JSON.stringify(plan)).update(f.pcm).digest('hex');
 await writeFile(file+'.asr-targeted-attempt.json',JSON.stringify({binding,startedAt:'Original v2 request'}));
 const saved=JSON.stringify({binding,plan,body:typeof body==='string'?body:JSON.stringify(body)});await writeFile(file+'.asr-targeted-response.json',saved);return saved;
}
const negative={text:'Sottotitoli creati dalla comunità Amara.org',words:[{word:'Sottotitoli',start:0,end:.2}]};
const measure=(file:string,f:ReturnType<typeof fixture>,signal=new AbortController().signal)=>alignAlex2Pcm(file,[f.text],f.pcm,signal,f.prefix,f.onset,true,true);

test('a saved v3 clip missing its first short preposition can use the last three anchors and measured quiet tail',async t=>{
 const root=await setup(t);
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Never resubmit an uncertain full ASR');});
 for(const variant of ['valid','changed number','missing context','wrong prefix','extra','no quiet','long tail','late start','mismatched transcript']){
  const file=root+'-'+variant;
  const prefix=['di','euro','entro','il'].map((text,i)=>({text,start:.08+.2*i,end:.2+.2*i}));
  const onset={text:'2029.',start:.95},pcm=Buffer.alloc(48000*2);
  const until=variant==='no quiet'?2:variant==='long tail'?1.8:1.6;
  for(let i=.95*24000;i<until*24000;i++)pcm.writeInt16LE(4500,2*i);
  const plan={version:3,offsetSamples:0,context:prefix.map(p=>p.text),token:onset.text,nativeStart:onset.start,prefixEnd:prefix.at(-1)!.end};
  const binding=createHash('sha256').update(JSON.stringify(plan)).update(pcm).digest('hex');
  const words=['Euro','entro','il','2029'].map((word,i)=>({word,start:i===3?.83:i*.25,end:i===3?1.48:(i+1)*.25}));
  if(variant==='changed number')words[3].word='2028';
  if(variant==='missing context')words.shift();
  if(variant==='wrong prefix')words[1].word='dopo';
  if(variant==='extra')words.push({word:'oggi',start:1.62,end:1.8});
  if(variant==='late start')words[0].start=.05;
  const text=variant==='mismatched transcript'?'Euro entro il 2028.':words.map(w=>w.word).join(' ')+'.';
  const saved=JSON.stringify({binding,plan,body:JSON.stringify({text,words})});
  await writeFile(file+'.asr-targeted-v3-response.json',saved);
  await writeFile(file+'.asr-attempt.json',fullMarker);
  const run=()=>alignAlex2Pcm(file,['di euro entro il 2029.'],pcm,AbortSignal.timeout(3000),prefix,onset,true,true);
  if(variant==='valid'){
   const result=await run();
   assert.deepEqual(result.words,[...prefix,{...onset,end:1.6}]);assert.deepEqual(result.pcm,pcm);
  }else await assert.rejects(run(),/esito incerto/u,variant);
  assert.equal(await readFile(file+'.asr-targeted-v3-response.json','utf8'),saved);
  assert.equal(await readFile(file+'.asr-attempt.json','utf8'),fullMarker);
 }
 assert.equal(calls,0);
});

test('the clip can discard a trailing click only beyond a long measured pause and an exact match',async t=>{
 const root=await setup(t);
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('No ASR resubmission');});
 for(const variant of ['click','short gap','long burst','changed target']){
  const file=root+variant;
  const prefix=['contro','le','navi','in'].map((text,i)=>({text,start:.08+.2*i,end:.2+.2*i}));
  const onset={text:'transito.',start:.9},pcm=Buffer.alloc(48000*2);
  const end=variant==='short gap'?1.65:1.4;
  for(let i=.9*24000;i<end*24000;i++)pcm.writeInt16LE(3800,2*i);
  pcm.fill(17,pcm.length-(variant==='long burst'?3600:1200));
  const plan={version:3,offsetSamples:0,context:prefix.map(p=>p.text),token:onset.text,nativeStart:onset.start,prefixEnd:prefix.at(-1)!.end};
  const binding=createHash('sha256').update(JSON.stringify(plan)).update(pcm).digest('hex');
  const words=['le','navi','in',variant==='changed target'?'transizione':'transito'].map((word,i)=>({word,start:i===3?.83:i*.25,end:i===3?end-.06:(i+1)*.25}));
  const text=words.map(w=>w.word).join(' ')+'.';
  const receipt=JSON.stringify({binding,plan,body:JSON.stringify({text,words})});
  await writeFile(file+'.asr-targeted-v3-response.json',receipt);
  await writeFile(file+'.asr-attempt.json',fullMarker);
  const run=()=>alignAlex2Pcm(file,['contro le navi in transito.'],pcm,AbortSignal.timeout(3000),prefix,onset,true,true);
  if(variant==='click'){
   const result=await run();assert.deepEqual(result.words,[...prefix,{...onset,end}]);
   assert.deepEqual(result.pcm,pcm.subarray(0,pcm.length-1440));
  }else await assert.rejects(run(),/esito incerto/u,variant);
  assert.equal(await readFile(file+'.asr-targeted-v3-response.json','utf8'),receipt);
  assert.equal(await readFile(file+'.asr-attempt.json','utf8'),fullMarker);
 }
 assert.equal(calls,0);
});

test('a late ASR boundary must be continuously voiced and confirmed by the exact clip, native word and quiet tail',async t=>{
 const root=await setup(t);let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('No remote alignment permitted');});
 for(const variant of ['valid','with click','bad receipt','unknown leading word','wrong context','different accent',
  'changed transcript','changed target','numeric target','extra speech','missing context','invalid clock',
  'late by more than 80ms','gap in timing','previous not covered','missing onset','silent onset',
  'internal pause','low energy','no quiet','long burst','too short after click','end too far']){
  const file=root+'-'+variant,rate=24000,pcm=Buffer.alloc(3*rate*2);
  const prefix=[
   {text:'La',start:.389,end:.429},{text:'causa',start:.469,end:.709},
   {text:'dell’incendio',start:.749,end:1.509},{text:'resta',start:1.629,end:1.776},{text:'da',start:1.802,end:1.829},
  ];
  const onset={text:variant==='numeric target'?'2029.':'accertare.',start:1.909};
  const end=variant==='no quiet'?3:variant==='end too far'?2.59:variant==='too short after click'?2.575:2.46;
  pcm.fill(18,Math.round((variant==='missing onset'?1.99:onset.start)*rate)*2,Math.round(end*rate)*2);
  if(variant==='silent onset')pcm.fill(0,Math.round(1.93*rate)*2,Math.round(1.95*rate)*2);
  if(variant==='internal pause')pcm.fill(0,Math.round(2.12*rate)*2,Math.round(2.22*rate)*2);
  if(variant==='low energy'){
   pcm.fill(0);
   for(let sample=Math.round(onset.start*rate);sample<end*rate;sample+=120)pcm.writeInt16LE(140,sample*2);
  }
  if(['with click','too short after click','long burst'].includes(variant))pcm.fill(16,pcm.length-(variant==='long burst'?5760:240));
  const plan={version:3,offsetSamples:Math.round(.389*rate),context:prefix.slice(-4).map(p=>p.text),token:onset.text,nativeStart:onset.start,prefixEnd:prefix.at(-1)!.end};
  const binding=createHash('sha256').update(JSON.stringify(plan)).update(pcm).digest('hex');
  const times=[0,.18,.32,.5,.96,1.38,variant==='late by more than 80ms'?1.601:1.600000023841858,variant==='too short after click'?2.095:1.98];
  const words=['La','causa','dell','incendio','resta','da',onset.text.slice(0,-1)].map((word,i)=>({word,start:times[i],end:times[i+1]}));
  if(variant==='unknown leading word')words[0].word='Una';
  if(variant==='wrong context')words[3].word='incidente';
  if(variant==='different accent')words[4].word='restà';
  if(variant==='changed target')words[6].word='verificare';
  if(variant==='extra speech')words.push({word:'oggi',start:1.99,end:2.02});
  if(variant==='missing context')words.splice(1,1);
  if(variant==='invalid clock')words[3].end=2;
  if(variant==='gap in timing')words[5].end=1.59;
  if(variant==='previous not covered')words[5].start=1.46;
  const transcript=variant==='changed transcript'?'La causa dell’incendio resta da verificare.':words.map(w=>w.word).join(' ').replace('dell incendio',"dell'incendio")+'.';
  const receipt=JSON.stringify({binding:variant==='bad receipt'?'other-take':binding,plan,body:JSON.stringify({text:transcript,words})});
  await writeFile(file+'.asr-targeted-v3-response.json',receipt);
  if(variant!=='valid')await writeFile(file+'.asr-attempt.json',fullMarker);
  const text=[...prefix.map(p=>p.text),onset.text].join(' ');
  const run=()=>alignAlex2Pcm(file,[text],pcm,AbortSignal.timeout(3000),prefix,onset,true,true);
  if(variant==='valid'||variant==='with click'){
   const result=await run();
   assert.deepEqual(result.words,[...prefix,{...onset,end}]);
   assert.deepEqual(result.pcm,variant==='valid'?pcm:pcm.subarray(0,pcm.length-1440));
   assert.deepEqual(await run(),result);
  }else await assert.rejects(run(),variant==='bad receipt'?/non corrispondente/u:/esito incerto/u,variant);
  assert.equal(await readFile(file+'.asr-targeted-v3-response.json','utf8'),receipt);
  if(variant==='valid')await assert.rejects(readFile(file+'.asr-attempt.json'),{code:'ENOENT'});
  else assert.equal(await readFile(file+'.asr-attempt.json','utf8'),fullMarker);
 }
 assert.equal(calls,0);
});

test('a bound completed negative v2 permits one distinct v3 on four native words, retaining all old receipts and clocks',async t=>{
 const file=await setup(t),f=fixture(),old=await seedV2(file,f,negative);await writeFile(file+'.asr-attempt.json',fullMarker);let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/audio/transcriptions');const form=init!.body as FormData;
  assert.equal(form.get('prompt'),'Trascrivi fedelmente il parlato italiano.');const audio=Buffer.from(await (form.get('file') as File).arrayBuffer());
  assert.deepEqual(audio.subarray(44),f.pcm);assert.ok(audio.length<=15*48000+44);return Response.json(f.body);
 });
 const result=await measure(file,f);assert.deepEqual(result.words,[...f.prefix,{...f.onset,end:2.4}]);assert.deepEqual(result.pcm,f.pcm);
 assert.deepEqual(await measure(file,f),result);assert.equal(calls,1);
 const receipt=JSON.parse(await readFile(file+'.asr-targeted-v3-response.json','utf8'));assert.equal(receipt.plan.version,3);assert.deepEqual(receipt.plan.context,f.prefix.map(word=>word.text));
 assert.equal(receipt.plan.nativeStart,f.onset.start);assert.equal(receipt.plan.prefixEnd,f.prefix.at(-1)!.end);
 assert.equal(receipt.binding,JSON.parse(await readFile(file+'.asr-targeted-v3-attempt.json','utf8')).binding);
 assert.equal(await readFile(file+'.asr-targeted-response.json','utf8'),old);assert.equal(await readFile(file+'.asr-attempt.json','utf8'),fullMarker);
});

test('fresh eligible native takes start directly with v3, without first paying for v2',async t=>{
 const file=await setup(t),f=fixture();let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(f.body);});
 await measure(file,f);assert.equal(calls,1);const names=await readdir(path.dirname(file));
 assert.ok(names.some(name=>name.endsWith('.asr-targeted-v3-response.json')));assert.ok(!names.some(name=>name.endsWith('.asr-targeted-response.json')));
 assert.ok(!names.some(name=>name.endsWith('.asr-attempt.json')));
});

test('completed positive v2 wins, while an uncertain or corrupted v2 never admits v3',async t=>{
 const file=await setup(t),f=fixture();t.mock.method(globalThis,'fetch',async()=>assert.fail('No new request permitted'));
 const positive={text:'cerca risorse.',words:[{word:'cerca',start:.08,end:.48},{word:'risorse',start:.68,end:1.38}]};
 await seedV2(file,f,positive);assert.equal((await measure(file,f)).words.at(-1)!.text,'risorse.');
 const uncertain=file+'-unknown';await writeFile(uncertain+'.asr-targeted-attempt.json','Original uncertain v2');
 await assert.rejects(measure(uncertain,f),/esito incerto/u);
 const corrupt=file+'-corrupt';await seedV2(corrupt,f,negative);const receipt=JSON.parse(await readFile(corrupt+'.asr-targeted-response.json','utf8'));receipt.binding='altered';await writeFile(corrupt+'.asr-targeted-response.json',JSON.stringify(receipt));
 await assert.rejects(measure(corrupt,f),/non corrispondente/u);
 assert.ok(!(await readdir(path.dirname(file))).some(name=>name.includes('-v3-')));
});

test('an uncertain or negative v3 stops after its one send, with no full-ASR or replacement-TTS fallback',async t=>{
 const file=await setup(t),f=fixture();let calls=0,uncertain=true;t.mock.method(globalThis,'fetch',async()=>{calls++;if(uncertain)throw new TypeError('Synthetic lost response');return Response.json(negative);});
 for(const suffix of ['-uncertain','-negative']){
  const target=file+suffix,old=await seedV2(target,f,negative);await writeFile(target+'.asr-attempt.json',fullMarker);
  for(let i=0;i<2;i++)await assert.rejects(measure(target,f),error=>error instanceof Error&&!(error instanceof Alex2TerminalRecoveryError));
  assert.equal(await readFile(target+'.asr-targeted-response.json','utf8'),old);assert.equal(await readFile(target+'.asr-attempt.json','utf8'),fullMarker);uncertain=false;
 }
 assert.equal(calls,2);
});

test('a completed empty v2 response is reused locally as a negative instead of resubmitting v2',async t=>{
 const file=await setup(t),f=fixture(),old=await seedV2(file,f,'');let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(f.body);});await measure(file,f);
 assert.equal(calls,1);assert.equal(await readFile(file+'.asr-targeted-response.json','utf8'),old);
});

test('an existing empty receipt file is corrupted data, never permission to submit v2 or v3 again',async t=>{
 const file=await setup(t),f=fixture();let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;assert.fail('Corrupted receipt cannot authorize another request');});
 for(const version of ['v2','v3']){
  const target=file+'-'+version,suffix=version==='v2'?'.asr-targeted':'.asr-targeted-v3';
  await writeFile(target+suffix+'-response.json','');await assert.rejects(measure(target,f),SyntaxError);
  assert.equal(await readFile(target+suffix+'-response.json','utf8'),'');
 }
 assert.equal(calls,0);assert.ok(!(await readdir(path.dirname(file))).some(name=>name.endsWith('-attempt.json')));
});

test('four-word context over fifteen seconds retains the ordinary fresh v2 path without creating a v3 marker',async t=>{
 const file=await setup(t),f=fixture(true);let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const form=init!.body as FormData,audio=Buffer.from(await (form.get('file') as File).arrayBuffer());assert.deepEqual(audio.subarray(44),f.pcm.subarray(432480*2));
  return Response.json({text:'cerca risorse.',words:[{word:'cerca',start:.08,end:.48},{word:'risorse',start:.68,end:1.38}]});
 });
 await measure(file,f);assert.equal(calls,1);assert.ok(!(await readdir(path.dirname(file))).some(name=>name.includes('-v3-')));
});

test('v3 preserves original quota and abort stops without starting further measurements',async t=>{
 const file=await setup(t),f=fixture();let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{code:'insufficient_quota'}},{status:429});});
 await assert.rejects(measure(file,f),error=>error instanceof ProviderHttpError&&classifyProviderFailure(error).kind==='credits_exhausted');assert.equal(calls,1);
 const aborted=file+'-abort',reason=new DOMException('Synthetic shutdown','AbortError');await seedV2(aborted,f,negative);
 await assert.rejects(measure(aborted,f,AbortSignal.abort(reason)),error=>error===reason);assert.equal(calls,1);
 assert.equal(await readFile(aborted+'.asr-targeted-v3-attempt.json','utf8').catch(()=>undefined),undefined);
});
