import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {eventCatalogView,eventSourceCatalog,sourceEvents,balancedSourceLedger,canonicalSources,parseFeed,TG_FEEDS} from '../../src/lib/tg/sources';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {applySourceEditorReview} from '../../src/lib/tg/selection-review';
import {parseProduct} from '../../src/lib/tg/config';
import {dailyStoryRange} from '../../src/lib/tg/format';
import {requireDailyCoverage,requireSourcePair} from '../../src/lib/tg/editorial';
import type {TgProduct,TgResearch,TgScript,TgSource} from '../../src/lib/tg/types';
import type {ShadowFixture} from '../../src/lib/tg/shadow/evaluate';
import {researchEdition} from '../../src/lib/tg/agents';
import {selectionPayloadMetrics} from '../../src/lib/podcast/request-metrics';
import {decodeEventCatalog} from './two-level-catalog-fixture';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';

const load=async()=>JSON.parse(await readFile('tests/tg/fixtures/event-catalog-real-20261029.json','utf8')) as {
 snapshots:{file:string;at:number;ledger:TgSource[];selection:{stories:(Omit<TgResearch['stories'][number],'sourceIds'>&{sourcePair:{first:string;second:string}})[]}}[];job:{product:TgProduct;research:TgResearch;script:TgScript};reference:{groups:{label:string;sourceIds:string[]}[]};realUrlVersions:{file:string;source:TgSource}[];
};

test('real dated versions of one URL retain the newest claim and every original regardless of feed order',async()=>{
 const f=await load(),versions=f.realUrlVersions.map(v=>v.source),frozen=JSON.stringify(versions),result=canonicalSources(versions);
 assert.ok(new Set(versions.map(s=>s.publishedAt)).size>1);
 assert.equal(result.sources.length,1);assert.equal(result.sources[0].publishedAt,[...versions].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt))[0].publishedAt);
 assert.equal(result.sourceVariants!.length,versions.length-1);
 assert.deepEqual(canonicalSources([...versions].reverse()),result);assert.equal(JSON.stringify(versions),frozen);
 assert.ok(versions.every(s=>[...result.sources,...result.sourceVariants!].includes(s)));
});

