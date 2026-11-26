import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {applyEditorialPatch,bindEditorialPatch,patchRequestTargets,canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';
import {validateScriptReview} from '../../src/lib/tg/script-review';
import {editorialConsumptionGuard,EDITORIAL_CONSUMPTION_LIMITS,EditorialBudgetError} from '../../src/lib/tg/consumption';
import type {ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import type {TgJob,TgScript,TgAudit,TgScriptReview,TgResearch} from '../../src/lib/tg/types';

const real=JSON.parse(readFileSync(new URL('./fixtures/revision-budget-20261103.json',import.meta.url),'utf8')) as {
 provenance:{referenceTime:string};product:TgJob['product'];date:string;research:TgResearch;privateEditorial:TgJob['privateEditorial'];createdAt:string;attempts:number;
 rounds:{script:TgScript;audit:TgAudit;scriptReview:TgScriptReview}[];
 patches:{baseSha256:string;changes:{target:string;after:string}[]}[];providerCalls:ProviderObservation[];
};
const now=new Date(real.provenance.referenceTime);
const forbidden=async():Promise<never>=>assert.fail('No network, full writer, selection, media or publication');
function setup(t:TestContext){
 t.mock.method(globalThis,'fetch',forbidden);
 const job:TgJob={id:'c'.repeat(24),edition:'it',date:real.date,product:structuredClone(real.product),research:structuredClone(real.research),script:structuredClone(real.rounds[0].script),state:'verifying',attempts:real.attempts,editorialRepairs:0,assets:[],issues:[],events:[],deliveries:[],createdAt:real.createdAt,updatedAt:real.createdAt,privateEditorial:structuredClone(real.privateEditorial)};
 const ports:TgProductionPorts={editorialRecovery:true,editorialOnly:true,privateEditorial:job.privateEditorial,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,patch:forbidden,
  checkpoint:async(state,data,detail)=>{Object.assign(job,structuredClone(data),{state});job.events.push({at:now.toISOString(),stage:state,detail});},
  editorialReady:async ready=>{assert.equal(ready.audit!.scriptSha256,scriptDigest(ready.script!));assert.equal(ready.scriptReview!.scriptSha256,scriptDigest(ready.script!));assert.ok(ready.audit!.passed&&ready.scriptReview!.passed);},
 };
 return {job,ports};
}
function positive(job:TgJob,r:TgResearch,s:TgScript):{audit:TgAudit;scriptReview:TgScriptReview}{
 // Explicitly synthetic: used only by general orchestration tests below,
 // never claimed as a fifth real verdict on the archived news edition.
 return {audit:{...structuredClone(real.rounds[0].audit),passed:true,issues:[],checks:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),freshness:freshnessFixture(r,s,now)},scriptReview:scriptReviewFixture(job.product,job.date,r,s,now)};
}

test('replay all four actual 3 November verdicts: fourth patch is reachable, counters/history survive, new final hash still requires real A/B',async t=>{
 const {job,ports}=setup(t);let checks=0,patches=0;const verified:string[]=[],original=JSON.stringify(real);
 const needsRealReview=new Error('Fifth A/B deliberately unavailable: no fabricated approval');
 await assert.rejects(produceTg(job,'[]',{...ports,verifyPair:async(_r,s)=>{
  const index=checks++;verified.push(scriptDigest(s));
  if(index<4){assert.deepEqual(s,real.rounds[index].script);return structuredClone({audit:real.rounds[index].audit,scriptReview:real.rounds[index].scriptReview});}
  assert.equal(job.editorialRepairs,4);assert.equal(job.audit,undefined);assert.equal(job.scriptReview,undefined);throw needsRealReview;
 },patch:async(r,s,issues)=>{
  const index=patches++,allowed=patchRequestTargets(s,issues);
  if(index<3)return applyEditorialPatch(s,bindEditorialPatch(s,real.patches[index],allowed),job.product,r,allowed.map(t=>t.target));
  assert.equal(index,3);assert.equal(job.editorialRepairs,3);assert.ok(issues.some(v=>v.includes('4.834')));assert.ok(issues.some(v=>v.includes('description')));
  const targets=['description','change_2','sentence_10'];assert.ok(targets.every(key=>allowed.some(t=>t.target===key)));
  const after=[s.description.replace('manca una conferma ufficiale americana','un funzionario Usa ha confermato azioni difensive nello Stretto, mentre i dettagli restano da chiarire'),
   'Un funzionario Usa conferma azioni difensive nello Stretto; bersaglio e portata restano da chiarire.',
   'AP descrive il peggior anno americano per il morbillo dal 1991; Adnkronos riferisce oltre 4.800 casi.'];
  return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:targets.map((target,i)=>({target,before:allowed.find(t=>t.target===target)!.before,after:after[i]}))},job.product,r,allowed.map(t=>t.target));
 }}),error=>error===needsRealReview);
 assert.equal(checks,5);assert.equal(patches,4);assert.equal(new Set(verified).size,5);assert.equal(job.editorialRepairs,4);assert.equal(job.attempts,1);
 assert.equal(job.editorialRecovery!.patchRequests,4);assert.equal(job.textApproval,undefined);assert.notEqual(job.state,'editorial_ready');assert.ok(job.script);
 assert.equal(JSON.stringify(real),original,'Historical verdicts and fixtures remain unchanged');
 t.diagnostic('Four real archived A/B rounds and three actual patches replayed. A fourth evidence-based local patch is permitted; the next actual model verdict remains unknown.');
});

