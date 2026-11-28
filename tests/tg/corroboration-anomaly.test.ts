import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {observeOpenAi,withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {corroborateResearch} from '../../src/lib/tg/agents';
import {editorialConsumptionGuard,EDITORIAL_CONSUMPTION_LIMITS} from '../../src/lib/tg/consumption';
import {assertCorroborationInput,CorroborationInputAnomaly,CORROBORATION_INPUT_ANOMALY} from '../../src/lib/tg/corroboration-anomaly';
import {recoverDailyCoverage} from '../../src/lib/tg/coverage-recovery';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import {produceTg} from '../../src/lib/tg/pipeline';
import {dailyOpenAiRetry,technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import type {TgJob,TgProduct,TgResearch} from '../../src/lib/tg/types';

test('input integrity depends on dossier size and usage before interpreting the response',()=>{
 assert.throws(()=>assertCorroborationInput({inputTokens:596},227_320),CorroborationInputAnomaly);
 for(const inputTokens of [undefined,17_000,83_511])assert.doesNotThrow(()=>assertCorroborationInput({inputTokens},274_668));
 assert.doesNotThrow(()=>assertCorroborationInput({inputTokens:683},1_000));
});

const anomalies=[
 {inputTokens:596,outputTokens:845,decision:'out-of-scope',scope:'exclude',reason:'No target fact provided in this prompt.'},
 {inputTokens:652,outputTokens:1100,decision:'unsupported',scope:'shared-knowledge',reason:'No corroborating evidence was provided in the available context for this claim.'},
];
const fixture=JSON.parse(readFileSync(new URL('./fixtures/corroboration-20261031.json',import.meta.url),'utf8')) as {
 provenance:{clock:string;jobId:string};research:TgResearch;evidence:TgAuditEvidence;product:TgProduct;outputs:{data:unknown}[];
};
const at=new Date(fixture.provenance.clock);
const signal=()=>new AbortController().signal;

for(const failures of [anomalies,[]]){
 test(failures.length?'the 28 November out-of-scope anomaly retries on Sol and reaches writing after one collection':'a usable verdict, including actual rejections, proceeds at once',async t=>{
  const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'mock-only',PODCAST_OPENAI_MODEL:'gpt-6.1-terra',TG_RESEARCH_TRACE_DIR:undefined};
  for(const [name,value] of Object.entries(env)){
   const previous=process.env[name];
   if(value===undefined)delete process.env[name];else process.env[name]=value;
   t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
  }
  const evidence={...fixture.evidence,data:fixture.evidence.data.map(d=>({...d,brief:JSON.stringify(d.brief)+' Inclusive source detail retained for the transport fixture. '.repeat(500)}))};
  const bodies:string[]=[],models:string[]=[],billedModels:string[]=[],calls:ProviderObservation[]=[],delays:number[]=[];
  let collected=0,retrieved=0,clock=at.getTime();
  t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   assert.equal(String(url),'https://api.openai.com/v1/responses');
   const body=String(init?.body),request=JSON.parse(body);
   assert.equal(request.text.format.name,'tg_research_corroboration');
   assert.ok(Buffer.byteLength(request.input)>128*1024);
   const failure=failures[bodies.length];
   const {model,...unchanged}=request;
   bodies.push(JSON.stringify(unchanged));models.push(model);
   const checks=failure&&Object.fromEntries(Object.keys(request.text.format.schema.properties.checks.properties).map(id=>[
    id,{decision:failure.decision,scope:failure.scope,reason:failure.reason,evidenceRefs:[]},
   ]));
   return Response.json({status:'completed',model,usage:{input_tokens:failure?.inputTokens??50895,output_tokens:failure?.outputTokens??2035},output:[
    {type:'message',content:[{type:'output_text',text:JSON.stringify(failure?{checks}:fixture.outputs[0].data)}]},
   ]});
  });
  const retry=dailyOpenAiRetry(at.toISOString(),async event=>{assert.equal(event.retryUntil,undefined);},{
   now:()=>clock,wait:async ms=>{delays.push(ms);clock+=ms;},
  });
  const budget=editorialConsumptionGuard([], {...EDITORIAL_CONSUMPTION_LIMITS,requests:2},{enforceTokenLimits:false});
  let job:TgJob={id:fixture.provenance.jobId,date:'2026-10-31',edition:'it',product:fixture.product,state:'researching',attempts:1,issues:[],assets:[],events:[],deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString()};
  const reachedWriter=new Error('Offline writer boundary');
  const forbidden=async():Promise<never>=>assert.fail('An unrelated production stage was called');
  await assert.rejects(withProviderTelemetry(async event=>{budget.record(event);calls.push(event);},()=>produceTg(job,'[]',{
   now:()=>at,editorialOnly:true,
   research:()=>recoverDailyCoverage(fixture.product,{now:()=>at,signal:signal(),
    find:async()=>{collected++;return fixture.research;},
    verify:async pool=>{
     retrieved++;
     const result=await corroborateResearch(pool,evidence,signal(),at,fixture.product,{detectInputAnomaly:true});
     return {...result.review,dossier:result.research.dossier};
    },
    save:async state=>{job={...job,coverageRecovery:state};},
   }),
   write:async research=>{
    assert.equal(research.stories.length,4);
    budget.before({operation:'tg_script'});
    throw reachedWriter;
   },
   audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
   checkpoint:async(state,data)=>{job={...job,...data,state};},
  }),meta=>{billedModels.push(meta.model);return budget.before(meta);},undefined,retry),error=>error===reachedWriter);
  assert.equal(job.state,'writing');
  assert.equal(job.coverageRecovery?.rounds.length,1);
  assert.equal(job.coverageRecovery?.rounds[0].status,'completed');
  assert.equal(job.attempts,1);
  assert.equal(collected,1);
  assert.equal(retrieved,1);
  assert.equal(bodies.length,failures.length+1);
  assert.equal(new Set(bodies).size,1);
  assert.deepEqual(models,['gpt-6.1-terra',...failures.map(()=> 'gpt-6.2-sol')]);
  assert.deepEqual(billedModels,models);
  assert.deepEqual(calls.map(c=>c.model),models);
  assert.deepEqual(calls.map(c=>c.responseModel).at(-1),models.at(-1));
  assert.deepEqual(delays,failures.map(()=>30_000));
  assert.deepEqual(calls.map(c=>[c.inputTokens,c.outputTokens,c.ok]),[
   ...failures.map(f=>[f.inputTokens,f.outputTokens,false]),[50895,2035,true],
  ]);
  assert.ok(calls.slice(0,-1).every(c=>c.statusCode===200&&c.providerCode===CORROBORATION_INPUT_ANOMALY));
  assert.equal(budget.snapshot().corroborationRetries,failures.length);
 });
}

