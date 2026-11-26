import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {researchEdition} from '../../src/lib/tg/agents';
import {validateResearch} from '../../src/lib/tg/editorial';
import {sourceReviewContract} from '../../src/lib/tg/selection-review';
import type {SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import type {TgProduct,TgStory} from '../../src/lib/tg/types';

type Proposal=Omit<TgStory,'sourceIds'>&{sourcePair:{first:string;second:string}};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/enrichment-source-limit-20261106.json',import.meta.url),'utf8')) as {
 product:TgProduct;snapshot:SelectionSnapshot;original:{stories:Proposal[];comparison:unknown[]};enriched:{stories:Proposal[];comparison:unknown[]};
};
const at=new Date(fixture.snapshot.at),signal=()=>new AbortController().signal;
function offline(t:TestContext,proposal=fixture.enriched){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body));assert.equal(request.text.format.name,'tg_source_selection');
  return Response.json({status:'completed',model:request.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(proposal)}]}]});
 });
 return ()=>researchEdition(fixture.product,at,fixture.snapshot.previous,signal(),undefined,{snapshot:fixture.snapshot});
}

test('real 6 November enrichment: all 14 candidates and 73 references reach corroboration without truncation',async t=>{
 const before=JSON.stringify(fixture),research=await offline(t)();
 assert.equal(research.stories.length,14);assert.equal(research.sources.length,73);
 assert.deepEqual(research.stories.map(s=>[s.id,s.headline,s.importance]),fixture.enriched.stories.map(s=>[s.id,s.headline,s.importance]));
 assert.deepEqual(research.selectionReport!.validationRejections,[]);
 for(const story of research.stories){
  const raw=fixture.enriched.stories.find(s=>s.id===story.id)!;
  assert.deepEqual(story.facts,raw.facts.map(f=>({...f,sourceIds:[...new Set(f.sourceIds.map(h=>fixture.snapshot.ledger[Number(h.slice(1))].id))]})));
 }
 const contract=sourceReviewContract(research,{data:[],sources:[],webByStory:{}},at);
 assert.equal(contract.material.candidates.length,14);
 assert.equal(JSON.stringify(fixture),before,'Original dates, source text and archived output must remain unchanged');
});

for(const count of [71,72,73,160])test(`${count} registered references across 14 candidates preserve every candidate and repeated reference`,async t=>{
 const proposal=structuredClone(fixture.enriched),handles=Array.from({length:count},(_,i)=>`s${i}`);
 proposal.stories.forEach((story,i)=>{const refs=handles.filter((_,n)=>n%14===i);story.facts=[{text:story.facts[0].text,sourceIds:[...refs,refs[0]]}];});
 const research=await offline(t,proposal)();
 assert.equal(research.stories.length,14);assert.equal(research.sources.length,count);
 assert.deepEqual(research.stories.map(s=>[s.id,s.importance]),proposal.stories.map(s=>[s.id,s.importance]));
 for(const s of research.stories)assert.equal(s.sourceIds.length,new Set(s.sourceIds).size);
});

test('over 72 references cannot admit an unregistered citation',async t=>{
 const proposal=structuredClone(fixture.enriched);proposal.stories[13].facts[0].sourceIds.push('s-not-registered');
 await assert.rejects(offline(t,proposal)(),/Identificativo fonte non presente nel catalogo/u);
});

test('legacy aggregate cap remains explicit and never silently discards the last candidate',async t=>{
 const research=await offline(t)(),urls=new Set(fixture.snapshot.ledger.map(s=>s.url));
 assert.throws(()=>validateResearch(research,urls,at,undefined,{candidatePool:true,allowPartial:true}),/73\/72.*nessuna candidata rimossa/u);
 assert.throws(()=>validateResearch(research,urls,at),/73\/40.*nessuna candidata rimossa/u);
 const repeated={...research,sources:[...research.sources,research.sources[0]]};
 assert.throws(()=>validateResearch(repeated,urls,at,undefined,{candidatePool:true,allowPartial:true,candidateOnly:true}),/Fonte non verificata/u);
});

for(const count of [71,72])test(`legacy candidate pools still accept ${count} dated references within their original bound`,async t=>{
 const research=await offline(t)(),sources=research.sources.slice(0,count),sourceIds=sources.map(s=>s.id);
 const stories=research.stories.slice(0,3).map(s=>({...s,sourceIds,facts:[{text:s.facts[0].text,sourceIds}]}));
 const result=validateResearch({...research,sources,stories},new Set(sources.map(s=>s.url)),at,undefined,{candidatePool:true,allowPartial:true});
 assert.equal(result.sources.length,count);assert.equal(result.stories.length,3);
});
