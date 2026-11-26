import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {researchEdition} from '../../src/lib/tg/agents';
import {requireSourcePair,TgEditorialError} from '../../src/lib/tg/editorial';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {requireFreshCandidates} from '../../src/lib/tg/freshness';
import type {SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import type {TgProduct,TgStory} from '../../src/lib/tg/types';

type Proposal=Omit<TgStory,'sourceIds'>&{sourcePair:{first:string;second:string}};
const f=JSON.parse(readFileSync(new URL('./fixtures/selection-references-20261104.json',import.meta.url),'utf8')) as {
 provenance:{jobId:string};product:TgProduct;snapshot:SelectionSnapshot;
 proposal:{stories:Proposal[];comparison:unknown[]};originalRejections:{candidateId:string;reason:string}[];
};
const now=new Date(f.snapshot.at),source=(handle:string)=>f.snapshot.ledger[Number(handle.slice(1))];
function offline(t:TestContext,proposal=f.proposal){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const q=JSON.parse(String(init?.body));
  // The original response is replayed locally: no search/corroboration or
  // positive reviewer verdict is manufactured by this structural replay.
  assert.equal(q.text.format.name,'tg_source_selection');assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.max_output_tokens,16000);
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(proposal)}]}]});
 });
 return {run:()=>researchEdition(f.product,now,f.snapshot.previous,new AbortController().signal,undefined,{snapshot:f.snapshot}),calls:()=>calls};
}

test('original 4 November response: the 98/100 first candidate survives the actual selector adapter with only its ten cited references',async t=>{
 const original=JSON.stringify(f),h=offline(t),r=await h.run();
 assert.equal(f.provenance.jobId,'ba85dda55cba2ddc20b0357c');
 assert.deepEqual(f.originalRejections.map(v=>v.candidateId),['st1']);
 const p=f.proposal.stories[0],s=r.stories.find(s=>s.id===p.id);
 assert.ok(s,'The original highest-priority candidate must reach the research pool');
 assert.equal(r.stories.length,10);assert.equal(r.stories[0].id,p.id);assert.equal(s.importance,98);assert.equal(s.coverageSeconds,55);assert.equal(s.selectionReason,p.selectionReason);
 const facts=p.facts.map(fact=>({...fact,sourceIds:fact.sourceIds.map(id=>source(id).id)}));
 assert.deepEqual(s.facts,facts);assert.deepEqual(s.sourceIds,[...new Set(facts.flatMap(fact=>fact.sourceIds))]);assert.equal(s.sourceIds.length,10);
 assert.ok(s.sourceIds.includes(source('s3').id));assert.ok(!s.sourceIds.includes(source('s647').id),'An uncited preferred article must not acquire a factual citation');
 assert.deepEqual(r.selectionReport!.proposed.find(v=>v.id===s.id)!.sourceIds,s.sourceIds);
 assert.deepEqual(r.selectionReport!.validationRejections,[]);
 for(const s of r.stories){const p=f.proposal.stories.find(p=>p.id===s.id)!;assert.equal(s.importance,p.importance);assert.equal(s.headline,p.headline);assert.deepEqual(s.facts,p.facts.map(fact=>({...fact,sourceIds:fact.sourceIds.map(id=>source(id).id)})));}
 for(const s of r.sources){const {feedId,...original}=f.snapshot.ledger.find(a=>a.id===s.id)!;void feedId;assert.deepEqual(s,original);}
 assert.equal(h.calls(),1);assert.equal(r.searchCalls,0);assert.deepEqual(r.selectionReport!.candidates,[]);assert.equal(r.dossier,undefined);
 assert.equal(JSON.stringify(f),original,'Archived proposals and source timestamps remain unchanged');
});

test('an unknown sourcePair preference cannot invalidate registered factual citations',async t=>{
 const proposal=structuredClone(f.proposal);proposal.stories[0].sourcePair={first:'unregistered-preference',second:'s647'};
 const r=await offline(t,proposal).run(),s=r.stories.find(s=>s.id==='st1');
 assert.ok(s);assert.equal(s.importance,98);assert.equal(s.sourceIds.length,10);
 assert.ok(!s.sourceIds.includes(source('s647').id));
});

for(const handles of [['s2'],['s3','s647']])test(`${handles.length} cited RSS article(s) from one origin reach research but cannot pass corroboration as two origins`,async t=>{
 const proposal=structuredClone(f.proposal),p=proposal.stories[0];
 p.facts=[{...p.facts[0],sourceIds:handles}];p.sourcePair={first:'s2',second:'s647'};proposal.stories=[p];proposal.comparison=[];
 const r=await offline(t,proposal).run();assert.equal(r.stories.length,1);assert.equal(new Set(r.sources.map(s=>s.independentGroup)).size,1);
 assert.deepEqual(new Set(r.stories[0].sourceIds),new Set(handles.map(id=>source(id).id)));
 const rss=r.sources[0],contract=sourceReviewContract(r,{data:[{storyId:p.id,brief:'Offline duplicate of the same RSS origin, not independent evidence.',retrievedAt:f.snapshot.at,sources:[{url:rss.url,title:rss.title}]}],sources:[{url:rss.url,title:rss.title}],webByStory:{[p.id]:[rss.url]}},now);
 const refs=Object.keys(contract.material.references).map(Number);
 const checked=contract.validate({checks:{[p.id]:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:refs}}});
 assert.equal(checked.checks[p.id].coherentSources,false);assert.match(checked.checks[p.id].reason,/1 origini citate/u);
 assert.equal(applySourceEditorReview(r,checked.checks,f.product).stories.length,0);
});

test('unknown factual citations are still rejected instead of being supplied by sourcePair',async t=>{
 const proposal=structuredClone(f.proposal);proposal.stories[0].facts[0].sourceIds=['unregistered-factual-reference'];
 const h=offline(t,proposal);await assert.rejects(h.run(),/Identificativo fonte non presente nel catalogo/u);assert.equal(h.calls(),1);
 const facts=[{sourceIds:['unregistered-factual-reference']}];
 assert.throws(()=>requireSourcePair({first:source('s2').id,second:source('s647').id},f.snapshot.ledger,now,facts,true),TgEditorialError);
});

test('empty factual citations cannot be filled by preferred anchors; older candidate evidence keeps its date and still requires current corroboration',async t=>{
 const proposal=structuredClone(f.proposal),p=proposal.stories[0];p.facts=[];proposal.stories=[p];proposal.comparison=[];
 const h=offline(t,proposal),r=await h.run();assert.equal(r.stories.length,0);assert.equal(r.selectionReport!.validationRejections!.length,1);
 assert.throws(()=>requireSourcePair(p.sourcePair,f.snapshot.ledger,now,[],true),TgEditorialError);
 const old=structuredClone(f.snapshot),stale=structuredClone(f.proposal);
 stale.stories=[{...stale.stories[0],facts:[{...stale.stories[0].facts[0],sourceIds:['s2']}]}];stale.comparison=[];
 old.ledger[2].publishedAt=new Date(now.getTime()-37*3600000).toISOString();
 const staleRun=offline(t,stale);
 const candidate=await researchEdition(f.product,now,old.previous,new AbortController().signal,undefined,{snapshot:old});
 assert.equal(candidate.stories.length,1);assert.deepEqual(candidate.selectionReport!.validationRejections,[]);assert.equal(staleRun.calls(),1);
 assert.equal(candidate.sources[0].publishedAt,old.ledger[2].publishedAt);
 assert.throws(()=>requireFreshCandidates(candidate,now,[]),/attuali|recente/u,'Final current-evidence requirements remain mandatory');
});
