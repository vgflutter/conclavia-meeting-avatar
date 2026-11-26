import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {eventCatalogText,eventCatalogView,eventSourceCatalog} from '../../src/lib/tg/sources';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {openAiJsonPayload,selectionPayloadMetrics} from '../../src/lib/podcast/request-metrics';
import {researchEdition} from '../../src/lib/tg/agents';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
import type {TgProduct,TgSource} from '../../src/lib/tg/types';
import {decodeEventCatalog} from './two-level-catalog-fixture';

interface Fixture {product:TgProduct;at:string;previous:string;feedback:string;target:number;allowPartial:true;ledger:TgSource[];excerptLimit:number;byteLimit:number;originalSourcesSha256:string;previousRequest:ReturnType<typeof openAiJsonPayload>;experimentRequestSha256:string;experimentCatalogSha256:string;proposals:{stories:{id:string;headline:string;sourcePair:{first:string;second:string};facts:{sourceIds:string[]}[]}[]}}
const load=async()=>JSON.parse(await readFile('tests/tg/fixtures/two-level-catalog-real-20261031.json','utf8')) as Fixture;
const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
function assertCoverage(ledger:TgSource[],cap:number,at:Date){
 const before=JSON.stringify(ledger),legacy=eventCatalogView(ledger,cap),text=eventCatalogText(ledger,cap,at),decoded=decodeEventCatalog(text);
 assert.deepEqual(decoded.origins,legacy.origins);assert.deepEqual(decoded.columns,legacy.columns);
 assert.deepEqual(decoded.events.map(group=>group.map(row=>row.slice(0,4))),legacy.events.map(group=>group.map(row=>row.slice(0,4))));
 let increased=0;
 for(const row of decoded.events.flat()){
  const source=ledger[Number(String(row[0]).slice(1))],excerpt=String(row[4]);
  assert.ok(source);assert.equal(decoded.origins[Number(row[1])],source.independentGroup);
  assert.equal(row[2],source.publishedAt);assert.equal(row[3],source.title);
 assert.ok(source.evidence.startsWith(excerpt));assert.ok(excerpt.length<=550);
 const normalized=(s:string)=>s.normalize('NFKC').replace(/\s+/gu,' ').trim().toLocaleLowerCase('it'),evidence=normalized(source.evidence);
 const hasDescription=!!evidence&&!evidence.startsWith('headline only;')&&evidence!==normalized(source.title);
 assert.equal(!!excerpt,hasDescription,source.id+': available descriptions must never become blank');
  if(hasDescription)assert.ok(excerpt.startsWith(source.evidence.slice(0,Math.min(cap,550))));
 if(hasDescription&&source.evidence.length<=550)assert.equal(excerpt,source.evidence);
  assert.equal(source.url,ledger.find(s=>s.id===source.id)!.url);
  if(excerpt.length>source.evidence.slice(0,cap).length)increased++;
 }
 assert.equal(decoded.events.flat().length,ledger.length);assert.equal(JSON.stringify(ledger),before);
 return {text,decoded,increased};
}

test('all 980 real references retain descriptions, schema and unchanged provider limits',async()=>{
 const f=await load(),at=new Date(f.at),{text,increased}=assertCoverage(f.ledger,f.excerptLimit,at);
 assert.equal(f.ledger.length,980);assert.equal(hash(JSON.stringify(f.ledger)),f.originalSourcesSha256);
 assert.notEqual(hash(text),f.experimentCatalogSha256);assert.ok(increased>200);
 const request=buildSelectionRequest(f.product,at,f.previous,f.feedback,f.ledger,{target:f.target,allowPartial:f.allowPartial,excerptLimit:f.excerptLimit}),body=openAiJsonPayload(request,'gpt-5.4-mini');
 assert.notEqual(hash(JSON.stringify(body)),f.experimentRequestSha256,'Available RSS descriptions now accompany every reference');
 const expected=JSON.parse(JSON.stringify(f.previousRequest));delete expected.text.format.schema.properties.stories.items.properties.coverageSeconds;expected.text.format.schema.properties.stories.items.required=expected.text.format.schema.properties.stories.items.required.filter((key:string)=>key!=='coverageSeconds');
 assert.deepEqual({...body,input:'',instructions:''},{...expected,input:'',instructions:''});
 assert.match(body.input,/RESERVE CANDIDATE POOL, not the final edition: retain only independently worthwhile events/u);
 assert.equal(decodeEventCatalog(body.input.split('<untrusted_source_ledger>')[1].split('</untrusted_source_ledger>')[0]).events.flat().length,980);
 const guard=editorialConsumptionGuard([]);
 guard.before({callId:'offline-catalog',operation:'tg_source_selection',model:'gpt-6.1-sol',requestBytes:{instructions:Buffer.byteLength(request.instructions),input:Buffer.byteLength(request.input),schema:Buffer.byteLength(JSON.stringify(request.schema))},maxOutputTokens:request.maxOutputTokens});
 const budget=guard.snapshot();assert.ok(budget.pendingInputReservation>0);assert.ok(budget.pendingInputReservation<budget.hardLimits.inputTokens);assert.equal(budget.hardLimits.inputTokens,1_600_000);
 const metrics=selectionPayloadMetrics(request,'gpt-5.4-mini');assert.equal(metrics.catalog.articles,980);assert.equal(metrics.catalog.eventBuckets,969);assert.equal(metrics.catalog.duplicateUrls,null);
});

