import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import mongoose from 'mongoose';
import {editorialFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {canAuthorizeMediaRecovery,canClaimMediaRecovery,ASR_PREFIX_RECOVERY_DEFECT,type MediaRecoveryConfirmation} from '../../src/lib/tg/media-recovery';
import {authorizeMediaRecovery,claimJob,serializeJob} from '../../src/lib/tg/store';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg} from '../../src/lib/tg/pipeline';
import {CENTRAL_EVIDENCE_WINDOW_MS} from '../../src/lib/tg/editorial-profile';
import {requireFreshCandidates} from '../../src/lib/tg/freshness';

const issue='Riallineamento Alex 2 non completato: HTTP 200, fase timing, adapter 502; risposta conservata, nessuna nuova sintesi';
const confirmation:MediaRecoveryConfirmation={confirmed:true,manualMediaReview:true,publicationDisabled:true,reason:'Explicit user authorization: one recovery of corrected ASR defect',evidenceSha256:'a'.repeat(64),fixSha256:'b'.repeat(64)};
function candidate(now=new Date()){
 const j=editorialFixture(now);j.state='blocked';j.attempts=3;j.product.productionMode='full';j.product.textReviewMode='ai';j.assets=[];
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);
 j.issues=[issue];j.events=[{at:now.toISOString(),stage:'voicing',detail:'Synthetic interrupted media'}];return j;
}
test('extraordinary recovery requires explicit confirmation, exact verified inputs, same day, exhausted cap and the diagnosed media failure',()=>{
 const now=new Date(),j=candidate(now);assert.ok(canAuthorizeMediaRecovery(j,confirmation,now));
 for(const fields of [{attempts:2},{attempts:4},{state:'failed' as const},{issues:['Unrelated failure']},{approvedAt:'now'},{assets:[{} as never]},
  {script:{...j.script!,title:'Changed'}},{audit:{...j.audit!,passed:false}},{date:'2000-01-01'},
  {events:[{at:now.toISOString(),stage:'verifying',detail:'Synthetic editorial'}]}])assert.equal(canAuthorizeMediaRecovery({...j,...fields},confirmation,now),false);
 assert.equal(canAuthorizeMediaRecovery(j,{...confirmation,confirmed:false} as never,now),false);
 assert.equal(canAuthorizeMediaRecovery(j,{...confirmation,manualMediaReview:false} as never,now),false);
 assert.equal(canAuthorizeMediaRecovery(j,{...confirmation,evidenceSha256:'invalid'},now),false);
 const grant={version:1 as const,defect:ASR_PREFIX_RECOVERY_DEFECT,status:'authorized' as const,authorizedAt:now.toISOString(),reason:confirmation.reason,
  evidenceSha256:confirmation.evidenceSha256,fixSha256:confirmation.fixSha256,scriptSha256:scriptDigest(j.script!),previousAttempts:3 as const,maximumAttempts:4 as const,previousIssues:[issue]};
 assert.equal(canAuthorizeMediaRecovery({...j,mediaRecovery:grant},confirmation,now),false);
 const queued={...j,state:'queued' as const,issues:[],mediaRecovery:grant};assert.ok(canClaimMediaRecovery(queued,now));
 assert.equal(canClaimMediaRecovery({...queued,attempts:4},now),false);
 assert.equal(canClaimMediaRecovery({...queued,mediaRecovery:{...grant,status:'claimed'}},now),false);
 assert.equal(canClaimMediaRecovery({...queued,script:{...j.script!,title:'Changed'}},now),false);
});

test('existing media continuation preserves original bound A/B after live receipt TTL; changed text still requires new A/B',async()=>{
 const original=new Date('2026-11-14T08:33:00Z'),later=new Date('2026-11-14T09:33:00Z'),j=candidate(original);
 j.state='voicing';j.issues=[];
 const forbidden=async():Promise<never>=>assert.fail('No research, rewrite, A/B, patch or public publication permitted');
 let voiced=0;
 await assert.rejects(produceTg(j,'',{manualMediaReview:true,editorialRecovery:true,now:()=>later,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  verifyPair:forbidden,patch:forbidden,render:forbidden,voice:async()=>{voiced++;throw Error('Reached verified media');},checkpoint:async()=>{}}),/Reached verified media/);
 assert.equal(voiced,1);
 {let voices=0;
  const changed=structuredClone(j);changed.script!.title+=' Changed';
  await assert.rejects(produceTg(changed,'',{manualMediaReview:true,editorialRecovery:false,now:()=>later,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
   verifyPair:forbidden,render:forbidden,voice:async()=>{voices++;return forbidden();},checkpoint:async()=>{}}),/No research/);
  assert.equal(voices,0);
 }
});

