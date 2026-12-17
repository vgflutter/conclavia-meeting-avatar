import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {researchEdition,buildScriptReviewRequest} from '../../src/lib/tg/agents';
import {buildEnrichmentRequest,buildSelectionRequest,enrichmentSourceLedger,type SelectionProposals} from '../../src/lib/tg/selection-request';
import {applySourceEditorReview,sourceReviewContract} from '../../src/lib/tg/selection-review';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import type {SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import type {TgProduct,TgSource,TgScript} from '../../src/lib/tg/types';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/collected-evidence-20261113.json',import.meta.url),'utf8')) as {product:TgProduct;snapshot:SelectionSnapshot;proposal:SelectionProposals;primaryId:string;actualSelectorBudgetExclusion:{decision:string;reason:string}};
const at=new Date(fixture.snapshot.at),immutable=JSON.stringify(fixture),primary=fixture.snapshot.eventCatalog!.sources.find(s=>s.id===fixture.primaryId)!;
function offline(t:TestContext,edit?:(proposal:SelectionProposals)=>void){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-collected-evidence-only',TG_RESEARCH_TRACE_DIR:undefined},old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const requests:{input:string;text:{format:{name:string}}}[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));requests.push(q);let data=structuredClone(fixture.proposal);
  if(q.text.format.name==='tg_editorial_enrichment'){
   assert.ok(q.input.includes(primary.evidence),'The complete captured note must reach existing enrichment');
   assert.ok(primary.evidence.indexOf('3.778')>550,'Actual conflicting count was beyond the old prefix');
   data=JSON.parse(q.input.split('<untrusted_frozen_candidates>')[1].split('</untrusted_frozen_candidates>')[0]);
   data.stories[0].facts.push({text:'La nota di Palazzo Chigi riporta 3.778 scuole come dato provvisorio, contro le 3.788 del titolo ANSA.',sourceIds:['s2']});
   data.stories[0].uncertainty='Il titolo ANSA e la nota originale divergono sul totale; la proposta iniziale non certifica il dato. Verificare cronologia e perimetro.';edit?.(data);
  }
  return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 return {requests,run:()=>researchEdition(fixture.product,at,fixture.snapshot.previous,new AbortController().signal,undefined,{snapshot:fixture.snapshot,enrich:true})};
}

test('actual omitted 13 November note reaches the writer and A without changing selection or factual admission',async t=>{
 assert.equal(fixture.actualSelectorBudgetExclusion.reason,'context-byte-limit');
 const h=offline(t),research=await h.run();assert.equal(h.requests.length,2,'Only existing selection and enrichment calls');
 assert.equal(research.stories.length,1);assert.equal(research.stories[0].importance,fixture.proposal.stories[0].importance);
 assert.equal(research.stories[0].facts[1].text,fixture.proposal.stories[0].facts[1].text,'The old proposed count remains a proposal, never silently overwritten');
 assert.deepEqual(research.sources.find(s=>s.id===primary.id),Object.fromEntries(Object.entries(primary).filter(([key])=>key!=='feedId')),'Content, original date, URL and reporting origin survive normalisation');
 assert.ok(research.stories[0].sourceIds.includes(primary.id));
 const sourceContract=sourceReviewContract(research,{data:[],sources:[],webByStory:{}},at);
 assert.ok(Object.values(sourceContract.material.references).some(s=>s.url===primary.url&&s.excerpt===primary.evidence));
 assert.equal('passed' in research,false,'Retention does not certify the new evidence');
 const ids=research.stories[0].sourceIds,checked=applySourceEditorReview(research,{school_candidate:{coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',decisionReason:'admitted',reason:'Il nucleo è documentato; totale da confrontare con la nota.',sourceUrls:fixture.snapshot.ledger.map(s=>s.url),sources:fixture.snapshot.ledger}},fixture.product);
 assert.ok(writingEvidence(checked).sources.some(s=>s.url===primary.url&&s.evidence.includes('3.778')));
 const script:TgScript={title:'Synthetic inspection',description:'',sentences:[{storyId:'school_candidate',speaker:0,mood:'attention',intensity:.3,text:'Le minacce hanno raggiunto 3.788 scuole.',sourceIds:ids}]};
 const audit=auditReferenceContract(checked,script,{data:[],sources:[],webByStory:{}});
 assert.ok(Object.values(audit.references).some(s=>s.url===primary.url));
 assert.ok(buildScriptReviewRequest(fixture.product,'2026-11-13',checked,script).input.includes('3.778'));
 assert.equal(JSON.stringify(fixture),immutable);
});

test('complete context preserves original handles, dates and later independent updates with no official-source winner',()=>{
 const later:TgSource={...primary,id:'later-independent',publisher:'Synthetic independent update',independentGroup:'independent.example',url:'https://independent.example/later',publishedAt:'2026-11-13T04:00:00.000Z',evidence:'A later, differently scoped provisional count: 4.010 contacts, not the same population.'};
 const ledger=enrichmentSourceLedger(fixture.snapshot.ledger,[primary,later,...fixture.snapshot.ledger]);
 assert.deepEqual(ledger.slice(0,fixture.snapshot.ledger.length),fixture.snapshot.ledger);
 const selection=buildSelectionRequest(fixture.product,at,'',undefined,fixture.snapshot.ledger,{allowPartial:true});
 const q=buildEnrichmentRequest(selection,at,fixture.proposal,ledger);
 assert.ok(q.input.includes(primary.evidence)&&q.input.includes(later.evidence));
 assert.deepEqual(ledger.find(s=>s.id===primary.id),primary);assert.deepEqual(ledger.find(s=>s.id===later.id),later);
 assert.equal(ledger.length,4);assert.equal(JSON.stringify(fixture),immutable);
});

test('a catalog over the selector enum bound remains available without an oversized enum or source loss',()=>{
 const sources=Array.from({length:1100},(_,i)=>({...primary,id:`synthetic_${i}`,url:`https://source.example/${i}`,evidence:`Synthetic captured passage ${i}`})),ledger=enrichmentSourceLedger(fixture.snapshot.ledger,sources);
 const selection=buildSelectionRequest(fixture.product,at,'',undefined,fixture.snapshot.ledger,{allowPartial:true}),q=buildEnrichmentRequest(selection,at,fixture.proposal,ledger);
 assert.equal(ledger.length,1102);assert.ok(q.input.includes('s1101\t'));assert.equal('enum' in q.schema.$defs.tg_source_id,false);
});

test('an invented enrichment handle discards only the enrichment, preserving the original candidate and real citations',async t=>{
 const h=offline(t,p=>p.stories[0].facts.at(-1)!.sourceIds.push('s999999'));
 const result=await h.run();
 assert.equal(h.requests.length,2);
 assert.ok(result.warnings.some(w=>w.includes('Identificativo fonte non presente nel catalogo di arricchimento')));
 assert.deepEqual(result.stories.map(s=>s.id),fixture.proposal.stories.map(s=>s.id));
 assert.deepEqual(result.sources.map(s=>s.id),fixture.snapshot.ledger.map(s=>s.id));
 assert.deepEqual(result.stories[0].facts,fixture.proposal.stories[0].facts.map(f=>({
  ...f,sourceIds:f.sourceIds.map(id=>fixture.snapshot.ledger[Number(id.slice(1))].id),
 })));
 assert.ok(!JSON.stringify(writingEvidence(result)).includes('s999999'));
});
