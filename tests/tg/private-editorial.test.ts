import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createPrivateEditorialJob} from '../../src/lib/tg/private-editorial';
import {runProductionJob,recordProductionFailure,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {editorialFixture} from './editorial-fixture';
import {approvalIsBound,createAiApproval,createEditorialApproval} from '../../src/lib/tg/review';
import {scriptReviewFixture,qualityFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {parseAgentSchedule,agentDecision} from '../../src/lib/tg/agent-schedule';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import {EDITORIAL_CONSUMPTION_LIMITS} from '../../src/lib/tg/consumption';
import type {TgJob} from '../../src/lib/tg/types';
const now=new Date('2026-10-28T12:00:00Z');
async function setup(t:TestContext){
 const keys=['TG_PUBLISH_ENABLED','PODCAST_SPEECH_ENABLED','TG_ARTIFACT_DIR','TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY'] as const,prior=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_PUBLISH_ENABLED:'false',PODCAST_SPEECH_ENABLED:'false',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 const root=await mkdtemp(path.join(os.tmpdir(),'cdaily-private-'));
 t.after(async()=>{keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]);await rm(root,{recursive:true,force:true});});
 return root;
}
function fixture(){const j=editorialFixture(now);j.product={...j.product,productionTime:'06:45',publishTime:'08:15',textReviewMode:'manual',productionMode:'full'};j.assets=[];j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);return j;}
test('file-only private job preserves the configuration, clock and attempt counts and rejects a second invocation',async t=>{
 const root=await setup(t),p=fixture().product,original=JSON.stringify(p),session=await createPrivateEditorialJob(root,p,now);
 try{
  assert.deepEqual(session.job.product,p);assert.equal(JSON.stringify(p),original);assert.equal(session.job.date,'2026-10-28');
  assert.equal(session.job.privateEditorial!.deadline,'2026-10-28T14:00:00.000Z');assert.equal(session.job.privateEditorial!.publicationEligible,false);
  assert.notEqual(session.job.id,fixture().id);assert.match(session.directory,/\.tg-artifacts\/private-editorial\/2026-10-28\/[a-f0-9]{24}$/u);
  await assert.rejects(createPrivateEditorialJob(root,p,now),{code:'EEXIST'});
  const one=await session.beginAttempt();assert.equal(one.attempts,1);
  await session.checkpoint('verifying',{editorialRepairs:2},'Fixture persistent counters');
  await session.checkpoint('queued',{nextProductionAttemptAt:now.toISOString()},'Fixture technical retry');
  assert.equal((await session.beginAttempt()).attempts,2);assert.equal((await session.readJob()).editorialRepairs,2);
  await session.checkpoint('queued',{},'Third attempt');assert.equal((await session.beginAttempt()).attempts,3);
  await session.checkpoint('queued',{},'Transient failure');assert.equal((await session.beginAttempt()).attempts,4);
  assert.deepEqual(EDITORIAL_CONSUMPTION_LIMITS,{requests:80,inputTokens:1600000,outputTokens:150000});
 }finally{await session.release();}
});
test('private correction after a legacy internal stop preserves the diary and invalidates old verdicts',async t=>{
 const root=await setup(t),base=fixture(),session=await createPrivateEditorialJob(root,base.product,now);
 const ledger='{"kind":"phase","operation":"B"}\n',journal=path.join(session.directory,'provider-calls.jsonl');
 const patchDirectory=path.join(session.directory,'bozza-corretta'),patchFile=path.join(patchDirectory,'patch.json');
 const before=base.script!.title,after=before+' · Italia';
 let failed:TgJob;
 try{
  await session.beginAttempt();
  await session.checkpoint('failed',{script:base.script,research:base.research,scriptReview:{...base.scriptReview!,passed:false},
   technicalFailure:{kind:'permanent',retryable:false,code:'editorial_budget_limit',at:now.toISOString(),attempt:1}},'Legacy stop');
  await writeFile(journal,ledger);
  await mkdir(patchDirectory);
  await writeFile(patchFile,JSON.stringify({baseSha256:scriptDigest(base.script!),changes:[{target:'title',before,after}]}));
  failed=await session.readJob();
 }finally{await session.release();}
 const resumed=await createPrivateEditorialJob(root,base.product,now,failed.id,false,true);
 try{
  const next=await resumed.beginAttempt();
  assert.equal(next.script!.title,after);assert.equal(next.attempts,2);
  assert.equal(next.scriptReview,undefined);assert.equal(next.audit,undefined);assert.equal(next.textApproval,undefined);
  assert.equal(await readFile(journal,'utf8'),ledger);
  assert.deepEqual(JSON.parse(await readFile(path.join(resumed.directory,`session-before-resume-${failed.revision}.json`),'utf8')),failed);
 }finally{await resumed.release();}
});
test('private persistence rejects media, approval, publication, altered identity and counters',async t=>{
 const root=await setup(t),session=await createPrivateEditorialJob(root,fixture().product,now);
 try{
  for(const state of ['ready','voicing','rendering','published','needs_review'] as const)await assert.rejects(session.checkpoint(state,{},'Forbidden'),/non consentita/);
  for(const data of [{attempts:0},{textApproval:{}},{approvedAt:now.toISOString()},{assets:[{name:'portrait.mp4'}]},{privateEditorial:{}},{publicationPlan:{}}])await assert.rejects(session.checkpoint('verifying',data as Partial<TgJob>,'Forbidden'),/non consentita/);
  const j=await session.readJob();j.product.productionTime='07:30';await writeFile(path.join(session.directory,'session.json'),JSON.stringify(j));await assert.rejects(session.readJob(),/alterato/);
 }finally{await session.release();}
});
test('only the pending factual check can resume from the same private budget stop',async t=>{
 const root=await setup(t),base=fixture(),session=await createPrivateEditorialJob(root,base.product,now);
 const journal=path.join(session.directory,'provider-calls.jsonl'),ledger='{"kind":"phase","operation":"B"}\n';
 let failed:TgJob;
 try{
  await session.beginAttempt();
  await session.checkpoint('failed',{script:base.script,research:base.research,scriptReview:base.scriptReview,issues:['Old token estimate'],
   technicalFailure:{kind:'permanent',retryable:false,code:'editorial_budget_limit',at:now.toISOString(),attempt:1}},'Fixture budget stop');
  await writeFile(journal,ledger);
  failed=await session.readJob();
 }finally{await session.release();}
 const resumed=await createPrivateEditorialJob(root,base.product,now,failed.id);
 try{
  const next=await resumed.beginAttempt();
  assert.equal(next.attempts,2);assert.deepEqual(next.script,failed.script);assert.deepEqual(next.scriptReview,failed.scriptReview);
  assert.deepEqual(next.privateEditorial,failed.privateEditorial);assert.equal(next.technicalFailure,undefined);
  assert.equal(await readFile(journal,'utf8'),ledger);
  assert.deepEqual(JSON.parse(await readFile(path.join(resumed.directory,`session-before-resume-${failed.revision}.json`),'utf8')),failed);
 }finally{await resumed.release();}
 await assert.rejects(createPrivateEditorialJob(root,base.product,now,failed.id),/Ripresa consentita/);
});
test('a limited review can resume the original draft after narrative fallback without resetting its failed A',async t=>{
 const root=await setup(t),base=fixture(),session=await createPrivateEditorialJob(root,base.product,now);
 const audit={...base.audit!,passed:false,issues:['Rilevata una data da verificare']};
 const narrativeRevision={version:1 as const,status:'fallback' as const,originalScript:base.script!,originalSha256:scriptDigest(base.script!)};
 try{
  await session.beginAttempt();
  await session.checkpoint('blocked',{script:base.script,research:base.research,audit,narrativeRevision,issues:['Operazione tg_script_review_b non consentita in questa verifica limitata']},'Paused review');
  await writeFile(path.join(session.directory,'provider-calls.jsonl'),'{"kind":"phase","operation":"A"}\n');
 }finally{await session.release();}
 await assert.rejects(createPrivateEditorialJob(root,base.product,now,session.job.id),/Ripresa consentita/);
 const resumed=await createPrivateEditorialJob(root,base.product,now,session.job.id,true);
 try{
  const next=await resumed.beginAttempt();
  assert.equal(next.attempts,2);assert.deepEqual(next.audit,audit);assert.deepEqual(next.narrativeRevision,narrativeRevision);
  assert.equal(next.textApproval,undefined);assert.deepEqual(next.assets,[]);
 }finally{await resumed.release();}
});
test('same production runner: a started same-day job and an explicit private copy can finish outside start hours without provider or media calls',async t=>{
 const root=await setup(t);t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 t.mock.method(globalThis,'fetch',async()=>{throw Error('No network permitted for this positive fixture');});
 const base=fixture(),session=await createPrivateEditorialJob(root,base.product,now);process.env.TG_ARTIFACT_DIR=path.dirname(session.directory);
 try{
  await session.beginAttempt();base.id=session.job.id;base.privateEditorial=session.job.privateEditorial;base.attempts=1;
  await session.checkpoint('verifying',{research:base.research,script:base.script,audit:base.audit,scriptReview:base.scriptReview},'Synthetic positive technical snapshot');
  const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:session.readJob,checkpoint:session.checkpoint};
  await runProductionJob(await session.readJob(),[],runtime);await saveProductionDiagnostics(base.id,runtime);
  const result=await session.readJob();assert.equal(result.state,'editorial_ready');assert.equal(result.textApproval,undefined);assert.equal(result.approvedAt,undefined);assert.deepEqual(result.assets,[]);
  assert.equal(result.audit!.scriptSha256,result.scriptReview!.scriptSha256);
  const report=JSON.parse(await readFile(path.join(session.directory,'editorial-consumption.json'),'utf8'));assert.equal(report.requests,0);assert.equal(report.manualApprovalPending,true);
  assert.equal(report.budgetAccounting.requestLimitsEnforced,false);assert.equal(report.budgetAccounting.tokenLimitsEnforced,false);
  const ordinary=structuredClone(base);delete ordinary.privateEditorial;
  await runProductionJob(ordinary,[],{...runtime,readJob:async()=>ordinary,checkpoint:async(state,data)=>{Object.assign(ordinary,data,{state});}});
  assert.equal(ordinary.state,'editorial_ready','The configured start window does not abandon an already started same-day job');
  await assert.rejects(runProductionJob(base,[],{...runtime,media:{voice:async()=>{throw Error('forbidden');},render:async()=>[]}}),/porte multimediali/);
 }finally{await session.release();}
});
test('both reviewers must validate the final hash in private too; a negative verdict never reaches manual readiness',async t=>{
 await setup(t);const j=fixture();j.audit=undefined;j.scriptReview=undefined;j.editorialRepairs=3;
 j.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:now.toISOString(),deadline:new Date(now.getTime()+7200000).toISOString()};
 const forbidden=async():Promise<never>=>{throw Error('No research, rewrite or media in this fixture');};
 const ports:TgProductionPorts={privateEditorial:j.privateEditorial,editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,editorialReady:forbidden,checkpoint:async(state,data)=>{Object.assign(j,data,{state});},
  verifyPair:async(r,s)=>({audit:{...fixture().audit!,passed:false,issues:['Unsupported fact'],scriptSha256:scriptDigest(s),freshness:freshnessFixture(r,s,now)},scriptReview:scriptReviewFixture(j.product,j.date,r,s,now)})};
 await produceTg(j,'[]',ports);assert.equal(j.state,'blocked');assert.equal(j.assets.length,0);
 for(const patch of [{privateEditorial:undefined},{editorialOnly:false}])await assert.rejects(produceTg(j,'[]',{...ports,...patch}),/non isolata/);
 const future=structuredClone(j);future.privateEditorial!.startedAt=new Date(now.getTime()+3600000).toISOString();await assert.rejects(produceTg(future,'[]',{...ports,privateEditorial:future.privateEditorial}),/non isolata/);
 assert.equal(approvalIsBound(j),false);assert.throws(()=>createAiApproval(j),/privata/);
 assert.throws(()=>createEditorialApproval(j,{}),/privata/);
});
for(const completedB of [false,true])test(`same production runner: technical quota in A, completed B=${completedB}, no revision, approval or media`,async t=>{
 const root=await setup(t);t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const base=fixture(),session=await createPrivateEditorialJob(root,base.product,now);process.env.TG_ARTIFACT_DIR=path.dirname(session.directory);let requests=0;
 t.mock.method(globalThis,'fetch',async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  requests++;const req=JSON.parse(String(init?.body));
  if(req.tools){const url=`https://www.ansa.it/fixture-${requests}`;return Response.json({status:'completed',model:'mock-model',usage:{input_tokens:10,output_tokens:5},output:[{type:'web_search_call',action:{sources:[{url,title:'Fixture source'}]}},{type:'message',content:[{type:'output_text',text:`Fixture evidence ${url}`,annotations:[{type:'url_citation',url,title:'Fixture source'}]}]}]});}
  if(completedB&&req.text?.format?.name==='tg_script_review_b')return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({issues:[],quality:qualityFixture(),checks:{coherence:true,impartiality:true,opening:true,closing:true,coverage:true},clauses:Object.fromEntries(base.script!.sentences.map((_,i)=>[`sentence_${i}`,{content:true,form:true,delivery:true,reason:'Synthetic complete judgement for persistence regression only.'}]))})}]}]});
  return Response.json({error:{code:'insufficient_quota',message:'Insufficient quota'}},{status:429});
 });
 try{
  await session.beginAttempt();await session.checkpoint('verifying',{research:base.research,script:base.script},'Synthetic source-bound script');
  const job=await session.readJob(),runtime={signal:new AbortController().signal,editorialOnly:true,readJob:session.readJob,checkpoint:session.checkpoint};
  let failure:unknown;try{await runProductionJob(job,[],runtime);}catch(error){failure=error;}assert.equal(classifyProviderFailure(failure).kind,'credits_exhausted');await recordProductionFailure(job,failure,runtime);
  await saveProductionDiagnostics(job.id,runtime);const result=await session.readJob();assert.equal(result.state,'failed');assert.equal(result.technicalFailure!.kind,'credits_exhausted');assert.equal(result.editorialRepairs,0);assert.equal(result.attempts,1);assert.equal(result.nextProductionAttemptAt,undefined);
  assert.equal(result.editorialRecovery!.notice!.recoverable,false);
  assert.equal(result.audit,undefined);assert.equal(result.textApproval,undefined);assert.deepEqual(result.assets,[]);
  if(completedB){assert.equal(result.scriptReview!.passed,true);assert.equal(result.scriptReview!.scriptSha256,scriptDigest(base.script!));}else assert.equal(result.scriptReview,undefined);
  const report=JSON.parse(await readFile(path.join(session.directory,'editorial-consumption.json'),'utf8'));assert.equal(report.requests,requests);assert.equal(report.byOperation.tg_web_evidence.requests,base.research!.stories.length);assert.equal(report.webSearchCalls,base.research!.stories.length);
  const selection=JSON.parse(await readFile(path.join(session.directory,'selection-report.json'),'utf8'));assert.equal(selection.state,'failed');assert.ok(Array.isArray(selection.editorialExclusions));
 }finally{await session.release();}
});
test('private runs keep their own permit while the ordinary calendar starts at 06:00',async()=>{
 const raw=await readFile('config/tg/daily-agent.json','utf8'),plan=parseAgentSchedule(JSON.parse(raw));
 assert.equal(plan.product.productionTime,'06:00');assert.equal(plan.product.timezone,'Europe/Rome');
 const earlyStart=new Date('2026-11-21T05:00:00Z');
 assert.equal(agentDecision(plan,earlyStart).due,true);
 const archivedPlan={...plan,product:{...plan.product,productionTime:'06:45',publishTime:'08:15'}};
 assert.equal(agentDecision(archivedPlan,now).reason,'closed');
});