test('actual remaining provider budget admits patch plus both final reviewers without increasing any configured ceiling',async()=>{
 const guard=editorialConsumptionGuard(real.providerCalls.map(r=>({...r,kind:'provider'})));
 for(const operation of ['tg_editorial_patch','tg_freshness_audit','tg_script_review_b']){
  const meta=real.providerCalls.findLast(r=>r.operation===operation)!;
  await guard.before({...meta,callId:`offline-${operation}`});
 }
 const s=guard.snapshot();assert.equal(s.requests,41);assert.equal(s.knownInputTokens,686357);assert.equal(s.knownOutputTokens,62694);
 assert.deepEqual(s.hardLimits,EDITORIAL_CONSUMPTION_LIMITS);assert.ok(s.pendingInputReservation>0);assert.ok(s.pendingOutputReservation>0);
});

test('six distinct local corrections can reach the manual gate; every new hash receives independent A/B',async t=>{
 const {job,ports}=setup(t);let patches=0,checks=0;const hashes:string[]=[];
 await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{
  checks++;hashes.push(scriptDigest(s));assert.equal(job.audit,undefined);assert.equal(job.scriptReview,undefined);
  const v=positive(job,r,s);
  if(patches<6){v.audit.passed=false;v.audit.issues=[`title: «${s.title}» richiede una correzione fattuale distinta ${patches}.`];v.audit.checks=[{key:'title',status:'unsupported',evidence:v.audit.issues[0],sourceUrls:[]}];}
  return v;
 },patch:async(r,s)=>{patches++;return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'title',before:s.title,after:`Titolo sintetico verificabile della prova ${patches}`}]},job.product,r,['title']);}});
 assert.equal(job.state,'editorial_ready');assert.equal(patches,6);assert.equal(checks,7);assert.equal(new Set(hashes).size,7);assert.equal(job.editorialRepairs,6);assert.equal(job.textApproval,undefined);
});

