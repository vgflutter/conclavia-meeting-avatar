import assert from 'node:assert/strict';
import {appendFile,mkdtemp,readFile,readdir,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {test,type TestContext} from 'node:test';
import {withProviderTelemetry,recordSelectionArtifact,type SelectionArtifactKind} from '../../src/lib/podcast/provider-telemetry';
import {writePrivateSelectionArtifact,jobDirectory} from '../../src/lib/tg/artifacts';
import {collectFeeds,eventSourceCatalog,eventCatalogText,TG_FEEDS} from '../../src/lib/tg/sources';
import {decodeEventCatalog} from './two-level-catalog-fixture';
import {researchEdition} from '../../src/lib/tg/agents';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {reviewFixture} from './fixtures';
import type {TgProduct,TgResearch,TgSource} from '../../src/lib/tg/types';

const fixture=async()=>JSON.parse(await readFile('tests/tg/fixtures/event-catalog-real-20261029.json','utf8')) as {
 snapshots:{at:number;ledger:TgSource[];selection:{stories:(Omit<TgResearch['stories'][number],'sourceIds'>&{sourcePair:{first:string;second:string}})[]}}[];job:{product:TgProduct;research:TgResearch};
};
async function setup(t:TestContext){
 const dir=await mkdtemp(path.join(tmpdir(),'cdaily-selection-trace-'));
 const values={TG_ARTIFACT_DIR:dir,TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-secret-never-write',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const [k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(async()=>{for(const [k,v]of Object.entries(prior))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(dir,{recursive:true,force:true});});
 const id='abcdef012345678901234567',records:{kind:SelectionArtifactKind;name:string;sha256:string}[]=[];
 const save=async(kind:SelectionArtifactKind,value:unknown)=>{
  const ref=await writePrivateSelectionArtifact(id,kind,value);records.push({kind,...ref});
  await appendFile(path.join(jobDirectory(id),'provider-calls.jsonl'),JSON.stringify({kind:'selection-artifact',artifactKind:kind,...ref})+'\n',{mode:0o600});
 };
 const load=async(kind:SelectionArtifactKind)=>Promise.all(records.filter(r=>r.kind===kind).map(async r=>JSON.parse(await readFile(path.join(jobDirectory(id),r.name),'utf8'))));
 return {dir,id,save,load,records};
}

test('RSS to unselected event is reconstructible from private artifacts, including filters and duplicate versions',async t=>{
 const f=await fixture(),at=new Date(f.snapshots[2].at),product={...f.job.product,editorialProfile:'italia-events-v3' as const},trace=await setup(t);
 // Actual archived article fields, wrapped as a feed for a reproducible parser
 // exercise; this is not claimed to be a recovered original XML response.
 const article=f.snapshots[2].ledger.find(s=>s.feedId==='ansa')!;
 const xml=(items:string)=>`<rss><channel>${items}</channel></rss>`;
 const item=(date:string,title=article.title)=>`<item><link><![CDATA[${article.url}]]></link><title><![CDATA[${title}]]></title><description><![CDATA[${article.evidence}]]></description><pubDate>${date}</pubDate></item>`;
 const wire=xml(item(article.publishedAt)+item(new Date(Date.parse(article.publishedAt)-1000).toISOString())+item('invalid')+item('2030-01-01T00:00:00Z')+item('2020-01-01T00:00:00Z'));
 let actualRequest:unknown;let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');calls++;actualRequest=JSON.parse(String(init?.body));
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:'{"stories":[],"comparison":[]}'}]}],usage:{input_tokens:10,output_tokens:5}});
 });
 await withProviderTelemetry(async()=>{},async()=>{
  const feeds=await collectFeeds('it',at,new AbortController().signal,7,async url=>{
   const feed=TG_FEEDS.find(f=>f.url===String(url))!;
   if(feed.id==='ansa')return new Response(wire);
   if(feed.id==='rai')return new Response(xml(`<item><link>https://www.rainews.it/fixture-independent</link><title>Un altro fatto distinto e datato</title><description>Contenuto della seconda fonte per il test.</description><pubDate>${at.toISOString()}</pubDate></item>`));
   return new Response(xml(''));
  });
  const result=await researchEdition(product,at,'[]',new AbortController().signal,undefined,{allowPartial:true,feeds});
  assert.equal(result.stories.length,0);
 },undefined,trace.save);
 assert.equal(calls,1);assert.equal(process.env.TG_RESEARCH_TRACE_DIR,undefined,'ordinary capture does not need the optional trace flag');
 const feed=(await trace.load('rss-feed')).find(v=>v.feed.id==='ansa');
 assert.deepEqual(feed.decisions.map((v:{reason:string})=>v.reason),['valid-feed-item','valid-feed-item','invalid-date','future-date','outside-collection-window']);
 assert.equal(feed.decisions[0].originalUrl,article.url);assert.equal(feed.decisions[0].originalDate,article.publishedAt);
 const collection=(await trace.load('rss-collection'))[0];
 assert.equal(collection.sourceVariants.length,1);assert.equal(collection.sourceVariants[0].url,article.url);
 const canonical=collection.sources.find((s:TgSource)=>s.url===article.url);assert.equal(canonical.publishedAt,article.publishedAt);
 const input=(await trace.load('selection-input'))[0],event=input.eventCatalog.events.find((e:{sourceIds:string[]})=>e.sourceIds.includes(canonical.id));
 assert.ok(event.presentedSourceIds.includes(canonical.id));
 const [request]=await trace.load('selector-request'),[response]=await trace.load('selector-response');
 assert.deepEqual(request.body,actualRequest);assert.equal(request.selectionTrace,response.selectionTrace);
 const h=Object.entries(input.selectionHandles).find(([,id])=>id===canonical.id)![0];
 const table=decodeEventCatalog(request.body.input.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0]);
 assert.ok(table.events.flat().some(row=>row[0]===h));
 assert.deepEqual((await trace.load('selection-proposals'))[0].data,{stories:[],comparison:[]});
 const decisions=(await trace.load('selection-decisions'))[0].selectionReport;
 assert.deepEqual(decisions.proposed,[]);assert.match(decisions.unassessedReason,/nessuna motivazione individuale inventata/u);
 for(const record of trace.records){
  const file=path.join(jobDirectory(trace.id),record.name),bytes=await readFile(file);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sha256);assert.equal((await stat(file)).mode&0o777,0o600);
  assert.ok(!bytes.includes(Buffer.from(process.env.OPENAI_API_KEY!)));
 }
 assert.ok(!(await readdir(path.join(jobDirectory(trace.id),'selection-trace'))).some(f=>f.endsWith('.partial')));
});

