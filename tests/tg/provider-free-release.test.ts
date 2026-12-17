import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {EventEmitter} from 'node:events';
import ts from 'typescript';
import {checkedDailyFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';
import {parseAgentSchedule,agentDecision} from '../../src/lib/tg/agent-schedule';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {completeCheckedMediaRelease} from '../../src/lib/tg/pipeline';
import {approvalIsBound,publicationAuditIsCurrent} from '../../src/lib/tg/review';
import {canFinalizeDailyRelease,finalizeCurrentDailyRelease} from '../../src/lib/tg/release-completion';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import type {TgJob,TgState} from '../../src/lib/tg/types';

const initial=new Date('2026-12-11T05:55:00Z'),at=new Date('2026-12-11T06:35:00Z');
const rawPlan=readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8');
const plan=parseAgentSchedule(JSON.parse(rawPlan));delete plan.product.editorialMode; // Explicit legacy AI-release fixture.
const persist=(job:TgJob)=>async(state:TgState,data:Partial<TgJob>)=>{
 for(const[key,value]of Object.entries(data))if(value===undefined)delete(job as unknown as Record<string,unknown>)[key];
 Object.assign(job,data,{state});
};
async function fixture(){
 const job=checkedDailyFixture(initial,plan.product);job.state='reviewing';
 delete job.review;delete job.approvedAt;delete job.publicationPlan;
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,initial.toISOString()]));
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 let saved:TgJob|undefined;
 const audit={...structuredClone(job.audit!),checkedAt:at.toISOString(),freshness:{...freshnessFixture(job.research!,job.script!,at),evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]))}};
 await completeCheckedMediaRelease(job,[],{now:()=>at,audit:async()=>audit,checkpoint:async(state,data)=>{
  await persist(job)(state,data);
  // This is the actual persisted boundary between positive A and approval.
  if(state==='reviewing'&&data.releaseFreshness?.status==='passed')saved=structuredClone(job);
 }});
 assert.equal(job.state,'ready');assert.ok(saved);return saved;
}
const frozen=(job:TgJob)=>JSON.stringify(['script','audit','scriptReview','manifest','assets','finalReview','releaseFreshness','attempts'].map(key=>job[key as keyof TgJob]));

