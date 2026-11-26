import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,mkdtemp,rm,access} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {encodeCatalog,decodeCatalog,digest} from '../../src/lib/tg/shadow/compact';
import {buildShadowIndex} from '../../src/lib/tg/shadow/index';
import {compareShadowCoverage} from '../../src/lib/tg/shadow/coverage';
import {compareShadowPayload} from '../../src/lib/tg/shadow/payload';
import {evaluateFixture,type ShadowFixture} from '../../src/lib/tg/shadow/evaluate';
import type {SelectionReport} from '../../src/lib/tg/selection-report';
import {editorialFixture} from './editorial-fixture';
const root=path.join(process.cwd(),'tests/tg/shadow-fixtures');
const fixture=async(name='development-20261026.json')=>JSON.parse(await readFile(path.join(root,name),'utf8')) as ShadowFixture;

test('lossless roundtrip preserves optional, unknown, nested, Unicode, attribution and null fields',()=>{
 const original=[{id:'x',publisher:'Fonte',independentGroup:'wire',url:'https://example.invalid/à?q=1',publishedAt:'2026-10-29T05:00:00+01:00',title:'Città 👋',evidence:'Testo\ncon\ttab',attributions:[{name:'Agenzia',text:'citazione'}],feedId:'f',optional:null},{id:'y',publisher:'Fonte',independentGroup:'wire',url:'https://example.invalid/y',publishedAt:'2026-10-29T05:00:00Z',title:'Altro',evidence:'Altro',extra:{verified:false,count:0}}];
 const packed=encodeCatalog(original);assert.deepEqual(decodeCatalog(packed),original);assert.equal(JSON.stringify(decodeCatalog(packed)),JSON.stringify(original));assert.equal(Object.hasOwn(decodeCatalog<Record<string,unknown>>(packed)[1],'feedId'),false);
 assert.deepEqual(decodeCatalog(encodeCatalog([])),[]);
 const prototypeKey=JSON.parse('{"__proto__":{"polluted":true},"id":"safe"}');assert.deepEqual(decodeCatalog(encodeCatalog([prototypeKey])),[prototypeKey]);assert.equal(({} as {polluted?:boolean}).polluted,undefined);
});
test('malformed data and tampered compact archives fail rather than silently losing values',()=>{
 for(const bad of [[{a:undefined}],[{a:NaN}],[{a:new Date()}],[{a:-0}]])assert.throws(()=>encodeCatalog<object>(bad),/plain JSON/u);
 const good=encodeCatalog([{publisher:'A',id:'x',title:'text'}]);
 const corrupt=structuredClone(good);corrupt.rows[0][1]=999;assert.throws(()=>decodeCatalog(corrupt),/dictionary/u);
 const changed=structuredClone(good);changed.rows[0][2]='other';assert.throws(()=>decodeCatalog(changed),/checksum/u);
});
test('explicit identities distinguish same development, state transitions, unrelated fixtures and uncertainty',async()=>{
 const f=await fixture(),index=buildShadowIndex(f.articles),ref=(id:string)=>index.articles.find(a=>a.sourceId===id)!.ref;
 const relation=(a:string,b:string)=>index.relations.find(r=>[r.left,r.right].includes(ref(a))&&[r.left,r.right].includes(ref(b)));
 assert.equal(relation('c1','c2')?.kind,'same-development');assert.equal(relation('c1','c3')?.kind,'new-development');assert.equal(relation('n1','n2')?.kind,'uncertain');
 assert.ok(!index.events.some(e=>e.articleRefs.includes(ref('c1'))&&e.articleRefs.includes(ref('c4'))));
 assert.ok(!index.events.some(e=>e.articleRefs.includes(ref('s1'))&&e.articleRefs.includes(ref('s2'))));
 assert.ok(!index.events.some(e=>e.articleRefs.includes(ref('w1'))&&e.articleRefs.includes(ref('w2'))));
 assert.equal(index.articles.length,f.articles.length);assert.deepEqual(index.articles.map(a=>a.source).sort((a,b)=>a.id.localeCompare(b.id)),[...f.articles].sort((a,b)=>a.id.localeCompare(b.id)));
});
test('newer publication alone and contradictory figures never become a new verified development',async()=>{
 const f=await fixture(),a=f.articles[6],b={...a,id:'reissued',publishedAt:'2026-10-27T07:00:00Z'},c={...a,id:'changed-number',evidence:a.evidence+' Il dato riportato è 32.'};
 const index=buildShadowIndex([a,b,c]);assert.equal(index.relations.filter(r=>r.kind==='new-development').length,0);assert.ok(index.relations.some(r=>r.kind==='same-development'));assert.ok(index.relations.some(r=>r.conflict));
});
test('history keeps both versions of an updated URL and identifies known versus changed states',async()=>{
 const f=await fixture(),old=f.articles[0],updated={...f.articles[2],id:old.id,url:old.url};
 const index=buildShadowIndex([updated],[old]);assert.equal(index.articles.length,2);assert.equal(index.relations[0].kind,'new-development');assert.equal(index.events.length,1);assert.equal(index.events[0].developments.length,2);
 const known=buildShadowIndex([old],[old]);assert.equal(known.articles.length,1);assert.equal(known.events[0].developments[0].previouslyKnown,true);
});
test('multi-study articles never bridge distinct trials into one event',async()=>{
 const f=await fixture(),a=f.articles[6],b=f.articles[7],both={...a,id:'both',evidence:a.evidence+' '+b.evidence};
 const index=buildShadowIndex([a,b,both]),ra=index.articles.find(x=>x.sourceId===a.id)!.ref,rb=index.articles.find(x=>x.sourceId===b.id)!.ref;
 assert.ok(!index.events.some(e=>e.articleRefs.includes(ra)&&e.articleRefs.includes(rb)));assert.equal(index.articles.length,3);assert.equal(index.events.length,2);
});
test('duplicating coverage does not produce importance or independence and order does not affect grouping',async()=>{
 const f=await fixture(),a=f.articles[0],copies=Array.from({length:20},(_,i)=>({...a,id:`copy${i}`,url:`https://example.invalid/${i}`}));
 const index=buildShadowIndex(copies);assert.equal(index.events.length,1);assert.equal(index.events[0].declaredOrigins.length,1);assert.equal(index.events[0].importance,null);
 assert.deepEqual(buildShadowIndex([...copies].reverse()).events,index.events);
});
test('budget journal uses the actual legacy ledger and never invents selector decisions',async()=>{
 const f=await fixture(),sources=Array.from({length:30},(_,i)=>({...f.articles[0],id:`source${i}`,url:`https://example.invalid/${i}`}));
 const report=compareShadowCoverage(sources,new Date('2026-10-26T08:00:00Z'));
 assert.equal(report.summary.presentedArticles,24);assert.equal(report.summary.articlesRetainedInShadow,30);assert.equal(report.journal.filter(j=>j.decision==='not-presented-budget').length,6);assert.ok(report.journal.every(j=>j.editorialReason===null));assert.ok(report.events.every(e=>e.selector.status==='not-run'));
 const observed:SelectionReport={version:1,availableEventGroups:null,proposed:[{id:'raw-proposal',headline:'Observed fixture proposal',importance:80,category:'society',sourceIds:['source0']}],candidates:[{id:'canonical-proposal',headline:'Observed fixture proposal',importance:80,category:'society',sourceIds:['source0'],decision:'reserve',kind:'composition',rules:['composition-limit'],reason:'Observed fixture composition decision.'}],unassessedReason:'No individual reason'};
 const mapped=compareShadowCoverage(sources,new Date('2026-10-26T08:00:00Z'),{observedSelection:{catalogSha256:digest(sources),report:observed}});assert.equal(mapped.events[0].selector.decisions[0].reason,observed.candidates[0].reason);
 assert.throws(()=>compareShadowCoverage(sources,new Date(),{observedSelection:{catalogSha256:'wrong',report:observed}}),/another catalog/u);
});
test('shadow preserves the second origin of an identified event cut by the current publisher budget',async()=>{
 const f=await fixture(),template=f.articles[0];
 const filler=Array.from({length:25},(_,i)=>({...template,id:`filler${i}`,title:`Procedimento ${100+i}/2026: chiesti domiciliari`,evidence:'Tribunale di Ferrara. Richiesta della procura.',url:`https://example.invalid/filler${i}`}));
 const a={...template,id:'target-a',url:'https://example.invalid/target-a',title:'Procedimento 999/2026: chiesti domiciliari',evidence:'Tribunale di Ferrara. La richiesta riguarda un evento distinto.'};
 const b={...a,id:'target-b',url:'https://example.invalid/target-b',publisher:'Fonte B',independentGroup:'fonte-b'};
 const report=compareShadowCoverage([...filler,a,b],new Date('2026-10-26T08:00:00Z'));
 const target=report.events.find(e=>e.identityKey.includes('999/2026'))!;
 assert.equal(target.declaredOriginsFull.length,2);assert.equal(target.declaredOrigins240.length,1);assert.equal(target.independenceVerified,false);assert.equal(target.articleRefs.length,2);assert.equal(report.summary.eventsLosingTwoOriginVisibility,1);
});
test('development and held-out fixtures remain distinct and report misses without hiding them',async t=>{
 const names=['development-20261026.json','evaluation-20261028.json','evaluation-archived-20261025.json','evaluation-final-20261029.json','evaluation-final-archived-20261018.json'];
 for(const name of names){const f=await fixture(name),result=evaluateFixture(f);assert.equal(result.falseEventMerges,0,name);assert.equal(result.falseDevelopmentMerges,0,name);assert.equal(result.articlesLost,0,name);t.diagnostic(JSON.stringify({...result,results:undefined}));}
 const actual=evaluateFixture(await fixture('evaluation-final-archived-20261018.json'));assert.ok(actual.missedEventLinks>0);assert.equal(actual.split,'evaluation');
});
test('compact payload comparison measures bytes separately from unknown actual tokens',async()=>{
 const f=await fixture(),index=buildShadowIndex(f.articles),product=editorialFixture(new Date(f.date+'T08:00:00Z')).product;
 const result=compareShadowPayload(product,f.articles,index,new Date(f.date+'T08:00:00Z'));assert.equal(result.roundtrip,true);assert.equal(result.baselineTokenEstimate.actualTokens,null);assert.equal(result.compactTokenEstimate.actualTokens,null);assert.equal(result.bytesSaved,result.baselineWireBytes-result.compactWithIndexWireBytes);
});
test('standalone CLI denies publication paths, writes only shadow files and has no runtime wiring',async()=>{
 const files=['src/lib/tg/agents.ts','src/lib/tg/pipeline.ts','scripts/tg/worker.ts','scripts/tg/daily-agent.ts'];
 for(const file of files)assert.doesNotMatch(await readFile(file,'utf8'),/['"].*shadow\//u);
 const temporary=await mkdtemp(path.join(os.tmpdir(),'shadow-output-denied-'));
 try{assert.throws(()=>execFileSync(process.execPath,['--conditions=react-server','--import','tsx','scripts/tg/shadow-selection.ts',`--snapshot=${path.join(root,'development-20261026.json')}`,'--at=2026-10-26T08:00:00Z',`--out=${temporary}`],{cwd:process.cwd(),stdio:'pipe',env:{...process.env,OPENAI_API_KEY:'',TG_AI_ENABLED:'false',PODCAST_AI_ENABLED:'false'}}),/private artifact root|inside .tg-artifacts/u);await assert.rejects(access(path.join(temporary,'report.json')));}finally{await rm(temporary,{recursive:true,force:true});}
});
