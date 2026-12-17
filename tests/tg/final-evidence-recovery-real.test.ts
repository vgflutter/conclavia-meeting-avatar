import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {test,type TestContext} from 'node:test';
import {retrieveAuditEvidence,judgeEdition,reviewEditionScript} from '../../src/lib/tg/agents';
import {verificationEvidenceIsCurrent,dossierStory} from '../../src/lib/tg/evidence-cache';
import {requireFreshCandidates,verificationEvidenceMaxAge} from '../../src/lib/tg/freshness';
import {runProductionJob,recordProductionFailure} from '../../src/lib/tg/production-runner';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {targetStoryId} from '../../src/lib/tg/audit-context';
import {scriptDigest,requireDailyCoverage,TgEditorialError} from '../../src/lib/tg/editorial';
import {independentOrigins} from '../../src/lib/tg/sources';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
import {withProviderTelemetry} from '../../src/lib/podcast/provider-telemetry';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';

// Original paid text and source excerpts remain unchanged. Provider outputs
// below simulate the OBSERVED zero-citation defect, never real news approval.
const capture=JSON.parse(readFileSync(new URL('./fixtures/audit-budget-private-20261028.json',import.meta.url),'utf8')) as {job:TgJob};
const original=JSON.stringify(capture),now=new Date('2026-10-28T13:46:23.073Z');
function setup(t:TestContext){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',TG_RESEARCH_MODEL:'gpt-5.4-mini',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined,TG_ARTIFACT_DIR:undefined,TG_EDITORIAL_ADDITIONAL_USD_LIMIT:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;assert.equal(JSON.stringify(capture),original);});
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const j=structuredClone(capture.job);j.id='b'.repeat(24);j.state='verifying';j.attempts=1;j.editorialRepairs=0;j.durationRepairs=0;j.issues=[];j.assets=[];j.deliveries=[];
 // Exercise current policy on archived content; do not migrate the real job.
 j.product={...j.product,editorialProfile:'italia-events-v3',productionMode:'full',textReviewMode:'manual'};
 delete j.audit;delete j.scriptReview;delete j.editorialRecovery;delete j.technicalFailure;delete j.textApproval;delete j.manifest;delete j.review;delete j.approvedAt;
 return j;
}
function subset(j:TgJob,count:number){
 const r=j.research!,s=j.script!;r.stories=r.stories.slice(0,count);const kept=new Set(r.stories.map(v=>v.id));
 r.sources=r.sources.filter(v=>r.stories.some(story=>story.sourceIds.includes(v.id)));r.dossier=r.dossier?.filter(d=>kept.has(d.storyId));
 s.sentences=s.sentences.filter(v=>['intro','outro'].includes(v.storyId)||kept.has(v.storyId));s.headlines=s.headlines?.filter(v=>kept.has(v.storyId));s.cards=s.cards?.filter(v=>kept.has(v.storyId));s.description=s.headlines!.map(v=>v.title).join('. ');
}
function provider(t:TestContext,research:TgResearch,empty:Set<string>,adversarial=false,proofGap?:{storyId:string;permanent?:boolean},onWeb?:()=>void){
 const counts={web:0,A:0,B:0,byStory:{} as Record<string,number>,hashes:[] as string[]};
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No live RSS, provider, or other network access');const q=JSON.parse(String(init?.body));
  const response=(data:unknown)=>Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  if(q.tools){
   counts.web++;const id=q.input.match(/"storyId":"([^"]+)"/u)![1];counts.byStory[id]=(counts.byStory[id]??0)+1;
   onWeb?.();
   const sources=empty.has(id)?[]:research.sources.filter(s=>research.stories.find(v=>v.id===id)!.sourceIds.includes(s.id)).slice(0,2);
   return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{type:'search',sources:sources.map(({url,title})=>({url,title}))}},{type:'message',content:[{type:'output_text',text:sources.length?sources.map(v=>v.evidence+' '+v.url).join('\n'):'Completed lookup with no usable citation: observed failure shape, not a confirmation of any fact.'}]}]});
  }
  if(q.text.format.name==='tg_script_review_b'){
   counts.B++;const m=JSON.parse(q.input);return response({reviewedSentenceCount:m.script.sentences.length,summary:'Offline narration review for orchestration only; no factual approval inferred.',findings:[]});
  }
  assert.equal(q.text.format.name,'tg_freshness_audit','No writer, corroborator, patch, or new selection');counts.A++;
  const m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]),r=m.research as TgResearch,s=m.script as TgScript;
  counts.hashes.push(scriptDigest(s));
  const refs=m.evidenceReferences as Record<string,{url:string;webFor:string[]}>;
  const checks=Object.fromEntries(Object.keys(q.text.format.schema.properties.checks.properties).map(key=>{
   const id=targetStoryId(s,key),story=r.stories.find(v=>v.id===id),urls=r.sources.filter(v=>story?.sourceIds.includes(v.id)).map(v=>v.url);
   const relevant=Object.entries(refs).filter(([,v])=>!id||v.webFor.includes(id)||urls.includes(v.url)).sort((a,b)=>Number(b[1].webFor.includes(id??''))-Number(a[1].webFor.includes(id??'')));
   const negative=!!id&&empty.has(id)&&!adversarial&&!relevant.some(([,v])=>v.webFor.includes(id));
   return [key,{status:negative?'unverifiable':'supported',evidence:negative?'This exact story has no sufficient usable update evidence in this controlled replay.':'',evidenceIds:relevant.slice(0,2).map(([id])=>id)}];
  }));
  const freshness={checks:Object.fromEntries(r.stories.map(story=>{
   const sources=r.sources.filter(v=>story.sourceIds.includes(v.id)),a=sources[0],b=sources.find(v=>independentOrigins(a,v))!;assert.ok(b);
   const webUrls=Object.entries(refs).filter(([,v])=>v.webFor.includes(story.id)).slice(0,4).map(([id])=>id),negative=empty.has(story.id)&&!adversarial&&!webUrls.length;
   return [story.id,{status:negative?'unverifiable':'new',eventDate:now.toISOString().slice(0,10),development:story.changedSinceYesterday,evidence:'Simulated dated comparison of archived evidence; not real independent journalism.',sourcePair:{first:a.id,second:b.id},sourceIds:[a.id,b.id],webUrls,previousStoryKeys:[],latest:{status:negative?'unverifiable':'current',evidence:negative?'The completed lookup does not establish the current state of this story.':'The controlled dated evidence supports the current snapshot.',webUrls,supersededText:'',replacementText:''}}];
  }))};
  return response({checks,issues:[],freshness,researchRequired:proofGap&&r.stories.some(s=>s.id===proofGap.storyId)&&(counts.A===1||proofGap.permanent)?[proofGap.storyId]:[]});
 });return counts;
}