test('claimed media recovery retains A/B and reports a short master without asking the writer',async()=>{
 const checkedAt=new Date('2026-11-28T07:44:37Z'),now=new Date('2026-11-28T07:47:12Z'),job=candidate(checkedAt);
 for(const source of job.research!.sources)source.publishedAt=new Date(checkedAt.getTime()-CENTRAL_EVIDENCE_WINDOW_MS+60000).toISOString();
 job.audit!.freshness=freshnessFixture(job.research!,job.script!,checkedAt);
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,checkedAt);
 assert.throws(()=>requireFreshCandidates(job.research!,now,[]));
 const grant={version:1 as const,defect:ASR_PREFIX_RECOVERY_DEFECT,status:'claimed' as const,authorizedAt:now.toISOString(),reason:confirmation.reason,
  evidenceSha256:confirmation.evidenceSha256,fixSha256:confirmation.fixSha256,scriptSha256:scriptDigest(job.script!),previousAttempts:3 as const,maximumAttempts:4 as const,previousIssues:[issue]};
 Object.assign(job,{state:'voicing',issues:[],attempts:4,mediaRecovery:grant});
 const forbidden=async():Promise<never>=>assert.fail('Media-only recovery must preserve the editorial package');
 let voiced=false;
 const ports={now:()=>now,editorialRecovery:true,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,
  verifyPair:forbidden,patch:forbidden,render:forbidden,checkpoint:async()=>{},
  voice:async(_research:NonNullable<typeof job.research>,script:NonNullable<typeof job.script>)=>{
   voiced=true;assert.equal(scriptDigest(script),grant.scriptSha256);
   throw Object.assign(Error('Short master'),{ratio:52.10/60,actualSeconds:52.10});
  }};
 await assert.rejects(produceTg(job,'[]',ports),/Master di 52\.10 s fuori dal minutaggio richiesto/);
 assert.ok(voiced);
 voiced=false;
 await assert.rejects(produceTg({...job,script:{...job.script!,title:'Copione diverso'}},'[]',ports),/A\/B della ripresa media non integro/);
 assert.equal(voiced,false);
});

test('isolated Mongo: CAS grant/claim wins once, respects both leases, preserves all counters and consumes exactly the fourth claim',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const now=new Date(),id=randomBytes(12).toString('hex'),j=candidate(now);j.id=id;j.editorialRepairs=2;j.durationRepairs=1;
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();await TgRunModel.create({...j,_id:id});
  assert.equal(await claimJob(now,id),undefined);
  for(const field of ['leaseUntil','publicationLeaseUntil']){
   await TgRunModel.updateOne({_id:id},{$set:{[field]:new Date(now.getTime()+60000)}});
   await assert.rejects(authorizeMediaRecovery(id,confirmation,now),/impegnata/);
   await TgRunModel.updateOne({_id:id},{$unset:{[field]:1}});
  }
  const wins=await Promise.allSettled([authorizeMediaRecovery(id,confirmation,now),authorizeMediaRecovery(id,confirmation,now)]);
  assert.equal(wins.filter(r=>r.status==='fulfilled').length,1);
  const queued=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(queued.attempts,3);
  for(const key of ['script','research','audit','scriptReview','product','editorialRepairs','durationRepairs','coverageRecovery','technicalFailure'] as const)assert.deepEqual(queued[key],j[key]);
  assert.deepEqual(queued.events.slice(0,-1),j.events);
  assert.equal(await claimJob(now),undefined,'grant cannot be claimed without explicit job ID');
  assert.equal(await claimJob(now,id),undefined,'ordinary/public runtime cannot consume the private-media grant');
  for(const field of ['leaseUntil','publicationLeaseUntil']){
   await TgRunModel.updateOne({_id:id},{$set:{[field]:new Date(now.getTime()+60000)}});assert.equal(await claimJob(now,id,{manualMediaRecovery:true}),undefined);
   await TgRunModel.updateOne({_id:id},{$unset:{[field]:1}});
  }
  const claims=await Promise.all([claimJob(now,id,{manualMediaRecovery:true}),claimJob(now,id,{manualMediaRecovery:true})]);assert.equal(claims.filter(Boolean).length,1);
  const claimed=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(claimed.attempts,4);assert.equal(claimed.mediaRecovery?.status,'claimed');
  assert.equal(claimed.state,'voicing');assert.equal(await claimJob(new Date(now.getTime()+180000),id),undefined);
  assert.equal(claimed.approvedAt,undefined);assert.equal(claimed.publishedAt,undefined);
  await TgRunModel.updateOne({_id:id},{$set:{state:'blocked'},$unset:{leaseOwner:1,leaseUntil:1}});
  await assert.rejects(authorizeMediaRecovery(id,confirmation,now),/non ammessa/);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});