test('the current passed checkpoint has a separate finalize phase and needs no provider ports',async()=>{
 const job=await fixture(),before=frozen(job);
 assert.equal(agentDecision(plan,at,job).due,true);assert.equal(macProductionStage(job.product,job,at),'finalize');
 await finalizeCurrentDailyRelease(job,[],{signal:new AbortController().signal,now:()=>at,readJob:async()=>structuredClone(job),checkpoint:persist(job)});
 assert.equal(job.state,'ready');assert.equal(approvalIsBound(job,{},at),true);assert.equal(frozen(job),before);
});
test('stale A and changed or negative proofs never gain provider-free admission',async()=>{
 const base=await fixture(),stale=new Date(at.getTime()+6*60_000);
 assert.equal(macProductionStage(base.product,base,stale),'release');assert.equal(canFinalizeDailyRelease(base,stale),false);
 for(const mutate of [
  (j:TgJob)=>{j.assets[0].sha256='f'.repeat(64);},
  (j:TgJob)=>{j.finalReview!.passed=false;},
  (j:TgJob)=>{j.audit!.passed=false;},
  (j:TgJob)=>{j.releaseFreshness!.status='unavailable';},
  (j:TgJob)=>{j.product.textReviewMode='manual';},
  (j:TgJob)=>{j.manifest!.demo=true;},
  (j:TgJob)=>{j.manifest!.historicalRehearsal={kind:'historical-private',publicationEligible:false,
   sourceJobId:j.id,sourceRevision:1,date:j.date,scriptSha256:'a'.repeat(64),scoreSha256:'b'.repeat(64),sourceSnapshotSha256:'c'.repeat(64),
   originalACheckedAt:initial.toISOString(),originalBCheckedAt:initial.toISOString(),approvedAt:initial.toISOString(),reviewer:'Synthetic offline fixture',privateJobId:j.id,artifactRoot:'/synthetic-private'};},
  (j:TgJob)=>{j.product.productionMode='editorial';},
  (j:TgJob)=>{j.product.programme='ma-quindi';},
  (j:TgJob)=>{j.product.siteFirst=false;},
  (j:TgJob)=>{j.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:initial.toISOString(),deadline:at.toISOString()};},
  (j:TgJob)=>{j.technicalFailure={kind:'unknown',retryable:false,at:at.toISOString(),attempt:j.attempts};},
 ]){const changed=structuredClone(base);mutate(changed);assert.equal(canFinalizeDailyRelease(changed,at),false);}
 assert.equal(canFinalizeDailyRelease(base,new Date('2026-12-12T06:35:00Z')),false);
});
test('expiry after claim and at the ready checkpoint preserves passed inputs and queues a technical retry',async()=>{
 for(const expiresAtRead of [1,2]){
  const job=await fixture(),before=frozen(job);let reads=0,clock=at;
  await finalizeCurrentDailyRelease(job,[],{signal:new AbortController().signal,now:()=>clock,readJob:async()=>{
   if(++reads===expiresAtRead)clock=new Date(at.getTime()+6*60_000);return structuredClone(job);
  },checkpoint:persist(job)});
  assert.equal(job.state,'queued');assert.equal(job.approvedAt,undefined);assert.equal(frozen(job),before);
  assert.equal(job.releaseFreshness!.status,'passed');assert.match(job.issues[0],/Attualità scaduta/u);
  assert.equal(job.nextProductionAttemptAt,new Date(clock.getTime()+60_000).toISOString());
 }
});
test('a changed persisted identity blocks approval while retaining the current file receipts',async()=>{
 const job=await fixture();let reads=0;
 await finalizeCurrentDailyRelease(job,[],{signal:new AbortController().signal,now:()=>at,readJob:async()=>{
  if(++reads===2)job.assets[0].sha256='f'.repeat(64);return structuredClone(job);
 },checkpoint:persist(job)});
 assert.equal(job.state,'blocked');assert.equal(job.approvedAt,undefined);assert.equal(job.assets[0].sha256,'f'.repeat(64));
 assert.equal(job.releaseFreshness!.status,'passed');assert.match(job.issues[0],/Pacchetto o controlli cambiati/u);
});
test('a concurrent terminal or waiting checkpoint is never overwritten by the completion port',async()=>{
 for(const state of ['cancelled','published','ready','blocked','failed','needs_review','editorial_ready'] as const){
  const job=await fixture();let reads=0,writes=0;
  await finalizeCurrentDailyRelease(job,[],{signal:new AbortController().signal,now:()=>at,readJob:async()=>{
   if(++reads===2){job.state=state;job.issues=['Concurrent checkpoint retained'];if(state==='cancelled'){delete job.script;delete job.manifest;job.assets=[];}}return structuredClone(job);
  },checkpoint:async()=>{writes++;}});
  assert.equal(writes,0);assert.equal(job.state,state);assert.deepEqual(job.issues,['Concurrent checkpoint retained']);
 }
});
test('abort during either persisted read cannot commit approval or any other checkpoint',async()=>{
 for(const abortAtRead of [1,2]){
  const job=await fixture(),before=structuredClone(job),abort=new AbortController();let reads=0,writes=0;
  await assert.rejects(finalizeCurrentDailyRelease(job,[],{signal:abort.signal,now:()=>at,readJob:async()=>{
   if(++reads===abortAtRead)abort.abort();return structuredClone(job);
  },checkpoint:async()=>{writes++;}}),{name:'AbortError'});
  assert.equal(writes,0);assert.deepEqual(job,before);
 }
});

