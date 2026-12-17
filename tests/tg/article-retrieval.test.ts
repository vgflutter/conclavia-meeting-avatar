import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {extractKnownArticle,publicArticleAddress,knownArticleLeads,retrieveKnownArticles,ARTICLE_LIMITS,type ArticlePorts} from '../../src/lib/tg/article-retrieval';
import {completeAuditEvidence,type TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {briefWritingEvidence} from '../../src/lib/tg/source-based-writer';
import {independentGroup} from '../../src/lib/tg/sources';
import {sourceReviewContract} from '../../src/lib/tg/selection-review';
import type {TgResearch,TgSource} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/evidence-continuity-ilva-20261109.json',import.meta.url),'utf8')) as {research:TgResearch;current:TgAuditEvidence['data'][number];at:string};
const url='https://www.today.it/economia/known-article.html',source:TgSource={id:'http-test-source',url,publisher:'Today',independentGroup:'citynews.it',publishedAt:'2026-11-09T08:00:00Z',title:'Proposed mechanism remains pending',evidence:'Actual RSS confirms a pending proposal; the details are not in the excerpt.'};
const body='The proposal concerns production inputs rather than a direct consumer price ceiling. Any expected benefit remains conditional on adoption, and its costs and beneficiaries must retain their scope.';
function html(u=url){return `<html><head><link rel="canonical" href="${u}"><script type="application/ld+json">{"@type":"NewsArticle","headline":"A proposed measure","datePublished":"2026-11-09T08:00:00Z","author":{"name":"Reporter"},"publisher":{"name":"Publisher"}}</script></head><body><article><h1>A proposed measure</h1><a href="/related"><p>${'Unrelated linked card. '.repeat(12)}</p></a><p>${body}</p><p>Documented proposed start date and attribution are retained here without a statement of approval.</p><aside><p>${'Navigation only. '.repeat(20)}</p></aside></article></body></html>`;}
function research(sources=[source]):TgResearch{return {...structuredClone(f.research),stories:[{...structuredClone(f.research.stories[0]),sourceIds:sources.map(s=>s.id),facts:sources.map(s=>({text:s.evidence,sourceIds:[s.id]}))}],sources,dossier:[]};}
const response=(url:string,status=200,location?:string)=>({status,location,contentType:'text/html',encoding:'identity',body:Buffer.from(status===200?html(url):'')});
function ports(open:ArticlePorts['open']=async u=>response(u.href)):ArticlePorts{return{resolve:async()=>[{address:'93.184.216.34',family:4}],open};}

test('public IP filter rejects internal, mapped, link-local, transition and reserved destinations',()=>{
 for(const ip of ['0.0.0.0','10.0.0.1','127.1.2.3','100.64.0.1','169.254.169.254','172.31.1.2','192.168.1.1','192.0.0.1','192.88.99.1','198.18.0.1','198.51.100.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','2001:0db8::1','2001::1','2001:0000:1234::1','2001:10::1','2002:7f00:1::','2002:0000::1','3fff::1'])assert.equal(publicArticleAddress(ip),false,ip);
 for(const ip of ['1.1.1.1','8.8.8.8','2001:4860:4860::8888','2606:4700:4700::1111'])assert.equal(publicArticleAddress(ip),true,ip);
});
test('known URLs retain order and at most two publisher families without certifying independence',()=>{
 const s=[source,{...source,id:'copy',url:'https://www.today.it/another',independentGroup:'different-declared-group'},{...source,id:'ansa',url:'https://www.ansa.it/news'},{...source,id:'third',url:'https://www.repubblica.it/news'}];assert.deepEqual(knownArticleLeads(s).map(s=>s.id),[source.id,'ansa']);assert.equal(knownArticleLeads([{...source,url:'http://www.today.it/x'},{...source,url:'https://127.0.0.1/x'},{...source,url:'https://user:password@www.today.it/x'}]).length,0);
});
test('HTML5 extraction preserves exact source locations and dates while excluding linked cards and navigation',()=>{
 const raw=html(),r=extractKnownArticle(raw,url);assert.equal(r.passages.length,2);assert.equal(r.publishedAt,source.publishedAt);assert.equal(r.author,'Reporter');assert.ok(r.passages[0].text.includes('production inputs'));for(const p of r.passages)assert.ok(raw.slice(p.startOffset,p.endOffset).startsWith('<p>'));assert.ok(!JSON.stringify(r.passages).includes('Navigation'));assert.ok(!JSON.stringify(r.passages).includes('Unrelated'));
});
test('unrelated canonicals, protected content, missing body and oversized HTML remain unavailable',()=>{
 assert.throws(()=>extractKnownArticle(html('https://www.today.it/different-event'),url),/canonical/);assert.throws(()=>extractKnownArticle(html().replace('"@type":"NewsArticle"','"@type":"NewsArticle","isAccessibleForFree":false'),url),/protected/);assert.throws(()=>extractKnownArticle(`<link rel="canonical" href="${url}"><h1>Only a title</h1>`,url),/body/);assert.throws(()=>extractKnownArticle('x'.repeat(ARTICLE_LIMITS.bytes+1),url),/byte limit/);
});
test('DNS is checked before HTTP and public address is pinned; unsafe redirect receives no second request',async()=>{
 let calls=0;const r=research(),p=ports(async(_u,a)=>{calls++;assert.equal(a.address,'93.184.216.34');return response(url,302,'https://127.0.0.1/private');});
 const bad=await retrieveKnownArticles(r,new AbortController().signal,{...p,resolve:async()=>[{address:'127.0.0.1',family:4}]});assert.equal(calls,0);assert.equal(bad.dossier.length,0);assert.match(bad.attempts[0].error!,/Unsafe DNS/);
 const redirect=await retrieveKnownArticles(r,new AbortController().signal,p);assert.equal(calls,1);assert.equal(redirect.dossier.length,0);assert.match(redirect.attempts[0].error!,/Unsafe redirect/);
});
test('each allowed redirect gets a new DNS check, bounded; mixed public/private DNS is rejected',async()=>{
 let queries=0,calls=0;const p=ports(async()=>{calls++;return response(url,302,'https://www.ansa.it/next');});const out=await retrieveKnownArticles(research(),new AbortController().signal,{...p,resolve:async()=>{queries++;return[{address:'93.184.216.34',family:4}];}});assert.equal(calls,3);assert.equal(queries,3);assert.match(out.attempts[0].error!,/Redirect limit/);
 const mixed=await retrieveKnownArticles(research(),new AbortController().signal,{...p,resolve:async()=>[{address:'1.1.1.1',family:4},{address:'10.1.1.1',family:4}]});assert.equal(calls,3);assert.match(mixed.attempts[0].error!,/DNS/);
});
test('ordinary page failures produce diagnostics and leave the original research intact for existing LLM lookup',async()=>{
 const r=research(),before=JSON.stringify(r),out=await retrieveKnownArticles(r,new AbortController().signal,ports(async()=>response(url,403)));assert.deepEqual(out.dossier,[]);assert.match(out.attempts[0].error!,/403/);assert.equal(JSON.stringify(r),before);
 const oversized=await retrieveKnownArticles(r,new AbortController().signal,ports(async()=>({...response(url),body:Buffer.alloc(ARTICLE_LIMITS.bytes+1)})));assert.equal(oversized.dossier.length,0);assert.match(oversized.attempts[0].error!,/byte limit/);
});
test('global fetch bound cannot restart after a later story, and cancellation is never swallowed as a page failure',async()=>{
 const r=research();r.stories=Array.from({length:25},(_,i)=>({...r.stories[0],id:'story-'+i}));let calls=0;const out=await retrieveKnownArticles(r,new AbortController().signal,ports(async u=>{calls++;return response(u.href);}));assert.equal(calls,ARTICLE_LIMITS.total);assert.equal(out.attempts.length,ARTICLE_LIMITS.total);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>retrieveKnownArticles(research(),controller.signal,ports()),/abort/iu);
});
function parallelFixture(domains:string[]){
 const sources=domains.map((domain,i)=>({...source,id:'src-'+i,url:'https://'+domain+'/item-'+i,independentGroup:'declared-'+i}));
 const r=research(sources);
 r.stories=sources.map((s,i)=>({...r.stories[0],id:'item-'+i,sourceIds:[s.id],facts:[{text:s.evidence,sourceIds:[s.id]}]}));
 return r;
}
test('concurrent retrieval caps four publisher families, preserves order through failures, and binds the writer to every paragraph',async()=>{
 const r=parallelFixture(['www.ansa.it','ansa.it','www.rainews.it','www.agi.it','it.euronews.com','www.today.it']);
 const active=new Set<string>(),opened:string[]=[];
 let peak=0,overlap=false;
 const out=await retrieveKnownArticles(r,AbortSignal.timeout(5000),ports(async u=>{
  const group=independentGroup(u.href);
  if(active.has(group))overlap=true;
  active.add(group);opened.push(u.href);peak=Math.max(peak,active.size);
  await new Promise(resolve=>setTimeout(resolve,u.pathname==='/item-0'?35:2));
  active.delete(group);
  return response(u.href,u.pathname==='/item-3'?403:200);
 }),{prioritizeFacts:true,concurrent:true});
 assert.equal(peak,4);assert.equal(overlap,false);assert.equal(opened.length,6);
 assert.deepEqual(opened.slice(0,4),[0,2,3,4].map(i=>r.sources[i].url));
 assert.deepEqual(out.attempts.map(a=>a.url),r.sources.map(s=>s.url));
 assert.match(out.attempts[3].error!,/403/u);
 const ids=[0,1,2,4,5].map(i=>'src-'+i);
 assert.deepEqual(out.artifacts.map(a=>a.document.sourceId),ids);
 assert.deepEqual(out.dossier.map(d=>d.acquisition?.sourceId),ids);
 r.dossier=out.dossier;
 const initial=JSON.stringify(r),full=writingEvidence(r),compact=briefWritingEvidence(r);
 assert.equal(JSON.stringify(r),initial);
 assert.deepEqual(compact.sources,full.sources);assert.deepEqual(compact.stories,full.stories);
 assert.ok(JSON.stringify(compact).length<JSON.stringify(full).length);
 assert.equal(compact.retrievedContext?.length,ids.length);
 for(const [i,item] of compact.retrievedContext!.entries()){
  const doc=out.artifacts[i].document;
  assert.ok('passages' in item);
  assert.deepEqual(item.passages,doc.passages.map(p=>p.text));
  assert.equal(item.receiptId,doc.id);assert.equal(item.storyId,out.dossier[i].storyId);
  assert.equal(item.sourceId,ids[i]);assert.equal(item.retrievedAt,doc.acquiredAt);
  assert.equal(item.publishedAt,doc.publishedAt);assert.equal(item.author,doc.author);
  assert.equal(item.headline,doc.headline);assert.equal(item.omittedParagraphs,doc.omittedParagraphs);
 }
});
test('redirects to active publishers cannot overlap or deadlock, including redirects in both directions',async()=>{
 const r=parallelFixture(['www.ansa.it','www.rainews.it']);
 let count=0,overlap=false;
 const active=new Set<string>();
 const result=await retrieveKnownArticles(r,AbortSignal.timeout(5000),ports(async u=>{
  const group=independentGroup(u.href);
  if(active.has(group))overlap=true;
  active.add(group);count++;
  await new Promise(resolve=>setTimeout(resolve,u.pathname==='/item-1'?12:2));
  active.delete(group);
  if(u.pathname==='/item-0')return response(u.href,302,'https://www.rainews.it/to-a');
  if(u.pathname==='/item-1')return response(u.href,302,'https://www.ansa.it/to-b');
  return response(r.sources[u.pathname==='/to-a'?0:1].url);
 }),{concurrent:true});
 assert.equal(count,4);assert.equal(overlap,false);
 assert.deepEqual(result.attempts.map(a=>a.requests),[2,2]);
 assert.deepEqual(result.artifacts.map(a=>a.document.sourceId),['src-0','src-1']);
 r.dossier=result.dossier;
 // Preserve distinct redirect URLs and the full record on unfamiliar shapes.
 const original=writingEvidence(r).retrievedContext!;
 const inRequestOrder=r.dossier.map(d=>original.find(ctx=>ctx.storyId===d.storyId));
 assert.deepEqual(briefWritingEvidence(r).retrievedContext,inRequestOrder);
});
test('queued pages never open after cancellation and still obey the global 16-page cap',async()=>{
 const r=parallelFixture(Array(19).fill('www.ansa.it'));
 const ctrl=new AbortController();let calls=0;
 await assert.rejects(retrieveKnownArticles(r,ctrl.signal,ports(async u=>{
  calls++;ctrl.abort();return response(u.href);
 }),{concurrent:true}),/abort/iu);
 assert.equal(calls,1);
 const out=await retrieveKnownArticles(r,AbortSignal.timeout(5000),ports(),{concurrent:true});
 assert.equal(out.attempts.length,16);
 assert.deepEqual(out.attempts.map(a=>a.url),r.sources.slice(0,16).map(s=>s.url));
});
test('compact writer keeps unfamiliar or nonmatching evidence in full without regenerating it',async()=>{
 const r=research();
 r.dossier=(await retrieveKnownArticles(r,AbortSignal.timeout(5000),ports())).dossier;
 r.dossier[0].sources[0].evidence='An extra statement that must not be silently dropped.';
 assert.deepEqual(briefWritingEvidence(r),writingEvidence(r));
 assert.match(JSON.stringify(briefWritingEvidence(r)),/An extra statement/u);
});
test('HTTP provenance reaches writer and A as dated context, without inventing a fresh check, receipt, origin or source timestamp',async()=>{
 const r=research(),out=await retrieveKnownArticles(r,new AbortController().signal,ports()),doc=out.dossier[0];assert.ok(doc.acquisition);assert.equal(doc.retrieval,undefined);assert.equal(doc.sources[0].publishedAt,source.publishedAt);r.dossier=[doc];const snapshot=JSON.stringify(doc);
 const current={...structuredClone(f.current),storyId:r.stories[0].id,retrievedAt:new Date().toISOString()},live:TgAuditEvidence={data:[current],sources:current.sources,webByStory:{[current.storyId]:[]},verification:{version:1,checkedAt:current.retrievedAt,researchSha256:'unchanged',scriptSha256:'unchanged'}};
 const joined=completeAuditEvidence(r,live,new Date());assert.equal(joined.data[0].retrievedAt,current.retrievedAt);assert.equal(joined.verification!.checkedAt,current.retrievedAt);assert.equal(joined.data[0].retrieval,undefined);assert.ok(joined.sources.some(s=>s.url===url));assert.ok(!joined.webByStory[current.storyId].includes(url));assert.ok(String(joined.data[0].brief).includes('datedAcquiredArticles'));assert.ok(writingEvidence(r).retrievedContext!.some(c=>'receiptId'in c&&c.receiptId===doc.acquisition!.id));assert.equal(JSON.stringify(doc),snapshot);
 const altered=structuredClone(r);altered.dossier![0].brief='Changed without provenance update';assert.equal(completeAuditEvidence(altered,live,new Date()).sources.some(s=>s.url===url),false);
});

