import {factReferenceField,webEvidenceFixtureText} from './fixtures';
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,rm,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {retrieveAuditEvidence,judgeEdition,corroborateResearch} from '../../src/lib/tg/agents';
import {runProductionJob,recordProductionFailure,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {factAuditBatches} from '../../src/lib/tg/audit-context';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {evidenceView,verificationEvidenceIsCurrent,verificationEvidenceMaxAge} from '../../src/lib/tg/evidence-cache';
import {writingEvidence,reviewEvidence} from '../../src/lib/tg/narrative-policy';
import {qualityFixture} from './fixtures';
import {validateFreshness,freshnessIsCurrent} from '../../src/lib/tg/freshness';
import type {TgJob} from '../../src/lib/tg/types';
const capture=JSON.parse(readFileSync(new URL('./fixtures/audit-budget-private-20261028.json',import.meta.url),'utf8')) as {job:TgJob};
const now=new Date('2026-10-28T13:46:23.073Z');
function setup(t:TestContext){
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_MODEL','TG_ARTIFACT_DIR'] as const,old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4',TG_RESEARCH_MODEL:'gpt-5.4'});
 t.after(()=>keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]));
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const j=structuredClone(capture.job);j.issues=[];j.deliveries=[];j.state='verifying';delete j.technicalFailure;delete j.audit;delete j.scriptReview;
 return j;
}
/** Fake providers exercise the actual adapters, not real news verdicts. */
function provider(t:TestContext,j:TgJob){
 const requests:ReturnType<typeof JSON.parse>[]=[];let missing:string|undefined,patch=false;
 const r=j.research!,writerScript=structuredClone(j.script!);
 const web=Object.fromEntries(r.stories.map(story=>[story.id,r.sources.filter(v=>story.sourceIds.includes(v.id)).map(v=>v.url).slice(0,2)]));
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));requests.push(q);assert.equal(q.model,['tg_script','tg_script_review_b'].includes(q.text?.format?.name)?'gpt-6.1-sol':'gpt-5.4');
  const response=(data:unknown)=>Response.json({status:'completed',model:q.model,usage:{input_tokens:10,output_tokens:5},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  if(q.tools){
   const id=r.stories.find(story=>q.input.includes(`"storyId":"${story.id}"`))!.id;
   // Include >8000 chars and complete original citations to catch truncation.
   const brief=r.retrievedContext!.find(d=>d.storyId===id)!.brief+'\n'+('Full retained source context. '.repeat(100));
   return Response.json({status:'completed',model:'gpt-5.4-2026-03-05',output:[{type:'web_search_call',action:{sources:web[id].map(url=>({url,title:'Fixture source'}))}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText(brief+' '+web[id].join(' '),q),annotations:web[id].map(url=>({type:'url_citation',url,title:'Fixture source'}))}]}]});
  }
  const name=q.text.format.name;
  if(name==='tg_script')return response({title:writerScript.title,description:writerScript.description,
    sentences:Object.fromEntries(r.stories.map(story=>[story.id,writerScript.sentences.filter(s=>s.storyId===story.id)])),
    headlines:Object.fromEntries((writerScript.headlines??[]).map(h=>[h.storyId,h.title])),cards:Object.fromEntries((writerScript.cards??[]).map(c=>[c.storyId,{context:c.context,change:c.change}]))});
  if(name==='tg_research_corroboration'){
   const m=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
   return response({checks:Object.fromEntries(m.candidates.map((s:{id:string;refs:number[]},i:number)=>[s.id,{decision:i===r.stories.length-1?'unsupported':'admit',scope:'italy',reason:i===r.stories.length-1?'Synthetic unsupported core event for conservation testing.':'',evidenceRefs:s.refs.slice(0,2)}]))});
  }
  if(name==='tg_editorial_patch'){
   patch=true;const material=JSON.parse(q.input),target=material.targets.find((v:{target:string})=>v.target==='sentence_1');
   assert.ok(target);assert.ok(material.research.retrievedContext.some((d:{brief:string})=>d.brief.includes('Full retained source context.')));
   return response({baseSha256:material.baseSha256,changes:[{target:target.target,before:target.before,after:target.before.replace(/\.$/u,'')+' Ora con attribuzione esplicita.'}]});
  }
  if(name==='tg_script_review_b'){
   assert.doesNotMatch(q.input,/checkedStoryClaims|researchRequired|rawOutput|querySha256/);
   const material=JSON.parse(q.input);
   return response({issues:[],quality:qualityFixture(),checks:{coherence:true,impartiality:true,opening:true,closing:true,coverage:true},clauses:Object.fromEntries(material.script.sentences.map((_:unknown,i:number)=>[`sentence_${i}`,{content:true,form:true,delivery:true,reason:'Synthetic complete independent B report for adapter tests.'}]))});
  }
  const schema=q.text.format.schema;
  const checks=Object.fromEntries(Object.entries(schema.properties.checks.properties).map(([key,value])=>{
   const p=factReferenceField(value),items=p.items,allowed=items.$ref?schema.$defs[items.$ref!.split('/').at(-1)!].enum:[];
   const fail=missing&&!patch&&key==='sentence_1';
   return [key,{status:fail?'unverifiable':'supported',evidence:fail?'sentence_1: mancano riscontri per questa attribuzione.':'Synthetic evidence-bound check, not a real editorial approval.',sourceUrls:p.maxItems===0?[]:allowed.slice(0,key==='description'?8:1)}];
  }));
  if(name==='tg_freshness_audit'){
   assert.equal(q.reasoning.effort,'low');
   assert.equal(q.max_output_tokens,14000,'Complete global findings plus chronology need room for reasoning and JSON');
   const material=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
   assert.equal(material.script.sentences.length,j.script!.sentences.length);assert.equal(material.liveEvidence.data.length,8);
   assert.doesNotMatch(q.input,/rawOutput|sourceCandidates|querySha256/);
   const fresh={checks:r.stories.map(story=>({storyId:story.id,latest:{status:'current',evidence:'Synthetic current evidence only for technical fixture validation.',webUrls:web[story.id],supersededText:'',replacementText:''},status:'new',eventDate:now.toISOString().slice(0,10),development:`Synthetic documented development for ${story.headline}`,evidence:'Two synthetic independent sources corroborate this development in the fixture.',sourceIds:story.sourceIds,webUrls:web[story.id],previousStoryKeys:[]}))};
   return response({issues:[],checks,researchRequired:missing&&!patch?[missing]:[],freshness:{checks:Object.fromEntries(fresh.checks.map(({storyId,...c})=>[storyId,c]))}});
  }
  assert.equal(name,'tg_independent_audit');assert.equal(q.reasoning.effort,'low');
  const material=JSON.parse(q.input.split('<untrusted_material>')[1].split('</untrusted_material>')[0]);
  assert.equal(new Set(material.script.sentences.map((c:{storyId:string})=>c.storyId)).size,2);
  assert.doesNotMatch(q.input,/rawOutput|sourceCandidates|querySha256/);
  return response({issues:[],checks});
 });
 return {requests,web,missing:(id:string)=>{missing=id;}};
}
test('complete retrieval dossier roundtrips without truncation; readers get only selected evidence, not raw duplicated output',async t=>{
 const j=setup(t),p=provider(t,j),r=j.research!,s=j.script!;
 const e=await retrieveAuditEvidence(r,s,new AbortController().signal);
 r.dossier=JSON.parse(JSON.stringify(e.data));
 assert.deepEqual(r.dossier,e.data);assert.ok(r.dossier![0].brief&&String(r.dossier![0].brief).length>8000);
 assert.deepEqual(r.dossier![0].retrieval!.sourceCandidates,r.sources.filter(v=>r.stories[0].sourceIds.includes(v.id)));
 const one=writingEvidence({...r,stories:[r.stories[0]]});assert.equal(one.retrievedContext!.length,1);assert.equal(one.retrievedContext![0].brief,r.dossier![0].brief);
 assert.equal(reviewEvidence(r).dossier,undefined);assert.ok(!JSON.stringify(evidenceView(e.data)).includes('rawOutput'));
 const calls=p.requests.length,paraphrased=structuredClone(s);paraphrased.sentences[1].text+=' Una parafrasi da verificare da A/B.';
 const reused=await retrieveAuditEvidence(r,paraphrased,new AbortController().signal,undefined,'verification');
 assert.equal(p.requests.length,calls);assert.equal(reused.data[0].retrievedAt,e.data[0].retrievedAt);assert.ok(verificationEvidenceIsCurrent(reused,r,paraphrased,now));
});
test('expired, altered, missing and explicitly insufficient evidence refreshes only affected stories',async t=>{
 const j=setup(t),p=provider(t,j),r=j.research!,s=j.script!,signal=new AbortController().signal;
 const e=await retrieveAuditEvidence(r,s,signal);r.dossier=e.data;const base=p.requests.length;
 await retrieveAuditEvidence(r,s,signal,undefined,'verification',undefined,[r.stories[0].id]);assert.equal(p.requests.length,base+1);
 const corrupt=structuredClone(r);corrupt.dossier![0].brief+=' Changed stored evidence.';
 await retrieveAuditEvidence(corrupt,s,signal,undefined,'verification');assert.equal(p.requests.length,base+2);
 const changed=structuredClone(r);changed.sources[0].evidence+=' Changed source.';
 const affected=changed.stories.filter(v=>v.sourceIds.includes(changed.sources[0].id)).length;
 await retrieveAuditEvidence(changed,s,signal,undefined,'verification');assert.equal(p.requests.length,base+2+affected);
 const legacy=structuredClone(r);delete legacy.dossier![0].retrieval;
 await retrieveAuditEvidence(legacy,s,signal,undefined,'verification');assert.equal(p.requests.length,base+3+affected);
 t.mock.timers.tick(300001);await retrieveAuditEvidence(r,s,signal,undefined,'verification');assert.equal(p.requests.length,base+3+affected+r.stories.filter(story=>verificationEvidenceMaxAge(r,story.id)<=300001).length);
});
test('real eight-story fixture: A uses one complete low-effort call, covers all 54 targets and all eight freshness checks on the exact hash',async t=>{
 const j=setup(t),p=provider(t,j),r=j.research!,s=j.script!,signal=new AbortController().signal;
 const e=await retrieveAuditEvidence(r,s,signal,undefined,'verification');
 const before=JSON.stringify({r,s,e});const n=p.requests.length,a=await judgeEdition(j.product,r,s,e,signal,[],now);
 assert.equal(p.requests.length-n,1);assert.equal(a.passed,true);assert.equal(a.freshness!.checks.length,8);assert.equal(a.checks!.length,54);
 assert.deepEqual(a.checks!.map(c=>c.key).sort(),auditTargets(s).map(t=>t.key).sort());assert.equal(a.scriptSha256,scriptDigest(s));assert.equal(JSON.stringify({r,s,e}),before);
 assert.deepEqual(factAuditBatches(s).flat().sort(),auditTargets(s).map(t=>t.key).sort());
});
test('same runner reuses dossier, reaches manual stop and keeps the complete artifact; A/B never consume sibling verdicts',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-dossier-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const n=p.requests.length;await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(p.requests.length-n,2,'One complete A and one independent B; no duplicate web search');
 assert.equal(j.state,'editorial_ready');assert.equal(j.textApproval,undefined);assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.deepEqual(j.assets,[]);
 const events=(await readFile(path.join(root,j.id,'provider-calls.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));assert.equal(events.find(e=>e.kind==='evidence-reuse').stories,8);
 const stored=JSON.parse(await readFile(path.join(root,j.id,'evidence-dossier.json'),'utf8'));assert.equal(stored.length,8);assert.deepEqual(stored,j.research!.dossier);
});
test('A missing-evidence finding uses the existing bounded patch path, one targeted retrieval and new complete A/B',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-dossier-repair-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 p.missing(j.script!.sentences[1].storyId);j.editorialRepairs=0;delete j.editorialRecovery;
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'editorial_ready');assert.equal(j.editorialRepairs,1);assert.equal(j.editorialRecovery!.patchRequests,1);assert.equal(j.editorialRecovery!.invalidPatches,0);
 assert.equal(p.requests.filter(q=>q.tools).length,9);assert.equal(p.requests.filter(q=>q.text?.format.name==='tg_script_review_b').length,2);
 assert.equal(p.requests.filter(q=>q.text?.format.name==='tg_independent_audit').length,0);assert.equal(p.requests.filter(q=>q.text?.format.name==='tg_freshness_audit').length,2);
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.textApproval,undefined);
 const stored=JSON.parse(await readFile(path.join(root,j.id,'evidence-dossier.json'),'utf8'));assert.equal(stored.length,9,'Original and additional retrieval both retained');
});

