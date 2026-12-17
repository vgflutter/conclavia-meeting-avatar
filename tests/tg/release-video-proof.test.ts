import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {checkedDailyFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {finalReviewInputDigest,finalReviewIsBound,releaseVideoIsBound} from '../../src/lib/tg/final-review-policy';
import {auditIsBound,approvalIsBound,createAiApproval,createConfirmedAiApproval,factualAuditIsCurrent,publicationAuditIsCurrent} from '../../src/lib/tg/review';
import {canResumeDailyRelease} from '../../src/lib/tg/release-freshness';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import {completeCheckedMediaRelease,produceTg} from '../../src/lib/tg/pipeline';
import {assertSiteReady} from '../../src/lib/tg/site-publication';
import {dailyCopyIssues,scriptDigest} from '../../src/lib/tg/editorial';
import {scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import type {TgAudit,TgJob,TgState} from '../../src/lib/tg/types';

const checkedAt=new Date('2026-12-11T05:55:00Z'),releaseAt=new Date('2026-12-11T12:10:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
function fixture(at=checkedAt){
 const job=checkedDailyFixture(at,product);
 job.state='queued';
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]));
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 return job;
}
function currentAudit(job:TgJob):TgAudit{
 return {...structuredClone(job.audit!),passed:true,issues:[],scriptSha256:scriptDigest(job.script!),checkedAt:releaseAt.toISOString(),
  freshness:{...freshnessFixture(job.research!,job.script!,releaseAt),evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,releaseAt.toISOString()]))}};
}
function checkpoint(job:TgJob){return async(state:TgState,data:Partial<TgJob>)=>{
 for(const[key,value]of Object.entries(data))if(value===undefined)delete(job as unknown as Record<string,unknown>)[key];
 Object.assign(job,data,{state});
};}

test('same-day automatic release reuses the original video after six hours and runs only new release A',async()=>{
 const job=fixture(),before=structuredClone(job),calls:string[]=[];
 assert.equal(auditIsBound(job,releaseAt),true);
 assert.equal(finalReviewIsBound(job,releaseAt),false,'the public default still has its original age limit');
 assert.equal(releaseVideoIsBound(job,releaseAt),true);
 assert.equal(canResumeDailyRelease(job,releaseAt),true);
 assert.equal(macProductionStage(product,job,releaseAt),'release');
 assert.throws(()=>createAiApproval(job,releaseAt,{}),/attualità/u,'an old media proof cannot replace current news evidence');
 const forbidden=async():Promise<never>=>assert.fail('Frozen text, A/B, voice and render must never run again');
 await produceTg(job,'[]',{retryInterruptedRelease:true,editorialRecovery:true,now:()=>releaseAt,checkpoint:checkpoint(job),
  research:forbidden,write:forbidden,patch:forbidden,verifyPair:forbidden,audit:forbidden,reviewScript:forbidden,
  voice:forbidden,render:forbidden,finalReview:forbidden,
  releaseAudit:async()=>{calls.push('release-A');return currentAudit(job);}});
 assert.deepEqual(calls,['release-A']);assert.equal(job.state,'ready',job.issues.join('; '));
 assert.equal(publicationAuditIsCurrent(job,releaseAt),true);assert.equal(approvalIsBound(job,{},releaseAt),true);
 assert.doesNotThrow(()=>assertSiteReady(job,[],releaseAt));
 for(const key of ['script','research','audit','scriptReview','manifest','assets','finalReview'] as const)assert.deepEqual(job[key],before[key],key);
 assert.equal(job.finalReview!.checkedAt,checkedAt.toISOString(),'the original video check is never retimestamped');
});

test('a renewed negative factual verdict still blocks an intact old video without another media pass',async()=>{
 const job=fixture(),before=structuredClone(job.finalReview),report=currentAudit(job);let calls=0;
 report.passed=false;report.issues=['sentence_0: A material claim is not supported by the current sources.'];
 report.checks=[{key:'sentence_0',status:'unsupported',evidence:'Synthetic material contradiction in a current source.',sourceUrls:[job.research!.sources[0].url]}];
 await completeCheckedMediaRelease(job,[],{now:()=>releaseAt,checkpoint:checkpoint(job),audit:async()=>{calls++;return report;}});
 assert.equal(calls,1);assert.equal(job.state,'blocked');assert.equal(job.approvedAt,undefined);
 assert.deepEqual(job.finalReview,before);assert.equal(publicationAuditIsCurrent(job,releaseAt),false);
});

test('tampered or negative old video proofs fail before any release research is submitted',async()=>{
 const cases:((job:TgJob)=>void)[]=[
  job=>{job.finalReview!.passed=false;},
  job=>{job.finalReview!.checks.visual=false;job.finalReview!.assessments!.visual={status:'failed',findings:['A visible material collision.']};},
  job=>{job.finalReview!.inputSha256='f'.repeat(64);},
  job=>{job.assets[0].sha256='f'.repeat(64);},
  job=>{job.manifest!.cues[0].text+=' A changed sentence.';},
  job=>{job.finalReview!.captions!.vttSha256='f'.repeat(64);},
  job=>{job.finalReview!.media[0].audioSha256='f'.repeat(64);},
 ];
 for(const mutate of cases){
  const job=fixture();mutate(job);let calls=0;
  assert.equal(releaseVideoIsBound(job,releaseAt),false);
  await completeCheckedMediaRelease(job,[],{now:()=>releaseAt,checkpoint:checkpoint(job),audit:async()=>{calls++;return currentAudit(job);}});
  assert.equal(job.state,'blocked');assert.equal(job.approvedAt,undefined);assert.equal(calls,0);
 }
});