/** Execute actual command entries; all DB, filesystem and process ports are in memory. */
async function controller(job:TgJob,mode='ai',clock=at){
 const file=new URL('../../scripts/tg/daily-agent.ts',import.meta.url),require=createRequire(file);
 let done!:()=>void;const finished=new Promise<void>(resolve=>{done=resolve;});
 const spawned:string[][]=[],writes=new Map<string,unknown>(),logs:string[]=[],processFixture={argv:['node',file.pathname,'tick'],env:{TG_MEDIA_REVIEW_MODE:mode,OPENAI_API_KEY:''},pid:1,exitCode:0};
 const query={lean:async()=>({...job,_id:{toString:()=>job.id}})};
 const mocks:Record<string,unknown>={
  'node:fs/promises':{readFile:async()=>rawPlan,mkdir:async()=>{},writeFile:async(name:string,value:unknown)=>{writes.set(name,value);},rename:async()=>{}},
  'node:child_process':{spawn(_file:string,args:string[]){spawned.push(args);job.state='ready';const child=new EventEmitter() as EventEmitter&{stdout?:EventEmitter};child.stdout=new EventEmitter();setImmediate(()=>child.emit('close',0));return child;}},
  '../../src/lib/mongodb':{connectToDatabase:async()=>{}},
  '../../src/models/tg/TgEdition':{TgEditionModel:{findOne:()=>({lean:async()=>({product:job.product})})}},
  '../../src/models/tg/TgRun':{TgRunModel:{findOne:()=>query,findById:()=>({lean:()=>({orFail:async()=>job})})}},
  '../../src/models/tg/TgController':{TgControllerModel:{updateOne:async()=>({})}},
  '../../src/lib/tg/store':{serializeJob:(value:TgJob)=>structuredClone({...value,_id:undefined}),queueEdition:async()=>assert.fail('No new edition'),resumeEditorialJob:async()=>assert.fail('No editorial resume')},
  '../../src/lib/tg/alex2-config':{alex2ConfigStatus:()=>assert.fail('No speech config required')},
  '../../src/lib/tg/alex2-proof':{alex2SynthesisVerified:()=>false},
  mongoose:{__esModule:true,default:{disconnect:async()=>{done();}}},
 };
 const FixedDate=class extends Date{constructor(value?:string|number){super(value??clock.getTime());}static now(){return clock.getTime();}};
 const mod={exports:{}};runInNewContext(ts.transpileModule(readFileSync(file,'utf8').replaceAll('import.meta.url',JSON.stringify(file.href)),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,
  {module:mod,exports:mod.exports,require:(name:string)=>mocks[name]??require(name),Date:FixedDate,process:processFixture,console:{log:(v:unknown)=>logs.push(String(v))},setInterval,clearInterval,setImmediate,Buffer,URL});
 await finished;return{spawned,logs,writes,exitCode:processFixture.exitCode};
}
test('the actual Daily controller allows a current receipt without a key and isolates the worker command',async()=>{
 const job=await fixture(),result=await controller(job);
 assert.equal(result.exitCode,0,result.logs.join('\n'));assert.equal(result.spawned.length,1);
 for(const flag of ['--finalize-release','--approved-daily','--once','--no-schedule','--no-publish'])assert.ok(result.spawned[0].includes(flag));
 assert.equal(JSON.parse(result.logs[0]).state,'ready');
});
test('the actual Daily controller still requires AI for stale evidence, manual runtime and negative video',async()=>{
 const base=await fixture();
 for(const [job,mode,clock]of [[structuredClone(base),'ai',new Date(at.getTime()+6*60_000)],[structuredClone(base),'manual',at]] as const){
  const result=await controller(job,mode,clock);assert.equal(result.exitCode,1);assert.equal(result.spawned.length,0);assert.match(JSON.parse(result.logs[0]).issue,/Ricerca AI non configurata/u);
 }
 const negative=structuredClone(base);negative.finalReview!.passed=false;
 const result=await controller(negative);assert.equal(result.exitCode,1);assert.equal(result.spawned.length,0);
 assert.equal(publicationAuditIsCurrent(base,at),true);
});

async function worker(job:TgJob,args=['--once','--job='+job.id,'--no-schedule','--no-publish','--approved-daily','--finalize-release'],mode='ai'){
 const file=new URL('../../scripts/tg/worker.ts',import.meta.url),require=createRequire(file);
 let done!:()=>void;const finished=new Promise<void>(resolve=>{done=resolve;});
 let forbiddenCalls=0,released=0;const logs:string[]=[];
 const forbidden=()=>{forbiddenCalls++;throw Error('No provider/media/config/production adapter permitted');};
 const query={lean(){return this;},orFail:async()=>structuredClone(job)};
 const run={...job,_id:{toString:()=>job.id},leaseUntil:new Date(at.getTime()+120_000),toObject:()=>structuredClone(job)};
 const mocks:Record<string,unknown>={
  '../../src/lib/tg/production-runner':{runProductionJob:forbidden,recordProductionFailure:forbidden,saveProductionDiagnostics:async()=>{}},
  '../../src/models/tg/TgWorker':{TgWorkerModel:{updateOne:async()=>({}),deleteOne:async()=>({})}},
  '../../src/models/tg/TgRun':{TgRunModel:{findById:()=>query,updateMany:async()=>({}),updateOne:async()=>{released++;return{};}}},
  '../../src/lib/mongodb':{connectToDatabase:async()=>{}},
  '../../src/lib/tg/store':{claimJob:async()=>({run,owner:'synthetic-owner'}),checkpoint:async(_id:string,_owner:string,state:TgState,data:Partial<TgJob>)=>persist(job)(state,data),products:async()=>[],queueEdition:forbidden,renewLeaseUntil:forbidden,serializeJob:(value:TgJob)=>structuredClone(value),ACTIVE_STATES:[],AUTOMATIC_DAILY_SITE_RUN:{}},
  '../../src/lib/tg/worker-lease':{watchWorkerLease:()=>({signal:new AbortController().signal,stop(){}})},
  '../../src/lib/tg/final-review':{reviewFinalVideo:forbidden},
  '../../src/lib/tg/final-review-media':{reconcileRenderedCaptions:forbidden},
  '../../src/lib/tg/media':{synthesize:forbidden,renderMedia:forbidden},
  '../../src/lib/podcast/speech':{publicPodcastSpeechConfig:forbidden},
  '../../src/lib/tg/history':{loadPublishedHistory:async()=>[]},
  '../../src/lib/tg/publishing':{publishReadyTg:forbidden},
  '../../src/lib/tg/edition-text-files':{saveEditionTexts:forbidden},
  '../../src/lib/tg/alex2-config':{alex2Config:forbidden,alex2ConfigDigest:forbidden},
  '../../src/lib/tg/daily-cover-artifacts':{recordCoverInputs:forbidden},
  '../../src/lib/tg/artifacts':{inspectArtifact:forbidden},
  mongoose:{__esModule:true,default:{disconnect:async()=>{done();}}},
 };
 const mod={exports:{}};const source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const processFixture={argv:['node',file.pathname,...args],env:{TG_WORKER_ENABLED:'true',TG_MEDIA_REVIEW_MODE:mode,TG_AUTOMATIC_REVIEW_ENABLED:'true',OPENAI_API_KEY:'',TG_AI_ENABLED:'false',PODCAST_AI_ENABLED:'false'},on(){},exitCode:0};
 runInNewContext(source,{module:mod,exports:mod.exports,require:(name:string)=>mocks[name]??require(name),Date,AbortController,AbortSignal,Buffer,setInterval,clearInterval,setTimeout,clearTimeout,process:processFixture,console:{log:(v:unknown)=>logs.push(String(v)),error:(v:unknown)=>logs.push(String(v))}});
 await finished;return{forbiddenCalls,released,logs,exitCode:processFixture.exitCode};
}
test('the actual isolated worker finalizes with no key or enabled AI/media adapters and releases its lease',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const job=await fixture(),before=frozen(job),result=await worker(job);
 assert.equal(result.forbiddenCalls,0,result.logs.join('\n'));assert.equal(result.released,1);assert.equal(job.state,'ready');
 assert.equal(approvalIsBound(job,{},at),true);assert.equal(frozen(job),before);
});
test('the actual worker handles post-claim expiry without provider fallback or a completed negative',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()+6*60_000});
 const job=await fixture(),before=frozen(job),result=await worker(job);
 assert.equal(result.forbiddenCalls,0,result.logs.join('\n'));assert.equal(result.released,1);assert.equal(job.state,'queued');
 assert.equal(job.approvedAt,undefined);assert.equal(frozen(job),before);assert.equal(job.releaseFreshness!.status,'passed');
});
test('the actual worker rejects a finalize flag outside the isolated automatic AI command',async()=>{
 const base=await fixture();
 for(const missing of ['--approved-daily','--once','--no-schedule','--no-publish']){
  const args=['--once','--job='+base.id,'--no-schedule','--no-publish','--approved-daily','--finalize-release'].filter(arg=>arg!==missing);
  await assert.rejects(worker(structuredClone(base),args),/Daily|isolato/u);
 }
 await assert.rejects(worker(structuredClone(base),undefined,'manual'),/Daily AI isolato/u);
});

