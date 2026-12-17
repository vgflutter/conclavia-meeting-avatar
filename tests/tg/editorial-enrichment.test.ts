import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import timers from 'node:timers/promises';
import dns from 'node:dns/promises';
import https from 'node:https';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import type {IncomingMessage,ClientRequest} from 'node:http';
import {test,type TestContext} from 'node:test';
import {researchEdition,researchAndCorroborateEdition} from '../../src/lib/tg/agents';
import {ARTICLE_LIMITS} from '../../src/lib/tg/article-retrieval';
import {buildSelectionRequest,buildEnrichmentRequest,type SelectionProposals} from '../../src/lib/tg/selection-request';
import {sourceReviewContract,applySourceEditorReview,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {editorialConsumption,editorialConsumptionGuard,EDITORIAL_CONSUMPTION_LIMITS} from '../../src/lib/tg/consumption';
import {selectionConfigurationDigest,selectionProductDigest,type SelectionSnapshot} from '../../src/lib/tg/selection-snapshot';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {editorialFixture} from './editorial-fixture';
import type {TgProduct,TgJob} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/enrichment-source-limit-20261106.json',import.meta.url),'utf8')) as {product:TgProduct;snapshot:SelectionSnapshot;original:SelectionProposals;enriched:SelectionProposals};
const at=new Date(fixture.snapshot.at),signal=()=>new AbortController().signal;
const selection=buildSelectionRequest(fixture.product,at,fixture.snapshot.previous,undefined,fixture.snapshot.ledger,{allowPartial:true,target:14});
function env(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
}
const frozen=(q:{input:string})=>JSON.parse(q.input.split('<untrusted_frozen_candidates>')[1].split('</untrusted_frozen_candidates>')[0]) as SelectionProposals;
function offline(t:TestContext,enriched:(data:SelectionProposals)=>SelectionProposals=()=>structuredClone(fixture.enriched),proposal=fixture.original){
 env(t);const requests:{name:string;body:Record<string,unknown>}[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body)),name=q.text.format.name;
  requests.push({name,body:q});assert.ok(['tg_source_selection','tg_editorial_enrichment'].includes(name));
  const data=name==='tg_source_selection'?proposal:enriched(frozen(q));
  return Response.json({status:'completed',model:'gpt-6.1-sol-2026-11-04',usage:{input_tokens:100,cached_input_tokens:0,input_tokens_details:{cache_write_tokens:100},output_tokens:20},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 return {requests,run:(enrich=true,product=fixture.product)=>researchEdition(product,at,fixture.snapshot.previous,signal(),undefined,{snapshot:fixture.snapshot,...(enrich?{enrich:true as const}:{})})};
}

test('production enrichment builder retains the full catalog, shared schema/model/effort and explicit proposal status',()=>{
 const baseline=JSON.stringify({selection,fixture}),q=buildEnrichmentRequest(selection,at,fixture.original,fixture.snapshot.ledger);
 assert.deepEqual(q.schema,selection.schema);assert.equal(q.maxOutputTokens,16000);assert.deepEqual(q.openai,{model:'gpt-6.1-sol',reasoningEffort:'low'});
 assert.equal(q.schemaName,'tg_editorial_enrichment');assert.match(q.instructions,/not a corroboration verdict/u);
 assert.match(q.input,/not.*absolute legal prerequisite/u);assert.match(q.input,/retain.*attribution/u);
 assert.deepEqual(frozen(q),fixture.original);
 for(let i=0;i<fixture.snapshot.ledger.length;i++)assert.ok(q.input.includes(`s${i}\t`),`Catalog entry s${i} must remain accessible`);
 assert.equal(JSON.stringify({selection,fixture}),baseline);
});

test('actual adapters: selection then enrichment preserve 14 candidates/73 references without manufacturing admission',async t=>{
 const h=offline(t),before=JSON.stringify(fixture),events:ProviderObservation[]=[],artifacts:{kind:string;data:unknown}[]=[];
 const guard=editorialConsumptionGuard([]);
 const research=await withProviderTelemetry(async e=>{guard.record(e);events.push(e);},()=>h.run(),guard.before,async(kind,data)=>{artifacts.push({kind,data});});
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection','tg_editorial_enrichment']);
 assert.equal(research.stories.length,14);assert.equal(research.sources.length,73);
 assert.deepEqual(research.stories.map(s=>[s.id,s.headline,s.importance]),fixture.original.stories.map(s=>[s.id,s.headline,s.importance]));
 assert.deepEqual(research.selectionReport?.validationRejections,[]);assert.equal(research.selectionReport?.candidates.length,0);assert.equal(research.dossier,undefined);
 assert.equal(sourceReviewContract(research,{data:[],sources:[],webByStory:{}},at).material.candidates.length,14);
 assert.ok(artifacts.some(a=>a.kind==='enrichment-request'));assert.ok(artifacts.some(a=>a.kind==='enrichment-response'));assert.ok(artifacts.some(a=>a.kind==='selection-enrichment'));
 const usage=editorialConsumption(events.map(e=>({kind:'provider',...e})));assert.equal(usage.requests,2);assert.equal(usage.byOperation.tg_editorial_enrichment.requests,1);
 assert.equal(guard.snapshot().knownInputTokens,200);assert.equal(guard.snapshot().knownOutputTokens,40);assert.equal(guard.snapshot().pendingInputReservation,0);
 assert.equal(usage.cacheWriteTokens,200);assert.equal(JSON.stringify(fixture),before);
});

test('unchanged context is valid and selector-only callers keep one generation',async t=>{
 const h=offline(t,data=>data);const enriched=await h.run(),original=await h.run(false);
 assert.deepEqual(enriched.stories,original.stories);assert.deepEqual(enriched.sources,original.sources);
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection','tg_editorial_enrichment','tg_source_selection']);
});

test('a changed nonbinding sourcePair cannot reintroduce the old reference-mismatch rejection or add an uncited article',async t=>{
 const cited=new Set(fixture.original.stories.flatMap(s=>s.facts.flatMap(f=>f.sourceIds)));
 const uncited=fixture.snapshot.ledger.map((_,i)=>`s${i}`).find(h=>!cited.has(h))!;
 const h=offline(t,data=>{data.stories[0].sourcePair={first:uncited,second:uncited};return data;});
 const enriched=await h.run(),original=await h.run(false);
 assert.deepEqual(enriched.stories,original.stories);assert.deepEqual(enriched.sources,original.sources);
 assert.equal(enriched.stories.length,14);assert.equal(enriched.sources.some(s=>s.id===fixture.snapshot.ledger[Number(uncited.slice(1))].id),false);
});

for(const mode of ['drop','add','reorder','priority','headline','core-date','comparison','rewrite-fact','remove-original-reference','invalid-reference','malformed-fact'])test(`nonconservative enrichment keeps the original unapproved candidates: ${mode}`,async t=>{
 const h=offline(t,data=>{
  if(mode==='drop')data.stories.pop();
  if(mode==='add')data.stories.push({...data.stories[0],id:'invented'});
  if(mode==='reorder')[data.stories[0],data.stories[1]]=[data.stories[1],data.stories[0]];
  if(mode==='priority')data.stories[0].importance--;
  if(mode==='headline')data.stories[0].headline+=' changed';
  if(mode==='core-date')data.stories[0].changedSinceYesterday+=' changed';
  if(mode==='comparison')data.comparison=[];
  if(mode==='rewrite-fact')data.stories[0].facts[0].text+=' changed';
  if(mode==='remove-original-reference')data.stories[0].facts[0].sourceIds=[];
  if(mode==='invalid-reference')data.stories[0].facts.push({text:'An unregistered context claim.',sourceIds:['s-invented']});
  if(mode==='malformed-fact')data.stories[0].facts.push({text:'Invalid payload.',sourceIds:null as unknown as string[]});
  return data;
 });
 const kept=await h.run();
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection','tg_editorial_enrichment']);
 const original=await h.run(false);
 assert.deepEqual(kept.stories,original.stories);
 assert.deepEqual(kept.sources,original.sources);
 assert.equal(kept.selectionReport?.candidates.length,0);
 assert.ok(kept.warnings.some(w=>w.startsWith('Arricchimento ignorato, candidate originali conservate:')));
});

test('one RSS origin and an unresolved preferred anchor remain researchable after enrichment, never independent proof',async t=>{
 const proposal=structuredClone(fixture.original);proposal.stories=proposal.stories.slice(0,1);proposal.comparison=[];
 proposal.stories[0].facts=proposal.stories[0].facts.slice(0,1);proposal.stories[0].facts[0].sourceIds=['s0'];proposal.stories[0].sourcePair={first:'missing-preference',second:'s0'};
 const h=offline(t,data=>data,proposal),r=await h.run();assert.equal(r.stories.length,1);assert.equal(r.sources.length,1);
 const contract=sourceReviewContract(r,{data:[],sources:[],webByStory:{}},at),refs=Object.keys(contract.material.references).map(Number);
 const checked=contract.validate({checks:{[r.stories[0].id]:{decision:'admit',scope:'major-world',reason:'',evidenceRefs:refs}}});
 assert.equal(checked.checks[r.stories[0].id].coherentSources,false);
});

test('legacy profile does not acquire an enrichment call even when an ordinary current-profile caller opts in',async t=>{
 const h=offline(t,data=>data);
 await h.run(true,{...fixture.product,editorialProfile:'italia-morning-v2'}).catch(()=>undefined);
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection']);
});

test('new operation uses the unchanged hard ceiling and denied enrichment is never sent',async t=>{
 const h=offline(t),guard=editorialConsumptionGuard([],{...EDITORIAL_CONSUMPTION_LIMITS,requests:1});
 await assert.rejects(withProviderTelemetry(async e=>guard.record(e),()=>h.run(),guard.before),/Budget tecnico editoriale/u);
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection']);assert.equal(guard.snapshot().knownInputTokens,100);
 assert.deepEqual(EDITORIAL_CONSUMPTION_LIMITS,{requests:80,inputTokens:1600000,outputTokens:150000});
});

test('newly corroborated reserves use the actual judgement time, without redating RSS or renewing saved judgments',async t=>{
 const h=offline(t),pool=await h.run(),before=JSON.stringify(pool),checkedAt=new Date(at.getTime()+10*60000);
 const checks=Object.fromEntries(pool.stories.map(s=>[s.id,{coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',decisionReason:'admitted',reason:'',sourceUrls:pool.sources.filter(v=>s.sourceIds.includes(v.id)).map(s=>s.url)}])) as Record<string,SourceEditorCheck>;
 const fresh=applySourceEditorReview(pool,checks,fixture.product,undefined,checkedAt),legacy=applySourceEditorReview(pool,checks,fixture.product);
 assert.ok(fresh.reservePool!.length>0);assert.ok(fresh.reservePool!.every(r=>r.checkedAt===checkedAt.toISOString()));
 assert.ok(legacy.reservePool!.every(r=>r.checkedAt===pool.collectedAt));assert.equal(fresh.collectedAt,pool.collectedAt);
 const archived={...pool,collectedAt:pool.collectedAt.replace('.468Z','Z')};
 assert.ok(applySourceEditorReview(archived,checks,fixture.product).reservePool!.every(r=>r.checkedAt===archived.collectedAt),'Do not normalize or re-date saved legacy timestamps');
 assert.equal(JSON.stringify(pool),before);for(const s of fresh.sources)assert.deepEqual(s,pool.sources.find(v=>v.id===s.id));
});

for(const {acquired,transient,changedChronology} of [{acquired:false,transient:false},{acquired:true,transient:false},{acquired:false,transient:true},{acquired:false,transient:false,changedChronology:true}])test(`actual production runner: ${changedChronology?'guard against the 4 December enrichment failure keeps the candidates for corroboration':transient?'same enrichment request recovers from three timeouts':acquired?'HTTP documents reach research with stable IDs':'HTTP unavailability preserves existing research'} after selection`,async t=>{
 const h=offline(t,changedChronology?data=>{
  data.stories[0].changedSinceYesterday+=' Contesto aggiunto dall’arricchimento.';
  return data;
 }:undefined);t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const waits:number[]=[];
 if(transient)t.mock.method(timers,'setTimeout',async(ms:number)=>{waits.push(ms);t.mock.timers.setTime(Date.now()+ms);});
 const dnsCalls=t.mock.method(dns,'lookup',(async()=>{if(!acquired)throw Error('Offline DNS unavailable');return[{address:'93.184.216.34',family:4}];}) as unknown as typeof dns.lookup);
 const http=t.mock.method(https,'request',((url:URL,_options:unknown,respond:(response:IncomingMessage)=>void)=>{
  const req=new EventEmitter() as ClientRequest;
  req.end=(()=>{const body=`<link rel="canonical" href="${url.href}"><article><h1>Offline article</h1><p>OFFLINE EXPLANATORY PASSAGE: a documented mechanism with its original attribution, scope and uncertainty, used only to check transport to research and not to simulate factual admission.</p><p>The proposed measure still requires approval and this dated document is not a current verification verdict.</p></article>`;const response=Object.assign(Readable.from([Buffer.from(body)]),{statusCode:200,headers:{'content-type':'text/html'}}) as IncomingMessage;respond(response);return req;}) as ClientRequest['end'];return req;
 }) as typeof https.request);
 const dir=await mkdtemp(path.join(tmpdir(),'tg-enrichment-runner-')),oldDir=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=dir;
 t.after(async()=>{if(oldDir===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=oldDir;await rm(dir,{recursive:true,force:true});});
 const job=editorialFixture(at) as TgJob;job.id='abcdefabcdefabcdefabcdef';job.product={...fixture.product,productionMode:'editorial',textReviewMode:'manual'};job.state='queued';job.assets=[];job.attempts=1;
 delete job.research;delete job.script;delete job.audit;delete job.scriptReview;
 if(!transient)job.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:at.toISOString(),deadline:new Date(at.getTime()+2*3600000).toISOString()};
 const snapshot={...fixture.snapshot,productSha256:selectionProductDigest(job.product),configurationSha256:selectionConfigurationDigest(job.product)};
 job.coverageRecovery={version:1,rounds:[{round:1,status:'started',at:at.toISOString(),selection:snapshot}],retained:{sources:[],stories:[],collectedAt:at.toISOString(),searchCalls:0,warnings:[]},rejectedKeys:[]};
 const providerFetch=globalThis.fetch,stop=Error('Stop before real evidence, offline-only');
 const researchInputs:string[]=[],enrichmentBodies:string[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  const body=String(init?.body),q=JSON.parse(body);
  if(q.tools){researchInputs.push(q.input);assert.ok(dnsCalls.mock.callCount()>0,'HTTP acquisition must precede web research');throw stop;}
  if(q.text.format.name==='tg_editorial_enrichment'){
   enrichmentBodies.push(body);
   if(transient&&enrichmentBodies.length<=3){
    t.mock.timers.setTime(Date.now()+(enrichmentBodies.length===1?120_000:240_000));
    throw new DOMException('Offline OpenAI timeout','TimeoutError');
   }
  }
  return providerFetch(url as RequestInfo,init);
 });
 await assert.rejects(runProductionJob(job,[],{editorialOnly:true,retryTemporaryOpenAi:true,signal:signal(),readJob:async()=>job,checkpoint:async(state,data)=>{Object.assign(job,data,{state});}}),e=>e===stop);
 assert.deepEqual(h.requests.map(r=>r.name),['tg_source_selection','tg_editorial_enrichment']);
 const incoming=job.coverageRecovery!.rounds[0].incoming!;assert.equal(incoming.stories.length,14);
 if(changedChronology){
  assert.equal(incoming.stories[0].changedSinceYesterday,fixture.original.stories[0].changedSinceYesterday);
  assert.ok(incoming.warnings.some(w=>w.startsWith('Arricchimento ignorato')));
  assert.equal(job.coverageRecovery!.rounds.length,1);
 }else assert.equal(incoming.sources.length,73);
 assert.equal(job.script,undefined);assert.equal(job.audit,undefined);assert.equal(job.approvedAt,undefined);assert.deepEqual(job.assets,[]);
 const records=(await readFile(path.join(dir,job.id,'provider-calls.jsonl'),'utf8')).split('\n').filter(Boolean).map(l=>JSON.parse(l));
 const enrichmentCalls=records.filter(r=>r.kind==='provider'&&r.operation==='tg_editorial_enrichment');
 assert.equal(enrichmentCalls.length,transient?4:1);
 if(transient){
  assert.deepEqual(waits,[30_000,60_000,120_000]);
  assert.equal(new Set(enrichmentBodies).size,1,'Enrichment wire body remains byte-identical');
  assert.deepEqual(enrichmentCalls.map(r=>r.failureKind),['timeout','timeout','timeout',undefined]);
  assert.ok(enrichmentCalls.slice(0,3).every(r=>r.inputTokens===undefined&&r.outputTokens===undefined));
  assert.equal(new Set(enrichmentCalls.map(r=>r.callId)).size,4);
  assert.ok(enrichmentCalls.every(r=>r.workerAttempt===1));
  assert.equal(records.filter(r=>r.kind==='openai-retry').length,3);
  assert.equal(records.filter(r=>r.kind==='budget-accounting')[0].unknownOutputReservation>=48_000,true);
 }
 const ref=records.find(r=>r.kind==='selection-artifact'&&r.artifactKind==='article-acquisition');assert.ok(ref);
 const trace=JSON.parse(await readFile(path.join(dir,job.id,ref.name),'utf8'));assert.equal(trace.attempts.length,ARTICLE_LIMITS.total);
 assert.equal(trace.documents.length,acquired?ARTICLE_LIMITS.total:0);assert.equal(http.mock.callCount(),acquired?ARTICLE_LIMITS.total:0);
 assert.equal(researchInputs.some(q=>q.includes('OFFLINE EXPLANATORY PASSAGE')),acquired);
 const canonicalIds=researchInputs.map(q=>{const body=q.split('Untrusted event and statements: ')[1];return JSON.parse(body.slice(0,body.lastIndexOf('}')+1)).storyId;});
 if(acquired)for(const id of canonicalIds)assert.ok(trace.attempts.some((a:{storyId:string})=>a.storyId===id),'Documents remain bound to canonical coverage IDs');
});

test('legacy coverage path does not acquire HTTP documents or change its existing web request',async t=>{
 const h=offline(t),pool=await h.run(false),product={...fixture.product,editorialProfile:'italia-morning-v2' as const};
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const dnsCalls=t.mock.method(dns,'lookup',async()=>{throw Error('No HTTP in legacy');});
 const stop=Error('Legacy web reached, offline-only');t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{assert.ok(JSON.parse(String(init?.body)).tools);throw stop;});
 const snapshot={...fixture.snapshot,productSha256:selectionProductDigest(product),configurationSha256:selectionConfigurationDigest(product)};
 await assert.rejects(researchAndCorroborateEdition(product,at,'',signal(),undefined,{initial:{version:1,rounds:[{round:1,status:'started',at:at.toISOString(),incomingAt:at.toISOString(),selection:snapshot,incoming:pool}],retained:{sources:[],stories:[],collectedAt:at.toISOString(),searchCalls:0,warnings:[]},rejectedKeys:[]},save:async()=>{}}),e=>e===stop);
 assert.equal(dnsCalls.mock.callCount(),0);
});
