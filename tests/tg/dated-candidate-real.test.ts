import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {researchEdition} from '../../src/lib/tg/agents';
import {validateResearch} from '../../src/lib/tg/editorial';
import {requireFreshCandidates} from '../../src/lib/tg/freshness';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {selectionConfigurationDigest,selectionSnapshotIsCurrent,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import type {TgProduct,TgStory} from '../../src/lib/tg/types';

type Proposal=Omit<TgStory,'sourceIds'>&{sourcePair:{first:string;second:string}};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/dated-candidate-real-20261108.json',import.meta.url),'utf8')) as {
 provenance:{jobId:string;clock:string};originalAlternative:{sourceIds:string[];importance:number;reason:string};
 snapshot:SelectionSnapshot;product:TgProduct;proposal:{stories:Proposal[];comparison:unknown[]};
};
const now=new Date(fixture.provenance.clock);
function offline(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body));
  assert.equal(q.text.format.name,'tg_source_selection','No research, corroboration, writer or review call');
  assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,16000);
  return Response.json({status:'completed',model:q.model,output:[{content:[{type:'output_text',text:JSON.stringify(fixture.proposal)}]}]});
 });
 return {calls:()=>calls,run:(snapshot=structuredClone(fixture.snapshot))=>researchEdition(fixture.product,now,'[]',new AbortController().signal,undefined,{snapshot})};
}

test('the actual 86-point omission identifies the premature RSS time requirement; candidate prompt delegates currentness to existing research',()=>{
 assert.equal(fixture.provenance.jobId,'fb6d77df645c2b92cd3eaef3');
 assert.equal(fixture.originalAlternative.importance,86);
 assert.match(fixture.originalAlternative.reason,/RSS pertinente nelle ultime 24 ore/u);
 for(const source of fixture.snapshot.ledger.slice(0,2)){
  const age=now.getTime()-Date.parse(source.publishedAt);
  assert.ok(age>36*3600000&&age<7*86400000);
 }
 const candidate=buildSelectionRequest(fixture.product,now,'[]',undefined,fixture.snapshot.ledger,{allowPartial:true});
 assert.doesNotMatch(candidate.input,/At least one relevant supporting RSS source must be published in the LAST 24 HOURS/u);
 assert.match(candidate.input,/dated RSS lead may identify a currently relevant announcement, pending event or deadline/u);
 assert.match(candidate.input,/existing live research must establish current support before admission/u);
 const strict=buildSelectionRequest(fixture.product,now,'[]',undefined,fixture.snapshot.ledger);
 assert.match(strict.input,/same 72-hour publication window/u,'Non-candidate contract keeps the shared publication window');
 assert.deepEqual(candidate.schema,buildSelectionRequest(fixture.product,now,'[]',undefined,fixture.snapshot.ledger,{allowPartial:true}).schema);
});

