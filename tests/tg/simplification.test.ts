import {webEvidenceFixtureText} from './fixtures';
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {editorialFixture} from './editorial-fixture';
import {retrieveAuditEvidence,patchEdition} from '../../src/lib/tg/agents';
import {verificationEvidenceIsCurrent} from '../../src/lib/tg/evidence-cache';
import {researchDigest} from '../../src/lib/tg/freshness';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {reviewEvidence,writingEvidence} from '../../src/lib/tg/narrative-policy';
import {factBatchContext} from '../../src/lib/tg/audit-context';
import {composeStoryRecovery} from '../../src/lib/tg/editorial-recovery';
import {dailyScriptDepthIssues} from '../../src/lib/tg/script-depth';
import {applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {editorialConsumption,editorialConsumptionGuard,consumptionJournal} from '../../src/lib/tg/consumption';
import {withProviderTelemetry,observeProvider,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import type {TgJob} from '../../src/lib/tg/types';

const capture=JSON.parse(readFileSync(new URL('./fixtures/editorial-recovery-20261028.json',import.meta.url),'utf8')) as {job:TgJob};
const now=new Date('2026-10-28T07:23:14Z');
function mockKeys(t:TestContext){
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY'] as const,prior=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'});
 t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));
}
test('real 28 fixture: seven stories and the local numeric correction need no artificial padding; archived job remains identical',()=>{
 const j=structuredClone(capture.job),original=JSON.stringify(j);
 const dropped=composeStoryRecovery(j.product,j.research!,j.script!,'c_02982a7bb9e4aa1a60f51b28');
 const i=dropped.script.sentences.findIndex(s=>s.text.includes('decennio precedente'));
 const final=applyEditorialPatch(dropped.script,{baseSha256:scriptDigest(dropped.script),changes:[{target:`sentence_${i}`,before:dropped.script.sentences[i].text,after:dropped.script.sentences[i].text.replace(' rispetto al decennio precedente','')}]},j.product,dropped.research);
 assert.equal(dropped.research.stories.length,7);assert.deepEqual(dailyScriptDepthIssues(j.product,final),[]);
 const words=final.sentences.reduce((n,s)=>n+s.text.split(/\s+/u).length,0);assert.ok(words<780&&words>650);
 assert.equal(JSON.stringify(j),original);assert.equal(JSON.stringify(capture.job),original);
 assert.equal(j.state,'blocked');assert.equal(j.editorialRepairs,3,'No real-job counter reset or approval');
});

test('projection removes operational reports/reserves, never selected sources, dates, full briefs or uncertainty',()=>{
 const j=structuredClone(capture.job),r=j.research!,before=JSON.stringify(r);
 r.retrievedContext=r.stories.map(s=>({storyId:s.id,brief:'Full bound evidence '.repeat(300),sourceUrls:r.sources.filter(v=>s.sourceIds.includes(v.id)).map(v=>v.url)}));
 const augmented=JSON.stringify(r),e=reviewEvidence(r),w=writingEvidence(r);
 assert.equal(e.selectionReport,undefined);assert.equal(e.reservePool,undefined);assert.equal(e.retrievedContext,undefined);
 assert.deepEqual(e.stories,r.stories.map(({facts,...story})=>({...story,proposedFacts:facts})));assert.deepEqual(e.sources,r.sources);assert.deepEqual(w.retrievedContext,r.retrievedContext);
 const evidence={data:r.retrievedContext.map(d=>({...d,sources:d.sourceUrls.map(url=>({url,title:url}))})),sources:[]};
 const c=factBatchContext(r,j.script!,evidence,['sentence_1']);
 assert.equal(c.research.selectionReport,undefined);assert.equal(c.research.reservePool,undefined);
 const id=j.script!.sentences[1].storyId;
 assert.deepEqual(c.research.stories,r.stories.filter(s=>s.id===id).map(({facts,...story})=>({...story,proposedFacts:facts})));
 assert.equal(c.script,j.script);assert.deepEqual(c.searched.data,evidence.data.filter(s=>s.storyId===id));
 assert.equal(JSON.stringify(r),augmented);assert.notEqual(before,augmented);
});

