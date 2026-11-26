import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {requireSourcePair,validateResearch,TgEditorialError} from '../../src/lib/tg/editorial';
import {requireFreshCandidates} from '../../src/lib/tg/freshness';
import {researchEdition,corroborateResearch} from '../../src/lib/tg/agents';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {sourceReviewContract,applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import type {TgSource,TgStory} from '../../src/lib/tg/types';
import type {SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';

const load=(name:string)=>JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`,import.meta.url),'utf8'));
const older=load('event-catalog-real-20261029'),oct31=load('selection-20261031'),corroboration=load('corroboration-20261031');
type Proposal=Omit<TgStory,'sourceIds'>&{sourcePair:{first:string;second:string}};
const cases:{date:string;at:Date;ledger:TgSource[];proposals:Proposal[]}[]=[
 ...older.snapshots.map((s:{at:number;file:string;ledger:TgSource[];selection:{stories:Proposal[]}})=>({date:new Date(s.at).toISOString().slice(0,10),at:new Date(s.at),ledger:s.ledger,proposals:s.selection.stories})),
 ...oct31.rounds.map((r:{at:string;ledger:TgSource[];selection:{stories:Proposal[]};handles:Record<string,string>})=>({date:r.at.slice(0,10),at:new Date(r.at),ledger:r.ledger,proposals:r.selection.stories.map(s=>({...s,sourcePair:{first:r.handles[s.sourcePair.first],second:r.handles[s.sourcePair.second]},facts:s.facts.map(f=>({...f,sourceIds:f.sourceIds.map(id=>r.handles[id])}))}))})),
];
function candidates(c:typeof cases[number],candidateOnly:boolean){
 const accepted:TgStory[]=[],excluded:{id:string;reason:string}[]=[];
 for(const p of c.proposals){
  try{
   const anchors=requireSourcePair(p.sourcePair,c.ledger,c.at,p.facts,candidateOnly);
   const s={...p,sourceIds:[...new Set([...anchors,...p.facts.flatMap(f=>f.sourceIds)])]},sources=c.ledger.filter(a=>s.sourceIds.includes(a.id));
   const r=validateResearch({sources,stories:[s]},new Set(c.ledger.map(a=>a.url)),c.at,new Map(c.ledger.map(a=>[a.url,a.independentGroup])),{candidatePool:true,allowPartial:true,candidateOnly});
   requireFreshCandidates(r,c.at,[],{allowPartial:true,candidateOnly});accepted.push(r.stories[0]);
  }catch(e){assert.ok(e instanceof TgEditorialError);excluded.push({id:p.id,reason:e.message});}
 }
 return {accepted,excluded};
}

test('unchanged real proposals on 25/27/29/31: candidate fact citations survive inconsistent preferences without adding uncited evidence',()=>{
 const measured=cases.map(c=>{const before=candidates(c,false),after=candidates(c,true);
  for(const s of before.accepted)assert.deepEqual(after.accepted.find(a=>a.id===s.id),s);
  for(const s of after.accepted)assert.deepEqual(s.facts,c.proposals.find(a=>a.id===s.id)!.facts.map(f=>({...f,sourceIds:[...new Set(f.sourceIds)]})));
  return {date:c.date,proposed:c.proposals.length,before:before.accepted.length,after:after.accepted.length,stillExcluded:after.excluded.map(e=>e.id)};
 });
 assert.deepEqual(measured.slice(0,3).map(r=>[r.proposed,r.before,r.after]),[[12,12,12],[10,10,10],[14,13,14]]);
 assert.equal(measured[3].before,8);assert.equal(measured[3].after,14);assert.equal(measured[4].before,6);assert.equal(measured[4].after,6);
 assert.deepEqual(measured[2].stillExcluded,[]);
 const single=candidates(cases[2],true).accepted.find(s=>s.id==='it12')!,original=cases[2].proposals.find(s=>s.id===single.id)!;
 assert.deepEqual(single.sourceIds,[original.facts[0].sourceIds[0]]);
 assert.ok(!single.sourceIds.includes(original.sourcePair.second),'The uncited preference is not promoted to evidence');
 const recovered=candidates(cases[3],true).accepted.filter(s=>!candidates(cases[3],false).accepted.some(a=>a.id===s.id));
 assert.ok(recovered.some(s=>s.importance===96));assert.equal(recovered.length,6);
 // Reaching research is NOT an admission or a newly measured ranking.
 assert.equal(corroboration.provenance.attempts,3);
});

test('a genuine archived RSS item may be a one-origin research candidate, but remains insufficient as final proof',()=>{
 const c=cases[3],p=c.proposals[0],id=p.facts[0].sourceIds[0],source=c.ledger.find(s=>s.id===id)!;
 // Fault injection narrows the actual proposal to its existing first claim;
 // it does not pretend the original model proposed this modified candidate.
 const facts=[{...p.facts[0],sourceIds:[id]}],pair={first:id,second:id},story={...p,facts,sourceIds:[id]},sources=[source];
 const r=validateResearch({sources,stories:[story]},new Set([source.url]),c.at,new Map([[source.url,source.independentGroup]]),{candidatePool:true,allowPartial:true,candidateOnly:true});
 requireSourcePair(pair,sources,c.at,facts,true);requireFreshCandidates(r,c.at,[],{allowPartial:true,candidateOnly:true});
 assert.throws(()=>requireSourcePair(pair,sources,c.at,facts),TgEditorialError);
 assert.throws(()=>requireFreshCandidates(r,c.at,[],{allowPartial:true}),/due riscontri/u);
 const evidence={data:[],sources:[],webByStory:{}},contract=sourceReviewContract(r,evidence);
 const local=contract.validate({checks:{[story.id]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:[0]}}});
 assert.equal(local.checks[story.id].coherentSources,false);
 assert.equal(applySourceEditorReview(r,local.checks,corroboration.product).stories.length,0);
 const stale={...r,sources:r.sources.map(s=>({...s,publishedAt:new Date(c.at.getTime()-37*3600000).toISOString()}))};
 assert.doesNotThrow(()=>requireFreshCandidates(stale,c.at,[],{allowPartial:true,candidateOnly:true}));
 assert.throws(()=>requireFreshCandidates(stale,c.at,[],{allowPartial:true}),TgEditorialError,'An older lead does not become current final evidence');
 assert.throws(()=>validateResearch({...r,sources:[{...source,url:source.url+'?unconsulted=1'}]},new Set([source.url]),c.at,undefined,{candidatePool:true,allowPartial:true,candidateOnly:true}),/consultati/u);
 const direct=buildSelectionRequest(corroboration.product,c.at,'[]',undefined,c.ledger);
 assert.match(direct.input,/Each story needs TWO different original publisher groups/u,'Direct legacy/workshop callers do not gain candidate-only eligibility');
});

test('actual short RSS excerpts remain evidence for their explicit title, not an inferred article body',()=>{
 const c=cases[3],source=c.ledger.find(s=>s.evidence==='Prezzi +0,9% sul mese')!;
 assert.ok(source);assert.ok(source.evidence.length<30);assert.match(source.title,/inflazione.*5,4/iu);
 const original=c.proposals.find(p=>p.id==='2')!,story={...original,sourceIds:[source.id],facts:original.facts.filter(f=>f.sourceIds.includes(source.id)).map(f=>({...f,sourceIds:[source.id]}))};
 const r=validateResearch({sources:[source],stories:[story]},new Set([source.url]),c.at,new Map([[source.url,source.independentGroup]]),{candidatePool:true,allowPartial:true,candidateOnly:true});
 const {feedId,...originalSource}=source;void feedId;assert.deepEqual(r.sources,[originalSource]);assert.equal(r.sources[0].evidence,source.evidence);
 const contract=sourceReviewContract(r,{data:[],sources:[],webByStory:{}});
 assert.equal(contract.validate({checks:{[story.id]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:[0]}}}).checks[story.id].coherentSources,false);
});

test('real successive accounts and explicit rectification retain their distinct dated evidence; no latest count is guessed locally',()=>{
 const f=load('corroboration-temporal-20261030'),before=JSON.stringify(f),material=sourceReviewContract(f.research,f.evidence).material;
 const original=f.evidence.data.map((d:{brief:unknown;retrievedAt:string})=>({brief:d.brief,retrievedAt:d.retrievedAt}));
 assert.equal(original.length,2);assert.notEqual(original[0].retrievedAt,original[1].retrievedAt);
 assert.ok(original.some((d:{brief:unknown})=>/rettifica ufficiale/u.test(String(d.brief))&&/69 morti/u.test(String(d.brief))&&/74/u.test(String(d.brief))));
 assert.deepEqual(material.candidates[0].evidence.map(({brief,retrievedAt})=>({brief,retrievedAt})),original);
 const writing=writingEvidence({...f.research,dossier:f.evidence.data});
 assert.equal(writing.retrievedContext![0].brief,original[1].brief);
 assert.match(String(writing.retrievedContext![0].brief),/69 dead/u);assert.match(String(writing.retrievedContext![0].brief),/provisional/u);
 assert.equal(JSON.stringify(f),before);
 // A prompt-only semantic change cannot establish a new model verdict offline.
 // This test proves neither chronological version was silently erased/renewed.
});

test('real selector adapter preserves all archived proposals within the registered catalog; original IDs, facts, dates and scores survive',async t=>{
 const r=oct31.rounds[0],c=cases[3],product=corroboration.product;
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body));
  assert.equal(q.text.format.name,'tg_source_selection');assert.equal(q.model,'gpt-6.1-sol');
  assert.match(q.input,/second origin is absent/u);
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(r.selection)}]}]});
 });
 const snapshot={...r.parameters,ledger:r.ledger} as SelectionSnapshot;
 const result=await researchEdition(product,c.at,snapshot.previous,new AbortController().signal,undefined,{snapshot});
 assert.equal(calls,1);assert.equal(result.stories.length,14);assert.equal(result.sources.length,new Set(c.proposals.flatMap(p=>p.facts.flatMap(f=>f.sourceIds))).size);assert.deepEqual(result.selectionReport!.validationRejections,[]);
 for(const s of result.stories){const original=c.proposals.find(p=>p.id===s.id)!;assert.equal(s.importance,original.importance);assert.deepEqual(s.facts,original.facts.map(f=>({...f,sourceIds:[...new Set(f.sourceIds)]})));}
 for(const s of result.sources){const {feedId,...original}=c.ledger.find(a=>a.id===s.id)!;void feedId;assert.deepEqual(s,original);}
 const request=buildSelectionRequest(product,c.at,snapshot.previous,snapshot.feedback,c.ledger,{allowPartial:true,target:14,excerptLimit:r.parameters.excerptLimit});
 assert.equal(request.maxOutputTokens,16000);assert.equal(request.model,'openai-default');
 // No new output field or semantic rewrites: the wire schema remains unchanged.
 assert.deepEqual(Object.keys(request.schema.properties.stories.items.properties).sort(),['id','headline','category','importance','changedSinceYesterday','whyItMatters','uncertainty','facts','sourcePair','selectionReason'].sort());
});

test('actual negative evidence remains negative; chronological resolution instructions do not fabricate a positive verdict',async t=>{
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));assert.equal(q.text.format.name,'tg_research_corroboration');
  assert.ok(!q.instructions.includes('Italian stories must remain a strict majority'));assert.match(q.input,/documented later rectification/u);assert.match(q.input,/Silence about a detail is not a denial/u);assert.match(q.input,/not that its substance is independently true/u);
  assert.match(q.input,/Do not admit an unverifiable central event/u);
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(corroboration.outputs[0].data)}]}]});
 });
 const checked=await corroborateResearch(corroboration.research,corroboration.evidence,new AbortController().signal,new Date(corroboration.provenance.clock),corroboration.product);
 assert.equal(checked.research.stories.length,4);
 assert.ok(Object.values(checked.review.checks).some(c=>!c.coreSupported&&/Kiev|Kyiv/u.test(c.reason)));
 assert.deepEqual(checked.research.dossier,corroboration.evidence.data,'Full original qualifications, source URLs and retrieval times reach the unchanged writer');
});
