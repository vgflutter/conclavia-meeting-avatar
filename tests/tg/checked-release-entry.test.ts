import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';
import {checkedDailyFixture} from './editorial-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {beginReleaseFreshness,canResumeInterruptedRelease} from '../../src/lib/tg/release-freshness';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {createAiApproval} from '../../src/lib/tg/review';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import {recordProductionFailure,type ProductionRuntime} from '../../src/lib/tg/production-runner';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {EditorialBudgetError} from '../../src/lib/tg/consumption';
import type {TgJob,TgState} from '../../src/lib/tg/types';
import type {TgProductionPorts} from '../../src/lib/tg/pipeline';

const at=new Date('2026-12-11T06:35:00Z'),initial=new Date('2026-12-11T05:55:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));
function deferred<T>(){let resolve!:(value:T)=>void;const promise=new Promise<T>(yes=>{resolve=yes;});return{promise,resolve};}
function fixture(interrupted=false){
 const job=checkedDailyFixture(initial,product);job.state=interrupted?'reviewing':'needs_review';
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,initial.toISOString()]));
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 if(interrupted)job.releaseFreshness=beginReleaseFreshness(job,at);
 return job;
}

/** Execute the real entry, replacing DB/files/providers with in-memory ports. */
type EntryRecord=TgJob&{leaseUntil?:Date;leaseOwner?:string};
function entry(name:'complete-site-release'|'revalidate-site',job:TgJob,options:{failure?:Error;hold?:boolean;brokenAsset?:boolean;renewFailure?:boolean;
 afterUpload?:boolean;shutdown?:'SIGINT'|'SIGTERM';beforeFailure?:(record:EntryRecord)=>void;cancelBeforeCommit?:boolean}={}){
 const file=new URL(`../../scripts/tg/${name}.ts`,import.meta.url),require=createRequire(file);
 const started=deferred<ProductionRuntime>(),finished=deferred<void>(),done=deferred<void>();
 let record:EntryRecord=structuredClone(job),renewals=0,voiceReads=0,runs=0;
 const handlers=new Map<string,()=>void>();
 const errors:string[]=[],writes=new Map<string,string>();
 const checkpoint=async(state:TgState,data:Partial<TgJob>)=>{for(const[key,value]of Object.entries(data))if(value===undefined)delete(record as unknown as Record<string,unknown>)[key];Object.assign(record,data,{state});};
 const renew=async(_id?:string,owner?:string)=>{renewals++;if(owner&&(record.leaseOwner!==owner||!record.leaseUntil||record.leaseUntil.getTime()<=Date.now()))return undefined;if(options.renewFailure&&renewals===1)throw Error('Synthetic Mongo transport failure');record.leaseUntil=new Date(Date.now()+120_000);return record.leaseUntil;};
 const query={select(){return this;},lean(){return this;},async orFail(){return record;}};
 const mocks:Record<string,unknown>={
  'node:fs/promises':{async mkdir(){},async writeFile(path:string,value:string){writes.set(path,value);},async readFile(){return '{"kind":"phase","operation":"production","ok":true}\n';},async readdir(){return[];},async copyFile(){},async appendFile(){}},
  mongoose:{__esModule:true,default:{async disconnect(){done.resolve();}}},
  '../../src/lib/mongodb':{async connectToDatabase(){}},
  '../../src/models/tg/TgRun':{TgRunModel:{findById(){return query;},findOneAndUpdate(_filter:unknown,update:{$set?:Partial<EntryRecord>}){record={...record,...update.$set,revision:(record.revision??0)+1,leaseUntil:new Date(Date.now()+120_000)};return{async lean(){return record;}};},
   async updateOne(filter:{leaseOwner?:string;leaseUntil?:{$gt:Date};state?:TgState;revision?:number},update:{$set?:Partial<EntryRecord>;$unset?:Record<string,unknown>;$inc?:{revision?:number}}){
    if(options.cancelBeforeCommit&&filter.state==='reviewing'&&update.$set?.state==='ready'){record.state='cancelled';record.revision=(record.revision??0)+1;}
    if(filter.leaseOwner&&filter.leaseOwner!==record.leaseOwner||filter.leaseUntil&&!(record.leaseUntil&&record.leaseUntil>filter.leaseUntil.$gt)
     ||filter.state&&filter.state!==record.state||filter.revision!==undefined&&filter.revision!==record.revision)return{matchedCount:0};
    Object.assign(record,update.$set);for(const key of Object.keys(update.$unset??{}))delete(record as unknown as Record<string,unknown>)[key];
    record.revision=(record.revision??0)+(update.$inc?.revision??0);return{matchedCount:1};
   }}},
  '../../src/lib/tg/store':{serializeJob:(value:TgJob)=>structuredClone(value),checkpoint:async(_id:string,owner:string,state:TgState,data:Partial<TgJob>)=>{
   if(record.leaseOwner!==owner||!record.leaseUntil||record.leaseUntil.getTime()<=Date.now())throw Error('Synthetic lease lost');return checkpoint(state,data);
  },renewLease:renew,renewLeaseUntil:renew},
  '../../src/lib/tg/production-runner':{recordProductionFailure,async saveProductionDiagnostics(){},async runProductionJob(_job:TgJob,_history:unknown,runtime:ProductionRuntime){runs++;started.resolve(runtime);
   options.beforeFailure?.(record);if(options.shutdown)handlers.get(options.shutdown)?.();if(options.failure)throw options.failure;
   if(options.hold)await finished.promise;await checkpoint('ready',{issues:[]});}},
  '../../src/lib/tg/artifacts':{jobDirectory:()=>'/synthetic-artifacts',async preserveReleaseSnapshot(path:string,value:string){writes.set(path,value);},async inspectArtifact(_id:string,name:string){const asset=job.assets.find(asset=>asset.name===name)!;return{...asset,sha256:options.brokenAsset?'f'.repeat(64):asset.sha256};}},
  '../../src/lib/tg/history':{async loadPublishedHistory(){return[];}},
  '../../src/lib/tg/alex2-config':{alex2Config(){voiceReads++;throw Error('No current speech credentials in the fixture');},alex2ConfigDigest(){return job.manifest!.voiceConfigSha256;}},
 };
 const compiledModule={exports:{}};
 const source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 runInNewContext(source,{module:compiledModule,exports:compiledModule.exports,require:(name:string)=>mocks[name]??require(name),Date,AbortController,AbortSignal,Buffer,setInterval,clearInterval,setTimeout,clearTimeout,
  process:{argv:['node',file.pathname,'--job='+job.id,...(options.afterUpload?['--after-upload']:[])],env:{TG_PUBLISH_ENABLED:'false',TG_MEDIA_REVIEW_MODE:'ai'},once(event:string,listener:()=>void){handlers.set(event,listener);},exitCode:0},
  console:{log(){},error(message:unknown){errors.push(String(message));}},fetch:async()=>assert.fail('No provider request permitted')});
 return{started:started.promise,done:done.promise,finish:()=>finished.resolve(),record:()=>record,renewals:()=>renewals,voiceReads:()=>voiceReads,runs:()=>runs,errors,writes};
}

