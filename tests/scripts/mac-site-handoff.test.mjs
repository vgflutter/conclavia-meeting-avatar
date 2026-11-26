import assert from 'node:assert/strict';
import {test} from 'node:test';
import {handoffReviewedEdition} from '../../scripts/tg/mac-site-handoff.mjs';
const date='2026-11-15',jobId='a'.repeat(24),publicationKey='b'.repeat(64),url=`https://daily.conclavia.me/edizioni/it/${date}/`;
const pack={ready:true,date,jobId,publicationKey};

test('private, incomplete and stopped media never start preparation or upload',async()=>{
 for(const state of [undefined,'queued','voicing','rendering','reviewing','editorial_ready','needs_review','blocked','failed','cancelled','published']){
  const forbidden=async()=>{assert.fail('No website transfer before approval')};
  const result=await handoffReviewedEdition({date,current:state?{state}:undefined,prepare:forbidden,upload:forbidden});
  assert.equal(result.videoUploaded,false);assert.equal(result.awaitingMediaReview,state==='needs_review');
 }
});
test('ready and publishing use the validated package and a real public receipt',async()=>{
 for(const state of ['ready','publishing']){
  const calls=[];
  const result=await handoffReviewedEdition({date,current:{state},prepare:async()=>{calls.push('validate');return pack},upload:async id=>{calls.push(id);return {published:true,url,jobId:id,social:false}}});
  assert.deepEqual(calls,['validate',jobId]);assert.equal(result.videoUploaded,true);assert.equal(result.url,url);
 }
});
test('revoked approval, stale checks, window expiry and altered assets cannot reach upload',async()=>{
 for(const issue of ['approval revoked','A/B stale','window expired','asset changed']){
  await assert.rejects(handoffReviewedEdition({date,current:{state:'ready'},prepare:async()=>{throw Error(issue)},upload:async()=>assert.fail('Unvalidated transfer')}),new RegExp(issue));
 }
 const result=await handoffReviewedEdition({date,current:{state:'ready'},prepare:async()=>({ready:false,date,state:'needs_review'}),upload:async()=>assert.fail('Approval changed during tick')});
 assert.equal(result.videoUploaded,false);assert.equal(result.state,'needs_review');
});
test('a committed website receipt is reconciled without a duplicate upload',async()=>{
 const result=await handoffReviewedEdition({date,current:{state:'publishing'},prepare:async()=>({ready:true,alreadyPublished:true,date,url}),upload:async()=>assert.fail('No repeat upload')});
 assert.equal(result.alreadyPublished,true);assert.equal(result.url,url);
});
test('a foreign date or incomplete identity cannot select an upload',async()=>{
 for(const invalid of [{...pack,date:'2026-11-14'},{...pack,jobId:'other'},{...pack,publicationKey:undefined}]){
  await assert.rejects(handoffReviewedEdition({date,current:{state:'ready'},prepare:async()=>invalid,upload:async()=>assert.fail('Wrong package')}));
 }
});
test('uncertain transfers and unconfirmed URLs are never reported as publication or retried',async()=>{
 for(const receipt of [{published:false,url},{published:true,url:'https://other.example/edition/'},{published:true,url:url+'?other=1'},{published:true,url:url.replace(date,'2026-11-14')},{}]){
  let attempts=0;
  await assert.rejects(handoffReviewedEdition({date,current:{state:'ready'},prepare:async()=>pack,upload:async()=>{attempts++;return receipt}}),/non confermata/u);assert.equal(attempts,1);
 }
 let attempts=0;
 await assert.rejects(handoffReviewedEdition({date,current:{state:'ready'},prepare:async()=>pack,upload:async()=>{attempts++;throw Error('transport uncertain')}}),/uncertain/u);assert.equal(attempts,1);
});
