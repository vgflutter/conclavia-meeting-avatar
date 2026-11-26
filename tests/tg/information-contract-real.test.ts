import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {corroborateResearch,judgeEdition} from '../../src/lib/tg/agents';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {recoveryState,usableReserves} from '../../src/lib/tg/editorial-recovery';
import {researchDigest} from '../../src/lib/tg/freshness';
import {scriptDigest} from '../../src/lib/tg/editorial';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgProduct,TgResearch,TgScript,TgJob} from '../../src/lib/tg/types';

// Original 2 November proposals, source passages and judgements. Replaying the
// transport contract does not establish the truth of any simulated judgement.
const fixture=JSON.parse(readFileSync(new URL('./fixtures/editorial-losses-20261102.json',import.meta.url),'utf8')) as {research:TgResearch;product:TgProduct;script:TgScript};
const now=new Date('2026-11-02T05:47:00Z'),cyberId='c_c0a4d855b1be07177c614978';
function offline(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No unmocked network request is permitted'));
}
function material(){
 const research=structuredClone(fixture.research),ids=new Set(research.stories.map(s=>s.id));
 const data=research.dossier!.filter(d=>ids.has(d.storyId));
 const evidence:TgAuditEvidence={data,sources:[...new Map(data.flatMap(d=>d.sources).map(s=>[s.url,{url:s.url,title:s.title}])).values()],webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]))};
 const contract=sourceReviewContract(research,evidence,now);
 const decisions=Object.fromEntries(research.stories.map(s=>{
  const c=research.selectionReport!.candidates.find(c=>c.id===s.id)!.check!;
  const evidenceRefs=c.sourceUrls.map(url=>Number(Object.entries(contract.material.references).find(([,r])=>r.url===url)![0]));
  return [s.id,{decision:'admit',scope:c.scope,reason:'',evidenceRefs}];
 }));
 return {research,evidence,contract,decisions};
}

for(const reason of ['', 'Accuse non verificate.', 'Le prove confermano gli attacchi e gli avvisi falsi, non dimostrano accuse reciproche fra i due governi.']){
 test(`real corroboration/writer contract: admitted central event retains exact limitation ${JSON.stringify(reason)}`,async t=>{
  offline(t);const {research,evidence,decisions}=material(),before=JSON.stringify(research);let calls=0;
  decisions[cyberId].reason=reason;
  t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
   calls++;const q=JSON.parse(String(init?.body));
   assert.equal(q.text.format.name,'tg_research_corroboration');
   assert.match(q.input,/An admit verifies the central development, not every proposed detail/u);
   assert.match(q.input,/even briefly/u);
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({checks:decisions})}]}]});
  });
  const result=await corroborateResearch(research,evidence,new AbortController().signal,now,fixture.product);
  assert.equal(calls,1);assert.equal(result.research.stories.length,5);
  assert.equal(result.review.checks[cyberId].reason,reason,'No generic approval replaces an empty reason');
  const entry=result.research.selectionReport!.candidates.find(c=>c.id===cyberId)!;
  assert.equal(entry.decision,'selected');assert.equal(entry.check!.reason,reason);
  const view=writingEvidence(result.research),story=view.stories.find(s=>s.id===cyberId)!;
  assert.equal(story.corroboration!.reason,reason);assert.equal(story.corroboration!.coreSupported,true);
  assert.equal('changedSinceYesterday' in story,false);assert.equal('uncertainty' in story,false);
  assert.equal(story.proposedDevelopment,research.stories.find(s=>s.id===cyberId)!.changedSinceYesterday);
  assert.match(story.proposedDevelopment,/scambio di accuse/u,'The original unsupported proposal is retained as a proposal, never silently certified or rewritten');
  assert.ok(story.proposedFacts.some(f=>f.text.includes('si accusano reciprocamente')));
  assert.ok(story.proposedFacts.every(f=>!('verified' in f)&&!('status' in f)));
  assert.deepEqual(story.proposedFacts,research.stories.find(s=>s.id===cyberId)!.facts);
  assert.match(String(view.retrievedContext!.find(d=>d.storyId===cyberId)!.brief),/mutual blame remains unverified/u);
  assert.deepEqual(story.corroboration!.sourceIds,entry.check!.sources!.map(s=>s.id));
  assert.ok(story.corroboration!.sourceIds!.every(id=>story.sourceIds.includes(id)));
  const previousView={...view,stories:view.stories.map(s=>Object.fromEntries(Object.entries({...s,changedSinceYesterday:s.proposedDevelopment,uncertainty:s.proposedUncertainty}).filter(([key])=>!['corroboration','proposedDevelopment','proposedUncertainty'].includes(key))))};
  t.diagnostic(JSON.stringify({operation:'writer-material',basis:'UTF-8 bytes, not tokens or cost',limitationCharacters:reason.length,before:Buffer.byteLength(JSON.stringify(previousView)),after:Buffer.byteLength(JSON.stringify(view))}));
  assert.equal(JSON.stringify(research),before,'No historical source, proposal or receipt is changed');
  // The same short admission must remain usable when it becomes a reserve.
  const kept=result.research.stories.find(s=>s.id===cyberId)!;
  const reserve={story:kept,sources:result.research.sources.filter(s=>kept.sourceIds.includes(s.id)),check:result.review.checks[cyberId],checkedAt:now.toISOString()};
  const remaining={...result.research,stories:result.research.stories.filter(s=>s.id!==cyberId),reservePool:[reserve]};
  assert.deepEqual(usableReserves(remaining,recoveryState({} as TgJob),now).map(r=>r.story.id),[cyberId]);
 });
}