test('source editor retains the full dossier of excluded candidates while the writer receives only selected stories',async t=>{
 const j=setup(t);provider(t,j);const r=j.research!,signal=new AbortController().signal;
 const evidence=await retrieveAuditEvidence(r,j.script!,signal);
 const result=await corroborateResearch(r,evidence,signal,now,j.product);
 assert.equal(result.research.stories.length,7);assert.equal(result.research.dossier!.length,8);
 assert.deepEqual(result.research.dossier,evidence.data);
 const view=writingEvidence(result.research);assert.equal(view.retrievedContext!.length,7);
 const rejected=r.stories.at(-1)!;
 assert.ok(result.research.dossier!.some(d=>d.storyId===rejected.id));
 assert.ok(!view.retrievedContext!.some(d=>d.storyId===rejected.id));
});

test('worker technical resume keeps the draft and completed A/B requests, retrying only the timed-out global A',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-resume-draft-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const before=scriptDigest(j.script!),delegate=globalThis.fetch;let interrupted=false;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   const q=JSON.parse(String(init?.body));if(q.text?.format?.name==='tg_freshness_audit'&&!interrupted){interrupted=true;throw new DOMException('Synthetic global A timeout','TimeoutError');}
   return delegate(url as string,init);
 });
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{Object.assign(j,data,{state});}};
 try{await runProductionJob(j,[],runtime);assert.fail('Expected A timeout');}catch(error){await recordProductionFailure(j,error,runtime);}
 await saveProductionDiagnostics(j.id,runtime);
 assert.equal(j.state,'queued');assert.equal(j.technicalFailure!.kind,'timeout');assert.ok(j.scriptReview!.passed);assert.equal(j.audit,undefined);
 assert.equal(scriptDigest(j.script!),before);assert.equal(JSON.parse(await readFile(path.join(root,j.id,'draft-script.json'),'utf8')).title,j.script!.title);
 const status=JSON.parse(await readFile(path.join(root,j.id,'draft-status.json'),'utf8'));assert.equal(status.state,'queued');assert.equal(status.publicationEligible,false);assert.equal(status.technicalFailure.kind,'timeout');
 const count=p.requests.length;j.attempts++;
 await runProductionJob(j,[],runtime);
 assert.equal(p.requests.length-count,1,'Only failed global A, not selection, writer, web, completed factual batches or B');
 assert.equal(j.state,'editorial_ready');assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
 const lines=(await readFile(path.join(root,j.id,'provider-calls.jsonl'),'utf8')).trim().split('\n').map(l=>JSON.parse(l));
 assert.equal(lines.filter(l=>l.kind==='provider'&&!l.ok).length,1,'Failed billable/unknown attempt stays in journal');assert.ok(lines.filter(l=>l.kind==='verification-reuse').length>=1);
});