test('one/two real archived stories pass freshness, not a new quota; duplicates, stale sources and copied origins still fail',t=>{
 const j=setup(t);
 for(const count of [1,2]){
  const small=structuredClone(j);subset(small,count);assert.doesNotThrow(()=>requireFreshCandidates(small.research!,now,[]));
  const duplicate=structuredClone(small.research!);duplicate.stories.push(duplicate.stories[0]);assert.throws(()=>requireFreshCandidates(duplicate,now,[]),/ripetuti/u);
  const stale=structuredClone(small.research!);stale.sources.forEach(v=>v.publishedAt='2026-10-25T00:00:00Z');assert.throws(()=>requireFreshCandidates(stale,now,[]),/riscontri|nuova/u);
  const wire=structuredClone(small.research!);wire.sources.forEach(v=>v.independentGroup='ansa');assert.throws(()=>requireFreshCandidates(wire,now,[]),/indipendenti/u);
  assert.doesNotThrow(()=>requireDailyCoverage(j.product,small.research!,small.script!));
 }
 const legacy=structuredClone(j);subset(legacy,2);legacy.product.editorialProfile='italia-morning-v2';assert.throws(()=>requireDailyCoverage(legacy.product,legacy.research!),/da 3 a 9/u,'Archived product coverage remains distinct from freshness');
});

test('valid previous evidence keeps its original clock; a separate empty lookup cannot replace it or force rediscovery',async t=>{
 const j=setup(t),r=j.research!,s=j.script!,empty=new Set<string>(),p=provider(t,r,empty);
 const old=await retrieveAuditEvidence(r,s,new AbortController().signal,undefined,'verification');const before=p.web,dates=old.data.map(d=>d.retrievedAt);
 empty.add(r.stories[0].id);
 const negative=await retrieveAuditEvidence(r,s,new AbortController().signal,undefined,'verification',undefined,[r.stories[0].id]);assert.deepEqual(negative.data[0].sources,[]);
 r.dossier=[...old.data,...negative.data];
 const reused=await retrieveAuditEvidence(r,s,new AbortController().signal,undefined,'verification',old);
 assert.equal(p.web,before+r.stories.length,'Only the explicitly requested independent test lookup ran');assert.deepEqual(reused.data.map(d=>d.retrievedAt),dates);assert.ok(reused.data[0].sources.length);
 const receipt=old.data[0].retrieval!;assert.equal(dossierStory(r.dossier,r,r.stories[0].id,receipt.policySha256,receipt.model,now),old.data[0],'An empty outcome never invalidates an intact current positive receipt');
 const a=await judgeEdition(j.product,r,s,reused,new AbortController().signal,[],now);
 assert.equal(a.passed,true,a.issues.join('; '));assert.equal(p.web,before+r.stories.length,'A uses retained valid evidence without another search');
});

