import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {selectionConfigurationDigest,selectionProductDigest,selectionSnapshotIsCurrent,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import {openAiJsonPayload} from '../../src/lib/podcast/request-metrics';
import {researchEdition} from '../../src/lib/tg/agents';
import {decodeEventCatalog} from './two-level-catalog-fixture';
import type {TgProduct,TgResearch} from '../../src/lib/tg/types';

type Proposal=Omit<TgResearch['stories'][number],'sourceIds'>&{sourcePair:{first:string;second:string}};
const f=JSON.parse(readFileSync(new URL('./fixtures/selector-model-real-20261105.json',import.meta.url),'utf8')) as {
 product:TgProduct;snapshot:SelectionSnapshot;baselineRequest:ReturnType<typeof openAiJsonPayload>;
 baselineSelection:{stories:Proposal[]};solProviderPayload:{output:{content?:{type:string;text?:string}[]}[]};
};
const at=new Date(f.snapshot.at);
const body=()=>{const request=buildSelectionRequest(f.product,at,f.snapshot.previous,f.snapshot.feedback,f.snapshot.ledger,{target:f.snapshot.target,allowPartial:true,excerptLimit:f.snapshot.eventCatalog!.excerptLimit});return openAiJsonPayload(request,request.openai!.model);};
const sol=JSON.parse(f.solProviderPayload.output.flatMap(o=>o.content??[]).filter(c=>c.type==='output_text').map(c=>c.text??'').join('')) as {stories:Proposal[]};

test('production selector preserves catalog, schema and limits while replacing its contradictory candidate policy',()=>{
 const current=body();assert.equal(current.model,'gpt-6.1-sol');
 // The dated fixture predates removal of per-story narration quotas.
 const expected=structuredClone(f.baselineRequest);
 const story=(expected.text.format.schema.properties as {stories:{items:{properties:Record<string,unknown>;required:string[]}}}).stories.items;
 assert.ok('coverageSeconds' in story.properties);
 delete story.properties.coverageSeconds;
 story.required=story.required.filter(k=>k!=='coverageSeconds');
 assert.deepEqual({...current,model:expected.model,instructions:'',input:''},{...expected,instructions:'',input:''});
 // RSS excerpts can expand. The source handles, dates, titles and groups stay fixed.
 const table=(input:string)=>decodeEventCatalog(input.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0]);
 const before=table(expected.input),after=table(current.input);
 assert.deepEqual(after.origins,before.origins);
 assert.deepEqual(after.events.map(group=>group.map(row=>row.slice(0,4))),before.events.map(group=>group.map(row=>row.slice(0,4))));
 for(const row of after.events.flat())assert.ok(f.snapshot.ledger[Number(String(row[0]).slice(1))].evidence.startsWith(String(row[4])));
 assert.equal(current.reasoning.effort,'low');assert.equal(current.max_output_tokens,16000);assert.equal('tools' in current,false);
 assert.ok(!/midterm|hegs?seth|trump/iu.test(current.instructions),'No event-specific instruction');
 assert.equal(f.baselineSelection.stories.length,14);assert.equal(sol.stories.length,14);
 assert.ok(!f.baselineSelection.stories.some(s=>s.facts.some(fact=>fact.sourceIds.some(id=>['s604','s180'].includes(id)))));
 const recovered=sol.stories.find(s=>s.id==='hegsheth-ipotesi-impeachment')!;
 assert.equal(sol.stories.indexOf(recovered),3);assert.equal(recovered.importance,86);
 assert.deepEqual(recovered.facts.flatMap(f=>f.sourceIds),['s604','s180']);
 assert.match(recovered.uncertainty,/smentita|smentisce/iu);assert.match(recovered.uncertainty,/dipendano dalla stessa origine/iu);assert.match(recovered.selectionReason!,/origini indipendenti/iu);
});

test('recorded Sol output reaches research through the actual adapter with original references, priority and uncertainties',async t=>{
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');assert.deepEqual(JSON.parse(String(init?.body)),body());calls++;return Response.json(f.solProviderPayload);
 });
 const original=JSON.stringify(f),r=await researchEdition(f.product,at,f.snapshot.previous,new AbortController().signal,undefined,{snapshot:f.snapshot});
 assert.equal(calls,1);assert.equal(r.stories.length,14);assert.deepEqual(r.selectionReport!.validationRejections,[]);
 const recovered=r.stories.find(s=>s.id==='hegsheth-ipotesi-impeachment')!,proposal=sol.stories.find(s=>s.id===recovered.id)!;
 assert.equal(r.stories.indexOf(recovered),3);assert.equal(recovered.importance,86);assert.equal(recovered.uncertainty,proposal.uncertainty);
 assert.deepEqual(recovered.sourceIds,['s604','s180'].map(id=>f.snapshot.ledger[Number(id.slice(1))].id));
 for(const source of r.sources){const saved=f.snapshot.ledger.find(s=>s.id===source.id)!;for(const k of ['url','title','evidence','publishedAt','independentGroup'] as const)assert.equal(source[k],saved[k]);}
 assert.equal(r.searchCalls,0);assert.equal(r.dossier,undefined);assert.deepEqual(r.selectionReport!.candidates,[],'A candidate is not a corroborated or approved story');
 assert.equal(JSON.stringify(f),original);
});

test('selection fingerprint follows the actual override and rejects the old mini snapshot without changing timestamps',()=>{
 const prior=process.env.PODCAST_OPENAI_MODEL;
 try{
  process.env.PODCAST_OPENAI_MODEL='gpt-5.4-mini';
  assert.equal(selectionSnapshotIsCurrent(f.snapshot,f.product,1,at),false,'The old selector model is not the current configuration');
  const current={...f.snapshot,productSha256:selectionProductDigest(f.product),configurationSha256:selectionConfigurationDigest(f.product)};
  assert.equal(selectionSnapshotIsCurrent(current,f.product,1,at),true);
  process.env.PODCAST_OPENAI_MODEL='gpt-5.4';
  assert.equal(selectionSnapshotIsCurrent(current,f.product,1,at),true,'Changing the preparation model cannot mislabel the explicit Sol selection');
  assert.equal(selectionSnapshotIsCurrent(current,f.product,1,new Date(current.expiresAt)),false,'No freshness extension');
  const expected=createHash('sha256').update(JSON.stringify({model:'gpt-6.1-sol',effort:'low',schema:'catalogResearchSchema-events-v3-dated-candidates-v2-enrichment-v2-collected-evidence'})).digest('hex');
  assert.equal(selectionConfigurationDigest(f.product),expected);
 }finally{if(prior===undefined)delete process.env.PODCAST_OPENAI_MODEL;else process.env.PODCAST_OPENAI_MODEL=prior;}
});

test('legacy profiles keep their configured selector and the same application limits',()=>{
 const p={...f.product,editorialProfile:'italia-morning-v2' as const};
 const request=buildSelectionRequest(p,at,'[]',undefined,f.snapshot.ledger,{target:14,allowPartial:true});
 assert.equal(request.openai,undefined);assert.equal(openAiJsonPayload(request,'gpt-5.4-mini').model,'gpt-5.4-mini');assert.equal(request.maxOutputTokens,16000);
});