test('a real hard token stop preserves the completed draft and counters without another provider request',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-hard-stop-draft-'));process.env.TG_ARTIFACT_DIR=root;
 // This historical fixture is private. Exercise the runner that actually
 // enforces the token ceiling, keeping the synthetic provider and text-only mode.
 delete j.privateEditorial;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const hash=scriptDigest(j.script!),attempts=j.attempts,dir=path.join(root,j.id);await mkdir(dir,{recursive:true});
 const receipt={kind:'provider',callId:'preserved-paid-call',operation:'tg_script',model:'gpt-5.4',inputTokens:1600000,outputTokens:1000,ok:true,attempt:1};
 await writeFile(path.join(dir,'provider-calls.jsonl'),JSON.stringify(receipt)+'\n');
 const runtime={signal:new AbortController().signal,editorialOnly:true,enforceTokenLimits:true,readJob:async()=>j,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{Object.assign(j,data,{state});}},count=p.requests.length;
 try{await runProductionJob(j,[],runtime);assert.fail('Hard ceiling must block');}catch(error){assert.match((error as Error).message,/limite di sicurezza interno/);await recordProductionFailure(j,error,runtime);}
 await saveProductionDiagnostics(j.id,runtime);
 assert.equal(p.requests.length,count);assert.equal(j.state,'failed');assert.equal(j.attempts,attempts);assert.equal(scriptDigest(j.script!),hash);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
 const status=JSON.parse(await readFile(path.join(dir,'draft-status.json'),'utf8'));assert.equal(status.publicationEligible,false);assert.equal(status.scriptSha256,hash);assert.equal(status.technicalFailure.code,'editorial_budget_limit');
 assert.equal(scriptDigest(JSON.parse(await readFile(path.join(dir,'draft-script.json'),'utf8'))),hash);
 const diary=(await readFile(path.join(dir,'provider-calls.jsonl'),'utf8')).trim().split('\n').map(s=>JSON.parse(s));assert.deepEqual(diary.filter(r=>r.kind==='provider'),[receipt]);
 const accounting=diary.filter(r=>r.kind==='budget-accounting').at(-1);assert.equal(accounting.knownInputTokens,1600000);assert.equal(accounting.unknownInputReservation,0);assert.equal(accounting.pendingInputReservation,0);
});

