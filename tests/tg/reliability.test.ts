import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ProviderHttpError,classifyProviderFailure,settleProviderCalls} from '../../src/lib/podcast/provider-failure';
import {mapLimited} from '../../src/lib/tg/parallel';
import {verifyEditorialPair} from '../../src/lib/tg/verification-pair';
import {DAILY_WORKER_INTERRUPTED,dailyOpenAiRetry,exhaustedDailyRecovery,technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import {CORROBORATION_INPUT_ANOMALY} from '../../src/lib/tg/corroboration-anomaly';
import {generateLlmJson,ProviderError} from '../../src/lib/podcast/llm-provider';
import {withProviderTelemetry,observeOpenAi,observeProvider,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {openAiJsonPayload,selectionPayloadMetrics} from '../../src/lib/podcast/request-metrics';
import {searchJson,researchEdition} from '../../src/lib/tg/agents';
import {recoverDailyCoverage,type CoverageRecoveryState} from '../../src/lib/tg/coverage-recovery';
import {SELECTION_SNAPSHOT_TTL_MS,selectionConfigurationDigest,selectionProductDigest,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {editorialFixture} from './editorial-fixture';
import type {TgResearch} from '../../src/lib/tg/types';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
const now=new Date('2026-10-27T06:30:00Z'),fixture=editorialFixture(now),product={...fixture.product,editorialProfile:'italia-morning-v2' as const};
const signal=()=>new AbortController().signal;
const snapshot=(round=1):SelectionSnapshot=>({version:1,at:now.toISOString(),expiresAt:new Date(now.getTime()+SELECTION_SNAPSHOT_TTL_MS).toISOString(),productSha256:selectionProductDigest(product),configurationSha256:selectionConfigurationDigest(),round,target:14,allowPartial:true,previous:'[]',feedback:'frozen feedback',ledger:fixture.research!.sources,warnings:[],collection:{collectedAt:now.toISOString(),articles:8,origins:2,within24Hours:8,feeds:[]}});
const pool:TgResearch={...fixture.research!,stories:Array.from({length:6},(_,i)=>({...fixture.research!.stories[0],id:`s${i}`,headline:`Notizia distinta ${i}`,changedSinceYesterday:`Sviluppo ${i}`}))};
const verify=async(p:TgResearch)=>({checks:Object.fromEntries(p.stories.map(s=>[s.id,{coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',reason:'Due fonti indipendenti corroborano il nuovo sviluppo.',sourceUrls:p.sources.map(s=>s.url)}]))});

test('web response usage survives incomplete output, generated JSON parsing and source-shape rejection',async t=>{
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 for(const broken of ['incomplete','json','sources']){
  const guard=editorialConsumptionGuard([]),events:ProviderObservation[]=[];let calls=0;
  const fetcher=async()=>{calls++;return Response.json({status:broken==='incomplete'?'incomplete':'completed',incomplete_details:{reason:'max_output_tokens'},model:'gpt-5.4-mini',usage:{input_tokens:12000,output_tokens:500,input_tokens_details:{cached_tokens:2000}},output:[{type:'web_search_call',action:{sources:broken==='sources'?{}:[]}},{type:'message',content:[{type:'output_text',text:'{invalid JSON'}]}]});};
  await assert.rejects(withProviderTelemetry(async e=>{events.push(e);guard.record(e);},()=>searchJson(broken==='json'?{}:undefined,'Synthetic only',signal(),fetcher),guard.before));
  assert.equal(calls,1);assert.equal(events.length,1);assert.equal(events[0].ok,false);assert.equal(events[0].inputTokens,12000);assert.equal(events[0].cachedInputTokens,2000);assert.equal(events[0].webSearchCalls,1);
  const usage=guard.snapshot();assert.equal(usage.knownInputTokens,12000);assert.equal(usage.knownOutputTokens,500);assert.equal(usage.pendingInputReservation,0);assert.equal(usage.unknownInputReservation,0);assert.equal(usage.unknownOutputReservation,0);
 }
});

test('real transport or unreadable envelope retains unknown-use reserves, without inventing usage or retrying',async t=>{
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 for(const broken of ['transport','envelope']){
  const guard=editorialConsumptionGuard([]),events:ProviderObservation[]=[];let calls=0;
  const fetcher=async()=>{calls++;if(broken==='transport')throw new TypeError('fetch failed');return new Response('{truncated response');};
  await assert.rejects(withProviderTelemetry(async e=>{events.push(e);guard.record(e);},()=>searchJson(undefined,'Synthetic only',signal(),fetcher),guard.before));
  assert.equal(calls,1);assert.equal(events[0].inputTokens,undefined);assert.equal(events[0].outputTokens,undefined);
  const usage=guard.snapshot();assert.equal(usage.knownInputTokens,0);assert.equal(usage.knownOutputTokens,0);assert.equal(usage.pendingInputReservation,0);assert.ok(usage.unknownInputReservation>128000);assert.equal(usage.unknownOutputReservation,10000);
  assert.equal(editorialConsumptionGuard(events.map(e=>({kind:'provider',...e}))).snapshot().unknownInputReservation,usage.unknownInputReservation);
 }
});

test('structured refusal, empty output and HTTP rejection retain provider-reported usage',async t=>{
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 let current='refusal',calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({status:'completed',model:'gpt-5.4',usage:{input_tokens:500,output_tokens:20},output:current==='refusal'?[{type:'message',content:[{type:'refusal'}]}]:[],error:{code:'invalid_request_error'}},{status:current==='http'?400:200});});
 for(current of ['refusal','empty','http']){
  const guard=editorialConsumptionGuard([]),events:ProviderObservation[]=[];
  await assert.rejects(withProviderTelemetry(async e=>{events.push(e);guard.record(e);},()=>generateLlmJson({model:'openai-default',schemaName:'tg_script',schema:{},instructions:'Synthetic',input:'Synthetic',maxOutputTokens:1000}),guard.before));
  assert.equal(events.length,1);assert.equal(events[0].inputTokens,500);assert.equal(events[0].outputTokens,20);assert.equal(guard.snapshot().unknownInputReservation,0);assert.equal(guard.snapshot().pendingInputReservation,0);
 }
 assert.equal(calls,3);
});

test('incomplete structured output preserves actual usage, stays unusable and never retries automatically',async t=>{
 const values={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4'},old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(()=>Object.entries(old).forEach(([k,v])=>v===undefined?delete process.env[k]:process.env[k]=v));
 const events:ProviderObservation[]=[];let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},model:'gpt-5.4-2026-03-05',usage:{input_tokens:30000,output_tokens:12000,input_tokens_details:{cached_tokens:1000},output_tokens_details:{reasoning_tokens:9000}},output:[{content:[{type:'output_text',text:'{"private_partial":true}'}]}]});});
 await assert.rejects(withProviderTelemetry(async e=>{events.push(e);},()=>generateLlmJson({model:'openai-default',instructions:'private instructions',input:'private body',schemaName:'tg_script',schema:{},maxOutputTokens:12000})),e=>e instanceof ProviderError&&e.provider==='openai'&&!technicalRetryDecision(e,1).retry);
 assert.equal(calls,1);assert.equal(events.length,1);const e=events[0];
 assert.equal(e.ok,false);assert.equal(e.providerCode,'max_output_tokens');assert.equal(e.failureKind,'permanent');assert.equal(e.inputTokens,30000);assert.equal(e.outputTokens,12000);assert.equal(e.cachedInputTokens,1000);assert.equal(e.reasoningTokens,9000);assert.equal(e.responseModel,'gpt-5.4-2026-03-05');
 assert.doesNotMatch(JSON.stringify(events),/private|synthetic-only/);
});

test('automatic Daily resends the same corroboration payload after malformed JSON and accepts a valid negative decision',async t=>{
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 const bodies:string[]=[], observations:ProviderObservation[]=[], failureCodes:(string|undefined)[]=[];
 const texts=['{"checks":', 'null', '{"checks":{"candidate":{"decision":"sources"}}}'];
 t.mock.method(globalThis,'fetch',async (_url:unknown,init:RequestInit)=>{
  const next=texts[bodies.length];
  bodies.push(String(init.body));
  return Response.json({status:'completed',model:'gpt-6.1-terra',usage:{input_tokens:70_614,output_tokens:100},
   output:[{content:[{type:'output_text',text:next}]}]});
 });
 let current=now.getTime();
 const retry=dailyOpenAiRetry(undefined,async event=>{failureCodes.push(event.failure.code);},
  {now:()=>current,wait:async ms=>{current+=ms;}},true);
 const result=await withProviderTelemetry(async value=>{observations.push(value);},()=>generateLlmJson({model:'openai-default',
  openai:{model:'gpt-6.1-terra'},instructions:'Synthetic',input:'Frozen dossier',schemaName:'tg_research_corroboration',schema:{type:'object'}}),undefined,undefined,retry);
 assert.deepEqual(result.data,{checks:{candidate:{decision:'sources'}}});
 assert.equal(bodies.length,3);
 assert.equal(new Set(bodies).size,1);
 assert.deepEqual(failureCodes,['invalid_structured_output','invalid_structured_output']);
 assert.deepEqual(observations.map(value=>[value.ok,value.inputTokens]),[[false,70_614],[false,70_614],[true,70_614]]);
});

test('quota, rate limit, timeout, transport, cancellation and permanent failures have distinct retry decisions',()=>{
 for(const payload of [{error:{code:'insufficient_quota',message:'Quota'}},{error:{message:'You have no credits remaining. Add credits to continue using the API.'}}]){
  const e=new ProviderHttpError('OpenAI',429,payload);
  assert.equal(classifyProviderFailure(e).kind,'credits_exhausted');assert.equal(technicalRetryDecision(e,1,now).retry,false);assert.equal(technicalRetryDecision(e,1,now).nextProductionAttemptAt,undefined);
 }
 const rate=new ProviderHttpError('OpenAI',429,{error:{code:'rate_limit_exceeded'}},'300');
 const decision=technicalRetryDecision(rate,2,now);assert.equal(decision.failure.kind,'rate_limit');assert.equal(decision.nextProductionAttemptAt,new Date(now.getTime()+300000).toISOString());assert.equal(technicalRetryDecision(rate,3,now).retry,false);
 const daily=technicalRetryDecision(rate,5000,now,true);assert.equal(daily.retry,true);assert.equal(daily.nextProductionAttemptAt,new Date(now.getTime()+300000).toISOString());
 assert.equal(technicalRetryDecision(new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota'}}),5000,now,true).retry,false);
 assert.equal(classifyProviderFailure(new DOMException('timeout','TimeoutError')).kind,'timeout');
 assert.equal(classifyProviderFailure(new TypeError('fetch failed')).kind,'transport');
 assert.equal(technicalRetryDecision(new DOMException('abort','AbortError'),1).retry,false);
 for(const status of [400,401,403,404,422])assert.equal(technicalRetryDecision(new ProviderHttpError('OpenAI',status,{}),1).retry,false);
 for(const status of [408,500,502,503,504])assert.equal(technicalRetryDecision(new ProviderHttpError('OpenAI',status,{}),1).retry,true);
});

test('concurrent failures preserve quota stops even when another task fails first or last',async()=>{
 const quota=new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota'}}),timeout=new DOMException('timeout','TimeoutError');
 await assert.rejects(settleProviderCalls([Promise.reject(timeout),Promise.reject(quota)]),e=>e===quota);
 let started=0;
 await assert.rejects(mapLimited([0,1,2,3],2,async i=>{started++;if(i===1)await new Promise<void>(r=>setImmediate(r));throw i===0?quota:timeout;}),e=>e===quota);
 assert.equal(started,2);
 await assert.rejects(verifyEditorialPair(fixture.research!,fixture.script!,{evidence:async()=>({}),audit:async()=>{throw timeout;},review:async()=>{throw quota;}}),e=>e===quota);
 await assert.rejects(withProviderTelemetry(async()=>{throw Error('Journal unavailable');},()=>observeProvider({operation:'fixture',model:'fixture'},async()=>{throw quota;})),e=>e===quota);
});

test('Daily OpenAI retries respect Retry-After, increase the per-call timeout and share a deadline',async()=>{
 const origin=now.getTime(),events:{retryAt:string;retryUntil?:string}[]=[];
 let current=origin;
 const retry=dailyOpenAiRetry(undefined,async event=>{events.push(event);},{now:()=>current,wait:async ms=>{current+=ms;}});
 const sendTimeouts:number[]=[];
 const options={signal:signal(),timeoutMs:120_000};
 await retry('tg_editorial_enrichment',options,async attempt=>{
  sendTimeouts.push(attempt.timeoutMs);
  if(sendTimeouts.length===1)throw new ProviderHttpError('OpenAI',429,{error:{code:'rate_limit_exceeded'}},'90');
  if(sendTimeouts.length===2)throw new TypeError('fetch failed');
 });
 assert.deepEqual(sendTimeouts,[120_000,240_000,240_000]);
 assert.deepEqual(events.map(event=>Date.parse(event.retryAt)-origin),[90_000,150_000]);
 assert.ok(events.every(event=>Date.parse(event.retryUntil??'')===origin+30*60_000));
 const resumed=dailyOpenAiRetry(events[0].retryUntil,async()=>assert.fail('Expired window cannot schedule another retry'),{now:()=>origin+30*60_000,wait:async()=>assert.fail('No wait after deadline')});
 await resumed('tg_editorial_enrichment',options,async attempt=>assert.equal(attempt.timeoutMs,240_000));
 await assert.rejects(resumed('tg_script',options,async()=>{throw new DOMException('Offline timeout','TimeoutError');}),error=>{
  const decision=technicalRetryDecision(error,1,now);
  assert.equal(decision.retry,false);
  assert.equal(decision.failure.kind,'timeout');
  assert.equal(decision.failure.code,'openai_retry_window_exhausted');
  return true;
 });
});

test('automatic Daily renews a completed retry window without settling the temporary failure as permanent',async()=>{
 const retrying=new ProviderHttpError('OpenAI',503,{}),start=now.getTime();
 const clock={now:()=>start,wait:async()=>assert.fail('Retry-After exceeds the active window')};
 const short=dailyOpenAiRetry(new Date(start+500).toISOString(),async()=>assert.fail('No scheduled send in this window'),clock,true);
 await assert.rejects(short('tg_script',{timeoutMs:1000},async()=>{throw retrying;}),error=>error===retrying&&technicalRetryDecision(error,12,now,true).retry);
 let elapsed=start,sends=0;
 const renewed=dailyOpenAiRetry(new Date(start-1000).toISOString(),async event=>assert.equal(Date.parse(event.retryUntil!),start+30*60_000),
  {now:()=>elapsed,wait:async ms=>{elapsed+=ms;}},true);
 await renewed('tg_editorial_enrichment',{timeoutMs:120_000},async attempt=>assert.equal(attempt.timeoutMs,240_000));
 await renewed('tg_script',{timeoutMs:1000},async()=>{if(++sends===1)throw retrying;});
 assert.equal(sends,2);
});

test('Daily OpenAI temporary failures stop at the window and leave permanent failures untouched',async()=>{
 const origin=now.getTime();
 let current=origin,sends=0;
 const retry=dailyOpenAiRetry(undefined,async()=>{},{
  now:()=>current,
  wait:async ms=>{current+=ms;},
 });
 await assert.rejects(retry('tg_editorial_enrichment',{timeoutMs:120_000},async attempt=>{
  sends++;
  current+=Math.min(attempt.timeoutMs,origin+120_000+30*60_000-current);
  throw new DOMException('Offline timeout','TimeoutError');
 }),/30 minuti/u);
 assert.equal(sends,6);
 assert.equal(current,origin+120_000+30*60_000);
 for(const error of [
  new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota'}}),
  new ProviderHttpError('OpenAI',401,{}),
  new ProviderHttpError('OpenAI',400,{error:{code:'invalid_json_schema'}}),
  new ProviderError('openai','Offline provider refused the request'),
 ]){
  const retry=dailyOpenAiRetry(undefined,async()=>assert.fail('Permanent failure got a retry'),{now:()=>current,wait:async()=>assert.fail('No wait')});
  await assert.rejects(retry('tg_editorial_enrichment',{timeoutMs:120_000},async()=>{throw error;}),e=>e===error);
 }
});

test('Daily OpenAI backoff stops on shutdown or a concurrent provider quota failure',async()=>{
 const timeout=new DOMException('Offline timeout','TimeoutError');
 for(const shutdown of [false,true]){
  const controller=new AbortController(),quota=new ProviderHttpError('OpenAI',429,{error:{code:'insufficient_quota'}});
  let waiting!:()=>void;
  const inBackoff=new Promise<void>(resolve=>{waiting=resolve;});
  const retry=dailyOpenAiRetry(undefined,async()=>{},{
   now:()=>now.getTime(),
   wait:async(_ms,signal)=>new Promise<void>((_resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});waiting();
   }),
  });
  let sends=0;
  const options={signal:controller.signal,timeoutMs:120_000};
  const pending=retry('tg_web_evidence',options,async()=>{sends++;throw timeout;});
  await inBackoff;
  if(shutdown)controller.abort();
  else await assert.rejects(retry('tg_script',options,async()=>{throw quota;}),error=>error===quota);
  await assert.rejects(pending,error=>shutdown?error===controller.signal.reason:error===quota);
  assert.equal(sends,1);
 }
});

test('Daily OpenAI retries pass through the cumulative request budget',async()=>{
 const guard=editorialConsumptionGuard([],{requests:1,inputTokens:1_600_000,outputTokens:150_000});
 let current=now.getTime(),sends=0;
 const retry=dailyOpenAiRetry(undefined,async()=>{},{
  now:()=>current,
  wait:async ms=>{current+=ms;},
 });
 await assert.rejects(withProviderTelemetry(async event=>guard.record(event),()=>observeOpenAi(
  {operation:'tg_editorial_enrichment',model:'gpt-6.1-sol',maxOutputTokens:16_000,requestBytes:{input:1000,instructions:100,schema:100}},
  {timeoutMs:120_000},
  async()=>{sends++;throw new DOMException('Offline timeout','TimeoutError');},
 ),guard.before,undefined,retry),/Budget tecnico editoriale/u);
 assert.equal(sends,1);
 assert.equal(guard.snapshot().requests,1);
 assert.equal(guard.snapshot().unknownOutputReservation,16_000);
});

test('the explicit fourth Daily attempt requires a same-day research timeout with no other output or delivery',()=>{
 const failure={at:now.toISOString(),attempt:3,kind:'timeout' as const,retryable:true};
 const job={...fixture,state:'failed' as const,attempts:3,technicalFailure:failure,research:undefined,
  script:undefined,audit:undefined,scriptReview:undefined,assets:[],deliveries:[],
  product:{...product,automatic:true,siteFirst:true,publicationDriver:'chatgpt-work' as const},
  coverageRecovery:{version:1 as const,rounds:[{round:1,at:now.toISOString(),status:'started' as const}],retained:{...pool,stories:[],sources:[]},rejectedKeys:[]}};
 assert.equal(exhaustedDailyRecovery(job,now,'openai'),'enrichment');
 for(const prohibited of [
  {...job,attempts:4},
  {...job,state:'blocked' as const},
  {...job,technicalFailure:{...failure,kind:'credits_exhausted' as const,retryable:false}},
  {...job,date:'2026-10-26'},
  {...job,approvedAt:now.toISOString()},
  {...job,script:fixture.script},
  {...job,product:{...job.product,siteFirst:false}},
 ])assert.equal(exhaustedDailyRecovery(prohibited,now,'openai'),undefined);
 const anomaly={
  ...job,attempts:4,
  technicalFailure:{...failure,attempt:4,kind:'permanent' as const,retryable:false,code:CORROBORATION_INPUT_ANOMALY},
  events:[...job.events,{at:now.toISOString(),stage:'researching' as const,detail:'Tentativo 4 richiesto dall’utente dopo l’interruzione OpenAI. Archivio di prova'}],
 };
 assert.equal(exhaustedDailyRecovery(anomaly,now,'openai'),'corroboration');
 const repeated={...anomaly,attempts:2,technicalFailure:{...anomaly.technicalFailure,attempt:2},
  coverageRecovery:{...job.coverageRecovery,rounds:[{...job.coverageRecovery.rounds[0],incoming:pool}],
   corroborationRestart:{at:now.toISOString(),attempt:1,archive:'selection-trace/proof-corroboration-restart.json',archiveSha256:'a'.repeat(64)}},
 };
 assert.equal(exhaustedDailyRecovery(repeated,now,'openai'),'corroboration-resume');
 assert.equal(exhaustedDailyRecovery({...repeated,attempts:3,technicalFailure:{...repeated.technicalFailure,attempt:3}},now,'openai'),undefined);
 assert.equal(exhaustedDailyRecovery({...anomaly,events:job.events},now,'openai'),undefined);
 assert.equal(exhaustedDailyRecovery({...anomaly,attempts:5,technicalFailure:{...anomaly.technicalFailure,attempt:5}},now,'openai'),undefined);
 assert.equal(exhaustedDailyRecovery({...anomaly,coverageRecovery:{...job.coverageRecovery,corroborationRestart:{
  at:now.toISOString(),attempt:2,archive:'selection-trace/proof.json',archiveSha256:'a'.repeat(64),
 }}},now,'openai'),undefined);
 const interrupted={
  ...job,attempts:5,technicalFailure:undefined,
  events:[...job.events,{at:now.toISOString(),stage:'failed' as const,detail:DAILY_WORKER_INTERRUPTED}],
  coverageRecovery:{...job.coverageRecovery,rounds:[{...job.coverageRecovery.rounds[0],incoming:pool}],
   corroborationRestart:{at:now.toISOString(),attempt:4,archive:'selection-trace/proof.json',archiveSha256:'a'.repeat(64)}},
 };
 assert.equal(exhaustedDailyRecovery(interrupted,now,'openai'),undefined);
 assert.equal(exhaustedDailyRecovery(interrupted,now,'interrupted'),'interrupted');
 assert.equal(exhaustedDailyRecovery({...interrupted,attempts:6},now,'interrupted'),undefined);
 assert.equal(exhaustedDailyRecovery({...interrupted,technicalFailure:anomaly.technicalFailure},now,'interrupted'),undefined);
});

test('JSON and web evidence adapters preserve typed quota errors and make exactly one request each',async t=>{
 const keys=['PODCAST_AI_ENABLED','TG_AI_ENABLED','OPENAI_API_KEY'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 let calls=0;const events:ProviderObservation[]=[];
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{code:'insufficient_quota',message:'You have no credits remaining'}},{status:429});});
 try{
  await assert.rejects(withProviderTelemetry(async e=>{events.push(e);},()=>generateLlmJson({model:'openai-default',schemaName:'fixture',schema:{},instructions:'private',input:'private'})),ProviderHttpError);
  await assert.rejects(withProviderTelemetry(async e=>{events.push(e);},()=>searchJson(undefined,'private',signal())),ProviderHttpError);
  assert.equal(calls,2);assert.ok(events.every(e=>e.failureKind==='credits_exhausted'&&!e.retryable&&e.statusCode===429));assert.ok(!JSON.stringify(events).includes('synthetic-only'));assert.ok(!JSON.stringify(events).includes('private'));
 }finally{keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});

test('selector timeout resumes the same frozen round and catalog without expanding or resetting counters',async()=>{
 let saved:CoverageRecoveryState|undefined,preparations=0;const seen:SelectionSnapshot[]=[];
 const prepare=async()=>{preparations++;return snapshot();};
 const save=async(s:CoverageRecoveryState)=>{saved=s;};
 await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),prepare,find:async c=>{seen.push(c.selection!);throw new DOMException('timeout','TimeoutError');},verify,save}),/timeout/u);
 assert.equal(saved!.rounds.length,1);assert.equal(saved!.rounds[0].status,'started');
 await recoverDailyCoverage(product,{initial:saved,now:()=>new Date(now.getTime()+120000),signal:signal(),prepare,find:async c=>{assert.equal(c.round,1);seen.push(c.selection!);return pool;},verify,save});
 assert.equal(preparations,1);assert.deepEqual(seen[0],seen[1]);assert.equal(saved!.rounds.length,1);assert.equal(saved!.rounds[0].status,'completed');
 assert.equal(saved!.rounds[0].incoming,undefined);assert.equal(saved!.rounds[0].selection,undefined);
});