test('short negative reasons, insufficient origins and malformed global decisions still fail',t=>{
 offline(t);const {research,contract,decisions}=material();
 decisions[cyberId]={...decisions[cyberId],decision:'unsupported',reason:'Non provato.'};
 const negative=contract.validate({checks:decisions});
 assert.equal(negative.checks[cyberId].coreSupported,false);
 assert.match(negative.checks[cyberId].reason,/Esclusione priva/u);
 assert.equal(applySourceEditorReview(research,negative.checks,fixture.product).stories.length,4,'Only the affected candidate is excluded');
 decisions[cyberId]={...decisions[cyberId],decision:'admit',reason:'Nota breve.',evidenceRefs:decisions[cyberId].evidenceRefs.slice(0,1)};
 assert.equal(contract.validate({checks:decisions}).checks[cyberId].coherentSources,false,'A short note cannot bypass independent origins');
 assert.throws(()=>contract.validate({checks:{}}),/Corroborazione incompleta/u);
 decisions[cyberId]={...decisions[cyberId],reason:'x'.repeat(241)};
 assert.throws(()=>contract.validate({checks:decisions}),/Struttura della decisione/u);
});

test('legacy checks and jobs without a source-editor report stay readable without invented approval',t=>{
 offline(t);const {research}=material(),before=JSON.stringify(research);
 const old=writingEvidence(research);
 assert.match(old.stories.find(s=>s.id===cyberId)!.corroboration!.reason,/Fatto centrale/u,'Original legacy reason remains exact, not a fabricated limitation');
 for(const c of research.selectionReport!.candidates)delete c.check!.decisionReason;
 const legacy=Object.fromEntries(research.selectionReport!.candidates.map(c=>[c.id,c.check!]));
 assert.equal(applySourceEditorReview(research,legacy,fixture.product).stories.length,5);
 delete research.selectionReport;
 for(const s of writingEvidence(research).stories)assert.equal('corroboration' in s,false,'Missing old judgement is not filled in with a synthetic positive');
 assert.equal(JSON.stringify(fixture.research),before);
});

test('A receives the same exact limitation, current text and citations without a new search or inherited verdict',async t=>{
 offline(t);const {research,evidence,contract,decisions}=material();decisions[cyberId].reason='Accuse non verificate.';
 const accepted=applySourceEditorReview(research,contract.validate({checks:decisions}).checks,fixture.product);
 accepted.dossier=research.dossier;
 const snapshot=structuredClone(fixture.script),hash=scriptDigest(snapshot);let calls=0;
 evidence.verification={version:1,checkedAt:new Date(Math.min(...evidence.data.map(d=>Date.parse(d.retrievedAt!)))).toISOString(),researchSha256:researchDigest(accepted),scriptSha256:hash};
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));
  assert.equal(q.text.format.name,'tg_freshness_audit','The already valid evidence is reused; no lookup');
  assert.equal(q.model,'gpt-5.4');assert.equal(q.reasoning.effort,'low');
  const m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  assert.equal(m.corroboratedSources.find((s:{storyId:string})=>s.storyId===cyberId).reason,'Accuse non verificate.');
  const previous={...m,corroboratedSources:m.corroboratedSources.map((s:Record<string,unknown>)=>Object.fromEntries(Object.entries(s).filter(([key])=>key!=='reason')))};
  t.diagnostic(JSON.stringify({operation:'A-material',basis:'UTF-8 bytes, not tokens or cost',before:Buffer.byteLength(JSON.stringify(previous)),after:Buffer.byteLength(JSON.stringify(m))}));
  assert.deepEqual(m.script,snapshot);assert.match(q.instructions,/Assess those limits independently/u);
  assert.match(JSON.stringify(m.liveEvidence),/mutual blame remains unverified/u);
  // Deliberately incomplete, not an invented passing A result.
  return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({issues:[],checks:{},freshness:{checks:{}},researchRequired:[]})}]}]});
 });
 await assert.rejects(judgeEdition(fixture.product,accepted,snapshot,evidence,new AbortController().signal,[],now));
 assert.equal(calls,1);assert.equal(scriptDigest(snapshot),hash);
});
