import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {writeEdition,reviewEditionScript,judgeEdition,patchEdition,writeReplacementStory,corroborateResearch,searchJson} from '../../src/lib/tg/agents';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {providerResponseUsage,ProviderResponseError} from '../../src/lib/podcast/provider-failure';
import {editorialConsumption,editorialCostEstimate,editorialConsumptionGuard,consumptionJournal,EDITORIAL_CONSUMPTION_LIMITS} from '../../src/lib/tg/consumption';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {webEvidenceFixtureText} from './fixtures';
import {editorialFixture} from './editorial-fixture';
import {DAILY_SCRIPT_REVIEW_GENERATION} from '../../src/lib/tg/narrative-policy';
import {scriptReviewFixture} from './fixtures';

const now=new Date('2026-11-04T11:24:45.182Z'),signal=()=>new AbortController().signal;
const usage={input_tokens:21727,input_tokens_details:{cached_tokens:0,cache_write_tokens:21724},output_tokens:3597,output_tokens_details:{reasoning_tokens:28}};
const wire=(model:string,data:unknown,status='completed')=>Response.json({status,model,usage,...(status==='incomplete'?{incomplete_details:{reason:'max_output_tokens'}}:{}),output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});

test('actual production adapters override Daily selector, writer and B; all other model payloads stay unchanged',async t=>{
 const env={PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const j=editorialFixture(now),r=j.research!,s=j.script!,requests:{name:string;model:string;effort:string}[]=[],stop=Error('Captured offline request');
 let capture=false;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body)),name=q.tools?'web':q.text.format.name;
  if(capture){requests.push({name,model:q.model,effort:q.reasoning?.effort});throw stop;}
  assert.ok(q.tools,'Only mocked evidence acquisition is allowed before capture');
  const links=r.sources.map(({url,title})=>({url,title}));
  return Response.json({status:'completed',model:q.model,output:[{type:'web_search_call',action:{sources:links}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText('Controlled dated fixture evidence '+links.map(x=>x.url).join(' '),q),annotations:links.map(x=>({type:'url_citation',...x}))}]}]});
 });
 const evidence=await retrieveAuditEvidence(r,s,signal(),undefined,'verification');capture=true;
 const before=JSON.stringify({r,s}),story=r.stories[0];
 const calls=[
  ()=>writeEdition(j.product,r,signal(),undefined,j.date),
  ()=>reviewEditionScript(j.product,j.date,r,s,evidence,signal(),now),
  ()=>judgeEdition(j.product,r,s,evidence,signal(),[],now),
  ()=>patchEdition(j.product,r,s,[`sentence_1: «${s.sentences[1].text}» needs a local factual correction.`],signal(),j.date),
  ()=>writeReplacementStory(j.product,{...r,stories:[story]},story.id,signal()),
  ()=>corroborateResearch(r,evidence,signal(),now,j.product),
  ()=>generateLlmJson({...buildSelectionRequest({...j.product,editorialProfile:'italia-events-v3'},now,'',undefined,r.sources),signal:signal()}),
  ()=>searchJson(undefined,'Controlled current source lookup',signal()),
 ];
 for(const call of calls)await assert.rejects(call,e=>e===stop);
 assert.deepEqual(requests.map(x=>[x.name,x.model]),[
  ['tg_script','gpt-6.1-sol'],['tg_script_review_b','gpt-6.1-sol'],['tg_freshness_audit','gpt-5.4'],
  ['tg_editorial_patch','gpt-5.4-mini'],['tg_replacement_slot','gpt-5.4-mini'],['tg_research_corroboration','gpt-5.4-mini'],['tg_source_selection','gpt-6.1-sol'],['web','gpt-5.4-mini'],
 ]);
 assert.ok(requests.filter(x=>x.model==='gpt-6.1-sol'||x.name==='tg_freshness_audit').every(x=>x.effort==='low'));
 assert.equal(process.env.PODCAST_OPENAI_MODEL,'gpt-5.4-mini');assert.equal(JSON.stringify({r,s}),before);
});