test('100 attempts are available past the shared window and their allowance survives a worker restart',async()=>{
 let clock=at.getTime();
 const expired=new Date(clock-1).toISOString(),rows:ProviderObservation[]=[];
 const retry=dailyOpenAiRetry(expired,async event=>{assert.equal(event.retryUntil,undefined);},{
  now:()=>clock,wait:async ms=>{clock+=ms;},
 });
 const limits={...EDITORIAL_CONSUMPTION_LIMITS,requests:1};
 const budget=editorialConsumptionGuard([],limits,{enforceTokenLimits:false});
 const meta={operation:'tg_research_corroboration',model:'gpt-5.4-mini'};
 const anomaly=new CorroborationInputAnomaly({inputTokens:639,outputTokens:962},241_767);
 await assert.rejects(withProviderTelemetry(async event=>{budget.record(event);rows.push(event);},()=>observeOpenAi(
  meta,{timeoutMs:120_000},async()=>{throw anomaly;},
 ),budget.before,undefined,retry),error=>{
  const decision=technicalRetryDecision(error,1,at);
  assert.equal(decision.retry,false);
  assert.equal(decision.failure.code,'daily_corroboration_attempts_exhausted');
  return true;
 });
 assert.equal(rows.length,100);
 assert.equal(budget.snapshot().requests,100);
 assert.equal(budget.snapshot().knownOutputTokens,96_200);
 assert.ok(clock-at.getTime()>30*60_000);
 const resumed=editorialConsumptionGuard(rows.map(row=>({...row,kind:'provider'})),limits,{enforceTokenLimits:false});
 assert.throws(()=>resumed.before({...meta,retryOf:CORROBORATION_INPUT_ANOMALY}),/99 reinvii/u);
 assert.equal(resumed.snapshot().requests,100);
});

test('an ordinary temporary patch failure retries on Mini',async()=>{
 let clock=at.getTime();
 const models:string[]=[];
 const retry=dailyOpenAiRetry(undefined,async()=>{},{now:()=>clock,wait:async ms=>{clock+=ms;}});
 const output=await withProviderTelemetry(async()=>{},()=>observeOpenAi(
  {operation:'tg_editorial_patch',model:'gpt-5.4-mini'},{timeoutMs:120_000},async(_signal,model)=>{
   models.push(model);
   if(models.length===1)throw new ProviderHttpError('OpenAI',503,undefined,null);
   return 'complete';
  },
 ),undefined,undefined,retry);
 assert.equal(output,'complete');
 assert.deepEqual(models,['gpt-5.4-mini','gpt-5.4-mini']);
});