test('real older RSS references reach ordinary research through the actual selector adapter, retaining dates, claims and priority without gaining an admission',async t=>{
 const h=offline(t),before=JSON.stringify(fixture),result=await h.run();
 assert.equal(h.calls(),1);assert.equal(result.stories.length,1);
 const story=result.stories[0];assert.equal(story.importance,86);
 assert.deepEqual(story.sourceIds,fixture.originalAlternative.sourceIds);
 assert.deepEqual(story.facts,fixture.proposal.stories[0].facts.map(f=>({...f,sourceIds:f.sourceIds.map(id=>fixture.snapshot.ledger[Number(id.slice(1))].id)})));
 for(const source of result.sources){const {feedId,...original}=fixture.snapshot.ledger.find(s=>s.id===source.id)!;void feedId;assert.deepEqual(source,original);}
 assert.deepEqual(result.selectionReport!.validationRejections,[]);
 assert.deepEqual(result.selectionReport!.candidates,[]);
 assert.equal(result.dossier,undefined);assert.equal(result.searchCalls,0);
 requireFreshCandidates(result,now,[],{candidateOnly:true});
 assert.doesNotThrow(()=>requireFreshCandidates(result,now,[]),'The original two dated references now fit 72h; this is source eligibility, not semantic admission');
 const contract=sourceReviewContract(result,{data:[],sources:[],webByStory:{}},now);
 const checked=contract.validate({checks:{[story.id]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:contract.material.candidates[0].refs}}});
 assert.equal(checked.checks[story.id].coherentSources,true,'The synthetic admit has two dated independent origins within 72h, not a real semantic verdict');
 assert.equal(applySourceEditorReview(result,checked.checks,fixture.product).stories.length,1);
 // Controlled negative variants of the same registered records, not renewed
 // historical receipts: each final requirement is tested independently.
 const no24HourSource=structuredClone(result);
 no24HourSource.sources.forEach((s,i)=>s.publishedAt=new Date(now.getTime()-(25+i)*3600000).toISOString());
 assert.doesNotThrow(()=>requireFreshCandidates(no24HourSource,now,[]),'No redundant 24h source requirement');
 const oneCurrentOrigin=structuredClone(result);
 oneCurrentOrigin.sources[0].publishedAt=new Date(now.getTime()-3600000).toISOString();
 oneCurrentOrigin.sources[1].publishedAt=new Date(now.getTime()-73*3600000).toISOString();
 assert.throws(()=>requireFreshCandidates(oneCurrentOrigin,now,[]),/due riscontri attuali e indipendenti/u,'A recent reference cannot replace the second independent current origin');
 assert.equal(JSON.stringify(fixture),before);
});

for(const mode of ['older-than-catalog','future','unregistered-url','nonpublic-url','empty-evidence'] as const)test(`candidate structural safety remains: ${mode}`,async t=>{
 const h=offline(t),snapshot=structuredClone(fixture.snapshot),source=snapshot.ledger[0];
 if(mode==='older-than-catalog')source.publishedAt=new Date(now.getTime()-7*86400000-1).toISOString();
 if(mode==='future')source.publishedAt=new Date(now.getTime()+3600000).toISOString();
 if(mode==='nonpublic-url')source.url='http://127.0.0.1/private';
 if(mode==='empty-evidence')source.evidence='';
 if(mode==='unregistered-url'){
  const story=fixture.proposal.stories[0],facts=story.facts.map(f=>({...f,sourceIds:f.sourceIds.map(id=>snapshot.ledger[Number(id.slice(1))].id)}));
  assert.throws(()=>validateResearch({sources:snapshot.ledger.slice(0,2).map(s=>({...s,url:s.url+'?unregistered=1'})),stories:[{...story,facts,sourceIds:snapshot.ledger.slice(0,2).map(s=>s.id)}]},new Set(snapshot.ledger.map(s=>s.url)),now,undefined,{candidatePool:true,allowPartial:true,candidateOnly:true}),/consultati/u);
  assert.equal(h.calls(),0);return;
 }
 const result=await h.run(snapshot);
 assert.equal(result.stories.length,0);assert.equal(h.calls(),1);
 assert.equal(result.selectionReport!.validationRejections!.length,1);
 assert.match(result.selectionReport!.validationRejections![0].reason,mode==='nonpublic-url'?/URL non consentito/u:mode==='empty-evidence'?/testuale insufficiente/u:/data fuori dalla finestra/u);
});

test('a new candidate contract never resumes a cached selection under the preceding time requirements',()=>{
 const snapshot=structuredClone(fixture.snapshot),current=selectionConfigurationDigest(fixture.product);
 assert.notEqual(snapshot.configurationSha256,current);
 assert.equal(selectionSnapshotIsCurrent(snapshot,fixture.product,1,now),false);
 assert.equal(selectionSnapshotIsCurrent({...snapshot,configurationSha256:current},fixture.product,1,now),true);
});
