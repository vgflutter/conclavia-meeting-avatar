import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {maQuindiProduct,selectMaQuindi,type MaQuindiDraft,type MaQuindiInput,type MaQuindiSkip} from '../../src/lib/tg/ma-quindi-editorial';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';

const date='2026-12-09',now=new Date(date+'T10:00:00Z'),daily={date,publicationKey:'a'.repeat(64)};
const input:MaQuindiInput={date,now,archives:[],previous:[]};
const rejected:MaQuindiSkip={state:'absent',code:'already-explained',reason:'Il tema iniziale è già stato spiegato nelle puntate recenti.'};
const unavailable:MaQuindiSkip={state:'absent',code:'no-angle',reason:'Anche le alternative non aggiungono una spiegazione documentata.'};
const forbidden=async()=>assert.fail('An expensive stage was reached unexpectedly');

function reasonCode(result:Awaited<ReturnType<typeof runMaQuindi>>){
 assert.ok('reasonCode' in result);
 return result.reasonCode;
}

function runtimeFor(root:string,extra:Partial<MaQuindiRuntime>={}):MaQuindiRuntime{
 return {root,origin:'https://daily.conclavia.me',clock:()=>now,input:async()=>input,select:async()=>rejected,
  review:forbidden,reviewCopy:forbidden,freshen:forbidden,synthesize:forbidden,render:forbidden,inspect:forbidden,files:forbidden,
  deliver:async transfer=>transfer.status,...extra};
}

async function temporary(t:{after:(cleanup:()=>Promise<void>)=>unknown}){
 const root=await mkdtemp(path.join(tmpdir(),'ma-quindi-alternative-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 return root;
}

test('an exhausted topic gets one durable alternative before recording absence',async t=>{
 const root=await temporary(t),directory=path.join(root,date);
 let first=0,alternatives=0;
 const runtime=runtimeFor(root,{
  async select(){first++;return rejected;},
  async selectAlternative(actual,prior){
   alternatives++;
   assert.deepEqual(actual,input);
   assert.deepEqual(prior,rejected);
   assert.deepEqual(JSON.parse(await readFile(path.join(directory,'selection.json'),'utf8')),rejected);
   assert.ok(JSON.parse(await readFile(path.join(directory,'selection-alternative-request.json'),'utf8')));
   return unavailable;
  },
 });
 assert.equal(reasonCode(await runMaQuindi(daily,runtime)),'no-angle');
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');
 assert.equal(first,1);
 assert.equal(alternatives,1);
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'selection.json'),'utf8')),rejected);
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'selection-alternative.json'),'utf8')),unavailable);
});

test('an interrupted alternative gets one recorded transport retry and never a third request',async t=>{
 const root=await temporary(t),directory=path.join(root,date);
 let alternatives=0;
 const runtime=runtimeFor(root,{
  async selectAlternative(){
   alternatives++;
   assert.ok(JSON.parse(await readFile(path.join(directory,'selection-alternative-request.json'),'utf8')));
   throw TypeError('fetch failed');
  },
 });
 await assert.rejects(runMaQuindi(daily,runtime),/fetch failed/u);
 const original=await readFile(path.join(directory,'selection-alternative-request.json'),'utf8');
 await assert.rejects(runMaQuindi(daily,runtime),/fetch failed/u);
 const retry=JSON.parse(await readFile(path.join(directory,'selection-alternative-retry.json'),'utf8'));
 assert.equal(retry.uncertainCharge,true);
 assert.equal(await readFile(path.join(directory,'selection-alternative-request.json'),'utf8'),original);
 const resumed=await runMaQuindi(daily,runtime);
 assert.equal(resumed.state,'absent');
 assert.equal(reasonCode(resumed),'review');
 await runMaQuindi(daily,runtime);
 assert.equal(alternatives,2);
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'selection.json'),'utf8')),rejected);
});