test('manual and non-Daily products retain the old video age limit even when their immutable proof is valid',async()=>{
 const cases:((job:TgJob)=>void)[]=[
  job=>{job.product.automatic=false;},job=>{job.product.siteFirst=false;},
  job=>{job.product.textReviewMode='manual';},job=>{job.product.productionMode='editorial';},
 ];
 for(const mutate of cases){
  const job=fixture();mutate(job);job.manifest!.product=job.product;job.finalReview!.inputSha256=finalReviewInputDigest(job);
  assert.equal(finalReviewIsBound(job,releaseAt,Infinity),true,String(mutate));
  assert.equal(releaseVideoIsBound(job,releaseAt),false);
 }
 const manual=fixture();let calls=0;
 await completeCheckedMediaRelease(manual,[],{manualMediaReview:true,now:()=>releaseAt,checkpoint:checkpoint(manual),audit:async()=>{calls++;return currentAudit(manual);}});
 assert.equal(manual.state,'blocked');assert.equal(calls,0);
 const archive=fixture();assert.equal(releaseVideoIsBound(archive,new Date('2026-12-12T08:00:00Z')),false);
 const explainer=fixture();explainer.product.programme='ma-quindi';assert.equal(releaseVideoIsBound(explainer,releaseAt),false);
 const demo=fixture();demo.manifest!.demo=true;assert.equal(releaseVideoIsBound(demo,releaseAt),false);
 const historical=fixture();historical.manifest!.historicalRehearsal={kind:'historical-private',publicationEligible:false,
  sourceJobId:'a'.repeat(24),sourceRevision:1,date:historical.date,scriptSha256:scriptDigest(historical.script!),scoreSha256:'b'.repeat(64),sourceSnapshotSha256:'c'.repeat(64),
  originalACheckedAt:checkedAt.toISOString(),originalBCheckedAt:checkedAt.toISOString(),approvedAt:checkedAt.toISOString(),reviewer:'Synthetic fixture',privateJobId:historical.id,artifactRoot:'/private/tmp/synthetic-historical-fixture'};
 assert.equal(releaseVideoIsBound(historical,releaseAt),false);
 const privateJob=fixture();privateJob.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:checkedAt.toISOString(),deadline:releaseAt.toISOString()};
 assert.equal(finalReviewIsBound(privateJob,releaseAt,Infinity),true);assert.equal(releaseVideoIsBound(privateJob,releaseAt),false);
});

test('explicit manual confirmation keeps its original video-age gate after fresh release evidence',async()=>{
 const job=fixture();
 await completeCheckedMediaRelease(job,[],{now:()=>releaseAt,checkpoint:checkpoint(job),audit:async()=>currentAudit(job)});
 assert.equal(job.state,'ready');assert.equal(publicationAuditIsCurrent(job,releaseAt),true);
 const manual={...job,state:'needs_review' as const,approvedAt:undefined,review:undefined,publicationPlan:undefined};
 assert.throws(()=>createConfirmedAiApproval(manual,{confirmed:true,reviewer:'Synthetic operator',scriptSha256:scriptDigest(job.script!),finalReviewInputSha256:job.finalReview!.inputSha256},releaseAt,{}),/Revisione AI finale/u);
});

function transitionFixture(at=checkedAt,ending='Passiamo alla prossima storia.'){
 const job=fixture(at),index=job.script!.sentences.findIndex(s=>!['intro','outro'].includes(s.storyId));
 job.script!.sentences[index].text+=' '+ending;
 job.manifest!.cues[index].text=job.script!.sentences[index].text;
 job.audit!.scriptSha256=scriptDigest(job.script!);
 job.audit!.freshness={...freshnessFixture(job.research!,job.script!,at),evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,at.toISOString()]))};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,at);
 job.finalReview!.captions!.words=job.script!.sentences.map(s=>s.text).join(' ').split(/\s+/u).length;
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 return job;
}

test('an audited marginal transition is advisory in the scoped Daily and cannot invalidate factual release binding',()=>{
 const job=transitionFixture();
 assert.deepEqual(dailyCopyIssues(job.script!,true),[]);assert.equal(dailyCopyIssues(job.script!).length,1);
 assert.equal(scriptReviewIsCurrent(job,checkedAt),true);assert.equal(finalReviewIsBound(job,checkedAt),true);
 assert.equal(factualAuditIsCurrent(job,checkedAt),true);assert.equal(auditIsBound(job,checkedAt),true);
 const negative=structuredClone(job);negative.audit!.passed=false;negative.audit!.issues=['sentence_0: A material unsupported claim.'];
 assert.equal(factualAuditIsCurrent(negative,checkedAt),false);assert.equal(auditIsBound(negative,checkedAt),false);
});

test('spoken production JSON and the legacy transition contract remain blocking with otherwise bound synthetic reviews',()=>{
 const json=transitionFixture(checkedAt,'"mood": "attention"');
 assert.ok(dailyCopyIssues(json.script!,true).some(issue=>issue.includes('Marcatori JSON')));
 assert.equal(scriptReviewIsCurrent(json,checkedAt),true);assert.equal(finalReviewIsBound(json,checkedAt),true);
 assert.equal(factualAuditIsCurrent(json,checkedAt),false);assert.equal(auditIsBound(json,checkedAt),false);
 const legacyAt=new Date('2026-12-03T05:55:00Z'),legacy=transitionFixture(legacyAt);
 assert.equal(scriptReviewIsCurrent(legacy,legacyAt),true);assert.equal(finalReviewIsBound(legacy,legacyAt),true);
 assert.equal(factualAuditIsCurrent(legacy,legacyAt),false);assert.equal(auditIsBound(legacy,legacyAt),false);
});
