import assert from 'node:assert/strict';
import {test} from 'node:test';
import {searchJson} from '../../src/lib/tg/agents';
import {WEB_EVIDENCE_SCHEMA} from '../../src/lib/tg/evidence-relevance';
import {dailyOpenAiRetry,technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
import {ProviderHttpError,ProviderResponseError,classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';

const signal=()=>new AbortController().signal;
const privateInput='Synthetic untrusted event, not a live provider request';
const source={url:'https://www.ansa.it/synthetic-only',title:'Synthetic original report'};
const evidence={brief:'Conflicting accounts remain unresolved; no confirmation is asserted. https://www.ansa.it/synthetic-only',sources:[{...source,publisher:'ANSA',publishedAt:'2026-12-12T07:00:00Z',independentGroup:'https://www.ansa.it',evidence:'Synthetic qualified passage.'}]};
const envelope=(truncated=false)=>({id:'resp_fixture',status:truncated?'incomplete':'completed',incomplete_details:truncated?{reason:'max_output_tokens'}:null,error:null,model:'fixture-model',
 usage:{input_tokens:27328,output_tokens:truncated?10000:200,input_tokens_details:{cached_tokens:6501},output_tokens_details:{reasoning_tokens:422}},
 output:[{type:'web_search_call',action:{sources:[source]}},{type:'message',content:[{type:'output_text',text:truncated?'PRIVATE PARTIAL MUST NEVER BECOME EVIDENCE':JSON.stringify(evidence)}]}]});

function environment(t:{after:(callback:()=>void)=>void}){
 const keys=['TG_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'] as const,old=keys.map(key=>process.env[key]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((key,i)=>old[i]===undefined?delete process.env[key]:process.env[key]=old[i]));
}
function retry(persistent=true){
 let now=0;const scheduled:unknown[]=[];
 return{scheduled,run:dailyOpenAiRetry(undefined,async event=>{scheduled.push(event);},{now:()=>now,wait:async ms=>{now+=ms;}},persistent)};
}

test('the real WEB adapter makes one compact continuation with identical input/model/caps and keeps both charged usages',async t=>{
 environment(t);const bodies:Record<string,unknown>[]=[],events:ProviderObservation[]=[],diagnostics:unknown[]=[],clock=retry(),guard=editorialConsumptionGuard([]);
 const original=JSON.stringify(WEB_EVIDENCE_SCHEMA);
 const fetcher:typeof fetch=async(_url,init)=>{bodies.push(JSON.parse(String(init?.body)));return Response.json(envelope(bodies.length===1),{headers:{'x-request-id':'req_fixture'}});};
 const result=await withProviderTelemetry(async event=>{events.push(event);guard.record(event);},
  ()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),fetcher,3,0,'cited'),guard.before,async(kind,value)=>{diagnostics.push({kind,value});},clock.run);
 assert.equal(bodies.length,2);assert.equal(clock.scheduled.length,1);assert.equal(JSON.stringify(WEB_EVIDENCE_SCHEMA),original);
 for(const body of bodies){assert.equal(body.input,privateInput);assert.equal(body.model,bodies[0].model);assert.equal(body.max_output_tokens,10000);assert.equal(body.max_tool_calls,3);assert.deepEqual(body.tools,bodies[0].tools);}
 const first=bodies[0] as {instructions:string;text:{format:{schema:typeof WEB_EVIDENCE_SCHEMA}}};
 const second=bodies[1] as {instructions:string;text:{format:{schema:typeof WEB_EVIDENCE_SCHEMA}}};
 assert.equal(first.text.format.schema.properties.brief && (first.text.format.schema.properties.brief as {maxLength?:number}).maxLength,undefined);
 assert.equal((second.text.format.schema.properties.brief as {maxLength:number}).maxLength,6000);
 assert.ok(second.instructions.startsWith(first.instructions));assert.match(second.instructions,/contradictions, uncertainty, chronology and actual citations/u);
 assert.deepEqual(result.data,evidence.brief);assert.equal(result.sources.length,1);
 assert.deepEqual(events.map(event=>[event.ok,event.inputTokens,event.outputTokens]),[[false,27328,10000],[true,27328,200]]);
 assert.equal(guard.snapshot().requests,2);assert.equal(guard.snapshot().knownOutputTokens,10200);assert.equal(guard.snapshot().unknownOutputReservation,0);assert.equal(guard.snapshot().pendingInputReservation,0);
 const diagnostic=diagnostics[0] as {kind:string;value:{responseId:string;requestId:string;incompleteReason:string;outputTypes:string[];responseBytes:number}};
 assert.equal(diagnostic.kind,'web-response-metadata');assert.equal(diagnostic.value.responseId,'resp_fixture');assert.equal(diagnostic.value.requestId,'req_fixture');assert.equal(diagnostic.value.incompleteReason,'max_output_tokens');assert.deepEqual(diagnostic.value.outputTypes,['web_search_call','message']);assert.ok(diagnostic.value.responseBytes>0);
 assert.doesNotMatch(JSON.stringify(diagnostics),/PRIVATE PARTIAL|synthetic-only|Synthetic untrusted/u);
});

