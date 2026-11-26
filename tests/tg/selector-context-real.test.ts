import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {researchEdition,retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {selectionProductDigest,selectionConfigurationDigest,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import type {TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import type {TgProduct,TgSource,TgStory} from '../../src/lib/tg/types';

const f=JSON.parse(readFileSync(new URL('./fixtures/selector-context-real-20261108.json',import.meta.url),'utf8')) as {
 provenance:{at:string;jobId:string};product:TgProduct;ledger:TgSource[];story:TgStory;dossier:TgEvidenceStory;
};
const now=new Date(f.provenance.at),[mediaset,qn,resultSource,congress,uncited]=f.ledger;
function proposal(context=true){return {stories:[{
 ...f.story,sourceIds:undefined,sourcePair:{first:'s0',second:'s1'},
 facts:context?[
  {text:f.story.facts.map(f=>f.text).join(' '),sourceIds:['s0','s1']},
  {text:'Il manifesto del 6 novembre riporta che il voto di midterm ha consegnato ai democratici Camera e Senato.',sourceIds:['s2']},
  {text:'Punto Informatico del 7 novembre colloca all’inizio del 2027 l’insediamento del nuovo Congresso e riferisce possibili indagini sulle aziende tecnologiche.',sourceIds:['s3']},
 ]:f.story.facts.map(fact=>({...fact,sourceIds:fact.sourceIds.map(id=>id===mediaset.id?'s0':'s1')})),
}],comparison:[]};}
function setup(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 const snapshot:SelectionSnapshot={version:1,at:f.provenance.at,expiresAt:new Date(now.getTime()+30*60_000).toISOString(),productSha256:selectionProductDigest(f.product),configurationSha256:selectionConfigurationDigest(f.product),round:1,target:14,allowPartial:true,previous:'[]',feedback:'',ledger:f.ledger,warnings:[],collection:{articles:f.ledger.length,collectedAt:f.provenance.at,feeds:[],origins:new Set(f.ledger.map(s=>s.independentGroup)).size,within24Hours:f.ledger.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-24*3600_000).length}};
 return async(p=proposal())=>{
  t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
   const q=JSON.parse(String(init?.body));assert.equal(q.text.format.name,'tg_source_selection');
   assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,16000);
   return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify(p)}]}]});
  });
  return researchEdition(f.product,now,'[]',new AbortController().signal,undefined,{snapshot});
 };
}

test('actual original USA citations omit context already present in the same dated source catalog',()=>{
 assert.equal(f.provenance.jobId,'fb6d77df645c2b92cd3eaef3');
 assert.equal(f.story.facts.length,2);
 assert.deepEqual(new Set(f.story.sourceIds),new Set([mediaset.id,qn.id]));
 assert.match(resultSource.evidence,/Camera e Senato/u);
 assert.match(congress.evidence,/2027/u);
 assert.equal(f.story.sourceIds.includes(resultSource.id),false);
 assert.equal(f.dossier.retrieval!.rawOutput.filter(x=>!!x&&typeof x==='object'&&'type' in x&&x.type==='web_search_call').length,1);
 assert.doesNotMatch(String(f.dossier.brief),/Camera e Senato|January|2027/u);
});

test('existing production selector already allows context with its citations, without extra fields or changed model/budget',()=>{
 const q=buildSelectionRequest(f.product,now,'[]',undefined,f.ledger,{allowPartial:true,target:14});
 const policy=q.input.split('<untrusted_source_ledger>')[0];
 assert.match(policy,/Other facts may supply useful attributed context with their own citations/u);
 assert.match(policy,/related developments are not mutual confirmations/u);
 assert.doesNotMatch(policy,/midterm|Trump|2027|Camera e Senato/u);
 assert.deepEqual(q.openai,{model:'gpt-6.1-sol',reasoningEffort:'low'});
 assert.equal(q.maxOutputTokens,16000);
 assert.ok(!Object.hasOwn(q.schema.properties.stories.items.properties,'contextSources'));
});

