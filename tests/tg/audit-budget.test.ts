import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {auditTargets,auditSchema,scriptDigest} from '../../src/lib/tg/editorial';
import {factAuditBatches,factBatchContext,factBatchPayload,globalFactPayload,targetStoryId,type FactResult} from '../../src/lib/tg/audit-context';
import {verifyEditorialPair} from '../../src/lib/tg/verification-pair';
import {editorialBlockNotice} from '../../src/lib/tg/editorial-recovery';
import {recordProductionFailure} from '../../src/lib/tg/production-runner';
import {editorialConsumptionGuard,consumptionJournal} from '../../src/lib/tg/consumption';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgAudit} from '../../src/lib/tg/types';
const capture=JSON.parse(readFileSync(new URL('./fixtures/audit-budget-private-20261028.json',import.meta.url),'utf8')) as {job:TgJob};
const now=new Date('2026-10-28T13:46:23.073Z');
function material(){
 const j=structuredClone(capture.job),r=j.research!,s=j.script!;
 const data=r.retrievedContext!.map(d=>({storyId:d.storyId,brief:d.brief,sources:d.sourceUrls.map(url=>({url,title:url}))}));
 return {j,r,s,e:{data,sources:data.flatMap(d=>d.sources),webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]))}};
}
function proofs():FactResult[]{
 const {r,s,e}=material();return factAuditBatches(s).filter(keys=>keys.every(k=>targetStoryId(s,k))).map(keys=>({issues:[],checks:Object.fromEntries(keys.map(key=>{
  const c=factBatchContext(r,s,e,[key]),urls=key.startsWith('headline_')?c.searched.webByStory[targetStoryId(s,key)!]:c.citationScopes[key];
  return [key,{status:'supported' as const,evidence:'Synthetic transport proof, not a real editorial verdict.',sourceUrls:urls.slice(0,1)}];
 }))}));
}
test('real private fixture: all 54 targets remain, full relevant evidence/acting preserved exactly; unrelated copy and duplicate catalogues removed',()=>{
 const {r,s,e}=material(),before=JSON.stringify({r,s,e}),batches=factAuditBatches(s);
 assert.equal(batches.length,5);assert.equal(batches.flat().length,54);
 for(const keys of batches.filter(keys=>keys.every(k=>targetStoryId(s,k)))){
  const context=factBatchContext(r,s,e,keys),payload=factBatchPayload(context);
  assert.deepEqual(payload.searched.data,context.searched.data);
  assert.deepEqual(payload.material.research.sources,context.research.sources);
  assert.deepEqual(payload.material.research.stories,context.research.stories);
  for(const {key,...clause} of payload.material.script.sentences)assert.deepEqual(clause,s.sentences[Number(key.slice(9))]);
  assert.ok(payload.material.script.sentences.every(clause=>context.storyIds.includes(clause.storyId)));
  assert.deepEqual(payload.material.targets.map(t=>t.key),context.targets.map(t=>t.key));
 }
 assert.equal(JSON.stringify({r,s,e}),before);
});
test('global consistency uses completed A proofs of every story, never raw dossiers or B; malformed/missing proofs fail closed',()=>{
 const {r,s,e}=material(),results=proofs(),global=globalFactPayload(r,s,e,['title','description'],results);
 assert.equal(global.material.script,s);
 assert.deepEqual(global.material.checkedStoryClaims.map(p=>p.key).sort(),auditTargets(s).filter(t=>targetStoryId(s,t.key)).map(t=>t.key).sort());
 assert.ok(!JSON.stringify(global.material).includes(r.retrievedContext![0].brief));
 assert.throws(()=>globalFactPayload(r,s,e,['description'],results.slice(1)),/Incomplete story proof/);
 const negative=structuredClone(results);const key=Object.keys(negative[0].checks)[0];negative[0].checks[key].status='unsupported';
 assert.equal(globalFactPayload(r,s,e,['description'],negative).material.checkedStoryClaims.find(p=>p.key===key)!.status,'unsupported');
 const wrong=structuredClone(results);wrong[0].checks[key].sourceUrls=['https://unrelated.example/fact'];
 assert.equal(globalFactPayload(r,s,e,['description'],wrong).material.checkedStoryClaims.find(p=>p.key===key)!.status,'unverifiable');
 const sentence=Object.keys(wrong[0].checks).find(k=>k.startsWith('sentence_'))!;
 wrong[0].checks[sentence].sourceUrls=[];
 assert.equal(globalFactPayload(r,s,e,['description'],wrong).material.checkedStoryClaims.find(p=>p.key===sentence)!.status,'unverifiable');
});
test('global closing remains checked with all story proofs; a modified closing cannot bypass evidence checks',()=>{
 const {r,s,e}=material(),key=`sentence_${s.sentences.length-1}`;
 assert.throws(()=>globalFactPayload(r,s,e,[key],[]),/Incomplete story proof/);
 const closing=globalFactPayload(r,s,e,[key],proofs());
 assert.equal(closing.material.script,s);assert.deepEqual(closing.material.targets.map(t=>t.key),[key]);
 s.sentences.at(-1)!.text+=' Il governo ha approvato una legge.';
 assert.throws(()=>globalFactPayload(r,s,e,[key],[]),/Incomplete story proof/);
});
test('schema factors URL enums losslessly; each target still requires a separate verdict and retains citation limits',()=>{
 const {r,s,e}=material(),keys=factAuditBatches(s).find(keys=>keys.every(k=>targetStoryId(s,k)))!,c=factBatchContext(r,s,e,keys);
 const schema=auditSchema(s,c.consultedSourceCatalog.map(s=>s.url),keys,c.searched.webByStory,c.citationScopes);
 const checks=schema.properties.checks as {required:string[];properties:Record<string,{properties:{sourceUrls:{maxItems:number;items:{$ref:string}}}}>};
 assert.deepEqual([...checks.required].sort(),[...keys].sort());
 for(const key of keys){const items=checks.properties[key].properties.sourceUrls.items,name=items.$ref.split('/').at(-1)!;
  const expected=c.citationScopes[key];
  assert.deepEqual((schema.$defs![name] as {enum:string[]}).enum,expected);assert.equal(checks.properties[key].properties.sourceUrls.maxItems,2);
 }
});
test('completed B survives technical A failure only on the same snapshot, without turning the pair into approval',async()=>{
 const {j,r,s}=material(),error=Object.assign(Error('Budget tecnico editoriale raggiunto'),{name:'ProviderError'});
 const b=scriptReviewFixture(j.product,j.date,r,s,now);let saved:unknown,called=0;
 const p={evidence:async()=>({}),audit:async():Promise<TgAudit>=>{throw error;},review:async()=>b,preservePartial:async(value:unknown)=>{called++;saved=value;}};
 await assert.rejects(verifyEditorialPair(r,s,p),e=>e===error);
 assert.deepEqual(saved,{audit:undefined,scriptReview:b});assert.equal(called,1);
 called=0;await assert.rejects(verifyEditorialPair(r,s,{...p,review:async()=>({...b,scriptSha256:'wrong'})}),e=>e===error);assert.equal(called,0);
 // A failing persistence sink must not conceal the original budget stop.
 await assert.rejects(verifyEditorialPair(r,s,{...p,preservePartial:async()=>{throw Error('Disk full');}}),e=>e===error);
 assert.equal(j.state,'failed');assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
});
test('real exhausted-budget fixture is not recoverable; common failure handler preserves counters, reports and stop reason',async()=>{
 const {j}=material(),before={attempts:j.attempts,repairs:j.editorialRepairs,revision:j.revision};
 assert.equal(editorialBlockNotice(j,[],now).recoverable,false);
 delete j.technicalFailure;
 const guard=editorialConsumptionGuard(consumptionJournal(JSON.stringify({kind:'provider',operation:'tg_independent_audit',inputTokens:833095,outputTokens:74628,ok:true})+'\n'),{requests:80,inputTokens:800000,outputTokens:150000});
 let error:unknown;try{guard.before({operation:'tg_independent_audit'});}catch(e){error=e;}
 assert.ok(error instanceof Error);
 await recordProductionFailure(j,error,{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'failed');assert.equal(j.editorialRecovery!.notice!.recoverable,false);assert.equal(j.nextProductionAttemptAt,undefined);
 assert.deepEqual({attempts:j.attempts,repairs:j.editorialRepairs,revision:j.revision},before);
 assert.equal(j.script&&scriptDigest(j.script),scriptDigest(capture.job.script!));
});
