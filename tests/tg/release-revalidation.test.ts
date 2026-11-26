import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {editorialConsumptionGuard,editorialConsumption} from '../../src/lib/tg/consumption';
import {editorialFixture} from './editorial-fixture';

test('restricted release validation cannot send a writer request or spend a request reservation',async t=>{
 const now=new Date('2026-10-28T12:00:00Z'),root=await mkdtemp(path.join(os.tmpdir(),'daily-release-'));
 const keys=['TG_ARTIFACT_DIR','TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY'],old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_ARTIFACT_DIR:root,TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 t.after(async()=>{keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);await rm(root,{recursive:true,force:true})});
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});let network=0;
 t.mock.method(globalThis,'fetch',async()=>{network++;throw Error('No provider or network in regression tests')});
 const job=editorialFixture(now);delete job.script;delete job.audit;delete job.scriptReview;
 await assert.rejects(runProductionJob(job,[],{signal:new AbortController().signal,editorialOnly:true,allowedProviderOperations:[],verificationCacheScope:'release-test',readJob:async()=>job,checkpoint:async(state,data)=>{Object.assign(job,data,{state})}}),/non consentita/u);
 const records=(await readFile(path.join(root,job.id,'provider-calls.jsonl'),'utf8')).trim().split('\n').map(s=>JSON.parse(s));
 assert.equal(network,0);assert.equal(records.some(r=>r.kind==='provider'),false);assert.equal(records.findLast(r=>r.kind==='budget-accounting').requests,0);
});

test('the final video check is counted and cannot exceed the unchanged request limit',()=>{
 const meta={callId:'one',operation:'tg_final_video_review',model:'gpt-5.4-mini',maxOutputTokens:3000,toolInputTokenReserve:200000,requestBytes:{instructions:100,input:200,schema:100}};
 const guard=editorialConsumptionGuard([],{requests:1,inputTokens:300000,outputTokens:3000});guard.before(meta);
 const event={...meta,startedAt:'2026-11-15T15:00:00Z',finishedAt:'2026-11-15T15:00:01Z',durationMs:1000,ok:true,attempt:1,inputTokens:100,outputTokens:10};
 guard.record(event);assert.equal(guard.snapshot().requests,1);assert.throws(()=>guard.before({...meta,callId:'two'}),/limite/u);
 assert.equal(editorialConsumption([{kind:'provider',...event}]).requests,1);
});