test('same blocking finding after a real text change stops before paying for another ineffective patch',async t=>{
 const {job,ports}=setup(t);let patches=0,checks=0;
 await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{
  checks++;const v=positive(job,r,s);v.audit.passed=false;v.audit.issues=['sentence_1: errore fattuale ancora presente'];v.audit.checks=[{key:'sentence_1',status:'unsupported',evidence:'Errore fattuale ancora presente.',sourceUrls:[]}];return v;
 },patch:async(r,s)=>{patches++;return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_1',before:s.sentences[1].text,after:s.sentences[1].text+' Il fatto resta da chiarire.'}]},job.product,r,['sentence_1']);}});
 assert.equal(job.state,'blocked');assert.equal(patches,1);assert.equal(checks,2);assert.match(job.events.at(-1)!.detail,/inefficace/u);assert.equal(job.editorialRecovery!.notice!.recoverable,false);assert.equal(canResumeEditorial(job),false);
 const changed=structuredClone(job);changed.script!.title+=' · corretto manualmente';assert.equal(canResumeEditorial(changed),true);
 await produceTg(job,'[]',{...ports,patch:forbidden,verifyPair:forbidden});assert.equal(job.state,'blocked');
});

for(const equivalent of [false,true])test(`no oscillation or cosmetic progress: equivalent=${equivalent}`,async t=>{
 const {job,ports}=setup(t),first=structuredClone(job.script!);let patches=0,checks=0;
 await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{
  const v=positive(job,r,s);v.audit.passed=false;v.audit.issues=[`title: nuova contestazione ${checks++}`];v.audit.checks=[{key:'title',status:'unsupported',evidence:v.audit.issues[0],sourceUrls:[]}];return v;
 },patch:async(r,s)=>{patches++;return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'title',before:s.title,after:equivalent?'  '+s.title+'  ':patches===1?'Titolo alternativo della prova':first.title}]},job.product,r,['title']);}});
 assert.equal(job.state,'blocked');assert.equal(patches,equivalent?1:2);assert.equal(checks,equivalent?1:2);assert.equal(job.editorialRepairs,equivalent?0:1);assert.match(job.events.at(-1)!.detail,/senza progresso|ciclica/u);
});

test('style advisory never invokes the patch, even if the model labels naturalness blocking',async t=>{
 const {job,ports}=setup(t);let calls=0;
 await produceTg(job,'[]',{...ports,verifyPair:async(r,s)=>{
  calls++;const v=positive(job,r,s);v.scriptReview=validateScriptReview({reviewedSentenceCount:s.sentences.length,summary:'Solo una preferenza stilistica, senza problema sostanziale di comprensione.',findings:[{severity:'blocking',criterion:'naturalness',reason:'Preferirei una formulazione più fluida in questo singolo passaggio.',passages:[s.sentences[1].text]}]},job.product,job.date,r,s,'fixture/offline-B',now);return v;
 }});
 assert.equal(job.state,'editorial_ready');assert.equal(calls,1);assert.equal(job.editorialRepairs,0);assert.equal(job.scriptReview!.advisories!.length,1);
});

test('an actual provider budget denial still stops the fourth operation before any call or text change',async t=>{
 const {job,ports}=setup(t);job.script=structuredClone(real.rounds[3].script);job.audit=structuredClone(real.rounds[3].audit);job.scriptReview=structuredClone(real.rounds[3].scriptReview);job.editorialRepairs=3;
 const before=scriptDigest(job.script),guard=editorialConsumptionGuard(real.providerCalls.map(r=>({...r,kind:'provider'})));let attempted=0;
 await assert.rejects(produceTg(job,'[]',{...ports,verifyPair:forbidden,patch:async()=>{
  attempted++;await guard.before({operation:'tg_editorial_patch',model:'gpt-5.4-mini',callId:'denied-offline',maxOutputTokens:150001});return forbidden();
 }}),EditorialBudgetError);
 assert.equal(attempted,1);assert.equal(scriptDigest(job.script!),before);assert.equal(job.editorialRepairs,3);assert.equal(job.textApproval,undefined);
 assert.equal(guard.snapshot().requests,38);assert.equal(guard.snapshot().pendingOutputReservation,0);
});
