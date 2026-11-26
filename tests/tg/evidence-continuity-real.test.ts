import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {completeAuditEvidence,evidenceContentDigest,verificationEvidenceIsCurrent,type TgAuditEvidence,type TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import {researchDigest} from '../../src/lib/tg/freshness';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {sourceReviewContract} from '../../src/lib/tg/selection-review';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {reviewEditionScript} from '../../src/lib/tg/agents';
import type {TgResearch,TgScript,TgProduct} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/evidence-continuity-ilva-20261109.json',import.meta.url),'utf8')) as {at:string;earlier:TgEvidenceStory;current:TgEvidenceStory;research:TgResearch;script:TgScript;originalCorroboration:{checks:Record<string,{decision:string;scope:string;reason:string;evidenceRefs:number[]}>};originalA:{check:{status:string};references:Record<string,{url:string}>}};
const at=new Date(f.at),id=f.earlier.storyId,url=f.earlier.sources.find(s=>s.url.includes('f3c12b17'))!.url,immutable=JSON.stringify(f);
function evidence(current=f.current,research=f.research):TgAuditEvidence{return {data:[structuredClone(current)],sources:current.sources,webByStory:{[id]:current.latestSourceUrls??current.sources.map(s=>s.url)},verification:{version:1,checkedAt:current.retrievedAt!,researchSha256:researchDigest(research),scriptSha256:scriptDigest(f.script)}};}
function signed(d:TgEvidenceStory){d.retrieval!.contentSha256=evidenceContentDigest(d,d.retrieval!.rawOutput);return d;}

test('actual 006 survives inconclusive 013 as a citable passage for 014/015/016, with original clocks and no new receipt',()=>{
 const r=structuredClone(f.research),e=evidence(),joined=completeAuditEvidence(r,e,at),item=joined.data[0];
 assert.equal(e.data.length,1);assert.equal(joined.data.length,1);assert.ok(verificationEvidenceIsCurrent(joined,r,f.script,at));
 assert.ok(item.sources.some(s=>s.url===url));assert.ok(joined.webByStory[id].includes(url));assert.equal(item.retrievedAt,f.earlier.retrievedAt);assert.equal(joined.verification!.checkedAt,f.earlier.retrievedAt);assert.equal(item.retrieval,undefined,'A derived view must not impersonate a provider receipt');
 const combined=JSON.parse(String(item.brief)) as {currentCheck:{brief:unknown};earlierEvidence:{brief:unknown}[]};assert.equal(combined.currentCheck.brief,f.current.brief);assert.ok(combined.earlierEvidence.some(d=>d.brief===f.earlier.brief));
 const contract=sourceReviewContract(r,e,at);assert.ok(Object.values(contract.material.references).some(v=>v.url===url));
 const wire=writingEvidence(r);assert.equal(wire.retrievedContext!.length,2);assert.ok(wire.retrievedContext!.some(v=>'receiptId' in v&&v.receiptId===f.earlier.retrieval!.id&&v.retrievedAt===f.earlier.retrievedAt));
 const refs=auditReferenceContract(r,f.script,joined);assert.ok(Object.values(refs.references).some(v=>v.url===url));
 assert.equal(Object.values(f.originalA.references).some(v=>v.url===url),false);assert.equal(f.originalA.check.status,'unverifiable');assert.equal(JSON.stringify(f),immutable);
});

test('preserving ANSA does not manufacture a second dated independent origin for the new offers',()=>{
 const c=sourceReviewContract(f.research,evidence(),at),entries=Object.entries(c.material.references),newRef=Number(entries.find(([,v])=>v.url===url)![0]),ansa=Number(entries.find(([,v])=>v.url.includes('d6889385'))![0]);
 const checked=c.validate({checks:{[id]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:[newRef,ansa]}}}).checks[id];
 assert.equal(checked.coherentSources,false);assert.match(checked.reason,/origini/);assert.equal(f.earlier.sources.find(v=>v.url===url)!.publishedAt,undefined,'Retrieval time never supplies missing publication metadata');
});

test('contradictory snapshots remain separate dated evidence; the application does not pick an asserted count',()=>{
 const r=structuredClone(f.research),later=signed({...structuredClone(f.current),brief:'Synthetic contrary account: three offers, not two.'});
 const joined=completeAuditEvidence(r,evidence(later,r),at),brief=JSON.parse(String(joined.data[0].brief)) as {currentCheck:{brief:string};earlierEvidence:{brief:string;retrievedAt:string}[]};
 assert.match(brief.currentCheck.brief,/three offers/);assert.ok(brief.earlierEvidence.some(v=>v.brief.includes('due offerte')&&v.retrievedAt===f.earlier.retrievedAt));assert.equal(joined.data[0].retrievedAt,f.earlier.retrievedAt);assert.equal(JSON.stringify(f),immutable);
});

test('expired retained evidence cannot be promoted to a current check or supply its citations',()=>{
 const r=structuredClone(f.research),old=signed({...structuredClone(f.earlier),retrievedAt:'2026-11-09T09:58:00.000Z'});r.dossier=[old,f.current];const e=evidence(f.current,r),joined=completeAuditEvidence(r,e,at);
 assert.deepEqual(joined.data,e.data);assert.equal(joined.webByStory[id].includes(url),false);assert.equal(old.retrievedAt,'2026-11-09T09:58:00.000Z');assert.ok(writingEvidence(r).retrievedContext!.some(v=>'retrievedAt' in v&&v.retrievedAt===old.retrievedAt),'Dated context remains inspectable, never a new live receipt');
});

