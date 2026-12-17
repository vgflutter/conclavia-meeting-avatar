import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {canResumeEditorial,editorialPatchSchema,patchRequestTargets} from '../../src/lib/tg/editorial-patch';
import {dailyFormIssues,scriptDigest,validateScript} from '../../src/lib/tg/editorial';
import type {TgJob} from '../../src/lib/tg/types';
const capture=JSON.parse(readFileSync(new URL('./fixtures/summary-schema-20261029.json',import.meta.url),'utf8')) as {job:TgJob};
test('29 October: 152-word multiline summary no longer requests a patch; exact original script is preserved',()=>{
 const j=structuredClone(capture.job),before=JSON.stringify(j),s=j.script!;
 assert.equal(scriptDigest(s),'cfda814111aa7dd32087cfb962ceb83d788c425c2afbee0adff79234ee16d252');
 assert.equal(s.description.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length,152);
 assert.deepEqual(dailyFormIssues(s),[]);assert.doesNotThrow(()=>validateScript(s,j.product,j.research!));
 const targets=patchRequestTargets(s,['description: correggere una attribuzione non corroborata']);
 assert.ok(targets.some(t=>t.before.includes('\n')));
 const schema=editorialPatchSchema(s,targets);for(const b of schema.properties.changes.items.anyOf)assert.equal('before' in b.properties,false);
 assert.equal(JSON.stringify(j),before);
});
test('schema-fix recovery is explicit, limited to this known technical failure, and preserves all safety gates',()=>{
 const j=structuredClone(capture.job),original=JSON.stringify(j);
 assert.equal(canResumeEditorial(j),false);assert.equal(canResumeEditorial(j,{creditTopUpConfirmed:true}),false);
 assert.equal(canResumeEditorial(j,{schemaFixConfirmed:true}),true);
 // Since 3 November editorialRepairs is cumulative telemetry. It neither
 // grants a retry nor vetoes the explicit schema repair on this older job.
 const repaired={...j,editorialRepairs:3};
 assert.equal(canResumeEditorial(repaired),false);
 assert.equal(canResumeEditorial(repaired,{schemaFixConfirmed:true}),true);
 assert.equal(canResumeEditorial({...repaired,attempts:3},{schemaFixConfirmed:true}),false);
 const changes:Partial<TgJob>[]=[{attempts:0},{attempts:3},{script:undefined},{research:undefined},{state:'verifying'},
  {technicalFailure:{...j.technicalFailure!,code:'other'}},{technicalFailure:{...j.technicalFailure!,statusCode:429}},
  {technicalFailure:{...j.technicalFailure!,retryable:true}},{issues:['invalid_json_schema for another schema']},
  {textApproval:{} as NonNullable<TgJob['textApproval']>},{approvedAt:'now'},{publishedAt:'now'},
  {assets:[{} as TgJob['assets'][number]]},{deliveries:[{} as TgJob['deliveries'][number]]},
  {manifest:{} as NonNullable<TgJob['manifest']>},{sitePublication:{} as NonNullable<TgJob['sitePublication']>}];
 for(const change of changes)assert.equal(canResumeEditorial({...j,...change},{schemaFixConfirmed:true}),false,JSON.stringify(change));
 assert.equal(JSON.stringify(j),original);
});

test('schema recovery preserves counters/history and cannot bypass live leases or win CAS twice',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const mongoose=(await import('mongoose')).default,{randomBytes}=await import('node:crypto');
 const {resumeEditorialJob,claimJob,serializeJob}=await import('../../src/lib/tg/store');
 const {TgRunModel}=await import('../../src/models/tg/TgRun');
 const now=new Date(),id=randomBytes(12).toString('hex'),j={...structuredClone(capture.job),id};
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();await TgRunModel.create({...j,_id:id});
  const before=serializeJob(await TgRunModel.findById(id).lean().orFail());
  for(const field of ['leaseUntil','publicationLeaseUntil']){
   await TgRunModel.updateOne({_id:id},{$set:{[field]:new Date(now.getTime()+60000)}});
   await assert.rejects(resumeEditorialJob(id,now,{schemaFixConfirmed:true}),/impegnata/);
   await TgRunModel.updateOne({_id:id},{$unset:{[field]:1}});
  }
  const results=await Promise.allSettled([resumeEditorialJob(id,now,{schemaFixConfirmed:true}),resumeEditorialJob(id,now,{schemaFixConfirmed:true})]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  const after=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(after.state,'queued');
  for(const k of ['attempts','editorialRepairs','durationRepairs','script','research','technicalFailure','editorialRecovery','product'] as const)assert.deepEqual(after[k],before[k]);
  assert.deepEqual(after.events.slice(0,-1),before.events);assert.match(after.events.at(-1)!.detail,/Correzione dello schema/);
  assert.equal(after.revision,(before.revision??0)+1);assert.equal(after.textApproval,undefined);
  const claim=await claimJob(now,id);assert.ok(claim);assert.equal(claim.run.attempts,before.attempts+1);
  assert.equal(await claimJob(now,id),undefined);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});
