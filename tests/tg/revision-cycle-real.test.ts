import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {classifyEditorialFindings,recoveryState} from '../../src/lib/tg/editorial-recovery';
import {scriptDigest,auditTargets} from '../../src/lib/tg/editorial';
import {applyEditorialPatch,bindEditorialPatch,patchRequestTargets} from '../../src/lib/tg/editorial-patch';
import {verifyEditorialPair} from '../../src/lib/tg/verification-pair';
import {verificationEvidenceIsCurrent,type TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import {validateFreshness,researchDigest,freshnessIsCurrent} from '../../src/lib/tg/freshness';
import {auditIsBound} from '../../src/lib/tg/review';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgResearch,TgScript,TgAudit} from '../../src/lib/tg/types';

const captured=JSON.parse(readFileSync(new URL('./fixtures/revision-cycle-20261031.json',import.meta.url),'utf8')) as {
 provenance:{referenceTime:string};job:TgJob;blockedScript:TgScript;blockedRecovery:TgJob['editorialRecovery'];blockedStatus:{scriptSha256:string};
 rounds:{script:TgScript;audit:TgAudit;scriptReview:NonNullable<TgJob['scriptReview']>;durationMs:number}[];
 patches:{baseSha256:string;changes:{target:string;after:string}[]}[];dossier:TgAuditEvidence['data'];
};
const now=new Date(captured.provenance.referenceTime);
const forbidden=async():Promise<never>=>assert.fail('No real API, new selection, full writer, media or publication');
function setup(t:TestContext){
 t.mock.method(globalThis,'fetch',forbidden);
 const job=structuredClone(captured.job);
 const ports:TgProductionPorts={editorialRecovery:true,editorialOnly:true,privateEditorial:job.privateEditorial,maximumEditorialRepairs:3,now:()=>now,
  research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,patch:forbidden,voice:forbidden,render:forbidden,
  checkpoint:async(state,data,detail)=>{Object.assign(job,structuredClone(data),{state});job.events.push({at:now.toISOString(),stage:state,detail});},
  editorialReady:async ready=>{assert.equal(ready.audit!.passed,true);assert.equal(ready.scriptReview!.passed,true);assert.equal(ready.audit!.scriptSha256,scriptDigest(ready.script!));assert.equal(ready.scriptReview!.scriptSha256,scriptDigest(ready.script!));},
 };
 return {job,ports};
}
/** Explicit test-only judgments. Real archived negatives start the scenario;
 * controlled subsequent findings depend on the exact text, never on round count. */
function pair(j:TgJob,r:TgResearch,s:TgScript){
 const audit:TgAudit={...structuredClone(captured.job.audit!),passed:true,issues:[],checks:[],researchRequired:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),freshness:freshnessFixture(r,s,now)};
 return {audit,scriptReview:scriptReviewFixture(j.product,j.date,r,s,now)};
}

test('real 31 October final permitted exclusion clears old findings and receives independent final A/B',async t=>{
 const {job,ports}=setup(t),original=JSON.stringify(captured),before=structuredClone(job.script!),bad=job.audit!.freshness!.checks.find(c=>c.status==='unverifiable')!.storyId;
 assert.equal(job.editorialRepairs,2);assert.equal(job.audit!.passed,false);assert.equal(job.scriptReview!.passed,true);
 assert.ok(job.audit!.checks!.some(c=>c.key==='description'&&c.status==='unverifiable'));
 let checks=0;
 await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{
  checks++;assert.equal(r.stories.some(story=>story.id===bad),false);assert.equal(s.description.includes('Sarajevo'),false);
  assert.deepEqual(s.sentences,before.sentences.filter(v=>v.storyId!==bad));
  return pair(job,r,s);
 }});
 assert.equal(checks,1);assert.equal(job.state,'editorial_ready');assert.equal(job.editorialRepairs,3);assert.equal(job.attempts,captured.job.attempts);
 assert.equal('pendingIssues' in job.editorialRecovery!,false);assert.equal(scriptDigest(job.script!),captured.blockedStatus.scriptSha256);
 assert.equal(JSON.stringify(captured),original,'No change to captured real evidence, counters or original job');
 assert.equal(job.textApproval,undefined);assert.deepEqual(job.assets,[]);
});

