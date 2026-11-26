import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {openAiJsonPayload} from '../../src/lib/podcast/request-metrics';
import {researchEdition} from '../../src/lib/tg/agents';
import {mergeCoverageCandidates} from '../../src/lib/tg/coverage-recovery';
import {applySourceEditorReview,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import type {TgProduct,TgResearch,TgSource} from '../../src/lib/tg/types';
import type {SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
type Fixture={jobId:string;product:TgProduct;at:string;ledger:TgSource[];excerptLimit:number;snapshot:Omit<SelectionSnapshot,'ledger'>;request:ReturnType<typeof openAiJsonPayload>;proposal:unknown;finalResearch:TgResearch;checks:Record<string,SourceEditorCheck>};
const fixtures=JSON.parse(readFileSync(new URL('./fixtures/hierarchy-20261102.json',import.meta.url),'utf8')) as Fixture[];
function offline(t:TestContext){const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});}

test('both real 2 November catalogs and reserve-pool limits survive the candidate-policy correction',()=>{
 for(const f of fixtures){const before=JSON.stringify(f);const req=buildSelectionRequest(f.product,new Date(f.at),f.snapshot.previous,f.snapshot.feedback,f.ledger,{target:f.snapshot.target,allowPartial:true,excerptLimit:f.excerptLimit}),body=openAiJsonPayload(req,f.request.model);
  const previous=JSON.parse(JSON.stringify(f.request));const properties=previous.text.format.schema.properties.stories.items.properties;delete properties.coverageSeconds;previous.text.format.schema.properties.stories.items.required=previous.text.format.schema.properties.stories.items.required.filter((k:string)=>k!=='coverageSeconds');
  assert.deepEqual({...body,model:f.request.model,input:'',instructions:''},{...previous,input:'',instructions:''},'Only obsolete time-allocation field is removed; generation parameters stay unchanged');
  const material=(s:string)=>s.split('<untrusted_source_ledger>')[1];assert.equal(material(body.input),material(f.request.input));
  assert.match(body.input,/RESERVE CANDIDATE POOL, not the final edition: retain only independently worthwhile events/u);
  assert.match(body.input,/Return the supported distinct reserve pool without a minimum count/u);
  assert.match(body.input,/evidence strength is a separate eligibility decision/u);
  assert.doesNotMatch(body.input,/without aiming for a candidate count|UNPROPOSED DISTINCT EVENTS/u);
  assert.equal(req.schema.properties.stories.maxItems,18);assert.equal(req.maxOutputTokens,16000);assert.equal(JSON.stringify(f),before);
 }
 // General instructions contain no event-specific solution or name.
 const f=fixtures[1],req=buildSelectionRequest(f.product,new Date(f.at),'[]',undefined,f.ledger,{allowPartial:true,target:14});
 assert.doesNotMatch(req.instructions+req.input.split('<untrusted_source_ledger>')[0],/midterm|Antonelli|Pasolini|De Wever/iu);
 const legacy={...f.product,editorialProfile:'italia-morning-v2' as const};assert.match(buildSelectionRequest(legacy,new Date(f.at),'[]',undefined,f.ledger,{allowPartial:true,target:14}).input,/aim for 14 candidates across several subject areas/u);
});

test('actual afternoon verdicts: at most eight priority stories, irrespective of their original time allocations',()=>{
 const f=fixtures[1],before=JSON.stringify(f);const result=applySourceEditorReview(f.finalResearch,f.checks,f.product);
 assert.equal(result.stories.length,8);assert.equal(result.reservePool!.length,1);
 assert.deepEqual(result.stories.map(s=>s.id),f.finalResearch.stories.slice(0,8).map(s=>s.id));
 assert.equal(result.stories.reduce((n,s)=>n+s.coverageSeconds!,0),270);assert.equal(f.product.seconds-20,280);
 assert.equal(result.reservePool![0].story.id,f.finalResearch.stories[8].id);assert.equal(result.reservePool![0].check.coreSupported,true);
 // Do not bypass a priority story to squeeze lower-ranked briefs into gaps.
 const larger={...f.finalResearch,stories:f.finalResearch.stories.map((s,i)=>({...s,coverageSeconds:i<3?100:s.coverageSeconds}))};const limited=applySourceEditorReview(larger,f.checks,f.product);
 assert.equal(limited.stories.length,8);assert.equal(limited.reservePool!.length,1);assert.deepEqual(limited.stories.map(s=>s.id),larger.stories.slice(0,8).map(s=>s.id));assert.equal(JSON.stringify(f),before);
 const historical={...f.finalResearch,stories:f.finalResearch.stories.map(s=>{const old={...s};delete old.coverageSeconds;return old;})};
 assert.equal(applySourceEditorReview(historical,f.checks,f.product).stories.length,8,'Composition does not need invented timings');
});

test('both recorded lineups preserve factual verdicts and original ranking; a changed selector instruction is not a new factual approval',()=>{
 for(const f of fixtures){const original=JSON.stringify(f),result=applySourceEditorReview(f.finalResearch,f.checks,f.product);
  assert.deepEqual(result.stories,f.finalResearch.stories.slice(0,result.stories.length));
  assert.equal(result.stories.length,f===fixtures[0]?5:8);
  assert.ok(result.sources.every(s=>JSON.stringify(s)===JSON.stringify(f.finalResearch.sources.find(v=>v.id===s.id))));
  const story=f.finalResearch.stories[0],negative={...f.checks,[story.id]:{...f.checks[story.id],coreSupported:false,reason:'Offline negative injection: the central claim lacks adequate evidence.'}};
  const rejected=applySourceEditorReview(f.finalResearch,negative,f.product);assert.ok(!rejected.stories.some(s=>s.id===story.id));assert.equal(JSON.stringify(f),original);
 }
});

test('full real afternoon pool: same fourteen proposals, same five exclusions and nine admissions through existing adapters; no live provider or ranking rewritten offline',async t=>{
 offline(t);const f=fixtures[1];let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(f.proposal)}]}]});});
 const at=new Date(f.at),empty:TgResearch={sources:[],stories:[],collectedAt:f.at,searchCalls:0,warnings:[]};
 const incoming=await researchEdition(f.product,at,f.snapshot.previous,new AbortController().signal,undefined,{snapshot:{...f.snapshot,ledger:f.ledger}});
 assert.equal(incoming.stories.length,14);const pool=mergeCoverageCandidates(empty,incoming,[],at),result=applySourceEditorReview(pool,f.checks,f.product);
 assert.equal(calls,1);assert.equal(result.stories.length,8);assert.equal(result.reservePool!.length,1);assert.equal(result.selectionReport!.candidates.filter(c=>c.decision==='excluded').length,5);
 assert.deepEqual(result.stories.map(s=>s.id),f.finalResearch.stories.slice(0,8).map(s=>s.id));
 const withheld=f.finalResearch.stories[0],notChecked={...f.checks};delete notChecked[withheld.id];assert.ok(!applySourceEditorReview(pool,notChecked,f.product).stories.some(s=>s.id===withheld.id));
});