test('actual search adapter reuses only unchanged verified stories, preserves dates and refreshes changed or expired evidence',async t=>{
 mockKeys(t);t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const j=editorialFixture(now),r=j.research!,s=j.script!,signal=new AbortController().signal;let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  calls++;const request=JSON.parse(String(init?.body));assert.equal(request.max_tool_calls,3);
  const url='https://www.ansa.it/synthetic-evidence';
  return Response.json({status:'completed',model:'mock',usage:{input_tokens:10,output_tokens:5},output:[{type:'web_search_call',action:{sources:[{url,title:'Synthetic original source'}]}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText('Synthetic bound evidence '+url,request),annotations:[{type:'url_citation',url,title:'Synthetic original source'}]}]}]});
 });
 const first=await retrieveAuditEvidence(r,s,signal,undefined,'verification');assert.equal(calls,r.stories.length);
 const next=structuredClone(s);next.sentences[1].text+=' Un dettaglio modificato.';
 const second=await retrieveAuditEvidence(r,next,signal,undefined,'verification',first);
 assert.equal(calls,r.stories.length);assert.equal(second.data.filter(d=>first.data.includes(d)).length,r.stories.length);
 assert.ok(verificationEvidenceIsCurrent(second,r,next,now));assert.equal(second.verification!.scriptSha256,scriptDigest(next));
 assert.equal(second.verification!.researchSha256,researchDigest(r));
 assert.equal(second.verification!.checkedAt,first.verification!.checkedAt,'No moving retrieval date');
 const third=await retrieveAuditEvidence(r,{...next,title:'Metadata correction'},signal,undefined,'verification',second);
 assert.equal(calls,r.stories.length);assert.deepEqual(third.data,second.data);
 // A legacy/unbound query and an incomplete dossier cannot masquerade as a complete retrieval receipt.
 const unbound=structuredClone(third);for(const d of unbound.data){delete d.querySha256;delete d.retrieval;}
 await retrieveAuditEvidence(r,next,signal,undefined,'verification',unbound);assert.equal(calls,2*r.stories.length);
 const expired=structuredClone(third);expired.verification!.checkedAt=new Date(now.getTime()-300001).toISOString();for(const d of expired.data)d.retrievedAt=expired.verification!.checkedAt;
 await retrieveAuditEvidence(r,next,signal,undefined,'verification',expired);assert.equal(calls,3*r.stories.length);
 const changed=structuredClone(r);changed.sources[0].evidence+=' Different source facts.';
 const affected=changed.stories.filter(story=>story.sourceIds.includes(changed.sources[0].id)).length;
 await retrieveAuditEvidence(changed,next,signal,undefined,'verification',third);assert.equal(calls,3*r.stories.length+affected);
 const researchOnly=await retrieveAuditEvidence(r,next,signal);const before=calls;
 await retrieveAuditEvidence(r,next,signal,undefined,'verification',researchOnly);assert.equal(calls,before);
 assert.ok(first.data.every(d=>d.retrievedAt===now.toISOString()&&d.querySha256));
});

test('a quota stop in bounded retrieval does not launch the remaining story searches',async t=>{
 mockKeys(t);const j=structuredClone(capture.job);let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{code:'insufficient_quota',message:'Insufficient quota'}},{status:429});});
 await assert.rejects(retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal),e=>classifyProviderFailure(e).kind==='credits_exhausted');
 assert.equal(calls,3,'Only already-started requests; no queue drain or retry');
});

test('real patch adapter sends only exact authorized fields and affected evidence, with no unrelated changes',async t=>{
 mockKeys(t);const j=structuredClone(capture.job),r=j.research!,s=j.script!;
 r.retrievedContext=r.stories.map(story=>({storyId:story.id,brief:`Complete evidence for ${story.id}`,sourceUrls:r.sources.filter(v=>story.sourceIds.includes(v.id)).map(v=>v.url)}));
 const index=s.sentences.findIndex(v=>v.text.includes('decennio precedente')),original=JSON.stringify(s);
 t.mock.method(globalThis,'fetch',async(_url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body)),material=JSON.parse(request.input);
  assert.equal(material.script,undefined);assert.equal(material.targets.length,1);assert.equal(material.targets[0].target,`sentence_${index}`);assert.equal(material.targets[0].before,s.sentences[index].text);assert.equal(material.research.stories.length,1);assert.equal(material.research.stories[0].id,s.sentences[index].storyId);
  assert.deepEqual(material.research.retrievedContext,r.retrievedContext!.filter(d=>d.storyId===s.sentences[index].storyId));
  assert.equal(material.research.selectionReport,undefined);assert.equal(request.reasoning.effort,'low');
  const patch={baseSha256:scriptDigest(s),changes:[{target:`sentence_${index}`,after:s.sentences[index].text.replace(' rispetto al decennio precedente','')}]};
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(patch)}]}]});
 });
 const result=await patchEdition(j.product,r,s,[`sentence_${index}: confronto non corroborato`],new AbortController().signal,j.date);
 assert.notEqual(scriptDigest(result),scriptDigest(s));assert.equal(JSON.stringify(s),original);
 assert.deepEqual(result.headlines,s.headlines);assert.deepEqual(result.sentences.filter((_,i)=>i!==index),s.sentences.filter((_,i)=>i!==index));
});