test('A renews a receipt that just expired during another story’s refresh before judging the edition',async t=>{
 const j=setup(t);subset(j,3);
 const r=j.research!,s=j.script!,signal=new AbortController().signal;
 delete r.dossier;
 let renewing=false;
 const p=provider(t,r,new Set<string>(),false,undefined,()=>{if(renewing)t.mock.timers.tick(1738);});
 const evidence=await retrieveAuditEvidence(r,s,signal,undefined,'verification');
 const [first,second,third]=evidence.data;
 first.retrievedAt=new Date(now.getTime()-300_001).toISOString();
 second.retrievedAt=new Date(now.getTime()-299_131).toISOString();
 evidence.verification!.checkedAt=first.retrievedAt;
 renewing=true;
 const a=await judgeEdition(j.product,r,s,evidence,signal,[],now);
 assert.equal(a.passed,true,a.issues.join('; '));
 assert.equal(p.A,1);
 assert.deepEqual(p.byStory,{[first.storyId]:2,[second.storyId]:2,[third.storyId]:1});
 assert.equal(a.freshness!.evidenceRetrievedAt![third.storyId],third.retrievedAt);
 assert.ok(Date.parse(a.freshness!.evidenceRetrievedAt![second.storyId])>now.getTime());
});

test('release A and the targeted lookup retry bound expired evidence but reject a mismatched snapshot',async t=>{
 const j=setup(t);subset(j,2);
 const r=j.research!,s=j.script!,signal=new AbortController().signal,p=provider(t,r,new Set());
 const evidence=await retrieveAuditEvidence(r,s,signal,undefined,'verification');
 const baseline=await judgeEdition(j.product,r,s,evidence,signal,[],now);
 const findings={...baseline,passed:false,issues:['Riscontro necessario'],researchRequired:[r.stories[1].id]};
 const earlier=evidence.data.map(item=>item.retrievedAt);
 t.mock.timers.tick(Math.max(...r.stories.map(story=>verificationEvidenceMaxAge(r,story.id)))+1);
 const expired=(error:unknown)=>{
  assert.deepEqual(classifyProviderFailure(error),{kind:'transient',retryable:true,code:'daily_verification_evidence_expired'});
  return true;
 };
 const mismatched={...evidence,verification:{...evidence.verification!,scriptSha256:'0'.repeat(64)}};
 await assert.rejects(judgeEdition(j.product,r,s,evidence,signal,[],new Date(),undefined,baseline),expired);
 await assert.rejects(judgeEdition(j.product,r,s,mismatched,signal,[],new Date(),undefined,baseline),TgEditorialError);
 await assert.rejects(retrieveAuditEvidence(r,s,signal,undefined,'verification',evidence,findings.researchRequired,r.dossier,{baseline,findings}),expired);
 await assert.rejects(retrieveAuditEvidence(r,s,signal,undefined,'verification',mismatched,findings.researchRequired,r.dossier,{baseline,findings}),TgEditorialError);
 assert.deepEqual(evidence.data.map(item=>item.retrievedAt),earlier);
 assert.equal(p.A,1,'None of the stale or mismatched evidence reaches the model A adapter');
});

