import assert from 'node:assert/strict';
import {test} from 'node:test';
import {editorialFixture} from './editorial-fixture';
import {editionRecoveryDeadline,editionSlot,COVERAGE_WINDOW_CLOSED,addCalendarDays} from '../../src/lib/tg/schedule';
import {recoverDailyCoverage} from '../../src/lib/tg/coverage-recovery';
import {canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {agentDecision} from '../../src/lib/tg/agent-schedule';
import type {DailyAgentSchedule} from '../../src/lib/tg/agent-schedule';
const now=new Date('2026-11-14T08:15:00Z');
function interrupted(){
 const job=editorialFixture(now);job.date='2026-11-14';job.product={...job.product,timezone:'Europe/Rome',productionTime:'06:45',publishTime:'08:15',productionMode:'full',productionStandard:'cdaily-v1',automatic:true,enabled:true};
 job.state='blocked';job.attempts=2;job.assets=[];job.issues=[COVERAGE_WINDOW_CLOSED];delete job.script;delete job.research;delete job.manifest;delete job.textApproval;delete job.approvedAt;delete job.technicalFailure;
 job.coverageRecovery={version:1,rounds:[{round:1,status:'started',at:'2026-11-14T05:45:53Z'}],retained:{stories:[],sources:[],collectedAt:'2026-11-14T05:45:53Z',warnings:[],searchCalls:0},rejectedKeys:[]};return job;
}
test('same-day credit continuation has one consistent collection deadline, without reopening publication',()=>{
 const job=interrupted(),slot=editionSlot(job.product,job.date);assert.ok(slot.closesAt);assert.ok(Date.parse(slot.closesAt)<now.getTime());
 const plan:DailyAgentSchedule={version:1,firstEditionDate:'2026-10-28',productionDriver:'launchd',publicationDriver:'chatgpt-work',product:job.product};assert.equal(agentDecision(plan,now,job).continuing,true);assert.equal(agentDecision(plan,now,job).due,true);
 assert.equal(editionRecoveryDeadline(job,now)?.toISOString(),'2026-11-14T23:00:00.000Z');assert.equal(editionSlot(job.product,job.date).closesAt,slot.closesAt);
 assert.equal(canResumeEditorial(job,{creditTopUpConfirmed:true},now),true);assert.equal(canResumeEditorial(job,{},now),false);assert.equal(job.attempts,2);assert.equal(job.coverageRecovery!.rounds.length,1);
});
test('unstarted reservations, yesterday and private trials retain their actual boundaries',()=>{
 const job=interrupted(),close=editionSlot(job.product,job.date).closesAt;
 assert.equal(editionRecoveryDeadline({...job,attempts:0},now)?.toISOString(),close);
 assert.equal(editionRecoveryDeadline({...job,date:addCalendarDays(job.date,-1)},now)?.toISOString(),editionSlot(job.product,addCalendarDays(job.date,-1)).closesAt);
 const trial={...job,privateEditorial:{kind:'private-editorial' as const,publicationEligible:false as const,startedAt:'2026-11-14T08:14:00.000Z',deadline:'2026-11-14T08:16:00.000Z'}};assert.equal(editionRecoveryDeadline(trial,now)?.toISOString(),trial.privateEditorial.deadline);
});
test('explicit credit continuation does not reopen substantive stops or reset exhausted limits',()=>{
 const job=interrupted();assert.equal(canResumeEditorial({...job,issues:['Fonti insufficienti']},{creditTopUpConfirmed:true},now),false);
 assert.equal(canResumeEditorial({...job,attempts:3},{creditTopUpConfirmed:true},now),false);
 assert.equal(canResumeEditorial({...job,date:'2026-11-13'},{creditTopUpConfirmed:true},now),false);
 assert.equal(canResumeEditorial({...job,coverageRecovery:undefined},{creditTopUpConfirmed:true},now),false);
 assert.equal(canResumeEditorial({...job,approvedAt:now.toISOString()},{creditTopUpConfirmed:true},now),false);
 assert.equal(canResumeEditorial({...job,assets:[{} as typeof job.assets[number]]},{creditTopUpConfirmed:true},now),false);
});

test('the source recovery itself accepts a continued edition but still stops an expired private trial',async()=>{
 const full=editorialFixture(now),job=interrupted(),research=full.research!;
 const initial={version:1 as const,rounds:[{round:1,status:'completed' as const,at:now.toISOString()}],retained:research,rejectedKeys:[]};
 const forbidden=async():Promise<never>=>assert.fail('No provider request is needed for this completed offline fixture');
 const ports={now:()=>now,signal:new AbortController().signal,initial,deadline:editionRecoveryDeadline(job,now),find:forbidden,verify:forbidden,save:async()=>{}};
 const result=await recoverDailyCoverage(job.product,ports);assert.deepEqual(result.stories,research.stories);
 await assert.rejects(recoverDailyCoverage(job.product,{...ports,deadline:new Date(now.getTime()-1)}),/Finestra di recupero chiusa/u);
});