test('legacy unbound pendingIssues cannot prevent review of the already changed real eight-story draft',async t=>{
 const {job,ports}=setup(t);job.script=structuredClone(captured.blockedScript);job.editorialRecovery=structuredClone(captured.blockedRecovery);job.editorialRepairs=3;
 const bad=job.research!.stories.find(story=>!job.script!.sentences.some(v=>v.storyId===story.id))!.id;
 job.research!.stories=job.research!.stories.filter(v=>v.id!==bad);
 const used=new Set(job.research!.stories.flatMap(v=>v.sourceIds));job.research!.sources=job.research!.sources.filter(v=>used.has(v.id));
 assert.equal('pendingIssues' in job.editorialRecovery!,true);assert.equal(classifyEditorialFindings(job).length,0,'Old A/B have a different hash');
 let checks=0;await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{checks++;return pair(job,r,s);}});
 assert.equal(checks,1);assert.equal(job.state,'editorial_ready');assert.equal(job.editorialRepairs,3);assert.equal('pendingIssues' in job.editorialRecovery!,false);
 assert.deepEqual(job.editorialRecovery!.decisions,captured.blockedRecovery!.decisions,'Old findings remain available in the diagnostic history');
});

test('removing an actually contested sentence invalidates its old index and requires A/B on the new text',async t=>{
 const {job,ports}=setup(t),index=2,before=job.script!.sentences[index].text,verdict=pair(job,job.research!,job.script!);
 verdict.audit.passed=false;verdict.audit.issues=['sentence_2: contestazione controllata sul testo rimosso'];verdict.audit.checks=[{key:'sentence_2',status:'unsupported',evidence:before,sourceUrls:[]}];
 Object.assign(job,verdict);job.script!.sentences.splice(index,1);job.editorialRepairs=3;
 assert.equal(classifyEditorialFindings(job).length,0);
 let checks=0;await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{checks++;assert.ok(!s.sentences.some(v=>v.text===before));return pair(job,r,s);}});
 assert.equal(checks,1);assert.equal(job.state,'editorial_ready');assert.notEqual(job.audit!.scriptSha256,verdict.audit.scriptSha256);
});

test('a local edit that retains the unsupported fact is detected again, then stops for lack of progress',async t=>{
 const {job,ports}=setup(t),index=1,original=job.script!.sentences[index].text;
 const failing=(r:TgResearch,s:TgScript)=>{
  const result=pair(job,r,s),actual=s.sentences[index].text;
  if(actual.includes('Sarajevo')){result.audit.passed=false;result.audit.issues=['sentence_1: dettaglio non corroborato ancora presente'];result.audit.checks=[{key:'sentence_1',status:'unsupported',evidence:captured.job.audit!.checks!.find(c=>c.key==='sentence_1')!.evidence,sourceUrls:[]}];}
  return result;
 };
 Object.assign(job,failing(job.research!,job.script!));let patches=0,checks=0;
 await produceTg(job,'[]',{...ports,patch:async(_r,s)=>{patches++;s.sentences[index].text=original+' Il dettaglio resta da verificare.';return s;},verifyPair:async(r,s)=>{checks++;return failing(r,s);}});
 assert.equal(job.state,'blocked');assert.equal(patches,1);assert.equal(checks,1);assert.equal(job.editorialRepairs,3);assert.ok(job.script!.sentences[index].text.includes('Sarajevo'));
 assert.equal(job.audit!.passed,false);assert.equal(job.audit!.scriptSha256,scriptDigest(job.script!));assert.ok(job.events.at(-1)!.detail.includes('inefficace'));
 await produceTg(job,'[]',{...ports,verifyPair:forbidden});assert.equal(patches,1,'No further correction or repeated reviews on the same rejected hash');
});