test('ordinary production resumes A/B with the 20 November token accounting still on file',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-20-nov-budget-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const originalHash=scriptDigest(j.script!),dir=path.join(root,j.id),journal=path.join(dir,'provider-calls.jsonl');
 const records=[
  {kind:'provider',callId:'known-usage',operation:'tg_script',inputTokens:1_308_347,outputTokens:82_873},
  {kind:'provider',callId:'timed-out-a',operation:'tg_freshness_audit',ok:false,requestBytes:{instructions:19_447,input:185_176,schema:57_705},maxOutputTokens:14_000},
 ];
 await mkdir(dir,{recursive:true});await writeFile(journal,records.map(record=>JSON.stringify(record)).join('\n')+'\n');
 const before=p.requests.length;
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,enforceTokenLimits:false,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 const calls=p.requests.slice(before);
 assert.ok(calls.some(q=>q.text?.format?.name==='tg_freshness_audit'));
 assert.ok(calls.some(q=>q.text?.format?.name==='tg_script_review_b'));
 assert.equal(j.state,'editorial_ready');assert.equal(j.audit!.scriptSha256,originalHash);assert.equal(j.scriptReview!.scriptSha256,originalHash);
 const diary=(await readFile(journal,'utf8')).trim().split('\n').map(line=>JSON.parse(line));
 assert.deepEqual(diary.slice(0,2),records);
 const accounting=diary.findLast(row=>row.kind==='budget-accounting');
 assert.equal(accounting.tokenLimitsEnforced,false);assert.equal(accounting.unknownInputReservation,264_376);
});