function readyFixture(){const job=fixture();return Object.assign(job,createAiApproval(job,initial,{}),{state:'ready' as const});}
const aborted=()=>Object.assign(Error('Synthetic process interruption'),{name:'AbortError'});

test('an owned after-upload shutdown or temporary failure restores an unchanged approval for the next upload tick',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 for(const shutdown of ['SIGTERM','SIGINT',undefined] as const){
  const failure=shutdown?aborted():new ProviderHttpError('Synthetic provider',503,{});
  const original=readyFixture(),run=entry('complete-site-release',original,{afterUpload:true,shutdown,failure});await run.done;
  const saved=run.record();assert.equal(run.runs(),1);assert.equal(saved.state,'ready');assert.equal(macProductionStage(product,saved,at),'upload');
  for(const key of ['script','audit','scriptReview','finalReview','manifest','assets','attempts','releaseFreshness','review','approvedAt'] as const)assert.deepEqual(saved[key],original[key]);
  assert.ok([...run.writes].some(([path,body])=>path.includes('interrupted-after-upload-')&&JSON.parse(body).processShutdownSignal===shutdown));
  const next=entry('complete-site-release',saved,{afterUpload:true});await next.done;assert.equal(next.runs(),1);assert.deepEqual(next.errors,[]);
 }
});

test('an after-upload shutdown queues a new positive round intact with backoff for the ordinary release tick',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 for(const status of ['checking','passed'] as const){
  for(const shutdown of ['SIGTERM',undefined] as const){
  const original=readyFixture(),receipt={...beginReleaseFreshness(original,at),status,
   ...(status==='passed'?{completedAt:at.toISOString(),audit:{...original.audit!,checkedAt:at.toISOString()}}:{})};
  const failure=shutdown?aborted():new ProviderHttpError('Synthetic provider',503,{});
  const run=entry('complete-site-release',original,{afterUpload:true,shutdown,failure,beforeFailure:record=>{record.releaseFreshness=receipt;}});await run.done;
  const saved=run.record();assert.equal(saved.state,'queued');assert.deepEqual(saved.releaseFreshness,receipt);
  assert.equal(saved.attempts,original.attempts);assert.equal(saved.technicalFailure?.kind,shutdown?'transport':'transient');
  if(shutdown)assert.equal(saved.technicalFailure?.code,'site_upload_process_interrupted');
  assert.ok(Date.parse(saved.nextProductionAttemptAt!)>at.getTime());assert.equal(macProductionStage(product,saved,at),'release');
  for(const key of ['script','audit','scriptReview','finalReview','manifest','assets','review','approvedAt'] as const)assert.deepEqual(saved[key],original[key]);
  }
 }
});

