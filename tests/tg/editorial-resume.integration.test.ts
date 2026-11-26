import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import mongoose from 'mongoose';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {resumeEditorialJob,claimJob,checkpoint,serializeJob} from '../../src/lib/tg/store';
import {produceTg} from '../../src/lib/tg/pipeline';
import {editorialFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {freshnessFixture} from './freshness-fixture';
import {auditIsBound} from '../../src/lib/tg/review';

test('reading BSON optional nulls preserves original A/B bindings without changing dates or evidence',()=>{
 const now=new Date(),j=editorialFixture(now);
 j.research!.dossier=[{storyId:j.research!.stories[0].id,brief:'Original documented context',sources:[{url:j.research!.sources[0].url,title:'Original article'}]}];
 // Bind A/B to the original material before the BSON round trip.
 j.audit!.freshness=freshnessFixture(j.research!,j.script!,now);
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);
 assert.ok(auditIsBound(j,now));
 const raw=JSON.parse(JSON.stringify({...j,_id:'111111111111111111111111'}));
 raw.research.retrievedContext=null;
 raw.research.reservePool=[{context:null}];
 // An originally absent reserve pool is not equivalent to an added reserve.
 const reserve=raw.research.reservePool;delete raw.research.reservePool;
 raw.research.dossier[0].sources[0].publishedAt=null;
 const after=serializeJob(raw);assert.deepEqual(after.research,j.research);assert.ok(auditIsBound(after,now));
 assert.equal(raw.research.dossier[0].sources[0].publishedAt,null,'read must not mutate stored evidence');
 raw.research.dossier[0].sources[0].publishedAt='2026-11-09T08:00:00Z';
 assert.equal(auditIsBound(serializeJob(raw),now),false,'a real publication date is not discarded');
 raw.research.dossier[0].sources[0].publishedAt=null;
 raw.research.dossier[0].brief+=' Changed account';assert.equal(auditIsBound(serializeJob(raw),now),false);
 raw.research.reservePool=reserve;assert.notDeepEqual(serializeJob(raw).research,j.research);
});

test('media-only resume preserves valid original A/B and counters, but never preserves a rejected or changed script',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const now=new Date(),ids:string[]=[];
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();
  for(const mode of ['media','negative','changed','editorial'] as const){
   const id=randomBytes(12).toString('hex');ids.push(id);const j=editorialFixture(now);
   j.id=id;j.state='blocked';j.assets=[];j.attempts=1;j.editorialRepairs=1;j.product.productionMode='full';
   j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,now);
   j.issues=['Errore tecnico nei timestamp audio'];j.events=[{at:now.toISOString(),stage:mode==='editorial'?'verifying':'voicing',detail:'Synthetic phase'}];
   if(mode==='negative')j.audit!.passed=false;
   if(mode==='changed')j.script!.sentences[1].text+=' Testo modificato.';
   assert.equal(auditIsBound({...j,issues:[]},now),mode==='media'||mode==='editorial');
   await TgRunModel.create({...j,_id:id});await resumeEditorialJob(id,now);
   const after=serializeJob(await TgRunModel.findById(id).lean().orFail());
   assert.equal(after.state,'queued');assert.equal(after.attempts,1);assert.equal(after.editorialRepairs,1);
   assert.deepEqual(after.script,j.script);assert.equal(after.textApproval,undefined);assert.equal(after.approvedAt,undefined);
   if(mode==='media'){
    assert.deepEqual(after.audit,j.audit);assert.deepEqual(after.scriptReview,j.scriptReview);assert.deepEqual(after.issues,[]);
    assert.match(after.events.at(-1)!.detail,/Ripresa tecnica dei media/);
   }else{assert.equal(after.audit,undefined);assert.equal(after.scriptReview,undefined);}
   await TgRunModel.deleteOne({_id:id});
  }
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteMany({_id:{$in:ids}});await mongoose.disconnect();}
});

test('standard resume uses real isolated Mongo CAS, repairs and resumes without resetting counters or entering media',{skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const id=randomBytes(12).toString('hex'),now=new Date(),j=editorialFixture(now);j.id=id;j.state='blocked';j.assets=[];j.editorialRepairs=1;j.attempts=1;j.issues=['Correggere il titolo'];
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.init();await TgRunModel.create({...j,_id:id});
  const outcomes=await Promise.allSettled([resumeEditorialJob(id,now),resumeEditorialJob(id,now)]);assert.equal(outcomes.filter(o=>o.status==='fulfilled').length,1);
  const claimed=await claimJob(now,id);assert.ok(claimed);assert.equal(claimed.run.attempts,2);assert.equal(claimed.run.editorialRepairs,1);let first=true;
  const forbidden=async():Promise<never>=>{throw Error('Provider/media/full rewrite forbidden');};
  await produceTg(serializeJob(claimed.run.toObject()),'',{research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,maximumEditorialRepairs:3,editorialOnly:true,now:()=>now,editorialReady:async()=>{},checkpoint:(state,data,detail)=>checkpoint(id,claimed.owner,state,data,detail),
   patch:async(r,s)=>applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'title',before:s.title,after:'Titolo corretto della fixture'}]},j.product,r),
   verifyPair:async(r,s)=>{const audit={...j.audit!,scriptSha256:scriptDigest(s),freshness:freshnessFixture(r,s,now),passed:!first,issues:first?['Titolo da correggere']:[]};const scriptReview=scriptReviewFixture(j.product,j.date,r,s,now);first=false;return {audit,scriptReview};},
  });
  const final=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(final.state,'editorial_ready');assert.equal(final.attempts,2);assert.equal(final.editorialRepairs,2);assert.equal(final.audit!.scriptSha256,final.scriptReview!.scriptSha256);assert.deepEqual(final.script!.sentences,j.script!.sentences);assert.equal(final.textApproval,undefined);assert.deepEqual(final.deliveries,[]);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});

test('assisted patch consumes the final repair atomically, preserves the script on failure and still requires A/B',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const id=randomBytes(12).toString('hex'),now=new Date(),j=editorialFixture(now);j.state='blocked';j.assets=[];j.editorialRepairs=2;j.attempts=2;
 const patch={baseSha256:scriptDigest(j.script!),changes:[{target:'title',before:j.script!.title,after:'Titolo corretto della fixture assistita'}]};
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.create({...j,_id:id});
  await assert.rejects(resumeEditorialJob(id,now,{patch:{...patch,baseSha256:'wrong'}}),/versione/);
  const unchanged=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(unchanged.editorialRepairs,2);assert.deepEqual(unchanged.script,j.script);
  await resumeEditorialJob(id,now,{patch});
  const updated=serializeJob(await TgRunModel.findById(id).lean().orFail());
  assert.equal(updated.editorialRepairs,3);assert.equal(updated.attempts,2);assert.equal(updated.script!.title,patch.changes[0].after);
  assert.deepEqual(updated.script!.sentences,j.script!.sentences);assert.equal(updated.audit,undefined);assert.equal(updated.scriptReview,undefined);assert.equal(updated.textApproval,undefined);
  await assert.rejects(resumeEditorialJob(id,now,{patch}),/budget o stato/);
  const claim=await claimJob(now,id);assert.ok(claim);assert.equal(claim.run.attempts,3);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});