test('a corroboration failure preserves candidates and resumes verification without paying for another selector',async()=>{
 let saved:CoverageRecoveryState|undefined,finds=0;
 const find=async()=>{finds++;return pool;},save=async(s:CoverageRecoveryState)=>{saved=s;};
 await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),prepare:async()=>snapshot(),find,verify:async()=>{throw new ProviderHttpError('OpenAI',429,{error:{code:'rate_limit_exceeded'}});},save}),/429/u);
 assert.equal(saved!.rounds[0].incoming!.stories.length,6);assert.equal(saved!.retained.stories.length,0);assert.deepEqual(saved!.rejectedKeys,[]);
 await recoverDailyCoverage(product,{initial:saved,now:()=>now,signal:signal(),prepare:async()=>{assert.fail('No feed acquisition');},find,verify,save});
 assert.equal(finds,1);assert.equal(saved!.rounds.length,1);
});

test('an expired snapshot refreshes in the same round; real negative verdicts still advance coverage',async()=>{
 let saved:CoverageRecoveryState|undefined;
 const save=async(s:CoverageRecoveryState)=>{saved=s;};
 await assert.rejects(recoverDailyCoverage(product,{now:()=>now,signal:signal(),prepare:async()=>snapshot(),find:async()=>{throw new DOMException('timeout','TimeoutError');},verify,save}));
 const later=new Date(now.getTime()+SELECTION_SNAPSHOT_TTL_MS+1);let refreshed=0;
 await recoverDailyCoverage(product,{initial:saved,now:()=>later,signal:signal(),prepare:async c=>{refreshed++;assert.equal(c.round,1);return {...snapshot(),at:later.toISOString(),expiresAt:new Date(later.getTime()+SELECTION_SNAPSHOT_TTL_MS).toISOString()};},find:async c=>{assert.equal(c.round,1);return pool;},verify,save});
 assert.equal(refreshed,1);assert.equal(saved!.rounds.length,1);
 assert.equal(saved!.rounds[0].at,now.toISOString());
 const rounds:number[]=[];
 await recoverDailyCoverage(product,{now:()=>now,signal:signal(),find:async c=>{rounds.push(c.round);return c.round===1?{...pool,stories:pool.stories.slice(0,2)}:{...pool,stories:pool.stories.slice(2)};},verify,save});
 assert.deepEqual(rounds,[1,2]);
});