test('real 25/27/29 catalogs preserve originals, source binding and provider budget',async()=>{
 const f=await load();
 for(const snapshot of f.snapshots){
  const before=JSON.stringify(snapshot.ledger),at=new Date(snapshot.at),old=balancedSourceLedger(snapshot.ledger,at),next=eventSourceCatalog(snapshot.ledger,at),view=eventCatalogView(next.ledger,next.excerptLimit);
  assert.equal(JSON.stringify(snapshot.ledger),before);
  assert.equal(new Set(next.events.flatMap(e=>e.sourceIds)).size,snapshot.ledger.length);
  for(const row of view.events.flat()){
   const source=next.ledger[Number(String(row[0]).slice(1))];
   assert.ok(source);assert.equal(view.origins[Number(row[1])],source.independentGroup);
   assert.equal(row[2],source.publishedAt);assert.equal(row[3],source.title);assert.equal(row[4],source.evidence.slice(0,next.excerptLimit));
   assert.deepEqual(source,snapshot.ledger.find(s=>s.id===source.id));
  }
  const previous=buildSelectionRequest(f.job.product,at,'[]',undefined,old,{allowPartial:true});
  const request=buildSelectionRequest({...f.job.product,editorialProfile:'italia-events-v3'},at,'[]',undefined,next.ledger,{allowPartial:true,excerptLimit:next.excerptLimit});
  const guard=editorialConsumptionGuard([]);guard.before({callId:snapshot.file,operation:'tg_source_selection',model:'gpt-6.1-sol',requestBytes:{instructions:Buffer.byteLength(request.instructions),input:Buffer.byteLength(request.input),schema:Buffer.byteLength(JSON.stringify(request.schema))},maxOutputTokens:request.maxOutputTokens});
  const budget=guard.snapshot();assert.ok(budget.pendingInputReservation<budget.hardLimits.inputTokens,`${snapshot.file}: provider input reservation exceeds existing limit`);
  assert.equal(request.maxOutputTokens,previous.maxOutputTokens);
  assert.ok(request.schema.required.includes('comparison'));
  const metrics=selectionPayloadMetrics(request,'gpt-5.4-mini');
  assert.equal(metrics.catalog.articles,next.ledger.length);assert.equal(metrics.catalog.duplicateUrls,null);
  assert.equal(metrics.catalog.eventBuckets,next.events.filter(e=>e.presentedSourceIds.length).length);
  let enumValues=0;
  const inspect=(value:unknown)=>{if(!value||typeof value!=='object')return;const obj=value as Record<string,unknown>;if(Array.isArray(obj.enum))enumValues+=obj.enum.length;Object.values(obj).forEach(v=>Array.isArray(v)?v.forEach(inspect):inspect(v));};
  inspect(request.schema);assert.ok(enumValues<=1000,'Structured Outputs enum ceiling');
  assert.match(request.input,/Compare ALL available eligible event buckets/u);
 }
});
test('real selector adapter decodes the compact event table to original immutable references',async t=>{
 const f=await load(),snapshot=f.snapshots[2],at=new Date(snapshot.at),product={...f.job.product,editorialProfile:'italia-events-v3' as const},catalog=eventSourceCatalog(snapshot.ledger,at);
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'],previous=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-fixture-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>previous[i]===undefined?delete process.env[k]:process.env[k]=previous[i]));
 const handle=(id:string)=>{
  const original=snapshot.ledger.find(s=>s.id===id)!;
  const index=catalog.ledger.findIndex(s=>s.id===id||s.independentGroup===original.independentGroup&&s.title===original.title&&s.evidence===original.evidence);
  assert.ok(index>=0);return `s${index}`;
 };
 let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');
  const request=JSON.parse(String(init?.body));assert.equal(request.model,'gpt-5.4-mini');
  const material=decodeEventCatalog(request.input.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0]);
  const view=eventCatalogView(catalog.ledger,catalog.excerptLimit);
  assert.deepEqual(material.events.map(g=>g.map(row=>row.slice(0,4))),view.events.map(g=>g.map(row=>row.slice(0,4))));
  assert.deepEqual(material.origins,view.origins);
  // Actual archived proposals, not a new editorial verdict. Only the new
  // planning fields are derived for this simulated adapter contract exercise.
  const stories=snapshot.selection.stories.map(s=>({...s,coverageSeconds:Math.max(1,Math.ceil(s.facts.map(v=>v.text).join(' ').split(/\s+/u).length*60/170)),selectionReason:s.whyItMatters.slice(0,240),sourcePair:{first:handle(s.sourcePair.first),second:handle(s.sourcePair.second)},facts:s.facts.map(v=>({...v,sourceIds:v.sourceIds.map(handle)}))}));
  return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:100,output_tokens:100},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({stories,comparison:[]})}]}]});
 });
 const diagnostics={collectedAt:at.toISOString(),feeds:[],articles:snapshot.ledger.length,origins:21,within24Hours:snapshot.ledger.length};
 const result=await researchEdition(product,at,'[]',new AbortController().signal,undefined,{allowPartial:true,feeds:{sources:snapshot.ledger,diagnostics,warnings:[]}});
 assert.equal(calls,1);assert.equal(result.stories.length,snapshot.selection.stories.length-f.job.research.selectionReport!.validationRejections!.length);
 assert.deepEqual(result.selectionReport!.validationRejections,f.job.research.selectionReport!.validationRejections,'The real rejected source pair remains rejected');
 assert.deepEqual(result.selectionReport!.eventCatalog!.sources,snapshot.ledger);
 for(const source of result.sources)assert.equal(source.url,snapshot.ledger.find(s=>s.id===source.id)!.url);
 assert.ok(result.stories.every(s=>s.coverageSeconds&&s.selectionReason));
});
test('real 480 archive: visibility improves at fixed context without claiming semantic recall',async()=>{
 const f=await load(),snapshot=f.snapshots[1],at=new Date(snapshot.at),old=new Set(balancedSourceLedger(snapshot.ledger,at).map(s=>s.id)),next=eventSourceCatalog(snapshot.ledger,at),shown=new Set(next.ledger.map(s=>s.id));
 assert.ok(next.events.length<479,'Different headlines on the same event can now share a hint');
 assert.ok(next.events.filter(e=>e.sourceIds.some(id=>old.has(id))).length<next.events.length);
 assert.equal(next.events.filter(e=>e.presentedSourceIds.length).length,next.events.length);
 assert.ok(f.reference.groups.every(g=>g.sourceIds.some(id=>shown.has(id))));
 assert.ok(f.reference.groups.some(g=>!g.sourceIds.some(id=>old.has(id))));
 assert.ok(next.events.every(e=>e.articles.every(a=>['presented','not-presented-budget','duplicate-claim-same-origin'].includes(a.decision))));
 // Ordering, not topic-specific tuning: reverse the whole frozen input.
 assert.deepEqual(eventSourceCatalog([...snapshot.ledger].reverse(),at),next);
});
test('real annotated RSS negatives never merge; unknown semantic links are not invented',async()=>{
 for(const file of ['evaluation-archived-20261025.json','evaluation-final-archived-20261018.json']){
  const f=JSON.parse(await readFile('tests/tg/shadow-fixtures/'+file,'utf8')) as ShadowFixture,groups=sourceEvents(f.articles);
  for(const pair of f.pairs.filter(p=>!['same-event','same-development','new-development'].includes(p.expected)))assert.ok(!groups.some(g=>g.sourceIds.includes(pair.a)&&g.sourceIds.includes(pair.b)),`${file}: ${pair.a}/${pair.b}`);
  assert.equal(new Set(groups.flatMap(g=>g.sourceIds)).size,f.articles.length);
 }
});
test('all existing real evaluation pairs: six positives recovered, all nine negative pairs separate',async()=>{
 let positives=0,recognized=0,negatives=0;
 for(const file of ['evaluation-archived-20261025.json','evaluation-final-archived-20261018.json']){
  const f=JSON.parse(await readFile('tests/tg/shadow-fixtures/'+file,'utf8')) as ShadowFixture,before=JSON.stringify(f.articles),groups=sourceEvents(f.articles);
  for(const p of f.pairs){
   const linked=groups.some(g=>g.sourceIds.includes(p.a)&&g.sourceIds.includes(p.b));
   if(['same-event','same-development','new-development'].includes(p.expected)){positives++;if(linked)recognized++;}else{negatives++;assert.equal(linked,false,`${file}: ${p.a}/${p.b}`);}
  }
  assert.equal(JSON.stringify(f.articles),before);assert.deepEqual(sourceEvents([...f.articles].reverse()),groups);
  assert.equal(new Set(groups.flatMap(g=>g.sourceIds)).size,f.articles.length);
 }
 assert.equal(positives,13);assert.equal(negatives,9);assert.ok(recognized>=6,'Do not regress the measured conservative recall');
});
test('real full-catalog false associations rejected: different fixtures, different calls and unrelated liveblog leads',async()=>{
 const f=await load();
 for(const [index,left,right] of [
  [1,'Sassuolo-Lazio: dove vederla','Roma-Cagliari: dove vederla'],
  [2,'Concorso pubblico a 46 posti','Concorso pubblico a 54 posti'],
  [0,'Guerra Ucraina - Russia, news. Putin:','Negoziati Usa-Russia-Ucraina,'],
 ] as const){
  const snapshot=f.snapshots[index],a=snapshot.ledger.find(s=>s.title.startsWith(left)),b=snapshot.ledger.find(s=>s.title.startsWith(right));assert.ok(a&&b,'Actual originals must be available');
  const groups=sourceEvents(snapshot.ledger);assert.ok(!groups.some(g=>g.sourceIds.includes(a.id)&&g.sourceIds.includes(b.id)));
 }
});
test('versioned policy removes count/geographic quotas without changing archived policy or evidence verdicts',async()=>{
 const f=await load(),p=parseProduct({...f.job.product,editorialProfile:'italia-events-v3'});
 assert.deepEqual(dailyStoryRange(p),{min:1,max:18});assert.deepEqual(dailyStoryRange(f.job.product),{min:3,max:9});
 const checks=Object.fromEntries(f.job.research.selectionReport!.candidates.filter(c=>c.check).map(c=>[c.id,c.check!]));
 const pool={...f.job.research,stories:[...f.job.research.stories,...f.job.research.reservePool!.map(r=>r.story)],sources:f.snapshots[2].ledger};
 const original=JSON.stringify(checks);
 const result=applySourceEditorReview(pool,checks,p);
 assert.equal(JSON.stringify(checks),original);
 const previouslyQuotaReserved=f.job.research.selectionReport!.candidates.filter(c=>c.decision==='reserve'&&c.reason.includes('massimo due'));
 assert.ok(previouslyQuotaReserved.length);
 assert.ok(previouslyQuotaReserved.every(c=>result.stories.some(s=>s.id===c.id)));
 // Simulated timing only, with the real three leading proposals/checks: a
 // lower-ranked cheap item cannot displace a more important long item.
 const leading=pool.stories.slice(0,3).map((s,i)=>({...s,coverageSeconds:i<2?180:20}));
 const timed=applySourceEditorReview({...pool,stories:leading},checks,p);
 assert.deepEqual(timed.stories.map(s=>s.id),leading.map(s=>s.id));
 // These are archived scores/checks with legacy timing absent, NOT a new AI lineup.
 const isolated={...pool,stories:[pool.stories[0]]};assert.doesNotThrow(()=>requireDailyCoverage(p,isolated));
 const failed={...checks,[pool.stories[0].id]:{...checks[pool.stories[0].id],coreSupported:false}};
 assert.ok(!applySourceEditorReview(pool,failed,p).stories.some(s=>s.id===pool.stories[0].id));
 assert.throws(()=>requireSourcePair({first:pool.sources[0].id,second:pool.sources[0].id},pool.sources,new Date(f.snapshots[2].at)),/due origini/u);
});
test('parser evaluates a real dated item after position 100; source facts are unchanged',async()=>{
 // Repeat an archived valid item to test the parser boundary, not ranking.
 const f=await load(),source=f.snapshots[2].ledger.find(s=>s.independentGroup==='ansa')!,xmlItem=`<item><title><![CDATA[${source.title}]]></title><link>${source.url.replace(/&/gu,'&amp;')}</link><description><![CDATA[${source.evidence}]]></description><pubDate>${source.publishedAt}</pubDate></item>`;
 const health={rawItems:0,limitDropped:0,filteredItems:0},items=parseFeed(`<rss><channel>${xmlItem.repeat(101)}</channel></rss>`,TG_FEEDS[0],new Date(f.snapshots[2].at),7,health);
 assert.equal(items.length,101);assert.equal(health.limitDropped,0);assert.equal(items[100].url,source.url);assert.equal(items[100].publishedAt,source.publishedAt);
});

