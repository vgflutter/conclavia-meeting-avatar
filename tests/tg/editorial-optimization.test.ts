import assert from 'node:assert/strict';
import {test} from 'node:test';
import {performance} from 'node:perf_hooks';
import {editorialFixture} from './editorial-fixture';
import {scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import {applyEditorialPatch,canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {verifyEditorialPair} from '../../src/lib/tg/verification-pair';
import {mapLimited} from '../../src/lib/tg/parallel';
import {applySourceEditorReview,type SourceEditorCheck} from '../../src/lib/tg/selection-review';
import {sourceEvidenceStatus} from '../../src/lib/tg/selection-report';
import {editionTextFiles} from '../../src/lib/tg/edition-text-files';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import type {TgJob,TgScript,TgAudit,TgScriptReview} from '../../src/lib/tg/types';
const now=new Date('2026-10-27T06:40:00Z');
function verdicts(job:TgJob,s:TgScript):{audit:TgAudit;scriptReview:TgScriptReview}{return {audit:{...job.audit!,passed:true,issues:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),freshness:freshnessFixture(job.research!,s,now)},scriptReview:scriptReviewFixture(job.product,job.date,job.research!,s,now)};}
function base(){const j=editorialFixture(now);j.assets=[];j.state='blocked';j.product.textReviewMode='manual';j.product.productionMode='full';return j;}
function forbidden():never{throw new Error('Media, research and full rewriting are forbidden in this fixture');}
function ports(job:TgJob):TgProductionPorts{return {editorialOnly:true,maximumEditorialRepairs:3,now:()=>now,research:async()=>forbidden(),write:async()=>forbidden(),audit:async()=>forbidden(),reviewScript:async()=>forbidden(),voice:async()=>forbidden(),render:async()=>forbidden(),checkpoint:async(state,data)=>{Object.assign(job,data,{state});},editorialReady:async()=>{}};}
test('local patch preserves every unaffected clause, score, sources and registered bookends',()=>{
 const j=base(),original=structuredClone(j.script!);const p={baseSha256:scriptDigest(original),changes:[{target:'title',before:original.title,after:'Titolo corretto della prova tecnica'}]};
 const s=applyEditorialPatch(original,p,j.product,j.research!);
 assert.equal(s.title,p.changes[0].after);assert.deepEqual(s.sentences,original.sentences);assert.deepEqual(j.script,original);
 assert.throws(()=>applyEditorialPatch(original,{...p,baseSha256:'old'},j.product,j.research!),/versione/);
 assert.throws(()=>applyEditorialPatch(original,{...p,changes:[{target:'sentence_0',before:original.sentences[0].text,after:'Altra apertura.'}]},j.product,j.research!),/registrate/);
 assert.throws(()=>applyEditorialPatch(original,{...p,changes:[...p.changes,...p.changes]},j.product,j.research!),/applicabile/);
});
test('standard pipeline resumes an existing blocked copy, collects A/B findings and repairs once without complete regeneration',async()=>{
 const job=base();job.audit!.passed=false;job.scriptReview!.passed=false;let rounds=0,patches=0;const hashes:string[]=[];
 await produceTg(job,'',{...ports(job),verifyPair:async(_r,s)=>{
  hashes.push(scriptDigest(s));const v=verdicts(job,s);if(rounds++===0){v.audit.passed=false;v.audit.issues=['A: correggere il titolo'];v.scriptReview.passed=false;v.scriptReview.issues=['B: attribuzione da preservare'];}return v;
 },patch:async(r,s,issues)=>{patches++;assert.deepEqual(issues,['A: correggere il titolo','B: attribuzione da preservare']);return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'title',before:s.title,after:'Titolo verificato della fixture'}]},job.product,r);}});
 assert.equal(job.state,'editorial_ready');assert.equal(patches,1);assert.equal(rounds,2);assert.notEqual(hashes[0],hashes[1]);assert.equal(job.audit!.scriptSha256,job.scriptReview!.scriptSha256);assert.equal(job.textApproval,undefined);assert.equal(job.attempts,1);assert.equal(job.editorialRepairs,1);
});
for(const failed of ['A','B'])test(`bounded failure of ${failed} blocks media and cannot export an approved edition`,async()=>{
 const job=base();job.audit!.passed=false;job.editorialRepairs=3;
 await produceTg(job,'',{...ports(job),editorialReady:async()=>forbidden(),verifyPair:async(_r,s)=>{const v=verdicts(job,s);if(failed==='A'){v.audit.passed=false;v.audit.issues=['Fatto non supportato'];}else{v.scriptReview.passed=false;v.scriptReview.issues=['Contesto mancante'];}return v;}});
 assert.equal(job.state,'blocked');assert.equal(job.approvedAt,undefined);assert.equal(job.assets.length,0);
});
test('resume policy preserves exhausted counters and refuses media/approved jobs',()=>{
 const job=base();assert.equal(canResumeEditorial(job),true);
 assert.equal(canResumeEditorial({...job,editorialRepairs:30}),true);
 for(const change of [{attempts:3},{state:'ready'},{approvedAt:'now'},{assets:[{name:'portrait.mp4'}]},{textApproval:{}}])assert.equal(canResumeEditorial({...job,...change} as TgJob),false);
});
test('independent reviewers share exactly one frozen evidence snapshot and reject a different hash',async()=>{
 const job=base();let retrievals=0;const seen:unknown[]=[];
 const p={evidence:async()=>{retrievals++;return {proof:['retrieved']};},audit:async(_r:unknown,s:TgScript,e:unknown)=>{seen.push(e);assert.equal(Object.isFrozen(s.sentences[0]),true);return verdicts(job,s).audit;},review:async(_r:unknown,s:TgScript,e:unknown)=>{seen.push(e);return verdicts(job,s).scriptReview;}};
 await verifyEditorialPair(job.research!,job.script!,p);assert.equal(retrievals,1);assert.equal(seen[0],seen[1]);
 await assert.rejects(verifyEditorialPair(job.research!,job.script!,{...p,review:async()=>({...job.scriptReview!,scriptSha256:'wrong'})}),/mismatch/);
});
test('selection report distinguishes preference, composition reserve, evidence and time failures without pretending to cluster unassessed articles',()=>{
 const job=base();job.product.editorialProfile='italia-morning-v2';const r=job.research!;
 r.stories=Array.from({length:11},(_,i)=>({...r.stories[0],id:`s${i}`,importance:100-i,headline:`Candidate ${i}`}));
 const good:SourceEditorCheck={coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',reason:'Candidata italiana con sviluppo fresco e due origini effettivamente corroborate.',sourceUrls:['https://www.ansa.it/a','https://www.rainews.it/b']};
 const checks=Object.fromEntries(r.stories.map(s=>[s.id,{...good}]));
 checks.s0={...good,scope:'exclude',decisionReason:'relevance',reason:'Allarme di settore corroborato, ma preferenza del revisore per altre notizie.'};checks.s9={...good,coreSupported:false};checks.s10={...good,fresh:false};
 const out=applySourceEditorReview(r,checks,job.product),report=out.selectionReport!;
 assert.equal(out.stories.length,8);assert.equal(out.stories[0].id,'s0');assert.equal(report.candidates.find(c=>c.id==='s8')!.decision,'reserve');assert.equal(report.candidates.find(c=>c.id==='s9')!.kind,'factual');assert.equal(report.candidates.find(c=>c.id==='s10')!.kind,'temporal');assert.equal(report.availableEventGroups,null);
 const exported=base();exported.research!.selectionReport=report;assert.ok(editionTextFiles(exported)['selection-report.json']);
 const primary=[{...r.sources[0],url:'https://www.istat.it/prova',independentGroup:'istat'}];
 assert.equal(sourceEvidenceStatus(primary,now),'primary-awaiting-corroboration');
 assert.equal(sourceEvidenceStatus([{...primary[0],publishedAt:'2026-10-01T00:00:00Z'}],now),'insufficient-corroboration');
 assert.equal(applySourceEditorReview({...r,stories:[r.stories[0]],sources:primary},{s0:{...good,coreSupported:false,sourceUrls:[primary[0].url]}},job.product).stories.length,0);
});
test('synthetic latency benchmark: bounded parallel batches and concurrent A/B preserve all results',async t=>{
 const delay=(n:number)=>new Promise<void>(resolve=>setTimeout(resolve,n));let running=0,max=0;
 const work=async(n:number)=>{running++;max=Math.max(max,running);await delay(30);running--;return n;};
 let at=performance.now();const serial=await mapLimited([1,2,3,4,5,6,7,8,9],1,work);const serialMs=performance.now()-at;
 at=performance.now();const parallel=await mapLimited(serial,3,work);const parallelMs=performance.now()-at;
 assert.deepEqual(parallel,serial);assert.equal(max,3);
 const j=base();at=performance.now();await delay(60);await delay(45);const abSerialMs=performance.now()-at;
 at=performance.now();await verifyEditorialPair(j.research!,j.script!,{evidence:async()=>({}),audit:async()=>{await delay(60);return j.audit!;},review:async()=>{await delay(45);return j.scriptReview!;}});const abConcurrentMs=performance.now()-at;
 t.diagnostic(JSON.stringify({synthetic:true,serialMs,parallelMs,abSerialMs,abConcurrentMs}));
});
test('provider telemetry records resolved model, effort, usage and failure without copy or secrets',async t=>{
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL'] as const,old=keys.map(k=>process.env[k]);Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-secret',PODCAST_OPENAI_MODEL:'fixture-resolved-model'});
 const events:ProviderObservation[]=[];let fail=false;
 t.mock.method(globalThis,'fetch',async()=>fail?Response.json({error:{message:'private error'}},{status:429}):Response.json({status:'completed',model:'fixture-provider-snapshot',usage:{input_tokens:120,output_tokens:30,input_tokens_details:{cached_tokens:80},output_tokens_details:{reasoning_tokens:10}},output:[{content:[{type:'output_text',text:'{"ok":true}'}]}]}));
 const run=()=>generateLlmJson({model:'openai-default',instructions:'private copy',input:'private copy',schemaName:'fixture',schema:{},openai:{reasoningEffort:'medium'}});
 try{await withProviderTelemetry(async e=>{events.push(e);},run);fail=true;await assert.rejects(withProviderTelemetry(async e=>{events.push(e);},run));assert.equal(events[0].model,'fixture-resolved-model');assert.equal(events[0].effort,'medium');assert.equal(events[0].responseModel,'fixture-provider-snapshot');assert.equal(events[0].inputTokens,120);assert.equal(events[0].cachedInputTokens,80);assert.equal(events[0].reasoningTokens,10);assert.equal(events[1].ok,false);assert.equal(events[1].statusCode,429);assert.equal(events[1].attempt,1);assert.ok(!JSON.stringify(events).includes('private'));assert.ok(!JSON.stringify(events).includes('synthetic-secret'));}finally{keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);}
});

