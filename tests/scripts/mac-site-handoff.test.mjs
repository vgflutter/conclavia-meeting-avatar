import assert from 'node:assert/strict';
import {test} from 'node:test';
import {handoffReviewedEdition,verifyPublicDaily} from '../../scripts/tg/mac-site-handoff.mjs';
const date='2026-11-15',jobId='a'.repeat(24),publicationKey='b'.repeat(64),url=`https://daily.conclavia.me/edizioni/it/${date}/`;
const current={state:'ready',date,id:jobId};

test('public confirmation follows the canonical release and requires literal eligibility',async()=>{
 const releaseUrl=url+publicationKey+'/release.json';
 const latest={kind:'daily',edition:'it',date,publicationKey,releaseUrl};
 const release={...latest,url,distribution:{eligible:true}};
 const urls=[];
 const check=(index,manifest)=>verifyPublicDaily(date,async fetched=>{
  urls.push(fetched);return Response.json(fetched===releaseUrl?manifest:index);
 });
 assert.equal((await check(latest,release)).distributionEligible,true);
 assert.deepEqual(urls.splice(0),['https://daily.conclavia.me/edizioni/it/latest.json',releaseUrl]);
 assert.equal((await check(latest,{...release,distribution:{eligible:false}})).distributionEligible,false);
 assert.equal((await check(latest,{...release,distribution:{eligible:'true'}})).state,'website-verification-pending');
 assert.equal((await check(latest,{...release,publicationKey:'c'.repeat(64)})).state,'website-verification-pending');
 assert.equal((await check({...latest,date:'2026-11-14'},release)).state,'website-verification-pending');
 assert.equal((await verifyPublicDaily(date,async()=>new Response('',{status:503}))).state,'website-verification-pending');
});

test('Shorts can start only from the current release with confirmed full-edition covers',async()=>{
 const prefix=url+publicationKey+'/',releaseUrl=prefix+'release.json',coversUrl=prefix+'covers/covers.json';
 const latest={date,kind:'daily',edition:'it',publicationKey,releaseUrl,coversUrl};
 const release={...latest,url,sha256:'c'.repeat(64),distribution:{eligible:true}};
 const delivery={releaseSha256:release.sha256,state:'preparing',pending:['diurno','serale']};
 const verify=(patch={})=>verifyPublicDaily(date,async target=>{
  if(target.endsWith('/latest.json'))return Response.json(latest);
  if(target===releaseUrl)return Response.json(release);
  assert.equal(target,coversUrl);
  return Response.json({schema:1,date,edition:'it',publicationKey,stories:[],delivery,...patch});
 },{expectedKey:publicationKey,checkDelivery:true});
 const pending=await verify();
 assert.equal(pending.coversReady,true);assert.equal(pending.deliveryReady,false);
 assert.equal((await verify({delivery:{...delivery,pending:['serale']}})).coversReady,true);
 for(const patch of [
  {publicationKey:'f'.repeat(64)},{date:'2026-11-14'},{delivery:{...delivery,releaseSha256:'d'.repeat(64)}},
  {delivery:{...delivery,pending:['diurno','instagramDaily']}},{delivery:{...delivery,pending:['youtubeDaily']}},
  {delivery:{...delivery,pending:['unknown']}},{delivery:{...delivery,pending:[]}},
  {delivery:undefined},{schema:2},{stories:null}
 ]){
  const result=await verify(patch);
  assert.equal(result.state,'website-published');assert.equal(result.coversReady,false);
 }
 const complete=await verify({delivery:{...delivery,state:'ready',pending:[]}});
 assert.equal(complete.deliveryReady,true);assert.equal(complete.coversReady,true);
});

test('private, incomplete and stopped media never start upload',async()=>{
 for(const state of [undefined,'queued','voicing','rendering','reviewing','editorial_ready','needs_review','blocked','failed','cancelled','published']){
  const forbidden=async()=>{assert.fail('No website transfer before approval')};
  const result=await handoffReviewedEdition({date,current:state?{state}:undefined,upload:forbidden});
  assert.equal(result.videoUploaded,false);assert.equal(result.awaitingMediaReview,state==='needs_review');
 }
});
test('ready and publishing ask Deploy to validate and upload once',async()=>{
 for(const state of ['ready','publishing']){
  const calls=[];
  const result=await handoffReviewedEdition({date,current:{...current,state},upload:async id=>{calls.push(id);return {published:true,url,jobId:id,social:false}}});
  assert.deepEqual(calls,[jobId]);assert.equal(result.videoUploaded,true);assert.equal(result.url,url);
 }
});
test('refusals from the package validator cannot be reported as publication',async()=>{
 for(const issue of ['approval revoked','A/B stale','window expired','asset changed']){
  await assert.rejects(handoffReviewedEdition({date,current,upload:async()=>{throw Error(issue)}}),new RegExp(issue));
 }
 const result=await handoffReviewedEdition({date,current,upload:async()=>({published:false,date,state:'needs_review'})});
 assert.equal(result.videoUploaded,false);assert.equal(result.state,'needs_review');
});
test('a committed website receipt is reconciled without a duplicate upload',async()=>{
 const result=await handoffReviewedEdition({date,current:{...current,state:'publishing'},upload:async()=>({published:true,alreadyPublished:true,url})});
 assert.equal(result.alreadyPublished,true);assert.equal(result.url,url);
});
test('a foreign date or incomplete identity cannot select an upload',async()=>{
 for(const invalid of [{...current,date:'2026-11-14'},{...current,id:'other'},{...current,id:undefined}]){
  await assert.rejects(handoffReviewedEdition({date,current:invalid,upload:async()=>assert.fail('Wrong package')}));
 }
});
test('a late editorial recovery stays queued and only applies to the active date',async()=>{
 const pending={published:false,state:'queued',date,issues:['Riscontro del servizio in coda']};
 const options={date,current};
 assert.deepEqual(await handoffReviewedEdition({...options,upload:async()=>pending}),
  {state:'queued',date,issues:pending.issues,videoUploaded:false});
 await assert.rejects(handoffReviewedEdition({...options,upload:async()=>({...pending,date:'2026-11-14'})}),/non confermata/u);
});
test('uncertain transfers and unconfirmed URLs are never reported as publication or retried',async()=>{
 for(const receipt of [{published:false,url},{published:true,url:'https://other.example/edition/'},{published:true,url:url+'?other=1'},{published:true,url:url.replace(date,'2026-11-14')},{published:true,url,jobId:'c'.repeat(24)},{}]){
  let attempts=0;
  await assert.rejects(handoffReviewedEdition({date,current,upload:async()=>{attempts++;return receipt}}),/non confermata/u);assert.equal(attempts,1);
 }
 let attempts=0;
 await assert.rejects(handoffReviewedEdition({date,current,upload:async()=>{attempts++;throw Error('transport uncertain')}}),/uncertain/u);assert.equal(attempts,1);
});