test('event serialization preserves existing current-first ledger order without changing groups, evidence or bytes',async()=>{
 const f=await load();
 for(const snapshot of f.snapshots){
  const catalog=eventSourceCatalog(snapshot.ledger,new Date(snapshot.at));
  const view=eventCatalogView(catalog.ledger,catalog.excerptLimit),handles=new Map(catalog.ledger.map((s,i)=>[s.id,`s${i}`]));
  const original=sourceEvents(catalog.ledger).map(e=>e.sourceIds.map(id=>{const s=catalog.ledger.find(s=>s.id===id)!;return [handles.get(id),view.origins.indexOf(s.independentGroup),s.publishedAt,s.title,s.evidence.slice(0,catalog.excerptLimit)];}));
  const signatures=(events:unknown[][][])=>events.map(e=>JSON.stringify(e)).sort();
  assert.deepEqual(signatures(view.events),signatures(original));
  assert.equal(Buffer.byteLength(JSON.stringify(view.events)),Buffer.byteLength(JSON.stringify(original)));
  const positions=view.events.map(e=>Math.min(...e.map(row=>Number(String(row[0]).slice(1)))));
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
  assert.deepEqual(eventCatalogView(catalog.ledger,catalog.excerptLimit,false).events.flat().map(r=>r[0]),catalog.ledger.map((_,i)=>`s${i}`));
 }
});