test('the actual Mac finalize branch skips absent AI/voice/browser/ffmpeg prerequisites and rendering',async()=>{
 const job=await fixture(),file=new URL('../../scripts/tg/mac-agent.mjs',import.meta.url),require=createRequire(file);
 const files=new Map<string,string>(),commands:string[][]=[];let done!:()=>void;const finished=new Promise<void>(resolve=>{done=resolve;});
 const forbidden=()=>assert.fail('No renderer, identity command, notification or detached worker');
 const mocks:Record<string,unknown>={
  'node:fs/promises':{mkdir:async()=>{},writeFile:async(name:string,value:string)=>{files.set(name,value);},readFile:async(name:string)=>{if(!files.has(name))throw Error('Missing fixture file');return files.get(name);},link:async(from:string,to:string)=>{files.set(to,files.get(from)!);},unlink:async(name:string)=>{files.delete(name);},rename:async(from:string,to:string)=>{files.set(to,files.get(from)!);files.delete(from);},access:async(name:string)=>{if(!name.endsWith('/.env.local'))throw Error('No browser or deployment configuration');}},
  'node:child_process':{execFileSync:forbidden,spawn:forbidden},
  '@playwright/test':{chromium:{executablePath:()=>'/no-browser'}},
  './mac-render-server.mjs':{macRenderServer:forbidden},
  './mac-editorial-alert.mjs':{notifyEditorialStop:forbidden},
  './mac-process.mjs':{macCommandFailure:()=>undefined,runMacCommand:async(_file:string,args:string[])=>{
   commands.push(args);
   if(args.includes('preflight'))return JSON.stringify({decision:{due:true,date:job.date},stage:macProductionStage(job.product,job,at),currentEdition:{state:job.state}});
   if(args.includes('tick'))return '{}';
   if(args.includes('status'))return JSON.stringify({currentEdition:{state:'ready'}});
   return forbidden();
  }},
  './mac-site-handoff.mjs':{handoffReviewedEdition:async()=>({state:'ready',date:job.date}),verifyPublicDaily:forbidden},
  './mac-after-daily.mjs':{afterDaily:forbidden,queueDailyShorts:forbidden,queueDailyCovers:forbidden,queueMaQuindi:forbidden},
 };
 const source=readFileSync(file,'utf8').replaceAll('import.meta.url',JSON.stringify(file.href));
 const code=ts.transpileModule(source,{compilerOptions:{allowJs:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const mod={exports:{}};const logs:string[]=[];await runInNewContext('(async()=>{'+code+'})()',{module:mod,exports:mod.exports,require:(name:string)=>mocks[name]??require(name),process:{argv:['node',file.pathname,'tick'],env:{OPENAI_API_KEY:''},platform:'darwin',versions:{node:'22.0.0'},pid:12345,execPath:'/node',once(){}},AbortController,Date,URL,console:{log:(value:unknown)=>{logs.push(String(value));done();},error:(value:unknown)=>{logs.push(String(value));done();}}});
 await finished;assert.equal(JSON.parse(logs[0]).state,'ready');assert.equal(commands.length,3);
 assert.equal(commands.filter(args=>args.includes('tick')).length,1);
 assert.ok(commands.every(args=>!args.some(arg=>/identity|render|voic/u.test(arg))));
});