test('after-upload cancellation, a new negative verdict, lost ownership and changed input cannot be overwritten by shutdown recovery',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const original=readyFixture();
 const generic=entry('complete-site-release',original,{afterUpload:true,failure:aborted()});await generic.done;assert.equal(generic.record().state,'blocked');
 const cancelled=entry('complete-site-release',original,{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),beforeFailure:record=>{record.state='cancelled';}});
 await cancelled.done;assert.equal(cancelled.record().state,'cancelled');
 const negative={...beginReleaseFreshness(original,at),status:'changed' as const,completedAt:at.toISOString(),audit:{...original.audit!,passed:false,issues:['Synthetic material factual contradiction']}};
 const changed=entry('complete-site-release',original,{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),beforeFailure:record=>{
  record.state='blocked';record.releaseFreshness=negative;record.issues=[...negative.audit.issues];
 }});await changed.done;assert.equal(changed.record().state,'blocked');assert.deepEqual(changed.record().releaseFreshness,negative);assert.deepEqual(changed.record().issues,negative.audit.issues);
 const lost=entry('complete-site-release',original,{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),beforeFailure:record=>{record.leaseOwner='another-owner';}});
 await lost.done;assert.equal(lost.record().state,'reviewing');assert.equal(lost.record().leaseOwner,'another-owner');
 const input=entry('complete-site-release',original,{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),beforeFailure:record=>{record.assets[0].sha256='f'.repeat(64);}});
 await input.done;assert.notEqual(input.record().state,'ready');assert.equal(input.record().assets[0].sha256,'f'.repeat(64));
 const raced=entry('complete-site-release',original,{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),cancelBeforeCommit:true});
 await raced.done;assert.equal(raced.record().state,'cancelled','revision/state CAS must preserve a cancellation between inspection and commit');
});

test('a process shutdown cannot restore ready after the confirmed lease deadline has expired',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval','setTimeout'],now:at.getTime()});
 const run=entry('complete-site-release',readyFixture(),{afterUpload:true,shutdown:'SIGTERM',failure:aborted(),
  beforeFailure:()=>{t.mock.timers.tick(120_001);}});
 const runtime=await Promise.race([run.started,run.done.then(()=>undefined)]);assert.ok(runtime);
 await run.done;assert.equal(runtime.signal.aborted,true);assert.equal(run.record().state,'reviewing');
 assert.ok(![...run.writes.keys()].some(path=>path.includes('interrupted-after-upload-')),'an expired lease cannot authorize a recovery snapshot/commit');
});

test('the real completion entry queues a temporary interrupted check and accepts that queued checkpoint on re-entry',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const original=fixture(true),first=entry('complete-site-release',original,{failure:new ProviderHttpError('Synthetic provider',503,{})});
 await first.done;
 assert.equal(first.runs(),1);assert.equal(first.record().state,'queued');assert.equal(first.record().technicalFailure?.kind,'transient');
 assert.equal(canResumeInterruptedRelease(first.record(),at),true);assert.deepEqual(first.record().releaseFreshness,original.releaseFreshness);
 for(const key of ['script','manifest','assets','finalReview','attempts'] as const)assert.deepEqual(first.record()[key],original[key]);
 const resumed=entry('complete-site-release',first.record());await resumed.done;
 assert.equal(resumed.runs(),1,'the queued technical message cannot fail the old whitelist before the runner');
 assert.equal(resumed.record().state,'ready');assert.deepEqual(resumed.errors,[]);
});

test('negative, failed and unknown-charge release checkpoints do not acquire the new interrupted-resume permission',()=>{
 for(const status of ['passed','changed','unavailable'] as const){const job=fixture(true);job.releaseFreshness!.status=status;assert.equal(canResumeInterruptedRelease(job,at),false);}
 const receiptFailure=fixture(true);receiptFailure.releaseFreshness!.failure={kind:'unknown',retryable:false};assert.equal(canResumeInterruptedRelease(receiptFailure,at),false);
 const charge=fixture(true);charge.technicalFailure={kind:'unknown',retryable:false,code:'uncertain_charge',at:at.toISOString(),attempt:1};assert.equal(canResumeInterruptedRelease(charge,at),false);
 const tampered=fixture(true);tampered.assets[0].sha256='f'.repeat(64);assert.equal(canResumeInterruptedRelease(tampered,at),false);
});