test('a second truncation is precise and permanent even for persistent Daily, with no third send or usage loss',async t=>{
 environment(t);let calls=0;const clock=retry(),events:ProviderObservation[]=[],guard=editorialConsumptionGuard([]);
 await assert.rejects(withProviderTelemetry(async event=>{events.push(event);guard.record(event);},
  ()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{calls++;return Response.json(envelope(true));},3,0),guard.before,undefined,clock.run),error=>{
  assert.ok(error instanceof ProviderResponseError);assert.equal(error.code,'daily_web_output_retry_exhausted');assert.equal(error.providerUsage.outputTokens,10000);
  assert.equal(classifyProviderFailure(error).retryable,false);assert.equal(technicalRetryDecision(error,21,new Date(),true).retry,false);return true;
 });
 assert.equal(calls,2);assert.equal(clock.scheduled.length,1);assert.equal(events.length,2);assert.equal(guard.snapshot().knownOutputTokens,20000);assert.equal(guard.snapshot().unknownOutputReservation,0);
});

test('a timed out compact continuation stops at two sends and retains its uncertain-charge reservation',async t=>{
 environment(t);let calls=0;const clock=retry(),guard=editorialConsumptionGuard([]);
 await assert.rejects(withProviderTelemetry(async event=>{guard.record(event);},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{
  if(++calls===1)return Response.json(envelope(true));throw new DOMException('Offline timeout','TimeoutError');
 },3,0),guard.before,undefined,clock.run),error=>error instanceof ProviderResponseError&&error.code==='daily_web_output_retry_failed'&&!classifyProviderFailure(error).retryable);
 assert.equal(calls,2);assert.equal(clock.scheduled.length,1);assert.equal(guard.snapshot().knownOutputTokens,10000);assert.equal(guard.snapshot().unknownOutputReservation,10000);assert.equal(guard.snapshot().pendingInputReservation,0);
});

test('HTTP auth and exhausted credits after truncation preserve the original stop, with no extra send',async t=>{
 environment(t);
 for(const [status,code] of [[401,'invalid_api_key'],[429,'insufficient_quota']] as const){
  let calls=0;const clock=retry();
  await assert.rejects(withProviderTelemetry(async()=>{},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{
   return ++calls===1?Response.json(envelope(true)):Response.json({error:{code}},{status});
  },3,0),undefined,undefined,clock.run),error=>error instanceof ProviderHttpError&&classifyProviderFailure(error).code===code);
  assert.equal(calls,2);assert.equal(clock.scheduled.length,1);
 }
});

test('content filtering, missing web call, malformed JSON and API envelope errors never acquire the truncation retry',async t=>{
 environment(t);
 const cases=[
  {...envelope(true),incomplete_details:{reason:'content_filter'}},
  {...envelope(false),output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(evidence)}]}]},
  {...envelope(false),output:[{type:'web_search_call'},{type:'message',content:[{type:'output_text',text:'{broken'}]}]},
  {...envelope(true),status:'failed',error:{code:'invalid_api_key',type:'authentication_error'}},
 ];
 for(const payload of cases){let calls=0;const clock=retry(),events:ProviderObservation[]=[];
  await assert.rejects(withProviderTelemetry(async event=>{events.push(event);},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{calls++;return Response.json(payload);},3,0),undefined,undefined,clock.run));
  assert.equal(calls,1);assert.equal(clock.scheduled.length,0);assert.equal(events[0].inputTokens,27328);assert.equal(events[0].retryable,false);
  if(payload.status==='failed')assert.equal(events[0].providerCode,'invalid_api_key');
 }
});

test('other schemas and the ordinary/manual retry context retain their one-send permanent policy',async t=>{
 environment(t);
 for(const [schema,persistent] of [[undefined,true],[{type:'object'},true],[WEB_EVIDENCE_SCHEMA,false]] as const){
  let calls=0;const clock=retry(persistent);
  await assert.rejects(withProviderTelemetry(async()=>{},()=>searchJson(schema,privateInput,signal(),async()=>{calls++;return Response.json(envelope(true));},3,0),undefined,undefined,clock.run),error=>!classifyProviderFailure(error).retryable);
  assert.equal(calls,1);assert.equal(clock.scheduled.length,0);
 }
});

test('the cumulative request ceiling blocks the compact send before the fetch and retains the first charge',async t=>{
 environment(t);let calls=0;const clock=retry(),guard=editorialConsumptionGuard([],{requests:1,inputTokens:1_600_000,outputTokens:150_000});
 await assert.rejects(withProviderTelemetry(async event=>{guard.record(event);},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{calls++;return Response.json(envelope(true));},3,0),guard.before,undefined,clock.run),/Budget tecnico editoriale/u);
 assert.equal(calls,1);assert.equal(guard.snapshot().requests,1);assert.equal(guard.snapshot().knownOutputTokens,10000);assert.equal(guard.snapshot().pendingOutputReservation,0);
});

test('optional diagnostic write failure cannot lose usage or a successful compact result',async t=>{
 environment(t);let calls=0;const clock=retry(),events:ProviderObservation[]=[];
 const result=await withProviderTelemetry(async event=>{events.push(event);},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>Response.json(envelope(++calls===1)),3,0),undefined,async()=>{throw Error('Synthetic private disk error');},clock.run);
 assert.equal(calls,2);assert.equal(result.data,evidence.brief);assert.deepEqual(events.map(event=>event.outputTokens),[10000,200]);
});

test('an unavailable optional research trace cannot discard a valid paid response',async t=>{
 environment(t);process.env.TG_RESEARCH_TRACE_DIR='/dev/null/not-a-directory';let calls=0;const events:ProviderObservation[]=[];
 const result=await withProviderTelemetry(async event=>{events.push(event);},()=>searchJson(WEB_EVIDENCE_SCHEMA,privateInput,signal(),async()=>{calls++;return Response.json(envelope(false));},3,0));
 assert.equal(calls,1);assert.equal(result.data,evidence.brief);assert.equal(events[0].ok,true);assert.equal(events[0].outputTokens,200);
});
