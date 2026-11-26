import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob} from '../../src/lib/tg/store';
import {editorialFixture} from './editorial-fixture';

test('real worker persists technical classification, bounded attempts and identical frozen selection after transport recovery',{
 skip:process.env.TG_INTEGRATION_TESTS!=='true',timeout:30000,
},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const root=await mkdtemp(path.join(os.tmpdir(),'cdaily-reliability-'));
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();
  const at=new Date(),job=editorialFixture(at);job.state='queued';job.attempts=0;job.editorialRepairs=2;job.durationRepairs=1;job.assets=[];
  job.product={...job.product,editorialProfile:'italia-morning-v2',productionMode:'editorial',productionTime:'00:00',publishTime:'23:59',timezone:'UTC'};
  delete job.research;delete job.script;delete job.audit;delete job.scriptReview;
  await TgRunModel.create({...job,_id:job.id});
  const preload=path.join(root,'providers.cjs'),requests=path.join(root,'requests.jsonl');
  await writeFile(preload,`
const {appendFileSync}=require('node:fs');const {createHash}=require('node:crypto');
const Clock=Date,at=Number(process.env.FIXTURE_CLOCK);globalThis.Date=class Date extends Clock{constructor(...a){super(...(a.length?a:[at]));}static now(){return at;}};
globalThis.fetch=async(url,init)=>{
 if(String(url)==='https://api.openai.com/v1/responses'){
  appendFileSync(process.env.FIXTURE_REQUESTS,JSON.stringify({sha256:createHash('sha256').update(String(init.body)).digest('hex')})+'\\n');
  if(process.env.FIXTURE_FAILURE==='timeout')throw new DOMException('fixture timeout','TimeoutError');
  if(process.env.FIXTURE_FAILURE==='quota')return Response.json({error:{message:'You have no credits remaining',code:'insufficient_quota'}},{status:429});
  if(process.env.FIXTURE_FAILURE==='rate')return Response.json({error:{code:'rate_limit_exceeded'}},{status:429,headers:{'retry-after':'300'}});
  return Response.json({error:{code:'invalid_request_error'}},{status:400});
 }
 if(!String(url).startsWith('https://'))throw Error('Network forbidden');
 const host=new URL(url).hostname,prefix=createHash('sha256').update(String(url)).digest('hex').slice(0,8);
 const items=Array.from({length:40},(_,i)=>'<item><title>Fixture articolo '+i+'</title><link>https://'+host+'/fixture-'+prefix+'-'+i+'</link><description>Prova sintetica: dati non reali, nessun provider esterno.</description><pubDate>'+new Clock(at-60000).toUTCString()+'</pubDate></item>').join('');
 return new Response('<rss><channel>'+items+'</channel></rss>');
};`);
  const run=(kind:string,clock:number)=>new Promise<string>((resolve,reject)=>{
   const child=spawn(process.execPath,['--require',preload,'--conditions=react-server','--import','tsx','scripts/tg/worker.ts','--once',`--job=${job.id}`,'--no-schedule','--no-publish','--approved-daily'],{cwd:process.cwd(),env:{...process.env,FIXTURE_CLOCK:String(clock),FIXTURE_FAILURE:kind,FIXTURE_REQUESTS:requests,TG_ARTIFACT_DIR:root,TG_WORKER_ENABLED:'true',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',TG_AUTOMATIC_REVIEW_ENABLED:'true',TG_PUBLISH_ENABLED:'false',TG_EDITORIAL_ONLY:'true',OPENAI_API_KEY:'synthetic-fixture-only',ELEVENLABS_API_KEY:'',TG_ELEVENLABS_API_KEY:'',INWORLD_API_KEY:''},stdio:['ignore','pipe','pipe']});
   let output='';child.stdout.on('data',v=>output+=String(v));child.stderr.on('data',v=>output+=String(v));child.once('error',reject);child.once('close',code=>code===0?resolve(output):reject(Error(output)));
  });
  await run('timeout',at.getTime());
  const first=serializeJob(await TgRunModel.findById(job.id).lean().orFail());
  assert.equal(first.state,'queued');assert.equal(first.attempts,1);assert.equal(first.editorialRepairs,2);assert.equal(first.technicalFailure?.kind,'timeout');assert.equal(first.coverageRecovery?.rounds.length,1);assert.equal(first.coverageRecovery!.rounds[0].selection!.ledger.length,240);
  const next=Date.parse(first.nextProductionAttemptAt!)+1000;
  await run('quota',next);
  const second=serializeJob(await TgRunModel.findById(job.id).lean().orFail());
  assert.equal(second.state,'failed');assert.equal(second.attempts,2);assert.equal(second.editorialRepairs,2);assert.equal(second.durationRepairs,1);assert.equal(second.technicalFailure?.kind,'credits_exhausted');assert.equal(second.nextProductionAttemptAt,undefined);assert.equal(second.coverageRecovery?.rounds.length,1);
  assert.deepEqual(second.coverageRecovery!.rounds[0].selection,first.coverageRecovery!.rounds[0].selection);
  await run('quota',next+1000); // terminal failure cannot be reclaimed
  assert.equal((await TgRunModel.findById(job.id).lean().orFail()).attempts,2);
  const bodies=(await readFile(requests,'utf8')).trim().split('\n').map(l=>JSON.parse(l));assert.equal(bodies.length,2);assert.equal(bodies[0].sha256,bodies[1].sha256);
  assert.equal(second.textApproval,undefined);assert.equal(second.script,undefined);assert.equal(second.approvedAt,undefined);assert.deepEqual(second.assets,[]);
  const raw=await TgRunModel.findById(job.id).lean().orFail();assert.equal(raw.leaseOwner,undefined);assert.equal(raw.leaseUntil,undefined);
  // Independent jobs test rate-limit pacing and permanent stops through the same worker catch.
  for(const kind of ['rate','permanent']){
   const other=editorialFixture(at);other.product=job.product;other.state='queued';other.attempts=0;other.assets=[];delete other.research;delete other.script;delete other.audit;delete other.scriptReview;
   await TgRunModel.deleteOne({_id:job.id});await TgRunModel.create({...other,_id:job.id});
   await run(kind,at.getTime());const saved=serializeJob(await TgRunModel.findById(job.id).lean().orFail());
   assert.equal(saved.technicalFailure?.kind,kind==='rate'?'rate_limit':'permanent');assert.equal(saved.state,kind==='rate'?'queued':'failed');assert.equal(saved.attempts,1);
   assert.equal(saved.nextProductionAttemptAt,kind==='rate'?new Date(at.getTime()+300000).toISOString():undefined);
  }
 }finally{if(mongoose.connection.readyState===1)await mongoose.connection.dropDatabase();await mongoose.disconnect();await rm(root,{recursive:true,force:true});}
});