test('a previously delivered interrupted review resumes once and preserves both earlier receipts',async t=>{
 const root=await temporary(t),directory=path.join(root,date);
 await runMaQuindi(daily,runtimeFor(root));
 const original=JSON.parse(await readFile(path.join(directory,'delivered.json'),'utf8'));
 const interrupted={...original,digest:'b'.repeat(64),status:{...original.status,reasonCode:'review'}};
 const request={at:now.toISOString(),rejected};
 await Promise.all(Object.entries({delivered:interrupted,skip:{state:'absent',code:'review',reason:'Richiesta interrotta.'},
  'selection-alternative-request':request,'recover-alternative':{priorDigest:original.digest},'alternative-completed':{at:now.toISOString()}})
  .map(([name,value])=>writeFile(path.join(directory,name+'.json'),JSON.stringify(value))));
 let alternatives=0;
 const runtime=runtimeFor(root,{select:forbidden,async selectAlternative(){alternatives++;return unavailable;}});
 assert.equal(reasonCode(await runMaQuindi(daily,runtime)),'no-angle');
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'recover-alternative.json'),'utf8')),{priorDigest:original.digest});
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'recover-alternative-retry.json'),'utf8')),
  {priorDigest:interrupted.digest,originalDigest:original.digest});
 assert.deepEqual(JSON.parse(await readFile(path.join(directory,'selection-alternative-request.json'),'utf8')),request);
 await runMaQuindi(daily,runtime);
 assert.equal(alternatives,1);
});

test('provider authentication and exhausted credit stops never start a transport retry',async t=>{
 for(const [status,code] of [[401,'invalid_api_key'],[403,'permission_denied'],[429,'insufficient_quota']] as const){
  const root=await temporary(t);
  let attempts=0;
  const runtime=runtimeFor(root,{async selectAlternative(){
   attempts++;
   throw new ProviderHttpError('OpenAI',status,{error:{code,message:'Synthetic provider stop'}});
  }});
  await assert.rejects(runMaQuindi(daily,runtime),ProviderHttpError);
  assert.equal(reasonCode(await runMaQuindi(daily,runtime)),'review');
  await runMaQuindi(daily,runtime);
  assert.equal(attempts,1);
  await assert.rejects(readFile(path.join(root,date,'selection-alternative-retry.json')),{code:'ENOENT'});
 }
});

test('a recorded retry result survives a later interruption without another selection request',async t=>{
 const root=await temporary(t),fixture=reviewFixture(now);
 assert.ok(fixture.research&&fixture.script&&fixture.audit);
 const research=fixture.research,script=fixture.script,scriptSha256=scriptDigest(script);
 const draft:MaQuindiDraft={state:'selected',question:'Come funziona la proposta alternativa?',topic:'Un servizio diverso',
  reason:'Spiega una procedura distinta dal tema già esaurito.',clipThrough:1,
  source:{date,publicationKey:daily.publicationKey,storyId:research.stories[0].id},research,script};
 await runMaQuindi(daily,runtimeFor(root));
 let alternatives=0,reviews=0;
 const runtime=runtimeFor(root,{
  async selectAlternative(){if(++alternatives===1)throw TypeError('fetch failed');return draft;},
  async review(candidate){
   assert.deepEqual(candidate,draft);
   if(++reviews===1)throw Error('Interrupted after the alternative result was recorded');
   return {scriptSha256,audit:{...fixture.audit!,passed:false,scriptSha256,issues:['Synthetic negative A verdict.'],
    freshness:freshnessFixture(research,script,now)},scriptReview:scriptReviewFixture(maQuindiProduct,date,research,script,now)};
  },
 });
 await assert.rejects(runMaQuindi(daily,runtime),/fetch failed/u);
 await assert.rejects(runMaQuindi(daily,runtime),/Interrupted after/u);
 assert.equal(reasonCode(await runMaQuindi(daily,runtime)),'review');
 await runMaQuindi(daily,runtime);
 assert.equal(alternatives,2);
 assert.equal(reviews,2);
});