test('the archived it12 rejection is reproducible as history, while valid citations now keep the proposal in the pool',async t=>{
 const f=await fixture(),snapshot=f.snapshots[2],at=new Date(snapshot.at),product={...f.job.product,editorialProfile:'italia-events-v3' as const},trace=await setup(t);
 const catalog=eventSourceCatalog(snapshot.ledger,at),handle=(id:string)=>{
  const original=snapshot.ledger.find(s=>s.id===id)!;
  const index=catalog.ledger.findIndex(s=>s.id===id||s.independentGroup===original.independentGroup&&s.title===original.title&&s.evidence===original.evidence);assert.ok(index>=0);return `s${index}`;
 };
 const proposals={stories:snapshot.selection.stories.map(s=>({...s,coverageSeconds:24,selectionReason:s.whyItMatters.slice(0,240),sourcePair:{first:handle(s.sourcePair.first),second:handle(s.sourcePair.second)},facts:s.facts.map(v=>({...v,sourceIds:v.sourceIds.map(handle)}))})),comparison:[]};
 let request:Record<string,unknown>;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  request=JSON.parse(String(init?.body));return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(proposals)}]}]});
 });
 const result=await withProviderTelemetry(async()=>{},()=>researchEdition(product,at,'[]',new AbortController().signal,undefined,{allowPartial:true,feeds:{sources:snapshot.ledger,warnings:[],diagnostics:{collectedAt:at.toISOString(),articles:snapshot.ledger.length,origins:21,within24Hours:snapshot.ledger.length,feeds:[]}}}),undefined,trace.save);
 // The second anchor in this archived pair was a preference, never a fact citation.
 assert.deepEqual(f.job.research.selectionReport!.validationRejections!.map(r=>r.candidateId),['it12']);
 const original=snapshot.selection.stories.find(s=>s.id==='it12')!;
 const restored=result.stories.find(s=>s.id==='it12')!;
 assert.deepEqual(result.selectionReport!.validationRejections,[]);
 assert.equal(restored.headline,original.headline);
 assert.deepEqual(restored.sourceIds,[original.sourcePair.first]);
 assert.ok(restored.facts.every(f=>f.sourceIds.every(id=>id===original.sourcePair.first)));
 assert.ok(!restored.sourceIds.includes(original.sourcePair.second));
 assert.deepEqual((await trace.load('selection-decisions'))[0].selectionReport,result.selectionReport);
 assert.deepEqual((await trace.load('selection-input'))[0].eventCatalog.sources,snapshot.ledger);
 assert.deepEqual((await trace.load('selection-proposals'))[0].data,proposals);
 assert.deepEqual((await trace.load('selector-request'))[0].body,request!);
 const body=request!.input as string;assert.equal(body.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0],eventCatalogText(catalog.ledger,catalog.excerptLimit,at));
});