test('completed empty update is judged once by A/B, reused as a negative receipt, and cannot pass even if A claims success',async t=>{
 const j=setup(t);subset(j,1);const r=j.research!,s=j.script!,id=r.stories[0].id,p=provider(t,r,new Set([id]),true);
 const e=await retrieveAuditEvidence(r,s,new AbortController().signal,undefined,'verification');assert.deepEqual(e.sources,[]);assert.equal(verificationEvidenceIsCurrent(e,r,s,now),true);
 const a=await judgeEdition(j.product,r,s,e,new AbortController().signal,[],now),b=await reviewEditionScript(j.product,j.date,r,s,e,new AbortController().signal,now);
 assert.equal(p.web,1,'No second identical lookup caused by the A envelope gate');assert.equal(p.A,1);assert.equal(p.B,1);assert.ok(b.passed);assert.equal(a.passed,false);assert.equal(a.freshness!.passed,false);
 const findings=classifyEditorialFindings({...j,audit:a,scriptReview:b});assert.ok(findings.some(f=>f.kind==='local-text'&&!f.targets.length&&f.storyIds.includes(id)));assert.ok(findings.every(f=>f.kind!=='global'));
 const reused=await retrieveAuditEvidence(r,s,new AbortController().signal,undefined,'verification',e);assert.equal(p.web,1);assert.equal(reused.data[0].retrievedAt,e.data[0].retrievedAt);
 t.mock.timers.tick(300001);assert.equal(verificationEvidenceIsCurrent(e,r,s,new Date()),false,'The empty result never extends receipt validity');
});

test('actual eight-story text: three empty searches -> existing three local exclusions -> five stories -> final independent A/B on new hash and saved manual draft',async t=>{
 const j=setup(t),root=await mkdtemp(path.join(tmpdir(),'cdaily-final-evidence-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 // No available reserve in this scenario. The archived verified-reserve path
 // is separately exercised by editorial-recovery.test.ts; production is unchanged.
 j.research!.reservePool=[];
 const initial=structuredClone(j.script!),bad=new Set(j.research!.stories.slice(-3).map(s=>s.id)),p=provider(t,j.research!,bad),states:number[]=[];
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});if(data.research)states.push(data.research.stories.length);}});
 assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.equal(j.research!.stories.length,5);assert.equal(j.editorialRepairs,3);assert.equal(j.attempts,1);
 assert.equal(p.web,8);assert.equal(p.A,2);assert.equal(p.B,2);assert.equal(new Set(p.hashes).size,2);assert.equal(j.audit!.scriptSha256,scriptDigest(j.script!));assert.equal(j.scriptReview!.scriptSha256,j.audit!.scriptSha256);assert.ok(j.audit!.passed&&j.scriptReview!.passed);
 assert.deepEqual(j.script!.sentences,initial.sentences.filter(s=>!bad.has(s.storyId)),'Only contested stories removed; no whole-script rewrite');assert.deepEqual(states.filter((n,i)=>!i||n!==states[i-1]).slice(-3),[7,6,5]);
 const summary=j.script!.description.split('\n\n');
 assert.equal(summary.length,5);
 for(const [index,card] of j.script!.cards!.entries()){
  const headline=j.script!.headlines!.find(item=>item.storyId===card.storyId)!.title;
  assert.ok(summary[index].startsWith('• '+headline),'The summary identifies the retained story without the video');
  assert.ok(summary[index].includes(card.context)&&summary[index].includes(card.change));
 }
 assert.equal(j.textApproval,undefined);assert.equal(j.approvedAt,undefined);assert.deepEqual(j.assets,[]);
 const draft=JSON.parse(await readFile(path.join(root,j.id,'draft-script.json'),'utf8'));assert.deepEqual(draft.script??draft,j.script!);
 const words=j.script!.sentences.map(s=>s.text).join(' ').split(/\s+/u).length;t.diagnostic(`Real preserved text after exclusions: ${words} words, ~${(words/140).toFixed(1)} min planning only. Simulated A/B validates orchestration, not live factual quality or measured audio.`);
});

test('no usable event or reserve stops at genuine coverage exhaustion and retains a consultable draft',async t=>{
 const j=setup(t),root=await mkdtemp(path.join(tmpdir(),'cdaily-negative-evidence-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.reservePool=[];
 const before=structuredClone(j.script!),p=provider(t,j.research!,new Set(j.research!.stories.map(s=>s.id)));
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'blocked');assert.equal(j.editorialRepairs,7);assert.equal(p.web,8);assert.equal(p.A,1);assert.equal(p.B,1);assert.equal(j.research!.stories.length,1);assert.ok(j.script!.sentences.every(s=>before.sentences.some(old=>JSON.stringify(old)===JSON.stringify(s))));assert.equal(j.textApproval,undefined);
 assert.ok(j.events.length===capture.job.events.length,'No fake production history created');assert.deepEqual(JSON.parse(await readFile(path.join(root,j.id,'draft-script.json'),'utf8')).script??JSON.parse(await readFile(path.join(root,j.id,'draft-script.json'),'utf8')),j.script);
});

for(const kind of ['quota','timeout','budget'] as const)test(`verification ${kind} still stops globally, never as a positive/local evidence result`,async t=>{
 const j=setup(t);subset(j,1);let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;if(kind==='timeout')throw new DOMException('Controlled timeout','TimeoutError');return Response.json({error:{code:'insufficient_quota',message:'Controlled exhausted credit'}},{status:429});});
 const guard=editorialConsumptionGuard([],kind==='budget'?{requests:0,inputTokens:1600000,outputTokens:150000}:undefined);let error:unknown;
 try{await withProviderTelemetry(e=>{guard.record(e);return Promise.resolve();},()=>retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal,undefined,'verification'),guard.before);}catch(e){error=e;}
 assert.ok(error);assert.equal(classifyProviderFailure(error).kind,kind==='quota'?'credits_exhausted':kind==='timeout'?'timeout':'permanent');
 const decision=await recordProductionFailure(j,error,{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(decision.editorialStop,false);assert.equal(j.audit,undefined);assert.ok(j.script!.sentences.length);assert.equal(j.textApproval,undefined);assert.equal(calls,kind==='budget'?0:1);
});


