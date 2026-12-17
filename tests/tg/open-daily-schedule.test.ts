import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {agentDecision,parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {dueSlot,editionSlot,editionRecoveryDeadline,privateEditorialDuration,slotHasClosed} from '../../src/lib/tg/schedule';
import {createAiApproval,approvalIsBound,auditIsCurrent} from '../../src/lib/tg/review';
import {assertSiteReady,publicSiteEdition} from '../../src/lib/tg/site-publication';
import {publishTimeReached} from '../../src/lib/tg/publishing';
import {editorialBlockNotice} from '../../src/lib/tg/editorial-recovery';
import {finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {dailyScriptDepthIssues} from '../../src/lib/tg/script-depth';
import {checkedDailyFixture} from './editorial-fixture';
import type {TgJob} from '../../src/lib/tg/types';

const plan=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
const now=new Date('2026-11-15T14:00:00Z');
const checkedJob=(at=now)=>checkedDailyFixture(at,{...plan.product,editorialMode:undefined}); // Explicit legacy AI-review fixture.
test('the Daily starts at 06:00 Europe/Rome without a scheduled release time or cutoff',()=>{
 assert.equal('publishTime' in plan.product,false);
 const slot=editionSlot(plan.product,'2026-11-21');assert.equal(slot.prepareAt,'2026-11-21T05:00:00.000Z');assert.equal('scheduledAt' in slot,false);assert.equal('closesAt' in slot,false);
 assert.deepEqual(editionSlot({...plan.product,publishTime:'08:15'},slot.date),slot);
 const summer=editionSlot(plan.product,'2027-06-01');assert.equal(summer.prepareAt,'2027-06-01T04:00:00.000Z');assert.equal('scheduledAt' in summer,false);
 assert.equal(agentDecision(plan,new Date('2026-11-21T04:59:59Z')).due,false);
 for(const at of ['05:00:00','07:45:01','11:00:00','22:59:00']){
  const time=new Date(`2026-11-21T${at}Z`);assert.equal(agentDecision(plan,time).due,true);assert.equal(slotHasClosed(slot,time),false);assert.equal(dueSlot(plan.product,time)?.date,'2026-11-21');
 }
 assert.equal(dueSlot(plan.product,new Date('2026-11-22T04:59:59Z')),undefined,'An open slot must never select yesterday');
 assert.equal(dueSlot(plan.product,new Date('2026-11-22T05:00:00Z'))?.date,'2026-11-22');
 assert.equal(agentDecision({...plan,product:{...plan.product,enabled:false}},now).due,false);
});
test('recovery has no production deadline; private test permits and archived calendars stay bounded',()=>{
 const job=checkedJob();assert.equal(editionRecoveryDeadline(job,now),undefined);assert.equal(privateEditorialDuration(job.product,job.date),2*3600000);
 const trial={...job,privateEditorial:{kind:'private-editorial' as const,publicationEligible:false as const,startedAt:now.toISOString(),deadline:new Date(now.getTime()+60000).toISOString()}};
 assert.equal(editionRecoveryDeadline(trial,now)?.toISOString(),trial.privateEditorial.deadline);
 const archived={...plan.product,productionTime:'06:45',publishTime:'08:15'};
 assert.equal(editionSlot(archived,'2026-11-14').closesAt,'2026-11-14T07:45:00.000Z');
 assert.ok(editionSlot({...archived,siteFirst:false},job.date).closesAt);
 const notice=editorialBlockNotice({...job,attempts:12},[],now);
 assert.equal(notice.secondsRemaining,null);assert.equal(notice.recoverable,true);assert.equal(notice.attemptsRemaining,null);
 assert.equal(editorialBlockNotice({...trial,attempts:3},[],now).recoverable,false,'The private trial retains its attempt allowance');
});
test('current checked media can receive AI approval and website release in the afternoon',()=>{
 const job=checkedJob();assert.equal(auditIsCurrent(job,now),true,JSON.stringify(dailyScriptDepthIssues(job.product,job.script!)));assert.equal(finalReviewIsBound(job,now),true);
 const approval=createAiApproval(job,now,{}),ready={...job,...approval,state:'ready' as const};
 assert.equal(approval.review.mode,'ai');assert.equal(approvalIsBound(ready,{},now),true);assert.doesNotThrow(()=>assertSiteReady(ready,[],now));assert.equal(publishTimeReached(ready,now),true);
 const manifest=publicSiteEdition(ready,now.toISOString());assert.ok('window' in manifest.distribution);assert.equal(manifest.distribution.window,'open-ended');assert.equal('notAfter' in manifest.distribution,false);assert.equal(manifest.distribution.notBefore,now.toISOString());
 assert.throws(()=>assertSiteReady(ready,[],new Date('2026-11-16T14:00:00Z')),'Never relabel yesterday as today');
});
test('removing the editorial cutoff never accepts negative, stale or mismatched evidence',()=>{
 for(const mutate of [(j:TgJob)=>{j.audit!.passed=false},(j:TgJob)=>{j.scriptReview!.passed=false},(j:TgJob)=>{j.finalReview!.passed=false},(j:TgJob)=>{j.audit!.freshness!.checkedAt=new Date(now.getTime()-3600001).toISOString()},(j:TgJob)=>{j.assets[0].sha256='f'.repeat(64)}]){
  const job=checkedJob();mutate(job);assert.throws(()=>createAiApproval(job,now,{}));
 }
});
test('the Daily release time is set by approval of the checked media',()=>{
 const at=new Date('2026-11-15T06:09:11Z'),job=checkedJob(at),approval=createAiApproval(job,at,{}),ready={...job,...approval,state:'ready' as const};
 assert.equal(approval.publicationPlan.scheduledAt,at.toISOString());assert.doesNotThrow(()=>assertSiteReady(ready,[],at));
 assert.equal(publicSiteEdition(ready,at.toISOString()).distribution.notBefore,at.toISOString());
});