test('provider failure is archived without credentials; artifact failures never trigger retries or hide results',async t=>{
 const trace=await setup(t);let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json({error:{message:`Failure ${process.env.OPENAI_API_KEY}`,authorization:'Bearer private',api_key:'also-private'}},{status:429});});
 await assert.rejects(withProviderTelemetry(async()=>{},()=>generateLlmJson({model:'openai-default',schemaName:'tg_source_selection',instructions:'Offline only',input:'Offline only',schema:{}}),undefined,trace.save));
 assert.equal(calls,1);const response=(await trace.load('selector-response'))[0];assert.equal(response.httpStatus,429);
 assert.equal(response.payload.error.message,'Failure [REDACTED]');assert.equal(response.payload.error.authorization,'[REDACTED]');assert.equal(response.payload.error.api_key,'[REDACTED]');
 assert.ok(!JSON.stringify(response).includes('Bearer private'));assert.ok(!JSON.stringify(response).includes('also-private'));
 const errors:unknown[]=[];t.mock.method(console,'error',(...v:unknown[])=>errors.push(v));
 const result=await withProviderTelemetry(async()=>{},async()=>{await recordSelectionArtifact('selection-decisions',{anything:true});return 'paid-result-preserved';},undefined,async()=>{throw Error('disk full with private error details');});
 assert.equal(result,'paid-result-preserved');assert.equal(errors.length,1);assert.ok(!JSON.stringify(errors).includes('private error details'));
 await Promise.all([trace.save('selection-decisions',{round:1}),trace.save('selection-decisions',{round:2})]);
 const retained=await trace.load('selection-decisions');assert.equal(retained.length,2);assert.deepEqual(new Set(retained.map(v=>v.round)),new Set([1,2]));
});

test('ordinary runner automatically journals all selection artifacts, including a failed provider response',async t=>{
 const trace=await setup(t),job=reviewFixture(),at=new Date().toISOString();
 Object.assign(job,{id:trace.id,date:'2099-01-01',state:'queued',assets:[],research:undefined,script:undefined,audit:undefined,scriptReview:undefined});
 job.product={...job.product,editorialProfile:'italia-events-v3',textReviewMode:'manual'};
 let providerCalls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown)=>{
  if(String(url)==='https://api.openai.com/v1/responses'){providerCalls++;return Response.json({error:{code:'insufficient_quota'}},{status:429});}
  const feed=TG_FEEDS.find(f=>f.url===String(url));assert.ok(feed,'No other network request is permitted');
  const items=['ansa','rai'].includes(feed.id)?`<item><link>https://${feed.id==='ansa'?'www.ansa.it':'www.rainews.it'}/offline-ordinary-event</link><title>Un evento di prova datato</title><description>Solo materiale sintetico offline per verificare la persistenza.</description><pubDate>${at}</pubDate></item>`:'';
  return new Response(`<rss><channel>${items}</channel></rss>`);
 });
 await assert.rejects(runProductionJob(job,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>job,checkpoint:async(state,data)=>{Object.assign(job,data,{state});}}));
 assert.equal(providerCalls,1);assert.equal(job.script,undefined);
 const journal=(await readFile(path.join(jobDirectory(trace.id),'provider-calls.jsonl'),'utf8')).trim().split('\n').map(s=>JSON.parse(s));
 const refs=journal.filter(r=>r.kind==='selection-artifact');
 assert.equal(refs.filter(r=>r.artifactKind==='rss-feed').length,TG_FEEDS.filter(f=>f.edition==='it').length);
 for(const kind of ['rss-collection','selection-input','selector-request','selector-response'])assert.ok(refs.some(r=>r.artifactKind===kind),kind);
 for(const ref of refs){const bytes=await readFile(path.join(jobDirectory(trace.id),ref.name));assert.equal(createHash('sha256').update(bytes).digest('hex'),ref.sha256);}
 const responseRef=refs.find(r=>r.artifactKind==='selector-response'),response=JSON.parse(await readFile(path.join(jobDirectory(trace.id),responseRef.name),'utf8'));
 assert.equal(response.httpStatus,429);assert.equal(JSON.parse(response.bodyText).error.code,'insufficient_quota');
 assert.ok(journal.some(r=>r.kind==='provider'&&r.failureKind==='credits_exhausted'));
});