test('an empty fresh lookup preserves the previous still-valid proof without asserting a positive verdict',()=>{
 const r=structuredClone(f.research),empty=signed({...structuredClone(f.current),brief:'Synthetic inconclusive search, no newer information established.',sources:[],latestSourceUrls:[]});
 const joined=completeAuditEvidence(r,evidence(empty,r),at);assert.ok(joined.data[0].sources.some(v=>v.url===url));assert.ok(JSON.stringify(joined.data[0].brief).includes('inconclusive'));assert.equal(joined.data[0].retrievedAt,f.earlier.retrievedAt);assert.ok(!('passed' in joined));
});

test('duplicate receipts and same-origin URLs do not become additional independent confirmations',()=>{
 const r=structuredClone(f.research);r.dossier=[f.earlier,structuredClone(f.earlier),f.current];const joined=completeAuditEvidence(r,evidence(f.current,r),at),brief=JSON.parse(String(joined.data[0].brief)) as {earlierEvidence:unknown[]};assert.equal(brief.earlierEvidence.length,1);assert.equal(joined.data[0].sources.filter(v=>v.url===url).length,1);assert.equal(writingEvidence(r).retrievedContext!.length,2);
});
for(const fault of ['wrong-story','corrupt-receipt','different-policy','future-receipt'] as const)test(`retained evidence with ${fault} cannot acquire the current proof's validity`,()=>{
 const r=structuredClone(f.research),d=structuredClone(f.earlier);r.dossier=[d,f.current];
 if(fault==='wrong-story')d.storyId='unrelated-event';if(fault==='corrupt-receipt')d.brief='Altered without a matching receipt';if(fault==='different-policy')d.retrieval!.policySha256='other-policy';if(fault==='future-receipt')d.retrievedAt='2026-11-09T10:10:00.000Z';
 const joined=completeAuditEvidence(r,evidence(f.current,r),at);assert.equal(joined.webByStory[id].includes(url),false);
});

test('an unobserved model-declared URL is not rescued by retention, even with claimed complete metadata',()=>{
 const r=structuredClone(f.research),fake='https://invented.example/offer',d=structuredClone(f.earlier);d.latestSourceUrls=[...(d.latestSourceUrls??[]),fake];d.sources.push({url:fake,title:'Unobserved assertion',publisher:'Invented',publishedAt:'2026-11-09T09:00:00Z',independentGroup:'https://invented.example',evidence:'Synthetic allegation that was never observed by the tool.'});signed(d);r.dossier=[d,f.current];const joined=completeAuditEvidence(r,evidence(f.current,r),at);assert.equal(joined.sources.some(v=>v.url===fake),false);assert.equal(joined.webByStory[id].includes(fake),false);
});

test('legacy envelopes without receipts keep the exact prior input semantics',()=>{
 const e=evidence({...f.current,retrieval:undefined});assert.deepEqual(completeAuditEvidence(f.research,e,at),e);
});

test('existing B receives the pertinent dated dossier in the same call, without factual verdicts or a new gate',async t=>{
 const product:TgProduct={edition:'it',language:'it',name:'Offline continuity regression',seconds:300,presenters:1,productionStandard:'cdaily-v1',editorialProfile:'italia-events-v3',publishTime:'08:15',timezone:'Europe/Rome',enabled:true,automatic:true,platforms:[]};
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only'},old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));for(const[k,v]of Object.entries(env))process.env[k]=v;t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 let calls=0;t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input);assert.equal(q.text.format.name,'tg_script_review_b');assert.equal(q.model,'gpt-6.1-sol');assert.equal(m.documentedContext.retrievedContext.length,2);assert.ok(JSON.stringify(m.documentedContext).includes(url));assert.equal('audit' in m,false);assert.equal('stories' in m.documentedContext,false);assert.equal('proposedFacts' in m.documentedContext,false);return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({reviewedSentenceCount:f.script.sentences.length,summary:'Synthetic narrative assessment only, never factual corroboration.',findings:[]})}]}]});});
 const b=await reviewEditionScript(product,'2026-11-09',f.research,f.script,evidence(),new AbortController().signal,at);assert.equal(b.passed,true);assert.equal(calls,1);
});

test('a repeated exact article keeps original publication/provenance when the later view omits its metadata',()=>{
 const r=structuredClone(f.research),d=structuredClone(f.earlier),source=d.sources.find(v=>v.url===url)!;
 Object.assign(source,{publishedAt:'2026-11-09T09:07:00Z',publisher:'ANSA',independentGroup:'https://www.ansa.it',evidence:'Synthetic explicit publication and byline excerpt for the same original article.'});signed(d);r.dossier=[d,f.current];
 const later=signed({...structuredClone(f.current),sources:[{url,title:source.title}],latestSourceUrls:[url]});
 const joined=completeAuditEvidence(r,evidence(later,r),at),kept=joined.data[0].sources.find(v=>v.url===url)!;
 assert.equal(kept.publishedAt,source.publishedAt);assert.equal(kept.evidence,source.evidence);assert.equal(kept.independentGroup,source.independentGroup);assert.equal(joined.data[0].sources.filter(v=>v.url===url).length,1);assert.equal(joined.data[0].retrievedAt,d.retrievedAt);
});