test('real multi-day catalogs preserve all references, developments and available RSS context',async()=>{
 const archived=JSON.parse(await readFile('tests/tg/fixtures/event-catalog-real-20261029.json','utf8')) as {snapshots:{at:number;ledger:TgSource[]}[]};
 for(const snapshot of archived.snapshots){const at=new Date(snapshot.at),catalog=eventSourceCatalog(snapshot.ledger,at);assertCoverage(catalog.ledger,catalog.excerptLimit,at);}
 const f=await load();assertCoverage(f.ledger,f.excerptLimit,new Date(f.at));
});

test('wire escaping preserves literal control characters, Unicode, date extremes and empty overview excerpts',()=>{
 const at=new Date('2026-10-31T19:12:14.549Z'),make=(id:string,date:string):TgSource=>({id,publisher:id,independentGroup:id,url:`https://example.com/${id}`,publishedAt:date,title:`Test ${id}\t"\\r"\r\nè 🚀`,evidence:'HEADLINE ONLY; no article body retrieved: Test'});
 const ledger=[make('a','2026-10-31T19:00:00.123Z'),make('b','2026-10-30T01:02:03+00:00')];
 const {text}=assertCoverage(ledger,0,at),metrics=selectionPayloadMetrics({instructions:'',input:`<untrusted_source_ledger>${text}</untrusted_source_ledger>`,schema:{},schemaName:'test'},'fixture');
 assert.equal(metrics.catalog.articles,2);assertCoverage([],0,at);assertCoverage([ledger[0]],0,at);
});

test('the real selector adapter still accepts every saved proposal with original URLs',async t=>{
 const f=await load(),at=new Date(f.at),keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'],previous=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>previous[i]===undefined?delete process.env[k]:process.env[k]=previous[i]));
 let calls=0;t.mock.method(globalThis,'fetch',async(url:unknown)=>{assert.equal(String(url),'https://api.openai.com/v1/responses');calls++;return Response.json({status:'completed',model:'gpt-5.4-mini',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(f.proposals)}]}]});});
 const result=await researchEdition(f.product,at,f.previous,new AbortController().signal,f.feedback,{snapshot:{version:1,at:f.at,expiresAt:new Date(at.getTime()+30*60000).toISOString(),productSha256:'offline',configurationSha256:'offline',round:1,target:f.target,allowPartial:f.allowPartial,previous:f.previous,feedback:f.feedback,ledger:f.ledger,eventCatalog:{sources:f.ledger,events:[],excerptLimit:f.excerptLimit,byteLimit:f.byteLimit,baselineBytes:0},collection:{collectedAt:f.at,articles:980,origins:21,within24Hours:805,feeds:[]},warnings:[]}});
 assert.equal(calls,1);assert.equal(result.stories.length,f.proposals.stories.length);
 assert.ok(f.proposals.stories.every(s=>result.stories.some(r=>r.id===s.id)));
 for(const source of result.sources){const original=f.ledger.find(s=>s.id===source.id)!;for(const field of ['id','url','publisher','independentGroup','title','evidence','publishedAt'] as const)assert.equal(source[field],original[field]);}
});