test('the real completion catch keeps unknown, auth, credits and explicit budgets blocked without reopening the receipt',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 for(const failure of [Error('Unknown charge outcome'),new ProviderHttpError('Synthetic provider',401,{}),
  new ProviderHttpError('Synthetic provider',429,{error:{code:'insufficient_quota'}}),new EditorialBudgetError('Explicit budget is exhausted')]){
  const original=fixture(true),run=entry('complete-site-release',original,{failure});await run.done;
  assert.equal(run.record().state,'blocked');assert.deepEqual(run.record().releaseFreshness,original.releaseFreshness);assert.equal(run.record().attempts,original.attempts);
  const again=entry('complete-site-release',run.record());await again.done;assert.equal(again.runs(),0,'a completed block cannot silently become another paid attempt');
  assert.ok([...run.writes.keys()].every(path=>!path.endsWith('/provider-calls.jsonl')),'the entry does not rewrite the provider ledger');
 }
});

test('real revalidation uses the recorded voice fingerprint without current speech credentials and keeps synthesis closed',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const original=fixture(),run=entry('revalidate-site',original,{hold:true});
 const runtime=await Promise.race([run.started,run.done.then(()=>undefined)]);
 assert.ok(runtime,'entry must reach the checked-media runner without reading a current voice key');
 assert.equal(runtime.media?.voiceConfigurationSha256?.(),original.manifest!.voiceConfigSha256);assert.equal(run.voiceReads(),0);
 await assert.rejects(runtime.media!.voice!(original.research!,original.script!),/Sintesi vietata/u);
 run.finish();await run.done;assert.deepEqual(run.errors,[]);assert.deepEqual(run.record().assets,original.assets);
});

test('real revalidation tolerates one Mongo transport failure but still owns a bounded lease',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval','setTimeout'],now:at.getTime()});
 const run=entry('revalidate-site',fixture(),{hold:true,renewFailure:true});
 const runtime=await Promise.race([run.started,run.done.then(()=>undefined)]);assert.ok(runtime);
 t.mock.timers.tick(30_000);await flush();assert.equal(runtime.signal.aborted,false);
 t.mock.timers.tick(30_000);await flush();assert.equal(run.renewals(),2);assert.equal(runtime.signal.aborted,false);
 run.finish();await run.done;t.mock.timers.tick(180_000);assert.equal(run.renewals(),2,'a finished command must stop its watchdog');
});

test('revalidation with a changed media hash stops before the checked-media runner',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const run=entry('revalidate-site',fixture(),{brokenAsset:true});await run.done;
 assert.equal(run.runs(),0);assert.equal(run.voiceReads(),0);assert.ok(run.errors.length);
});

test('the real production adapter enables resume for the matching checked-media round, not an uncertain checkpoint',async t=>{
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const file=new URL('../../src/lib/tg/production-runner.ts',import.meta.url),require=createRequire(file);
 let received:TgProductionPorts|undefined;
 const compiledModule={exports:{} as Record<string,unknown>};
 const source=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mocks:Record<string,unknown>={'node:fs/promises':{async mkdir(){},async appendFile(){},async readFile(path:string){if(path.endsWith('provider-calls.jsonl'))return '{"kind":"phase"}\n';throw Object.assign(Error('No saved dossier'),{code:'ENOENT'});}},
  './artifacts':{jobDirectory:()=>'/synthetic-artifacts'},'./pipeline':{async produceTg(_job:TgJob,_previous:string,ports:TgProductionPorts){received=ports;}}};
 runInNewContext(source,{module:compiledModule,exports:compiledModule.exports,require:(name:string)=>mocks[name]??require(name),Date,process:{env:{}},console});
 const run=compiledModule.exports.runProductionJob as typeof import('../../src/lib/tg/production-runner').runProductionJob;
 for(const uncertain of [false,true]){
  const job=fixture(true);if(uncertain)job.releaseFreshness!.failure={kind:'unknown',retryable:false};
  await run(job,[],{signal:new AbortController().signal,editorialOnly:false,checkedMediaReleaseOnly:true,allowSiteReleaseChecksBeyondRequestLimit:true,checkpoint:async()=>{},readJob:async()=>job});
  assert.equal(received?.retryInterruptedRelease,!uncertain);
 }
});