const observation=(operation='tg_script'):ProviderObservation=>({operation,model:'fixture',startedAt:now.toISOString(),finishedAt:now.toISOString(),durationMs:10,ok:true,attempt:1,inputTokens:100,outputTokens:20,cachedInputTokens:40});
test('consumption guard restores history, reserves concurrent calls and stops technically before the provider; no editorial retry or reset',async()=>{
 const records=consumptionJournal(JSON.stringify({kind:'provider',...observation()})+'\n');
 const guard=editorialConsumptionGuard(records,{requests:2,inputTokens:1000,outputTokens:1000}),events:ProviderObservation[]=[];let invocations=0;
 const work=()=>withProviderTelemetry(async e=>{guard.record(e);events.push(e);},()=>observeProvider({operation:'tg_script',model:'fixture'},async()=>{invocations++;return true;},()=>({inputTokens:100,outputTokens:20})),guard.before);
 await work();await assert.rejects(work(),e=>{assert.equal(technicalRetryDecision(e,1).retry,false);assert.match((e as Error).message,/Budget tecnico/);return true;});
 assert.equal(invocations,1);assert.equal(events.length,1,'A denied call has no fabricated provider observation');
 records.push({kind:'provider',...events[0]});const resumed=editorialConsumptionGuard(records,{requests:2,inputTokens:1000,outputTokens:1000});
 assert.throws(()=>resumed.before({operation:'tg_script'}),/Budget tecnico/);
 const tokens=editorialConsumptionGuard(records,{requests:80,inputTokens:200,outputTokens:1000});assert.throws(()=>tokens.before({operation:'tg_web_evidence'}),/Budget tecnico/);
 assert.doesNotThrow(()=>tokens.before({operation:'non_editorial_operation'}));
 assert.throws(()=>consumptionJournal('{truncated'),e=>{assert.equal(technicalRetryDecision(e,1).retry,false);return true;},'Never erase a corrupt journal to reset consumption');
 assert.throws(()=>consumptionJournal(JSON.stringify({kind:'provider',inputTokens:-1})),/Diario provider/);
 assert.throws(()=>consumptionJournal('',true),/Diario provider/,'Missing resume history cannot reset the budget');
 assert.deepEqual(consumptionJournal(''),[],'A new job may start with an empty journal');
 const outputs=editorialConsumptionGuard(records,{requests:80,inputTokens:1000,outputTokens:40});assert.throws(()=>outputs.before({operation:'tg_script'}),/Budget tecnico/);
 const concurrent=editorialConsumptionGuard([],{requests:2,inputTokens:1000,outputTokens:1000});let sent=0;
 const results=await withProviderTelemetry(async()=>{},()=>Promise.allSettled([1,2,3].map(()=>observeProvider({operation:'tg_script',model:'fixture'},async()=>{sent++;return true;}))),concurrent.before);
 assert.equal(sent,2);assert.equal(results.filter(r=>r.status==='rejected').length,1);
});
test('summary separates concurrent phase time, known usage, cache subsets and unavailable web counts/costs',()=>{
 const records=[{kind:'provider',...observation()}, {kind:'provider',...observation('tg_web_evidence'),inputTokens:undefined,outputTokens:undefined},
  {kind:'phase',operation:'production',startedAt:now.toISOString(),finishedAt:new Date(now.getTime()+100).toISOString(),durationMs:100},
  {kind:'phase',operation:'A',durationMs:90},{kind:'phase',operation:'B',durationMs:70}];
 const summary=editorialConsumption(records);assert.equal(summary.activeProductionMs,100);assert.equal(summary.elapsedIncludingPausesMs,100);
 assert.equal(summary.inputTokens,100);assert.equal(summary.cachedInputTokens,80);assert.equal(summary.usageUnavailable,1);assert.equal(summary.webSearchCalls,null);assert.equal(summary.monetaryCost,null);
});

test('actual retrieval refreshes expired stories individually while reusing newer exact-query proof from an older envelope',async t=>{
 mockKeys(t);t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const j=editorialFixture(now),r=j.research!,s=j.script!,signal=new AbortController().signal;let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{
  calls++;const url='https://www.ansa.it/synthetic-current-proof';
  return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:[{url,title:'Synthetic proof'}]}},{type:'message',content:[{type:'output_text',text:`Synthetic proof ${url}`,annotations:[{type:'url_citation',url,title:'Synthetic proof'}]}]}]});
 });
 const first=await retrieveAuditEvidence(r,s,signal,undefined,'verification');assert.equal(calls,r.stories.length);
 t.mock.timers.tick(4*60_000);
 const changed=structuredClone(s);changed.sentences[1].text+=' A changed claim.';
 const second=await retrieveAuditEvidence(r,changed,signal,undefined,'verification',first,[changed.sentences[1].storyId]);
 assert.equal(calls,r.stories.length+1);
 t.mock.timers.tick(2*60_000);
 const third=await retrieveAuditEvidence(r,changed,signal,undefined,'verification',second);
 assert.equal(calls,2*r.stories.length,'The newer story is not searched twice because a sibling expired');
 const retained=second.data.find(d=>d.storyId===changed.sentences[1].storyId)!;
 assert.equal(third.data.find(d=>d.storyId===retained.storyId),retained);
 assert.equal(retained.retrievedAt,new Date(now.getTime()+4*60_000).toISOString());
 assert.ok(verificationEvidenceIsCurrent(third,r,changed,new Date()));
});