test('actual Sol response usage reaches success/failure telemetry, including cache writes and dated model IDs',async t=>{
 const original={PODCAST_AI_ENABLED:process.env.PODCAST_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only'});
 t.after(()=>{for(const[k,v]of Object.entries(original))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const events:ProviderObservation[]=[];let incomplete=false;
 t.mock.method(globalThis,'fetch',async()=>wire('gpt-6.1-sol-2026-11-04',{ok:true},incomplete?'incomplete':'completed'));
 const request={model:'openai-default' as const,schemaName:'tg_script',schema:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false},input:'Frozen fixture',instructions:'Offline only',maxOutputTokens:20000,openai:{model:'gpt-6.1-sol' as const,reasoningEffort:'low' as const}};
 const result=await withProviderTelemetry(async e=>{events.push(e);},()=>generateLlmJson(request));
 assert.equal(result.generation.cacheWriteTokens,21724);assert.equal(result.generation.providerModel,'gpt-6.1-sol-2026-11-04');
 incomplete=true;await assert.rejects(withProviderTelemetry(async e=>{events.push(e);},()=>generateLlmJson(request)),ProviderResponseError);
 for(const e of events){assert.equal(e.model,'gpt-6.1-sol');assert.equal(e.responseModel,'gpt-6.1-sol-2026-11-04');assert.equal(e.inputTokens,21727);assert.equal(e.cacheWriteTokens,21724);assert.equal(e.outputTokens,3597);assert.equal(e.reasoningTokens,28);}
 assert.equal(events[0].ok,true);assert.equal(events[1].ok,false);
 assert.equal(editorialCostEstimate(events[0].responseModel!,21727,0,3597,0,21724),.090286);
 assert.equal(providerResponseUsage({usage:{input_tokens_details:{cache_write_tokens:-1}}}).cacheWriteTokens,undefined);
});

test('Sol estimates split input/read/write without overlap, preserve safety limits and reconcile reservations on resume',()=>{
 assert.deepEqual(EDITORIAL_CONSUMPTION_LIMITS,{requests:80,inputTokens:1600000,outputTokens:150000});
 assert.equal(editorialCostEstimate('gpt-6.1-sol',1000000,200000,10000,0,300000),((500000*2+200000*.1+300000*2.5)*2+10000*10*1.5)/1e6);
 assert.equal(editorialCostEstimate('gpt-6.1-sol',100,80,10,0,90),(80*.1+20*2.5+10*10)/1e6);
 assert.throws(()=>editorialCostEstimate('gpt-6.1-sol-unrecognized',1,0,1),/Stima monetaria/);
 const auth={kind:'budget-authorization',maximumAdditionalUsd:1,baseline:{requests:0}};
 const guard=editorialConsumptionGuard([auth],undefined,{additionalUsd:1});
 const meta={callId:'sol-1',operation:'tg_script',model:'gpt-6.1-sol',requestBytes:{instructions:21372,input:51707,schema:11289},maxOutputTokens:20000};
 guard.before(meta);assert.equal(guard.snapshot().knownInputTokens,0);assert.equal(guard.snapshot().pendingInputReservation,86416);assert.equal(guard.snapshot().additionalEstimatedUsd,0);assert.equal(guard.snapshot().pendingEstimatedUsd,.41604);
 const event:ProviderObservation={...meta,responseModel:'gpt-6.1-sol-2026-11-04',startedAt:now.toISOString(),finishedAt:now.toISOString(),durationMs:1,ok:true,attempt:1,inputTokens:21727,cachedInputTokens:0,cacheWriteTokens:21724,outputTokens:3597,reasoningTokens:28};
 guard.record(event);assert.equal(guard.snapshot().pendingEstimatedUsd,0);assert.equal(guard.snapshot().pendingInputReservation,0);assert.equal(guard.snapshot().knownInputTokens,21727);assert.equal(guard.snapshot().additionalEstimatedUsd,.090286);
 const records=[auth,{kind:'provider',...event}],resumed=editorialConsumptionGuard(consumptionJournal(records.map(x=>JSON.stringify(x)).join('\n')),undefined,{additionalUsd:1});
 assert.equal(resumed.snapshot().additionalEstimatedUsd,.090286);assert.equal(editorialConsumption(records).cacheWriteTokens,21724);
 const unknown={...event,callId:'unknown',inputTokens:undefined,outputTokens:undefined,cacheWriteTokens:undefined,cachedInputTokens:undefined,ok:false};
 const retained=editorialConsumptionGuard([...records,{kind:'provider',...unknown}],undefined,{additionalUsd:1});
 assert.equal(retained.snapshot().unknownInputReservation,86416);assert.equal(retained.snapshot().unknownOutputReservation,20000);assert.equal(retained.snapshot().additionalEstimatedUsd,.090286+.41604);
 assert.throws(()=>editorialConsumptionGuard(records,undefined,{additionalUsd:1}).before({...meta,maxOutputTokens:100000}),/limite autorizzato/);
 assert.throws(()=>consumptionJournal(JSON.stringify({kind:'provider',cacheWriteTokens:-1})),/Diario provider non valido/);
});

test('production B cache identity follows Sol while A needs verification; an old mini verdict is not reused',async t=>{
 const j=editorialFixture(now),root=await mkdtemp(path.join(tmpdir(),'cdaily-sol-model-'));
 const env={PODCAST_AI_ENABLED:'true',TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined,TG_ARTIFACT_DIR:root};const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(async()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(root,{recursive:true,force:true});});
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 j.state='verifying';j.issues=[];j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!);j.scriptReview.model='gpt-5.4-mini';
 let calls=0,aCalls=0;const stoppedA=Error('Offline A unavailable: no approval allowed');
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body));
  if(q.tools){const links=j.research!.sources.map(({url,title})=>({url,title}));return Response.json({status:'completed',model:'gpt-5.4-mini',output:[{type:'web_search_call',action:{sources:links}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText('Controlled dated fixture evidence '+links.map(s=>s.url).join(' '),q),annotations:links.map(s=>({type:'url_citation',...s}))}]}]});}
  if(q.text.format.name==='tg_freshness_audit'){assert.equal(q.model,'gpt-5.4');aCalls++;throw stoppedA;}
  assert.equal(q.text.format.name,'tg_script_review_b');assert.equal(q.model,DAILY_SCRIPT_REVIEW_GENERATION.model);assert.equal(q.reasoning.effort,'low');calls++;
  return wire('gpt-6.1-sol-2026-11-04',{reviewedSentenceCount:j.script!.sentences.length,summary:'Complete controlled offline review.',findings:[]});
 });
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,signal())).data;delete j.audit;
 const runtime={signal:signal(),editorialOnly:true,readJob:async()=>j,checkpoint:async(state:typeof j.state,data:Partial<typeof j>)=>{Object.assign(j,data,{state});}};
 await assert.rejects(runProductionJob(j,[],runtime),/Offline A unavailable/);assert.equal(calls,1);assert.equal(j.scriptReview!.model,'gpt-6.1-sol-2026-11-04');assert.notEqual(j.state,'editorial_ready');assert.equal(j.textApproval,undefined);
 j.state='verifying';await assert.rejects(runProductionJob(j,[],runtime),/Offline A unavailable/);assert.equal(calls,1,'Same-hash Sol B must remain reusable');assert.equal(aCalls,2);
 const journal=await readFile(path.join(root,j.id,'provider-calls.jsonl'),'utf8');assert.ok(journal.includes('gpt-6.1-sol'));assert.equal(j.manifest,undefined);
});