for(const failed of ['A','B'] as const)test(`independent disagreement: ${failed} rejects the current hash and no patch is available, so no approval`,async t=>{
 const {job,ports}=setup(t);job.audit=undefined;job.scriptReview=undefined;job.editorialRepairs=3;let checks=0;
 await produceTg(job,'[]',{...ports,patch:undefined,editorialReady:forbidden,verifyPair:async(r,s)=>{
  checks++;const result=pair(job,r,s);
  if(failed==='A'){result.audit.passed=false;result.audit.issues=['sentence_2: fatto non supportato'];result.audit.checks=[{key:'sentence_2',status:'unsupported',evidence:'Controlled negative judgment',sourceUrls:[]}];}
  else{result.scriptReview.passed=false;result.scriptReview.issues=['Problema sostanziale di comprensione'];result.scriptReview.clauses[2].content=false;result.scriptReview.clauses[2].reason='Controlled comprehension defect';}
  return result;
 }});
 assert.equal(checks,1);assert.equal(job.state,'blocked');assert.equal(job.editorialRepairs,3);assert.equal(job.audit!.scriptSha256,job.scriptReview!.scriptSha256);assert.equal(job.textApproval,undefined);
});

test('old positive A/B cannot approve an edited copy; mismatched new reports also fail closed',async t=>{
 const {job,ports}=setup(t);Object.assign(job,pair(job,job.research!,job.script!));const old=job.audit!.scriptSha256;
 job.script!.title+=' · versione modificata';job.editorialRepairs=3;let checks=0;
 await produceTg(job,'[]',{...ports,editorialReady:forbidden,verifyPair:async(r,s)=>{checks++;const result=pair(job,r,s);result.scriptReview.scriptSha256=old;return result;}});
 assert.equal(checks,1);assert.equal(job.state,'blocked');assert.ok(job.issues[0].includes('stessa versione'));assert.notEqual(old,scriptDigest(job.script!));assert.equal(job.approvedAt,undefined);
});

test('multi-story recovery is not rejected for exceeding the old remaining correction quota',async t=>{
 const {job,ports}=setup(t),before=scriptDigest(job.script!),other=job.audit!.freshness!.checks.find(c=>c.status==='new')!;
 other.status='unverifiable';other.evidence='Second central event cannot be verified in this controlled fixture.';
 assert.equal(classifyEditorialFindings(job).filter(f=>f.kind==='unusable-story').length,2);
 const needsReview=new Error('New A/B required after both exclusions');
 await assert.rejects(produceTg(job,'[]',{...ports,verifyPair:async()=>{throw needsReview;}}),e=>e===needsReview);
 assert.equal(job.state,'verifying');assert.notEqual(scriptDigest(job.script!),before);assert.equal(job.editorialRepairs,4);
 assert.equal(recoveryState(job).excludedStoryIds.length,2);assert.equal(job.audit,undefined);assert.equal(job.scriptReview,undefined);
});

