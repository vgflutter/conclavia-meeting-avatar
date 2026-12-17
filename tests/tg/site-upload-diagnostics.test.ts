import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {checkedDailyFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {beginReleaseFreshness} from '../../src/lib/tg/release-freshness';
import {createAiApproval} from '../../src/lib/tg/review';
import {siteUploadDiagnostics} from '../../src/lib/tg/site-upload-diagnostics';
import {canRenewAfterUpload} from '../../src/lib/tg/site-upload-staging';
import type {TgJob} from '../../src/lib/tg/types';

const checkedAt=new Date('2026-12-11T05:55:00Z'),releaseAt=new Date('2026-12-11T12:10:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));delete product.editorialMode; // Explicit legacy AI-review fixture.
function fixture(){
 const job=checkedDailyFixture(checkedAt,product);
 job.audit!.freshness!.evidenceRetrievedAt=Object.fromEntries(job.research!.stories.map(s=>[s.id,checkedAt.toISOString()]));
 job.finalReview!.inputSha256=finalReviewInputDigest(job);
 return job;
}
function renewedFixture(){
 const job=fixture();
 const audit={...structuredClone(job.audit!),checkedAt:releaseAt.toISOString(),
  freshness:{...freshnessFixture(job.research!,job.script!,releaseAt),
   evidenceRetrievedAt:Object.fromEntries(job.research!.stories.map(s=>[s.id,releaseAt.toISOString()]))}};
 job.releaseFreshness={...beginReleaseFreshness(job,releaseAt),status:'passed',completedAt:releaseAt.toISOString(),audit};
 Object.assign(job,createAiApproval(job,releaseAt,{}),{state:'ready'});
 return job;
}

test('diagnostics distinguishes an immutable six-hour-old video from missing current news evidence',()=>{
 const job=fixture(),before=structuredClone(job),report=siteUploadDiagnostics(job,releaseAt);
 assert.deepEqual(report.current,{audit:false,final:true,approval:false});
 assert.equal(report.originalReports.audit.validWithAgeLimit,false);
 assert.equal(report.originalReports.final.validWithAgeLimit,false);
 assert.equal(report.originalReports.final.checkedAt,checkedAt.toISOString());
 assert.equal(report.originalReports.final.ageMilliseconds,releaseAt.getTime()-checkedAt.getTime());
 assert.equal(report.atApproval,undefined);
 assert.deepEqual(job,before,'inspection must not renew reports or mutate the job');
});

test('renewed release evidence is green while the age-limited original reports remain honestly old',t=>{
 t.mock.method(globalThis,'fetch',async()=>assert.fail('Read-only diagnostics must never submit a request'));
 const job=renewedFixture(),before=structuredClone(job),report=siteUploadDiagnostics(job,releaseAt);
 assert.deepEqual(report.current,{audit:true,final:true,approval:true});
 assert.deepEqual(report.atApproval,report.current);
 assert.equal(report.originalReports.audit.validWithAgeLimit,false);
 assert.equal(report.originalReports.final.validWithAgeLimit,false);
 assert.equal(job.audit!.checkedAt,checkedAt.toISOString());
 assert.equal(job.finalReview!.checkedAt,checkedAt.toISOString());
 assert.deepEqual(job,before);
});

test('tampered content, media or receipt is never reported as a valid release',()=>{
 const changes:Array<(job:TgJob)=>void>=[
  job=>{job.script!.sentences[0].text+=' Changed content.';},
  job=>{job.assets[0].sha256='f'.repeat(64);},
  job=>{job.releaseFreshness!.inputSha256='f'.repeat(64);},
 ];
 for(const change of changes){
  const job=renewedFixture();change(job);const before=structuredClone(job),report=siteUploadDiagnostics(job,releaseAt);
  assert.equal(report.current.audit,false);assert.equal(report.current.approval,false);
  if(job.script!.sentences[0].text.endsWith(' Changed content.')||job.assets[0].sha256==='f'.repeat(64))assert.equal(report.current.final,false);
  assert.deepEqual(job,before);
 }
});

test('negative or expired release evidence stays negative even with a bound video',()=>{
 const failed=renewedFixture();failed.releaseFreshness!.audit!.passed=false;
 failed.releaseFreshness!.audit!.issues=['A documented contradiction remains unresolved.'];
 assert.equal(siteUploadDiagnostics(failed,releaseAt).current.audit,false);
 const expired=renewedFixture(),later=new Date(releaseAt.getTime()+6*60_000);
 const report=siteUploadDiagnostics(expired,later);
 assert.equal(report.current.audit,false);assert.equal(report.current.final,true);
 const negative=renewedFixture();negative.finalReview!.passed=false;
 assert.equal(siteUploadDiagnostics(negative,releaseAt).current.final,false);
 assert.equal(siteUploadDiagnostics(negative,releaseAt).current.approval,false);
});

test('diagnostic release video policy does not extend the default to manual products or another day',()=>{
 const manual=fixture();manual.product.textReviewMode='manual';manual.manifest!.product=manual.product;
 manual.finalReview!.inputSha256=finalReviewInputDigest(manual);
 assert.equal(siteUploadDiagnostics(manual,releaseAt).current.final,false);
 assert.equal(siteUploadDiagnostics(fixture(),new Date('2026-12-12T08:00:00Z')).current.final,false);
});

test('a same-day handoff can renew its proven positive receipt only after evidence expires',()=>{
 const job=renewedFixture(),before=structuredClone(job);
 const expiry=releaseAt.getTime()+5*60_000;
 assert.equal(canRenewAfterUpload(job,[],new Date(expiry-1)),false);
 assert.equal(canRenewAfterUpload(job,[],new Date(expiry+1)),true);
 assert.equal(canRenewAfterUpload(job,[],new Date('2026-12-12T08:00:00Z')),false);
 assert.deepEqual(job,before);
});

test('a failed verdict, credit block, different asset or missing approval cannot request a handoff renewal',()=>{
 const expired=new Date(releaseAt.getTime()+6*60_000);
 const changes:Array<(job:TgJob)=>void>=[
  job=>{job.releaseFreshness!.status='changed';},
  job=>{job.releaseFreshness!.audit!.passed=false;},
  job=>{job.releaseFreshness!.audit!.researchRequired=[job.research!.stories[0].id];},
  job=>{job.technicalFailure={kind:'credits_exhausted',retryable:false,statusCode:429,at:expired.toISOString(),attempt:job.attempts};},
  job=>{job.assets[0].bytes++;},
  job=>{job.approvedAt=undefined;},
  job=>{job.product.textReviewMode='manual';},
  job=>{job.state='publishing';},
 ];
 for(const change of changes){const job=renewedFixture();change(job);assert.equal(canRenewAfterUpload(job,[],expired),false);}
});
