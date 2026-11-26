import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {createConfirmedAiApproval,approvalIsBound} from '../../src/lib/tg/review';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {scriptDigest} from '../../src/lib/tg/editorial';

const now=new Date('2026-11-11T07:20:00Z');
function fixture(){
 const job=reviewFixture(now);
 job.product={...job.product,automatic:true,siteFirst:true,productionMode:'full',productionTime:'00:00',publishTime:'07:20',timezone:'UTC'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
 job.manifest={version:1,product:job.product,date:job.date,seconds:180,stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
 job.finalReview={version:1,checkedAt:now.toISOString(),inputSha256:finalReviewInputDigest(job),model:'fixture-only',passed:true,checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Synthetic checked package, not an actual media review.',media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:180,rms:.1,peak:.8,clippedRatio:0,leadingSilence:0,trailingSilence:1})),samples:['landscape','portrait'].flatMap(format=>[1,90,177].map(at=>({format:format as 'portrait'|'landscape',at})))};
 return job;
}
function confirmation(job=fixture()){return{confirmed:true,reviewer:'Redattore sintetico',scriptSha256:scriptDigest(job.script!),finalReviewInputSha256:job.finalReview!.inputSha256};}

test('manual confirmation keeps AI provenance and the exact website-only package without changing the source job',()=>{
 const job=fixture(),before=JSON.stringify(job),approval=createConfirmedAiApproval(job,confirmation(job),now,{});
 assert.equal(JSON.stringify(job),before);assert.equal(approval.review.mode,'ai');assert.equal(approval.review.scope,'website');
 assert.match(approval.review.note!,/Conferma manuale di Redattore sintetico/u);assert.equal(approval.review.reviewer,'Daily · revisore AI indipendente');
 assert.deepEqual(approval.publicationPlan.platforms,[]);assert.equal(approvalIsBound({...job,...approval,state:'ready'},{},now),true);
});
test('confirmation needs an explicit operator and both displayed hashes, not just a positive flag',()=>{
 const job=fixture(),input=confirmation(job);
 for(const change of [{confirmed:false},{confirmed:undefined},{reviewer:''},{reviewer:'x'},{reviewer:'x'.repeat(81)},{scriptSha256:'0'.repeat(64)},{finalReviewInputSha256:'0'.repeat(64)}])assert.throws(()=>createConfirmedAiApproval(job,{...input,...change},now,{}));
});
test('a manual click never replaces failed, missing, stale or changed AI evidence and media',()=>{
 const job=fixture(),input=confirmation(job);
 for(const mutate of [
  (j:typeof job)=>{j.audit!.passed=false;},
  (j:typeof job)=>{j.scriptReview!.passed=false;},
  (j:typeof job)=>{j.finalReview=undefined;},
  (j:typeof job)=>{j.finalReview!.passed=false;j.finalReview!.issues=['Synthetic substantive finding'];},
  (j:typeof job)=>{j.finalReview!.checks.captions=false;},
  (j:typeof job)=>{j.script!.sentences[0].text+=' Changed';},
  (j:typeof job)=>{j.assets[0].sha256='c'.repeat(64);},
  (j:typeof job)=>{j.state='queued';},
  (j:typeof job)=>{j.product.siteFirst=false;},
  (j:typeof job)=>{j.product.automatic=false;},
  (j:typeof job)=>{j.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:now.toISOString(),deadline:new Date(now.getTime()+3600000).toISOString()};},
 ]){const changed=structuredClone(job);mutate(changed);assert.throws(()=>createConfirmedAiApproval(changed,input,now,{}));}
 assert.throws(()=>createConfirmedAiApproval(job,input,new Date(now.getTime()+7*3600000),{}));
 const approved={...job,...createConfirmedAiApproval(job,input,now,{}),state:'ready' as const};assert.throws(()=>createConfirmedAiApproval(approved,input,now,{}));
});