for(const finalError of [false,true])test(`actual H0 → H1 → H2 → exclusion H3, receipt expiry DURING final A: ${finalError?'negative final judgment remains blocked':'manual text gate'}`,async t=>{
 const {job,ports}=setup(t),first=captured.rounds[0];
 // Restore the captured historical start on a test-only copy; no operational
 // job/counter is resumed or overwritten. All three negative pairs are real.
 job.script=structuredClone(first.script);job.audit=undefined;job.scriptReview=undefined;job.editorialRecovery=undefined;job.editorialRepairs=0;job.issues=[];
 t.mock.timers.enable({apis:['Date'],now:Date.parse(first.audit.checkedAt)});
 const hashes:string[]=[],aHashes:string[]=[],bHashes:string[]=[];let patchCalls=0;
 let finalEvidence:TgAuditEvidence|undefined;
 const production:TgProductionPorts={...ports,now:()=>new Date(),patch:async(r,s,issues)=>{
  const raw=captured.patches[patchCalls++];assert.equal(raw.baseSha256,scriptDigest(s));
  const allowed=patchRequestTargets(s,issues),bound=bindEditorialPatch(s,raw,allowed);
  return applyEditorialPatch(s,bound,job.product,r,allowed.map(v=>v.target));
 },verifyPair:async(r,s)=>{
  const hash=scriptDigest(s),started=new Date(),record=captured.rounds.find(v=>v.audit.scriptSha256===hash);
  hashes.push(hash);
  const ids=new Set(r.stories.map(v=>v.id)),data=structuredClone(captured.dossier.filter(v=>ids.has(v.storyId)));
  const oldest=new Date(Math.min(...data.map(v=>Date.parse(v.retrievedAt!)))).toISOString();
  const evidence:TgAuditEvidence={data,sources:data.flatMap(v=>v.sources),webByStory:Object.fromEntries(data.map(v=>[v.storyId,v.sources.map(v=>v.url)])),verification:{version:1,checkedAt:oldest,researchSha256:researchDigest(r),scriptSha256:hash}};
  assert.equal(verificationEvidenceIsCurrent(evidence,r,s,started),true,'Every check starts with genuinely eligible receipts');
  const result=record?structuredClone({audit:record.audit,scriptReview:record.scriptReview}):pair(job,r,s);
  if(record){
   assert.deepEqual(record.audit.checks!.map(v=>v.key).sort(),auditTargets(s).map(v=>v.key).sort(),'Each actual A response covered every required target, not only the reported failure');
  }else{
   assert.equal(hash,captured.blockedStatus.scriptSha256);assert.equal(job.editorialRepairs,3);
   assert.equal(s.description.includes('Sarajevo'),false);assert.equal('pendingIssues' in job.editorialRecovery!,false);
   const prior=captured.job.audit!.freshness!,checks=Object.fromEntries(prior.checks.filter(c=>ids.has(c.storyId)).map(c=>[c.storyId,c]));
   result.audit.checkedAt=started.toISOString();
   result.audit.freshness=validateFreshness({checks},r,s,[],evidence.webByStory,started,oldest,Object.fromEntries(data.map(v=>[v.storyId,v.retrievedAt!])));
   result.scriptReview=scriptReviewFixture(job.product,job.date,r,s,started);
   if(finalError){
    production.patch=undefined; // Only the two captured corrections are available in this fixture.
    result.audit.passed=false;result.audit.issues=['headline_0: «gli aiuti arrivano ma tardi» non dimostra una consegna già avvenuta'];
    result.audit.checks=[{key:'headline_0',status:'unverifiable',evidence:result.audit.issues[0],sourceUrls:evidence.webByStory[r.stories[0].id]}];
   }
   finalEvidence=evidence;
  }
  return verifyEditorialPair(r,s,{evidence:async()=>evidence,audit:async()=>{aHashes.push(hash);t.mock.timers.tick(record?.durationMs??70_000);return result.audit;},review:async()=>{bHashes.push(hash);return result.scriptReview;}});
 }};
 await produceTg(job,'[]',production);
 assert.equal(patchCalls,2);assert.equal(hashes.length,4);assert.deepEqual(aHashes,hashes);assert.deepEqual(bHashes,hashes);
 assert.deepEqual(hashes,[...captured.rounds.map(v=>v.audit.scriptSha256),captured.blockedStatus.scriptSha256]);
 assert.equal(job.editorialRepairs,3);assert.equal(job.attempts,captured.job.attempts);assert.equal(job.research!.stories.length,8);
 assert.equal(scriptDigest(job.script!),captured.blockedStatus.scriptSha256);assert.equal(job.audit!.scriptSha256,job.scriptReview!.scriptSha256);
 assert.equal(verificationEvidenceIsCurrent(finalEvidence!,job.research!,job.script!,new Date()),false,'The same old receipts cannot start another current verification after expiry');
 assert.equal(freshnessIsCurrent(job,new Date(),[]),false,'Public-release freshness remains strict');
 assert.deepEqual(finalEvidence!.data.map(v=>v.retrievedAt),captured.dossier.filter(v=>job.research!.stories.some(s=>s.id===v.storyId)).map(v=>v.retrievedAt),'No timestamp is renewed locally');
 assert.equal(job.state,finalError?'blocked':'editorial_ready');assert.equal(auditIsBound(job,new Date(),[]),!finalError);
 assert.equal(job.textApproval,undefined);assert.equal(job.approvedAt,undefined);assert.deepEqual(job.assets,[]);
});
