import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {editorialConsumptionGuard,editorialConsumptionLimits,editorialJobConsumptionLimits,editorialConsumption,editorialCostEstimate,EditorialBudgetError} from '../../src/lib/tg/consumption';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import {ProviderHttpError,classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import {canResumeEditorial,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {scriptDigest,auditTargets,validateAudit} from '../../src/lib/tg/editorial';
import {produceTg} from '../../src/lib/tg/pipeline';
import {scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import type {ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import type {TgJob} from '../../src/lib/tg/types';
const captured=JSON.parse(readFileSync(new URL('./fixtures/budget-partial-b-20261029.json',import.meta.url),'utf8')) as {job:TgJob};
const event=(id:string,extra:Partial<ProviderObservation>={}):ProviderObservation=>({callId:id,operation:'tg_script',model:'gpt-5.4',startedAt:'2026-10-29T07:00:00Z',finishedAt:'2026-10-29T07:00:01Z',durationMs:1000,ok:true,attempt:1,inputTokens:100,outputTokens:10,...extra});
test('800k is attention only; configured safety ceiling remains finite and provider quota stays distinct',()=>{
 let warnings=0;const records=[{kind:'provider',...event('old',{inputTokens:800001})}];
 const guard=editorialConsumptionGuard(records,editorialConsumptionLimits({}),{onAttention:()=>warnings++});
 assert.doesNotThrow(()=>guard.before({operation:'tg_script',callId:'new'}));assert.equal(warnings,1);
 assert.equal(editorialConsumption(records).inputAttentionReached,true);
 assert.equal(editorialConsumptionLimits({TG_EDITORIAL_INPUT_HARD_LIMIT:'1200000'}).inputTokens,1200000);
 for(const v of ['bad','Infinity','0','799999'])assert.throws(()=>editorialConsumptionLimits({TG_EDITORIAL_INPUT_HARD_LIMIT:v}));
 const hard=editorialConsumptionGuard(records,{requests:80,inputTokens:800001,outputTokens:150000});
 assert.throws(()=>hard.before({operation:'tg_script'}),e=>{assert.ok(e instanceof EditorialBudgetError);assert.equal(classifyProviderFailure(e).code,'editorial_budget_limit');assert.equal(technicalRetryDecision(e,1).retry,false);return true;});
 assert.equal(classifyProviderFailure(new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota'}})).kind,'credits_exhausted');
});
test('automatic Daily counts requests above the old ceiling and still enforces an authorized spend limit',()=>{
 const records=Array.from({length:82},(_,i)=>({kind:'provider',...event(String(i))}));
 const guard=editorialConsumptionGuard(records,undefined,{enforceRequestLimits:false,additionalUsd:.01});
 assert.doesNotThrow(()=>guard.before({operation:'tg_script',model:'gpt-5.4',requestBytes:{input:10,instructions:10,schema:10},maxOutputTokens:100}));
 assert.equal(guard.snapshot().requests,83);
 assert.throws(()=>guard.before({operation:'tg_script',model:'gpt-5.4',requestBytes:{input:10,instructions:10,schema:10},maxOutputTokens:100_000}),/monetario/);
});
test('Terra and the Sol fallback reconcile live and cached tokens at their respective Standard prices',()=>{
 assert.ok(Math.abs(editorialCostEstimate('gpt-6.1-terra',70614,0,1307,0,70611)-.09480175)<1e-10);
 assert.ok(Math.abs(editorialCostEstimate('gpt-6.2-sol',1000,100,200,1,300)-.01396)<1e-10);
 for(const model of ['gpt-6.1-terra','gpt-6.2-sol']){
  const guard=editorialConsumptionGuard([],undefined,{additionalUsd:.5});
  assert.doesNotThrow(()=>guard.before({operation:'tg_research_corroboration',model,requestBytes:{input:1000,instructions:100,schema:100},maxOutputTokens:1000}));
  assert.doesNotThrow(()=>guard.record(event(model,{model,operation:'tg_research_corroboration',cacheWriteTokens:20})));
  assert.ok(guard.snapshot().additionalEstimatedUsd>0);
 }
});
test('Astra 6.3 Standard accounts for cache writes, snapshots and long context while respecting the USD limit',()=>{
 for(const model of ['gpt-6.3-astra','gpt-6.3-astra-2026-12-01']){
  assert.equal(editorialCostEstimate(model,19891,0,4079,0,19888),(3*8+19888*10+4079*40)/1e6);
  assert.ok(Math.abs(editorialCostEstimate(model,300000,50000,10000,0,200000)-5.44)<1e-10);
  const guard=editorialConsumptionGuard([],undefined,{additionalUsd:.5});
  const meta={operation:'tg_script',model,callId:'astra',requestBytes:{input:1000,instructions:100,schema:100},maxOutputTokens:20000};
  assert.throws(()=>guard.before(meta),/monetario/u);
  assert.equal(guard.snapshot().requests,0);
  guard.before({...meta,maxOutputTokens:5000});
  guard.record(event('astra',{model,inputTokens:19891,cachedInputTokens:0,cacheWriteTokens:19888,outputTokens:4079}));
  assert.ok(Math.abs(guard.snapshot().additionalEstimatedUsd-.362064)<1e-10);
 }
 assert.throws(()=>editorialCostEstimate('gpt-6.3-astra-other',1,0,1),/Stima monetaria/u);
});
test('checked site release can complete at the cumulative request ceiling and keeps counting usage',()=>{
 const records=Array.from({length:80},(_,i)=>({kind:'provider',...event(String(i))}));
 const guard=editorialConsumptionGuard(records);
 const meta={operation:'tg_freshness_audit',callId:'release',model:'gpt-5.4',requestBytes:{input:300,instructions:100,schema:100},maxOutputTokens:100};
 assert.throws(()=>guard.before(meta),EditorialBudgetError);
 assert.throws(()=>guard.before({...meta,operation:'tg_script'},true),EditorialBudgetError);
 assert.doesNotThrow(()=>guard.before(meta,true));
 guard.record(event('release',{operation:meta.operation}));
 assert.equal(guard.snapshot().requests,81);
 assert.equal(guard.snapshot().releaseRequestsBeyondCeiling,1);
 assert.equal(guard.snapshot().knownInputTokens,8100);
 const capped=editorialConsumptionGuard([],editorialConsumptionLimits({}),{additionalUsd:0.000001});
 assert.throws(()=>capped.before(meta,true),(e:unknown)=>e instanceof EditorialBudgetError&&e.code==='editorial_cost_limit');
 for(const operation of ['tg_editorial_patch','tg_script_review_b']){
  const correction={...meta,operation,callId:operation};
  assert.throws(()=>guard.before(correction),EditorialBudgetError);
  assert.doesNotThrow(()=>guard.before(correction,true));
  guard.record(event(operation,{operation}));
  assert.throws(()=>capped.before(correction,true),(e:unknown)=>e instanceof EditorialBudgetError&&e.code==='editorial_cost_limit');
 }
 assert.equal(guard.snapshot().requests,83);
 assert.equal(guard.snapshot().releaseRequestsBeyondCeiling,3);
});
test('completed calls release pending reserves; unknown usage is retained separately, including after resume',()=>{
 const guard=editorialConsumptionGuard([]);const meta={operation:'tg_script',callId:'one',requestBytes:{instructions:100,input:200,schema:50},maxOutputTokens:100};
 guard.before(meta);assert.equal(guard.snapshot().knownInputTokens,0);assert.equal(guard.snapshot().pendingInputReservation,2398);
 guard.record(event('one',{inputTokens:150,outputTokens:20}));assert.equal(guard.snapshot().pendingInputReservation,0);assert.equal(guard.snapshot().knownInputTokens,150);assert.equal(guard.snapshot().unknownInputReservation,0);
 guard.before({...meta,callId:'unknown'});const unknown=event('unknown',{...meta,callId:'unknown',inputTokens:undefined,outputTokens:undefined,ok:false});guard.record(unknown);
 assert.equal(guard.snapshot().knownInputTokens,150);assert.equal(guard.snapshot().pendingInputReservation,0);assert.equal(guard.snapshot().unknownInputReservation,2398);
 const resumed=editorialConsumptionGuard([{kind:'provider',...event('one',{inputTokens:150,outputTokens:20})},{kind:'provider',...unknown}]);
 assert.equal(resumed.snapshot().unknownInputReservation,2398);assert.equal(resumed.snapshot().knownInputTokens,150);
});
test('ordinary Daily admits the 20 November follow-up and still records the timed-out call',()=>{
 const records=[
  {kind:'provider',...event('known',{inputTokens:1308347,outputTokens:82873})},
  {kind:'provider',...event('timed-out-a',{operation:'tg_freshness_audit',ok:false,inputTokens:undefined,outputTokens:undefined,
   requestBytes:{instructions:19447,input:185176,schema:57705},maxOutputTokens:14000})},
 ];
 const followUp={operation:'tg_web_evidence',callId:'follow-up',requestBytes:{instructions:9049,input:4922,schema:1108},toolInputTokenReserve:128000,maxOutputTokens:10000};
 const limits={requests:80,inputTokens:1600000,outputTokens:150000};
 const strict=editorialConsumptionGuard(records,limits);
 assert.throws(()=>strict.before(followUp),/uso sconosciuto riservato 264376\/14000; nuova riserva 145127\/10000/);
 const ordinary=editorialConsumptionGuard(records,limits,{enforceTokenLimits:false});
 assert.equal(ordinary.before(followUp),undefined);
 assert.equal(ordinary.snapshot().tokenLimitsEnforced,false);
 assert.equal(ordinary.snapshot().pendingInputReservation,145127);
 ordinary.record(event('follow-up',{operation:'tg_web_evidence',inputTokens:300000,outputTokens:80000}));
 assert.equal(ordinary.snapshot().knownInputTokens,1608347);
 assert.equal(ordinary.snapshot().knownOutputTokens,162873);
 assert.equal(ordinary.snapshot().unknownInputReservation,264376);
 assert.equal(ordinary.before({...followUp,callId:'later'}),undefined);
 const requestCap=editorialConsumptionGuard(records,{...limits,requests:2},{enforceTokenLimits:false});
 assert.throws(()=>requestCap.before(followUp),/2\/2 richieste/);
});
test('USD cap applies only to authorized additional work, reconciles cache and waits for competing reservations',async()=>{
 const guard=editorialConsumptionGuard([{kind:'provider',...event('old',{inputTokens:900000,outputTokens:30000})}],undefined,{additionalUsd:.02});
 const meta={operation:'tg_script',model:'gpt-5.4',requestBytes:{instructions:10,input:10,schema:10},maxOutputTokens:500};
 guard.before({...meta,callId:'a'});const waiting=guard.before({...meta,callId:'b'});assert.ok(waiting instanceof Promise);
 guard.record(event('a',{inputTokens:100,cachedInputTokens:50,outputTokens:10}));await waiting;
 assert.equal(guard.snapshot().additionalEstimatedUsd,editorialCostEstimate('gpt-5.4',100,50,10));
 guard.record(event('b',{inputTokens:100,outputTokens:10}));assert.equal(guard.snapshot().pendingEstimatedUsd,0);
 assert.throws(()=>guard.before({...meta,callId:'big',maxOutputTokens:2000}),e=>e instanceof EditorialBudgetError&&e.code==='editorial_cost_limit');
 const web=editorialConsumptionGuard([],undefined,{additionalUsd:.05,enforceTokenLimits:false});
 assert.throws(()=>web.before({...meta,operation:'tg_web_evidence',model:'gpt-5.4',maxWebSearchCalls:6,maxOutputTokens:0}),/monetario/);
 assert.throws(()=>web.before({...meta,model:'unknown-model'}),/Stima monetaria/);
});
test('budget resume does not authorize quota, schema errors, monetary cap failures or exhausted counters',()=>{
 const j=structuredClone(captured.job);assert.equal(canResumeEditorial(j),false);assert.equal(canResumeEditorial(j,{budgetChangeConfirmed:true}),true);assert.equal(canResumeEditorial({...j,editorialRepairs:30},{budgetChangeConfirmed:true}),true);
 for(const change of [{attempts:3},{technicalFailure:{...j.technicalFailure!,kind:'credits_exhausted' as const}},
  {technicalFailure:{...j.technicalFailure!,code:'editorial_cost_limit'}},{technicalFailure:{...j.technicalFailure!,code:'invalid_json_schema'}},{assets:[{} as TgJob['assets'][number]]}])
  assert.equal(canResumeEditorial({...j,...change},{budgetChangeConfirmed:true}),false);
});
test('one monetary authorization survives worker retries, also without the original environment flag',()=>{
 const old={kind:'provider',...event('old',{inputTokens:900000,outputTokens:30000})};
 const authorization={kind:'budget-authorization',maximumAdditionalUsd:.02,baseline:{requests:1}};
 const paid={kind:'provider',...event('paid',{inputTokens:1000,cachedInputTokens:500,outputTokens:500})};
 const records=[old,authorization,paid],expected=editorialCostEstimate('gpt-5.4',1000,500,500);
 for(const options of [{additionalUsd:.02},{}]){
  const guard=editorialConsumptionGuard(records,undefined,options);
  assert.equal(guard.snapshot().additionalEstimatedUsd,expected);assert.equal(guard.snapshot().additionalUsdLimit,.02);
  assert.equal(guard.snapshot().requests,2);assert.equal(guard.snapshot().knownInputTokens,901000);
  assert.throws(()=>guard.before({callId:'retry',operation:'tg_script',model:'gpt-5.4',requestBytes:{input:20,instructions:20,schema:20},maxOutputTokens:1000}),/monetario/);
 }
 assert.throws(()=>editorialConsumptionGuard(records,undefined,{additionalUsd:.04}),/Autorizzazione monetaria incoerente/);
});
test('monetary resume preserves unknown usage reservations and rejects corrupt or renewed baselines',()=>{
 const authorization={kind:'budget-authorization',maximumAdditionalUsd:1,baseline:{requests:0}};
 const unknown={kind:'provider',...event('unknown',{inputTokens:undefined,outputTokens:undefined,ok:false,
  requestBytes:{instructions:10,input:20,schema:30},maxOutputTokens:500})};
 const guard=editorialConsumptionGuard([authorization,unknown]);
 assert.equal(guard.snapshot().additionalEstimatedUsd,editorialCostEstimate('gpt-5.4',2108,0,500));
 assert.equal(guard.snapshot().unknownInputReservation,2108);assert.equal(guard.snapshot().knownInputTokens,0);
 assert.throws(()=>editorialConsumptionGuard([{...authorization,baseline:{requests:1}},unknown]),/incoerente/);
 assert.throws(()=>editorialConsumptionGuard([{...authorization,maximumAdditionalUsd:undefined}],undefined,{additionalUsd:1}),/incoerente/);
 assert.throws(()=>editorialConsumptionGuard([authorization,unknown,{...authorization,baseline:{requests:1}}]),/incoerente/);
 assert.throws(()=>editorialConsumptionGuard([authorization,{...unknown,requestBytes:undefined}]),/senza metadati/);
});
test('real partial negative B triggers only a local correction before complete final A/B, with no writer or selection',async()=>{
 const j=structuredClone(captured.job),original=structuredClone(j),now=new Date('2026-10-29T07:02:00Z');let patched=0,pairs=0;
 assert.equal(j.scriptReview!.scriptSha256,scriptDigest(j.script!));
 const forbidden=async():Promise<never>=>assert.fail('No selection, whole writer or media allowed');
 await produceTg(j,'[]',{editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>now,research:forbidden,write:forbidden,voice:forbidden,render:forbidden,audit:forbidden,reviewScript:forbidden,
  checkpoint:async(state,data)=>{Object.assign(j,data,{state});},editorialReady:async()=>{},
  patch:async(r,s,issues)=>{patched++;assert.ok(issues.some(i=>i.includes('sentence_15')));return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_15',before:s.sentences[15].text,after:s.sentences[15].text.split('. ')[0]+'.'}]},j.product,r,['sentence_15']);},
  verifyPair:async(r,s)=>{pairs++;assert.equal(patched,1);const urls=r.sources.map(({url,title})=>({url,title}));const checks=Object.fromEntries(auditTargets(s).map(t=>[t.key,{status:'supported',evidence:'Synthetic offline contract verification only.',sourceUrls:[urls[0].url]}]));const audit=validateAudit({issues:[],checks},s,urls,now);audit.freshness=freshnessFixture(r,s,now);return{audit,scriptReview:scriptReviewFixture(j.product,j.date,r,s,now)};},
 });
 assert.equal(j.state,'editorial_ready');assert.equal(patched,1);assert.equal(pairs,1);assert.equal(j.editorialRepairs,original.editorialRepairs!+1);assert.equal(j.attempts,original.attempts);
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
 assert.deepEqual(j.script!.sentences.filter((_,i)=>i!==15),original.script!.sentences.filter((_,i)=>i!==15));assert.deepEqual(j.script!.headlines,original.script!.headlines);assert.deepEqual(j.research!.stories,original.research!.stories);
});

test('budget recovery preserves the real failed job counters and history under unchanged CAS and leases',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const mongoose=(await import('mongoose')).default,{randomBytes}=await import('node:crypto');
 const {resumeEditorialJob,claimJob,serializeJob}=await import('../../src/lib/tg/store'),{TgRunModel}=await import('../../src/models/tg/TgRun');
 const id=randomBytes(12).toString('hex'),now=new Date(),j={...structuredClone(captured.job),id};
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();await TgRunModel.create({...j,_id:id});
  const original=serializeJob(await TgRunModel.findById(id).lean().orFail());
  for(const field of ['leaseUntil','publicationLeaseUntil']){
   await TgRunModel.updateOne({_id:id},{$set:{[field]:new Date(now.getTime()+60000)}});
   await assert.rejects(resumeEditorialJob(id,now,{budgetChangeConfirmed:true}),/impegnata/);
   await TgRunModel.updateOne({_id:id},{$unset:{[field]:1}});
  }
  const results=await Promise.allSettled([resumeEditorialJob(id,now,{budgetChangeConfirmed:true}),resumeEditorialJob(id,now,{budgetChangeConfirmed:true})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const resumed=serializeJob(await TgRunModel.findById(id).lean().orFail());
  for(const k of ['attempts','editorialRepairs','editorialRecovery','research','script','scriptReview','technicalFailure'] as const)assert.deepEqual(resumed[k],original[k]);
  const claimed=await claimJob(now,id);assert.ok(claimed);assert.equal(claimed.run.attempts,3);assert.equal(claimed.run.editorialRepairs,1);assert.equal(await claimJob(now,id),undefined);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});

test('assisted continuation only increases the cumulative request limit for its recorded job',()=>{
 const records=[{kind:'request-limit-authorization',jobId:'edition-27',maximumRequests:90}];
 assert.equal(editorialJobConsumptionLimits(records,'edition-27').requests,90);
 assert.equal(editorialJobConsumptionLimits(records,'edition-28').requests,80);
 assert.throws(()=>editorialJobConsumptionLimits([{...records[0],maximumRequests:Infinity}],'edition-27'),EditorialBudgetError);
});