test('deterministic summary failure is patched before either expensive reviewer runs',async()=>{
 const job=base();job.script!.description='';job.audit=undefined;job.scriptReview=undefined;let patched=false,reviews=0;
 await produceTg(job,'',{...ports(job),patch:async(r,s)=>{assert.equal(reviews,0);patched=true;return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'description',before:'',after:'Sintesi completa della prova tecnica verificabile.'}]},job.product,r);},verifyPair:async(_r,s)=>{assert.equal(patched,true);reviews++;return verdicts(job,s);}});
 assert.equal(job.state,'editorial_ready');assert.equal(reviews,1);
});

test('RSS counts raw, parser exclusions and URL duplicates after evaluating the whole bounded feed without claiming event deduplication',async()=>{
 const {collectFeeds,TG_FEEDS}=await import('../../src/lib/tg/sources');
 const item=`<item><title>Fixture non reale</title><link>https://www.ansa.it/fixture-count</link><description>Riscontro sintetico sufficientemente lungo per il parser.</description><pubDate>${now.toUTCString()}</pubDate></item>`;
 const xml=`<rss><channel>${item.repeat(101)}<item><title>Invalid</title></item></channel></rss>`;
 const feeds=TG_FEEDS.filter(f=>f.edition==='it').length;
 const result=await collectFeeds('it',now,new AbortController().signal,7,async()=>new Response(xml));
 assert.equal(result.sources.length,1);assert.equal(result.diagnostics.rawItems,102*feeds);assert.equal(result.diagnostics.limitDropped,0);assert.equal(result.diagnostics.filteredItems,feeds);assert.equal(result.diagnostics.urlDuplicates,101*feeds-1);
 const invalid=await collectFeeds('it',now,new AbortController().signal,7,async()=>new Response('<rss><channel><item><title>Invalid</title></item></channel></rss>'));
 assert.equal(invalid.diagnostics.filteredItems,feeds);assert.equal(invalid.sources.length,0);
});

test('unregistered source binding fails deterministic validation before retrieval or reviewers',async()=>{
 const job=base();job.script!.sentences[1].sourceIds=['unregistered'];job.audit=undefined;job.scriptReview=undefined;
 await assert.rejects(produceTg(job,'',{...ports(job),verifyPair:async()=>forbidden()}),/attribuita/);
 assert.equal(job.approvedAt,undefined);assert.deepEqual(job.assets,[]);
});