test('refreshing A freshness alone reuses a still-current positive B on unchanged copy and policy',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-current-b-'));process.env.TG_ARTIFACT_DIR=root;t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{Object.assign(j,data,{state});}};
 await runProductionJob(j,[],runtime);const count=p.requests.length,review=JSON.stringify(j.scriptReview),hash=scriptDigest(j.script!),originalTimes={...j.audit!.freshness!.evidenceRetrievedAt};
 t.mock.timers.tick(6*60*1000);j.state='verifying';delete j.audit;
 // Live receipts now expire naturally; definitive official statistics retain
 // their original older time. The former global five-minute gate blocked here.
 await runProductionJob(j,[],runtime);
 const extra=p.requests.slice(count);assert.equal(extra.filter(q=>q.tools).length,j.research!.stories.filter(s=>verificationEvidenceMaxAge(j.research!,s.id)===300000).length,'Only expired live receipts are renewed');assert.equal(extra.filter(q=>q.text?.format?.name==='tg_freshness_audit').length,1);assert.equal(extra.filter(q=>q.text?.format?.name==='tg_script_review_b').length,0);
 assert.ok(extra.every(q=>q.tools||q.text?.format?.name==='tg_freshness_audit'),'No selection, writer or patch');assert.equal(JSON.stringify(j.scriptReview),review);assert.equal(j.audit!.scriptSha256,hash);assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.equal(j.textApproval,undefined);
 const f=j.audit!.freshness!,r=j.research!,s=j.script!,at=new Date(),stable=r.stories.filter(story=>verificationEvidenceMaxAge(r,story.id)===1800000),live=r.stories.filter(story=>verificationEvidenceMaxAge(r,story.id)===300000);
 assert.ok(stable.length&&live.length,'Real dossier contains both fixed statistics and evolving news');
 for(const story of stable)assert.equal(f.evidenceRetrievedAt![story.id],originalTimes[story.id],'Stable receipt keeps its original time');
 for(const story of live)assert.equal(f.evidenceRetrievedAt![story.id],at.toISOString(),'Only actual fresh retrieval gets a new time');
 const checks={checks:Object.fromEntries(f.checks.map(({storyId,...check})=>[storyId,check]))},web=Object.fromEntries(f.checks.map(c=>[c.storyId,c.webUrls]));
 assert.equal(validateFreshness(checks,r,s,[],web,at,f.evidenceCheckedAt).passed,false,'Old global five-minute envelope rejects this valid mixed-age set');
 assert.equal(validateFreshness(checks,r,s,[],web,at,f.evidenceCheckedAt,f.evidenceRetrievedAt).passed,true);
 assert.equal(freshnessIsCurrent(j,at,[]),true);
 assert.equal(freshnessIsCurrent(j,new Date(at.getTime()+300001),[]),false,'Live updates do not inherit the statistical 30-minute lifetime');
 const missing=structuredClone(j);delete missing.audit!.freshness!.evidenceRetrievedAt![live[0].id];assert.equal(freshnessIsCurrent(missing,at,[]),false);
 const expired={...f.evidenceRetrievedAt,[stable[0].id]:new Date(at.getTime()-1800001).toISOString()};
 assert.equal(validateFreshness(checks,r,s,[],web,at,expired[stable[0].id],expired).passed,false,'Definitive releases still expire');
 const provisional=structuredClone(r);provisional.stories.find(v=>v.id===stable[0].id)!.uncertainty='Dati provvisori, in evoluzione.';
 assert.equal(verificationEvidenceMaxAge(provisional,stable[0].id),300000);
 assert.equal(validateFreshness(checks,provisional,s,[],web,at,f.evidenceCheckedAt,f.evidenceRetrievedAt).passed,false,'Provisional statistics cannot take the stable exception');
});