test('a selected alternative still needs normal A and B approval before any speech',async t=>{
 const root=await temporary(t),fixture=reviewFixture(now);
 assert.ok(fixture.research&&fixture.script&&fixture.audit);
 const research=fixture.research,script=fixture.script,scriptSha256=scriptDigest(script);
 const draft:MaQuindiDraft={state:'selected',question:'Come funziona la proposta alternativa?',topic:'Un servizio diverso',
  reason:'Spiega una procedura distinta dal tema già esaurito.',clipThrough:1,
  source:{date,publicationKey:daily.publicationKey,storyId:research.stories[0].id},research,script};
 let alternatives=0,reviews=0;
 const runtime=runtimeFor(root,{
  async selectAlternative(){alternatives++;return draft;},
  async review(candidate){
   reviews++;
   assert.deepEqual(candidate,draft);
   return {scriptSha256,audit:{...fixture.audit!,passed:false,scriptSha256,issues:['Manca una verifica della proposta alternativa.'],
    freshness:freshnessFixture(research,script,now)},scriptReview:scriptReviewFixture(maQuindiProduct,date,research,script,now)};
  },
 });
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');
 await runMaQuindi(daily,runtime);
 assert.equal(alternatives,1);
 assert.equal(reviews,1);
});

test('a same-day cached exhausted-topic skip is recoverable without discarding its receipt',async t=>{
 const root=await temporary(t),directory=path.join(root,date);
 const first=await runMaQuindi(daily,runtimeFor(root));
 assert.equal(reasonCode(first),'already-explained');
 const deliveredFile=path.join(directory,'delivered.json'),before=JSON.parse(await readFile(deliveredFile,'utf8'));
 const originalPacket=await readFile(path.join(before.directory,'package.json'),'utf8');
 let alternatives=0;
 const runtime=runtimeFor(root,{select:forbidden,async selectAlternative(){alternatives++;return unavailable;}});
 assert.equal((await runMaQuindi(daily,runtime)).state,'absent');
 const recovery=JSON.parse(await readFile(path.join(directory,'recover-alternative.json'),'utf8'));
 assert.equal(recovery.priorDigest,before.digest);
 assert.equal(await readFile(path.join(before.directory,'package.json'),'utf8'),originalPacket);
 await runMaQuindi(daily,runtime);
 assert.equal(alternatives,1);
});

test('other skip reasons and past-day delivered skips do not start an alternative',async t=>{
 for(const code of ['no-evidence','no-angle','review','timing'] as const){
  const root=await temporary(t),runtime=runtimeFor(root,{
   select:async()=>({...rejected,code}),selectAlternative:forbidden,
  });
  assert.equal(reasonCode(await runMaQuindi(daily,runtime)),code);
  await runMaQuindi(daily,runtime);
 }
 const root=await temporary(t);
 await runMaQuindi(daily,runtimeFor(root));
 const runtime=runtimeFor(root,{clock:()=>new Date('2026-12-10T10:00:00Z'),selectAlternative:forbidden});
 assert.equal(reasonCode(await runMaQuindi(daily,runtime)),'already-explained');
});

test('the alternative request excludes prior answers without closing whole topics',async t=>{
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'];
 const before=keys.map(key=>process.env[key]);
 t.after(()=>keys.forEach((key,index)=>{
  if(before[index]===undefined)delete process.env[key];else process.env[key]=before[index];
 }));
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});
 delete process.env.TG_RESEARCH_TRACE_DIR;
 const fixture=reviewFixture(now);
 assert.ok(fixture.research&&fixture.script);
 const previous=[{date:'2026-12-08',topic:'Tema precedente',question:'Qual era la domanda precedente?',answer:'La risposta già pubblicata.'}];
 const actual:MaQuindiInput={...input,archives:[{date,publicationKey:daily.publicationKey,research:fixture.research,script:fixture.script,highlights:[]}],previous};
 let requests=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  requests++;
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  const request=JSON.parse(String(init?.body));
  assert.equal(request.text.format.name,'tg_ma_quindi_alternative');
  assert.match(request.instructions,/Escludi le risposte già date, non interi temi/u);
  assert.doesNotMatch(request.instructions,/Non riproporre i temi dichiarati esauriti/u);
  const payload=JSON.parse(request.input);
  assert.deepEqual(payload.alternative,{rejected:rejected.reason});
  assert.deepEqual(payload.coverage.previousEpisodes,previous);
  assert.equal(payload.coverage.daily[0].date,date);
  assert.ok(payload.candidates.length>1);
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({
   reason:unavailable.reason,code:unavailable.code,episode:null,
  })}]}]});
 });
 assert.deepEqual(await selectMaQuindi(actual,new AbortController().signal,rejected),unavailable);
 assert.equal(requests,1);
});
