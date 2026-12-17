import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test,type TestContext} from 'node:test';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {observeProvider} from '../../src/lib/podcast/provider-telemetry';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {consumptionJournal,editorialConsumption} from '../../src/lib/tg/consumption';
import type {runProductionJob} from '../../src/lib/tg/production-runner';
import {prepareSourceBasedJournal,sourceBasedProviderGuard} from '../../src/lib/tg/source-based-journal';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import type {TgJob} from '../../src/lib/tg/types';
import type {TgRunRecord} from '../../src/models/tg/TgRun';

const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
const now=new Date('2026-12-13T05:00:05Z'),id='d'.repeat(24);
const fresh:TgRunRecord={product,date:'2026-12-13',edition:'it',state:'queued',revision:0,attempts:0,createdAt:now,updatedAt:now,
 assets:[],issues:[],deliveries:[],events:[{stage:'queued',at:now.toISOString(),detail:'Fixture'}]};
const meta={operation:'tg_source_selection',model:'gpt-6.1-sol',maxOutputTokens:16000,requestBytes:{instructions:4,input:8,schema:2}};
const usage=()=>({inputTokens:7,outputTokens:3});

async function fixture(t:TestContext){
 const root=await mkdtemp(join(tmpdir(),'daily-source-journal-')),prior=process.env.TG_ARTIFACT_DIR;
 process.env.TG_ARTIFACT_DIR=root;
 t.after(async()=>{
  if(prior===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=prior;
  await rm(root,{recursive:true,force:true});
 });
 const directory=join(root,id),file=join(directory,'provider-calls.jsonl');
 const read=()=>readFile(file,'utf8');
 return {directory,file,read,records:async()=>consumptionJournal(await read(),true)};
}

// Run the actual budget, journal and telemetry hooks with synthetic work in
// place of the pipeline. No database, feeds, provider, speech or publisher.
const runnerFile=new URL('../../src/lib/tg/production-runner.ts',import.meta.url),load=createRequire(runnerFile);
const code=ts.transpileModule(readFileSync(runnerFile,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
function run(attempts:number,work:()=>Promise<unknown>,options:{legacy?:boolean;failWrite?:'provider-start'|'provider'}={}){
 const result={exports:{}},fs=load('node:fs/promises') as typeof import('node:fs/promises');
 const mocks:Record<string,unknown>={'./pipeline':{produceTg:work}};
 if(options.failWrite)mocks['node:fs/promises']={...fs,appendFile:async(file:string,data:string)=>{
  if(JSON.parse(data).kind===options.failWrite)throw Error('Synthetic write failure');
  await fs.appendFile(file,data);
 }};
 runInNewContext(code,{module:result,exports:result.exports,require:(name:string)=>name in mocks?mocks[name]:load(name),process:{env:{}},console,structuredClone,Buffer,performance,Date});
 const job:TgJob={...fresh,id,product:options.legacy?{...product,editorialMode:undefined}:product,state:'researching',attempts,
  revision:attempts,createdAt:now.toISOString(),updatedAt:now.toISOString()};
 return (result.exports as {runProductionJob:typeof runProductionJob}).runProductionJob(job,[],{
  signal:new AbortController().signal,editorialOnly:false,readJob:async()=>job,checkpoint:async()=>{},
 });
}

test('crash after first claim before any call resumes from a complete, exclusive zero-use record',async t=>{
 const f=await fixture(t);
 await Promise.all([prepareSourceBasedJournal(id,fresh,now),prepareSourceBasedJournal(id,fresh,now)]);
 assert.deepEqual(await readdir(f.directory),['provider-calls.jsonl']);
 assert.equal((await stat(f.file)).mode&0o777,0o600);
 const initial=await f.records();
 assert.deepEqual(initial,[{kind:'source-queued',jobId:id,date:fresh.date,workerAttempt:0}]);
 assert.equal(editorialConsumption(initial).requests,0);
 assert.throws(()=>sourceBasedProviderGuard('b'.repeat(24),initial),/non coerente/u);
 assert.throws(()=>sourceBasedProviderGuard(id,[...initial,{...initial[0]}]),/non coerente/u);
 await run(2,async()=>{
  for(const operation of ['tg_source_selection','tg_script']){
   await observeProvider({...meta,operation},async()=>{
    const start=(await f.records()).at(-1)!;
    assert.equal(start.kind,'provider-start');assert.equal(start.operation,operation);assert.equal(start.workerAttempt,2);
    assert.ok(start.callId);return true;
   },usage);
  }
 });
 const rows=await f.records(),starts=rows.filter(r=>r.kind==='provider-start'),outcomes=rows.filter(r=>r.kind==='provider');
 assert.deepEqual(starts.map(r=>r.callId),outcomes.map(r=>r.callId));assert.equal(new Set(starts.map(r=>r.callId)).size,2);
 assert.equal(editorialConsumption(rows).requests,2);assert.equal(editorialConsumption(rows).inputTokens,14);
 await run(3,async()=>{}); // both attempts reconciled, no third call
});

test('a crash in flight leaves a durable start and blocks any new call even after a lease change',async t=>{
 const f=await fixture(t);
 await prepareSourceBasedJournal(id,fresh,now);
 let crashImage='',sends=0;
 await run(1,()=>observeProvider(meta,async()=>{sends++;crashImage=await f.read();return true;},usage));
 const outcome=(await f.records()).find(r=>r.kind==='provider')!;
 await writeFile(f.file,crashImage); // exact bytes present while the synthetic provider was running
 await assert.rejects(run(2,()=>observeProvider(meta,async()=>{sends++;},usage)),error=>{
  const result=technicalRetryDecision(error,2,now,true);
  assert.equal(result.failure.code,'daily_source_charge_unknown');assert.equal(result.retry,false);return true;
 });
 assert.equal(sends,1);assert.equal(await f.read(),crashImage);
 for(const mismatch of [{jobId:'a'.repeat(24)},{callId:'different'},{workerAttempt:2},{operation:'tg_script'},{model:'other'},{ok:undefined}]){
  assert.throws(()=>sourceBasedProviderGuard(id,[...consumptionJournal(crashImage),{...outcome,...mismatch}]),/possibile addebito/u);
 }
 assert.doesNotThrow(()=>sourceBasedProviderGuard(id,[...consumptionJournal(crashImage),{...outcome,ok:false}]));
});

test('only pristine automatic jobs initialize a journal, never a missing resume or an existing different file',async t=>{
 const f=await fixture(t);
 for(const patch of [{attempts:1},{revision:1},{state:'writing' as const},{product:{...product,automatic:false}},
    {product:{...product,editorialMode:undefined}},{date:'2026-12-12'},{leaseUntil:now},{publicationOwner:'publisher'},
    {issues:['previous stop']},{events:[{...fresh.events[0],stage:'researching'}]}]){
  await prepareSourceBasedJournal(id,{...fresh,...patch},now);
 }
 await assert.rejects(f.read(),{code:'ENOENT'});
 await assert.rejects(run(2,async()=>assert.fail('no replay')),/Diario provider non valido/u);
 await assert.rejects(f.read(),{code:'ENOENT'});
 for(const data of ['','{truncated','{"kind":"provider","inputTokens":17}\n']){
  await writeFile(f.file,data);
  await assert.rejects(prepareSourceBasedJournal(id,fresh,now),/preesistente/u);
  assert.equal(await f.read(),data);
 }
});

test('failed start persistence prevents the outbound call',async t=>{
 const f=await fixture(t);
 await prepareSourceBasedJournal(id,fresh,now);
 let sends=0;
 await assert.rejects(run(1,()=>observeProvider(meta,async()=>{sends++;},usage),{failWrite:'provider-start'}),/Synthetic write failure/u);
 assert.equal(sends,0);assert.equal(editorialConsumption(await f.records()).requests,0);
});

test('failed outcome persistence prevents a second send in the same process',async t=>{
 const f=await fixture(t);
 await prepareSourceBasedJournal(id,fresh,now);
 let sends=0;
 await run(1,async()=>{
  const attempt=()=>observeProvider(meta,async()=>{sends++;return true;},usage);
  await assert.rejects(attempt(),/Synthetic write failure/u);
  await assert.rejects(attempt(),/possibile addebito/u);
 },{failWrite:'provider'});
 assert.equal(sends,1);
 assert.equal((await f.records()).filter(row=>row.kind==='provider-start').length,1);
});

test('budget denial has no start marker and legacy jobs retain their original accounting',async t=>{
 const f=await fixture(t);
 await prepareSourceBasedJournal(id,fresh,now);
 await assert.rejects(run(1,()=>observeProvider({...meta,maxOutputTokens:1_000_000},async()=>assert.fail('no send'))),/Budget tecnico/u);
 assert.equal((await f.records()).some(r=>r.kind==='provider-start'||r.kind==='provider'),false);
 await run(2,()=>observeProvider(meta,async()=>true,usage),{legacy:true});
 const rows=await f.records();
 assert.equal(rows.some(r=>r.kind==='provider-start'),false);assert.equal(editorialConsumption(rows).requests,1);
});

test('a real queued edition has a recoverable empty ledger if its first worker dies before collection',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true',timeout:30000},async t=>{
  assert.equal(process.env.MONGODB_URI,'mongodb://127.0.0.1:27018');
  const originalDb=process.env.MONGODB_DB_NAME!;
  assert.match(originalDb??'',/^conclavia_e2e_/u);
  process.env.MONGODB_DB_NAME=originalDb+'_daily_journal_'+process.pid;
  const {directory}=await fixture(t);
  const {default:mongoose}=await import('mongoose');
  const {queueEdition,claimJob}=await import('../../src/lib/tg/store');
  const {TgRunModel}=await import('../../src/models/tg/TgRun');
  t.after(async()=>{await mongoose.disconnect();process.env.MONGODB_DB_NAME=originalDb;});
  const queued=await queueEdition(product,now);
  const jobId=queued._id.toString();
  const initial=await TgRunModel.findOne({_id:queued._id,state:'queued',attempts:0,revision:0,
    publicationOwner:{$exists:false},publicationLeaseUntil:{$exists:false},commissioning:{$exists:false}}).lean().orFail();
  await prepareSourceBasedJournal(jobId,initial,now);
  const first=await claimJob(now,jobId);
  assert.equal(first?.run.attempts,1);
  assert.equal(await claimJob(now,jobId),undefined);
  const second=await claimJob(new Date(first!.run.leaseUntil!.getTime()+1000),jobId);
  assert.equal(second?.run.attempts,2);
  const records=consumptionJournal(await readFile(join(directory,'..',jobId,'provider-calls.jsonl'),'utf8'),true);
  assert.doesNotThrow(()=>sourceBasedProviderGuard(jobId,records));
  assert.equal(editorialConsumption(records).requests,0);
  await TgRunModel.deleteOne({_id:queued._id});
});