test('the source editor can quote exact acquired paragraphs outside the short source excerpt',async()=>{
 const publishedAt=new Date(Date.now()-60_000).toISOString();
 const first={...source,publishedAt},second={...first,id:'ansa',url:'https://www.ansa.it/news',publisher:'ANSA',independentGroup:'ansa',evidence:'Il sisma ha avuto una profondità di 31 chilometri secondo la prima stima.'};
 const r=research([first,second]),storyId=r.stories[0].id;
 const quote='Il terremoto è stato registrato a 18 chilometri di profondità.';
 const captured=await retrieveKnownArticles(r,AbortSignal.timeout(5000),ports(async u=>{
  const res=response(u.href);
  const text=res.body.toString().replace(source.publishedAt,publishedAt);
  return {...res,body:Buffer.from(u.href===first.url?text.replace(body,`${body.repeat(9)} ${quote}`):text)};
 }));
 r.dossier=captured.dossier;
 const doc=r.dossier.find(item=>item.sources[0].url===first.url)!;
 assert.ok(typeof doc.brief==='string'&&doc.brief.includes(quote));
 assert.ok(!doc.sources[0].evidence?.includes(quote));
 const now=new Date(),current={...structuredClone(f.current),storyId,retrievedAt:now.toISOString(),sources:[]};
 const live:TgAuditEvidence={data:[current],sources:[],webByStory:{[storyId]:[]}};
 const contract=sourceReviewContract(r,live,now,{conflicts:true});
 assert.match(String(contract.material.candidates[0].evidence[0].brief),/datedAcquiredArticles/u);
 const ref=(url:string)=>Number(Object.entries(contract.material.references).find(([,source])=>source.url===url)![0]);
 const accounts=[{ref:ref(first.url),quote},{ref:ref(second.url),quote:'profondità di 31 chilometri'}];
 const wire={checks:{[storyId]:{decision:'admit',scope:'major-world',reason:'La stima esatta della profondità resta discordante.',evidenceRefs:accounts.map(a=>a.ref),evidenceConflicts:[{fact:'Profondità del sisma',accounts,resolution:'unresolved',preferredRefs:[],reason:'Le due fonti riportano profondità diverse per lo stesso evento.'}]}}};
 const accepted=contract.validate(wire).checks[storyId];
 assert.equal(accepted.coreSupported,true,accepted.reason);
 assert.equal(accepted.evidenceAssessment?.conflicts[0].resolution,'unresolved');
 const tampered=structuredClone(r);
 tampered.dossier!.find(item=>item.acquisition?.id===doc.acquisition?.id)!.brief=String(doc.brief).replace('18 chilometri','15 chilometri');
 accounts[0].quote=quote.replace('18 chilometri','15 chilometri');
 assert.match(sourceReviewContract(tampered,live,now,{conflicts:true}).validate(wire).checks[storyId].reason,/Citazione del conflitto assente/u);
});
