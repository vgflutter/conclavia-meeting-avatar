import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import mongoose from 'mongoose';
import {editorialFixture} from './editorial-fixture';
import {canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {resumeEditorialJob,claimJob,serializeJob} from '../../src/lib/tg/store';
import {TgRunModel} from '../../src/models/tg/TgRun';
import type {TgJob} from '../../src/lib/tg/types';

function failed(now=new Date()){
 const j=editorialFixture(now);j.state='failed';j.attempts=1;j.editorialRepairs=1;j.durationRepairs=1;
 j.assets=[];delete j.script;delete j.research;delete j.manifest;delete j.textApproval;delete j.approvedAt;
 j.technicalFailure={kind:'credits_exhausted',retryable:false,statusCode:429,at:now.toISOString(),attempt:1};
 return j;
}
test('billing failure resumes only after explicit top-up confirmation, even before the first script',()=>{
 const job=failed();assert.equal(canResumeEditorial(job),false);
 assert.equal(canResumeEditorial(job,{creditTopUpConfirmed:true}),true);
 assert.equal(job.state,'failed');assert.equal(job.attempts,1);
});
test('top-up confirmation never overrides other failures, counters, approvals or media gates',()=>{
 const job=failed();
 const changes:Partial<TgJob>[]=[{attempts:0},{attempts:3},{technicalFailure:undefined},
  {technicalFailure:{...job.technicalFailure!,kind:'rate_limit',retryable:true}},
  {technicalFailure:{...job.technicalFailure!,kind:'permanent'}},
  {state:'queued'},{state:'cancelled'},{approvedAt:'now'},{publishedAt:'now'},
  {textApproval:{} as NonNullable<TgJob['textApproval']>},{manifest:{} as NonNullable<TgJob['manifest']>},
  {assets:[{} as TgJob['assets'][number]]},{deliveries:[{} as TgJob['deliveries'][number]]},
  {sitePublication:{} as NonNullable<TgJob['sitePublication']>}];
 for(const change of changes)assert.equal(canResumeEditorial({...job,...change},{creditTopUpConfirmed:true}),false,JSON.stringify(change));
 // The later provider-budget contract permits a fourth valid local repair;
 // top-up must preserve the count, not reinstate the retired three-repair cap.
 const repaired={...job,editorialRepairs:3};assert.equal(canResumeEditorial(repaired,{creditTopUpConfirmed:true}),true);assert.equal(repaired.editorialRepairs,3);
});
test('real Mongo recovery preserves history and counters, respects both leases and wins CAS once',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const id=randomBytes(12).toString('hex'),now=new Date(),j=failed(now);
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();
  await TgRunModel.create({...j,_id:id});
  const original=serializeJob(await TgRunModel.findById(id).lean().orFail());
  await assert.rejects(resumeEditorialJob(id,now),/budget o stato/);
  for(const field of ['leaseUntil','publicationLeaseUntil']){
   await TgRunModel.updateOne({_id:id},{$set:{[field]:new Date(now.getTime()+60000)}});
   await assert.rejects(resumeEditorialJob(id,now,{creditTopUpConfirmed:true}),/impegnata/);
   assert.equal((await TgRunModel.findById(id).lean().orFail()).state,'failed');
   await TgRunModel.updateOne({_id:id},{$unset:{[field]:1}});
  }
  const results=await Promise.allSettled([resumeEditorialJob(id,now,{creditTopUpConfirmed:true}),resumeEditorialJob(id,now,{creditTopUpConfirmed:true})]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const resumed=serializeJob(await TgRunModel.findById(id).lean().orFail());
  assert.equal(resumed.state,'queued');assert.equal(resumed.attempts,1);
  for(const key of ['technicalFailure','editorialRepairs','durationRepairs','coverageRecovery','audit','scriptReview','script','research','product'] as const)assert.deepEqual(resumed[key],original[key]);
  assert.deepEqual(resumed.events.slice(0,-1),original.events);assert.match(resumed.events.at(-1)!.detail,/Ricarica crediti confermata/);
  assert.equal(resumed.textApproval,undefined);assert.equal(resumed.approvedAt,undefined);
  const claim=await claimJob(now,id);assert.ok(claim);assert.equal(claim.run.attempts,2);assert.equal(claim.run.editorialRepairs,1);
  assert.equal(await claimJob(now,id),undefined);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});