for(const count of [2,5])test(`real preserved ${count}-story copy: fresh independently acquired RSS can support A without a central web citation; manual gate still requires full A/B`,async t=>{
 const j=setup(t);subset(j,count);
 // Simulate a new RSS acquisition in the test only, preserving publication dates.
 j.research!.collectedAt=now.toISOString();
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-rss-proof-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 const p=provider(t,j.research!,new Set(j.research!.stories.map(s=>s.id)),true);
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.equal(p.A,1);assert.equal(p.B,1);assert.equal(p.web,count);
 assert.ok(j.audit!.passed&&j.audit!.freshness!.passed&&j.scriptReview!.passed);assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.audit!.scriptSha256,scriptDigest(j.script!));
 assert.deepEqual(j.audit!.webSourceUrls,[]);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
 const empty=structuredClone(j.research!);empty.stories=[];assert.throws(()=>requireDailyCoverage(j.product,empty));
});

for(const permanent of [false,true])test(`single-story evidence request renews once, then keeps or locally excludes the story; permanent=${permanent}`,async t=>{
 const j=setup(t);subset(j,2);const before=scriptDigest(j.script!),id=j.research!.stories[0].id,otherId=j.research!.stories[1].id;
 j.research!.reservePool=[]; // This case exercises exclusion, not the separate verified-reserve test.
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-local-proof-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 const p=provider(t,j.research!,new Set(),false,{storyId:id,permanent});
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(scriptDigest(j.script!)===before,!permanent,'Removal requires the unresolved judgement after targeted verification');assert.equal(j.research!.stories.length,permanent?1:2);
 assert.equal(j.editorialRepairs,permanent?2:1);assert.equal(p.A,permanent?3:2);assert.equal(p.B,permanent?2:1,'Same-hash independent B is reusable; removal requires a new B');
 assert.equal(p.byStory[id],2);assert.equal(p.byStory[otherId],1,'No redundant lookup for the other story');
 assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.equal(j.audit!.passed,true);assert.equal(j.textApproval,undefined);
 assert.equal(j.editorialRecovery?.patchRequests,0);assert.equal(j.editorialRecovery?.excludedStoryIds.length,permanent?1:0);
});

for(const legacy of [false,true])test(`story-bound pending evidence reaches the actual runner without rewriting supported text; legacy=${legacy}`,async t=>{
 const j=setup(t);subset(j,2);const id=j.research!.stories[0].id,empty=new Set(legacy?[]:[id]);
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-pending-proof-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 const p=provider(t,j.research!,empty,true),e=await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal,undefined,'verification');
 j.research!.dossier=e.data;
 const bound=await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal,undefined,'verification',e);
 j.audit=await judgeEdition(j.product,j.research!,j.script!,bound,new AbortController().signal,[],now);
 j.scriptReview=await reviewEditionScript(j.product,j.date,j.research!,j.script!,bound,new AbortController().signal,now);
 if(legacy){j.audit.passed=false;j.audit.issues=[`Notizia ${id}: manca un riscontro web indipendente sul fatto centrale`];}
 else{assert.equal(j.audit.passed,false);assert.equal(j.audit.freshness!.passed,false);}
 const hash=scriptDigest(j.script!);empty.clear();
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.equal(scriptDigest(j.script!),hash);assert.equal(j.editorialRepairs,1);
 assert.equal(p.A,2);assert.equal(p.B,1);assert.equal(p.byStory[id],2);assert.equal(p.byStory[j.research!.stories[1].id],1);
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.audit!.scriptSha256,hash);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
});