test('writer checkpoints and exports a complete draft before local validation can fail',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-invalid-draft-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const expected=structuredClone(j.script!),delegate=globalThis.fetch;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body)),res=await delegate(url as string,init);
  if(q.text?.format?.name!=='tg_script')return res;
  const data=await res.json(),body=JSON.parse(data.output[0].content[0].text);body.sentences[j.research!.stories[0].id][0].sourceIds=['nonexistent-source'];
  data.output[0].content[0].text=JSON.stringify(body);return Response.json(data);
 });
 delete j.script;const start=p.requests.length;
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{Object.assign(j,data,{state});}};
 await assert.rejects(runProductionJob(j,[],runtime));
 assert.equal(p.requests.length-start,1,'Only writer; no paid A/B on an invalid draft');assert.ok(j.script);assert.equal((j as TgJob).script!.title,expected.title);
 const file=JSON.parse(await readFile(path.join(root,j.id,'draft-script.json'),'utf8'));assert.equal(file.title,expected.title);assert.match(await readFile(path.join(root,j.id,'draft-narration.txt'),'utf8'),/Ciao/);assert.notEqual(j.state,'editorial_ready');
});

test('completed A/B reuse is bound to the exact script and cannot approve an edited copy from cache',async t=>{
 const j=setup(t),p=provider(t,j),root=await mkdtemp(path.join(os.tmpdir(),'cdaily-cache-identity-'));process.env.TG_ARTIFACT_DIR=root;
 t.after(()=>rm(root,{recursive:true,force:true}));
 j.research!.dossier=(await retrieveAuditEvidence(j.research!,j.script!,new AbortController().signal)).data;
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{Object.assign(j,data,{state});}};
 await runProductionJob(j,[],runtime);const before=p.requests.length,oldHash=scriptDigest(j.script!);
 j.state='verifying';delete j.audit;delete j.scriptReview;await runProductionJob(j,[],runtime);
 assert.equal(p.requests.length,before,'Same immutable inputs reuse actual completed results');
 j.script!.sentences[1].text+=' Questo passaggio tecnico della fixture è stato modificato.';
 j.state='verifying';delete j.audit;delete j.scriptReview;await runProductionJob(j,[],runtime);
 assert.equal(p.requests.length-before,2,'Changed words require complete A and independent B; the still-valid source dossier is reused');
 assert.notEqual(j.audit!.scriptSha256,oldHash);assert.equal(j.audit!.scriptSha256,scriptDigest(j.script!));assert.equal(j.scriptReview!.scriptSha256,j.audit!.scriptSha256);assert.equal(j.textApproval,undefined);
});