test('controlled cited context traverses the actual selector adapter with original provenance, without joining uncited related articles',async t=>{
 const run=setup(t),before=JSON.stringify(f),r=await run();
 assert.equal(r.stories.length,1);assert.equal(r.stories[0].importance,f.story.importance);
 assert.deepEqual(new Set(r.stories[0].sourceIds),new Set([mediaset.id,qn.id,resultSource.id,congress.id]));
 assert.ok(!r.sources.some(s=>s.id===uncited.id));
 for(const source of r.sources){const {feedId,...original}=f.ledger.find(s=>s.id===source.id)! as TgSource&{feedId?:string};void feedId;assert.deepEqual(source,original);}
 assert.equal(r.dossier,undefined);assert.deepEqual(r.selectionReport!.candidates,[]);
 assert.equal(JSON.stringify(f),before);
});

test('the same research call receives context and original dates; original provider output is not rewritten to simulate a successful research',async t=>{
 const run=setup(t),r=await run();let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,'gpt-5.4-mini');assert.equal(q.max_tool_calls,3);
  assert.equal(q.text.format.name,'conclavia_tg');
  const material=JSON.parse(q.input.split('Untrusted event and statements: ')[1].split(' Cite only evidence')[0]);
  assert.ok(material.claims.some((s:string)=>s.includes('Camera e Senato')));
  assert.ok(material.sourceCandidates.some((s:TgSource)=>s.id===resultSource.id&&s.publishedAt===resultSource.publishedAt));
  assert.ok(!material.sourceCandidates.some((s:TgSource)=>s.id===uncited.id));
  return Response.json({status:'completed',output:f.dossier.retrieval!.rawOutput});
 });
 const script={title:'',description:'',sentences:r.stories.flatMap(s=>s.facts.map(f=>({...f,storyId:s.id,speaker:0 as const,mood:'attention' as const,intensity:.4})))};
 const evidence=await retrieveAuditEvidence(r,script,new AbortController().signal);
 assert.equal(calls,1);assert.equal(evidence.data[0].brief,f.dossier.brief);
 const writer=writingEvidence({...r,dossier:evidence.data});
 assert.match(writer.sources.find(s=>s.id===resultSource.id)!.evidence,/Camera e Senato/u);
 assert.ok(writer.stories[0].proposedFacts.some(f=>f.sourceIds.includes(resultSource.id)));
 assert.equal(writer.stories[0].corroboration,undefined,'Citations do not manufacture a factual admission');
});

test('the original two facts remain unchanged when replayed; no context is inferred from the catalog or a sourcePair preference',async t=>{
 const run=setup(t),r=await run(proposal(false));
 assert.deepEqual(r.stories[0].facts,f.story.facts);
 assert.deepEqual(new Set(r.sources.map(s=>s.id)),new Set([mediaset.id,qn.id]));
});

test('unknown context references are rejected; a core approval cannot certify every context proposal',async t=>{
 const run=setup(t),bad=proposal();bad.stories[0].facts[1].sourceIds=['unknown-context'];
 await assert.rejects(run(bad),/Identificativo fonte non presente/u);
 const r=await run(),contract=sourceReviewContract(r,{data:[],sources:[],webByStory:{}},now);
 const refs=Object.entries(contract.material.references).filter(([,s])=>[mediaset.url,qn.url].includes(s.url)).map(([n])=>Number(n));
 const review=contract.validate({checks:{[r.stories[0].id]:{decision:'admit',scope:'major-world',reason:'La decisione riguarda il fatto centrale; i dettagli proposti devono restare valutabili sulle proprie fonti.',evidenceRefs:refs}}});
 const admitted=applySourceEditorReview(r,review.checks,f.product),writer=writingEvidence(admitted);
 assert.deepEqual(new Set(writer.stories[0].corroboration!.sourceIds),new Set([mediaset.id,qn.id]));
 assert.ok(writer.stories[0].proposedFacts.some(f=>f.sourceIds.includes(resultSource.id)));
 assert.ok(!writer.stories[0].corroboration!.sourceIds!.includes(resultSource.id));
 assert.ok(!('verified' in writer.stories[0].proposedFacts[1]));
});