test('the last permitted round can resume without a fourth round or erased prior verdicts',async()=>{
 const initial:CoverageRecoveryState={version:1,rounds:[{round:1,status:'completed',at:now.toISOString(),acceptedCount:3},{round:2,status:'completed',at:now.toISOString(),acceptedCount:4},{round:3,status:'started',at:now.toISOString()}],retained:{...pool,stories:pool.stories.slice(0,4)},rejectedKeys:['previous-factual-rejection']};
 let saved:CoverageRecoveryState|undefined;
 await recoverDailyCoverage(product,{initial,now:()=>now,signal:signal(),find:async c=>{assert.equal(c.round,3);return {...pool,stories:pool.stories.slice(4)};},verify,save:async s=>{saved=s;}});
 assert.equal(saved!.rounds.length,3);assert.deepEqual(saved!.rounds.slice(0,2),initial.rounds.slice(0,2));assert.deepEqual(saved!.rejectedKeys,initial.rejectedKeys);
});

test('payload metrics exactly account for the wire without logging copy; schema and controls remain unchanged',()=>{
 const request=buildSelectionRequest(product,now,'[]','fixture feedback',fixture.research!.sources,{target:14,allowPartial:true});
 const payload=openAiJsonPayload(request,'fixture-model'),metrics=selectionPayloadMetrics(request,'fixture-model');
 assert.equal(metrics.wireUtf8Bytes,Buffer.byteLength(JSON.stringify(payload)));
 assert.equal(metrics.wireUtf8Bytes,metrics.instructions.jsonUtf8Bytes+metrics.input.jsonUtf8Bytes+metrics.schema.utf8Bytes+metrics.envelopeUtf8Bytes);
 assert.equal(Object.values(metrics.inputSections).reduce((n,s)=>n+s.jsonUtf8Bytes-2,2),metrics.input.jsonUtf8Bytes);
 assert.deepEqual(payload.reasoning,{effort:'low'});assert.equal(payload.max_output_tokens,16000);assert.equal(metrics.catalog.articles,fixture.research!.sources.length);assert.equal(metrics.tokenCount,null);
 assert.ok(!JSON.stringify(metrics).includes('fixture feedback'));assert.ok(!JSON.stringify(metrics).includes(fixture.research!.sources[0].url));
});

test('the actual selector sends identical wire payload after resume despite a newer clock and changed caller feedback',async t=>{
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic'});
 const frozen=snapshot();frozen.ledger=Array.from({length:240},(_,i)=>({...fixture.research!.sources[i%fixture.research!.sources.length],id:`id${i}`,url:`https://example.com/${i}`}));
 const bodies:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{bodies.push(String(init!.body));throw new DOMException('timeout','TimeoutError');});
 try{
  for(const at of [now,new Date(now.getTime()+120000)])await assert.rejects(researchEdition(product,at,'changed history',signal(),'changed feedback',{round:1,allowPartial:true,snapshot:frozen}),/timeout/u);
  assert.equal(bodies.length,2);assert.equal(bodies[0],bodies[1]);assert.equal(selectionPayloadMetrics(buildSelectionRequest(product,now,frozen.previous,frozen.feedback,frozen.ledger,{target:frozen.target,allowPartial:true}),'fixture').catalog.articles,240);
 }finally{keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});
