import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test,type TestContext} from 'node:test';
import {classifyEditorialFindings,recoveryState} from '../../src/lib/tg/editorial-recovery';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {validateFreshness} from '../../src/lib/tg/freshness';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {targetStoryId} from '../../src/lib/tg/audit-context';
import {independentOrigins} from '../../src/lib/tg/sources';
import {scriptReviewFixture} from './fixtures';
import type {TgFreshnessCheck,TgJob,TgResearch,TgScript,TgStory} from '../../src/lib/tg/types';

type RawCheck={status:'supported'|'unsupported'|'unverifiable';evidence:string;evidenceIds:string[]};
const real=JSON.parse(readFileSync(new URL('./fixtures/ilva-recovery-real-20261109.json',import.meta.url),'utf8')) as {
 provenance:{scriptSha256:string};research:Omit<TgResearch,'stories'>&{stories:(Omit<TgStory,'facts'>&{proposedFacts:TgStory['facts']})[]};
 script:TgScript;writerContext:{storyId:string;brief:string;sources:{url:string}[]}[];
 audit:{checks:Record<string,RawCheck>;researchRequired:string[];freshness:{checks:Record<string,Omit<TgFreshnessCheck,'storyId'>>}};
 evidenceReferences:Record<string,{url:string}>;
};
const archived=JSON.parse(readFileSync(new URL('./fixtures/card-recovery-real-20261109.json',import.meta.url),'utf8')) as {job:TgJob};
const immutable=JSON.stringify(real),at=new Date('2026-11-09T05:50:31.421Z');
const ilva='c_607ad375ec1821291c6d842f',mps='c_799563d1a96eaa54b38fb91a';
// Its original source binding also required a refresh before the real first A;
// preserve that legitimate miss instead of fabricating a compatible receipt.
const bollette='c_d79e40fe96b9dfbb8ae9c067';

/** Counterfactual in-memory runner input: actual first script and A verdict,
 * wire facts restored to their application property; no historical job saved. */
function job(){
 const j=structuredClone(archived.job);j.id='e'.repeat(24);j.state='verifying';j.script=structuredClone(real.script);
 const stories=real.research.stories.map(({proposedFacts,...s})=>{
  const saved=j.research!.stories.find(v=>v.id===s.id);
  if(saved){assert.deepEqual(saved.facts,proposedFacts);return structuredClone(saved);}
  return {...s,facts:structuredClone(proposedFacts)};
 });
 j.research={...j.research!,...structuredClone(real.research),stories,
  retrievedContext:real.writerContext.map(c=>({storyId:c.storyId,brief:c.brief,sourceUrls:c.sources.map(s=>s.url)})),reservePool:[]};
 const urls=(refs:string[])=>refs.map(id=>real.evidenceReferences[id].url);
 const checks=Object.fromEntries(Object.entries(real.audit.freshness.checks).map(([id,c])=>[id,{...structuredClone(c),webUrls:urls(c.webUrls),latest:c.latest&&{...c.latest,webUrls:urls(c.latest.webUrls)}}]));
 const web=Object.fromEntries(Object.entries(checks).map(([id,c])=>[id,c.latest!.webUrls]));
 const freshness=validateFreshness({checks},j.research,j.script,[],web,at);
 j.audit={...j.audit!,passed:false,issues:[...freshness.issues],checkedAt:at.toISOString(),scriptSha256:scriptDigest(j.script),freshness,
  researchRequired:[...real.audit.researchRequired],checks:Object.entries(real.audit.checks).map(([key,c])=>({key,status:c.status,evidence:c.evidence,sourceUrls:urls(c.evidenceIds)}))};
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research,j.script,at);
 j.editorialRecovery=undefined;j.editorialRepairs=0;j.issues=[...j.audit.issues];j.assets=[];j.deliveries=[];
 delete j.manifest;delete j.textApproval;delete j.approvedAt;delete j.technicalFailure;delete j.finalReview;delete j.review;
 return j;
}
function reserve(j:TgJob){
 const r=archived.job.research!,story=structuredClone(r.stories.find(s=>s.id===mps)!);
 const check=structuredClone(r.selectionReport!.candidates.find(c=>c.id===mps)!.check!);
 j.research!.reservePool=[{story,sources:structuredClone(r.sources.filter(s=>story.sourceIds.includes(s.id))),check,checkedAt:'2026-11-09T05:48:42.860Z'}];
}
function subset(j:TgJob,ids:string[]){
 const keep=new Set(ids);j.research!.stories=j.research!.stories.filter(s=>keep.has(s.id));
 j.script!.sentences=j.script!.sentences.filter(s=>['intro','outro'].includes(s.storyId)||keep.has(s.storyId));
 j.script!.headlines=j.script!.headlines?.filter(s=>keep.has(s.storyId));j.script!.cards=j.script!.cards?.filter(s=>keep.has(s.storyId));
 j.script!.description=j.script!.headlines!.map(h=>h.title).join('. ');
 // Reindex only the controlled fixture verdict after projecting fewer stories.
 j.audit!.checks=j.script!.sentences.map((s,i)=>({key:`sentence_${i}`,status:'supported',evidence:'',sourceUrls:j.research!.sources.filter(v=>s.sourceIds.includes(v.id)).map(v=>v.url)}));
 j.audit!.scriptSha256=scriptDigest(j.script!);j.audit!.freshness!.scriptSha256=scriptDigest(j.script!);
 j.audit!.freshness!.checks=j.audit!.freshness!.checks.filter(c=>keep.has(c.storyId));
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,at);
}
async function setup(t:TestContext){
 const dir=await mkdtemp(path.join(tmpdir(),'cdaily-ilva-recovery-'));
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_MODEL:'gpt-5.4-mini',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_ARTIFACT_DIR:dir,TG_RESEARCH_TRACE_DIR:undefined,TG_EDITORIAL_ADDITIONAL_USD_LIMIT:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 t.after(async()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;await rm(dir,{recursive:true,force:true});assert.equal(JSON.stringify(real),immutable);});
 return job();
}
/** Real request builders, validators, evidence cache and runner; provider
 * decisions after the captured A are explicitly synthetic, never approval. */
function provider(t:TestContext,j:TgJob,options:{permanent?:boolean;mixed?:boolean;renewFails?:boolean}={}){
 const counts={web:[] as string[],A:0,B:0,patch:0,replacement:0,order:[] as string[],hashes:[] as string[]};
 const unusable=options.mixed?j.research!.stories[1].id:undefined;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body));
  const response=(data:unknown)=>Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  if(q.tools){
   const id=q.input.match(/"storyId":"([^"]+)"/u)![1];counts.web.push(id);counts.order.push('web:'+id);
   if(options.renewFails&&id===ilva)return Response.json({error:{code:'insufficient_quota',message:'Controlled exhausted credit'}},{status:429});
   const sources=j.research!.sources.filter(s=>j.research!.stories.find(v=>v.id===id)!.sourceIds.includes(s.id)).slice(0,2);
   return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{type:'search',sources:sources.map(s=>({url:s.url}))}},{type:'message',content:[{type:'output_text',text:'Controlled fresh lookup for orchestration only. '+sources.map(s=>s.evidence+' '+s.url).join('\n')}]}]});
  }
  const name=q.text.format.name;
  if(name==='tg_script_review_b'){
   counts.B++;const m=JSON.parse(q.input);
   return response({reviewedSentenceCount:m.script.sentences.length,summary:'Synthetic independent review, not a historical or factual approval.',findings:[]});
  }
  if(name==='tg_editorial_patch'){
   counts.patch++;counts.order.push('patch');const m=JSON.parse(q.input);
   assert.ok(m.targets.some((v:{target:string})=>v.target==='context_0'));
   return response({baseSha256:m.baseSha256,changes:[{target:'context_0',after:real.script.cards![0].context}]});
  }
  if(name==='tg_replacement_slot'){
   counts.replacement++;counts.order.push('replacement');const s=archived.job.script!;
   return response({sentences:s.sentences.filter(s=>s.storyId===mps),headline:s.headlines!.find(h=>h.storyId===mps)!.title,
    card:{context:'La Consob ha approvato il documento e il prospetto dell’Opas di Intesa Sanpaolo su Mps.',change:'Secondo Adnkronos, il termine è il 22 gennaio 2027, salvo proroghe.'}});
  }
  assert.equal(name,'tg_freshness_audit','No selector, enrichment, corroboration, writer or media');
  counts.A++;counts.order.push('A');
  const m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  const r=m.research as TgResearch,s=m.script as TgScript;counts.hashes.push(scriptDigest(s));
  if(r.stories.some(v=>v.id===ilva))assert.ok(m.liveEvidence.data.find((v:{storyId:string})=>v.storyId===ilva).brief.includes('Controlled fresh lookup'),'A must receive the renewed receipt rather than its old cached input');
  const refs=m.evidenceReferences as Record<string,{url:string;webFor:string[]}>;
  const checks=Object.fromEntries(Object.keys(q.text.format.schema.properties.checks.properties).map(key=>{
   const id=targetStoryId(s,key),sources=r.sources.filter(v=>r.stories.find(story=>story.id===id)?.sourceIds.includes(v.id));
   const eligible=Object.entries(refs).filter(([,v])=>!id||v.webFor.includes(id)||sources.some(s=>s.url===v.url)).slice(0,2).map(([id])=>id);
   const broken=options.mixed&&key==='context_0'&&s.cards![0].context!==real.script.cards![0].context;
   const contradicted=!!unusable&&id===unusable;
   return [key,{status:contradicted?'unsupported':broken?'unverifiable':'supported',evidence:contradicted?'Controlled contradiction on this other story.':broken?'Il cartello richiesto è incompleto nel collaudo controllato.':'',evidenceIds:eligible}];
  }));
  const fresh=Object.fromEntries(r.stories.map(story=>{
   const sources=r.sources.filter(v=>story.sourceIds.includes(v.id)),first=sources[0],second=sources.find(v=>independentOrigins(first,v))!;
   const webUrls=Object.entries(refs).filter(([,v])=>v.webFor.includes(story.id)).slice(0,4).map(([id])=>id),gap=options.permanent&&story.id===ilva;
   return [story.id,{status:gap||story.id===unusable?'unverifiable':'new',eventDate:'2026-11-09',development:story.changedSinceYesterday,evidence:'Controlled comparison of source material for the offline recovery regression.',sourcePair:{first:first.id,second:second.id},sourceIds:[first.id,second.id],webUrls,previousStoryKeys:[],latest:{status:gap||story.id===unusable?'unverifiable':'current',evidence:gap?'The targeted lookup still cannot establish the current state in this controlled test.':'Controlled current evidence permits the synthetic judgement of this test.',webUrls,supersededText:'',replacementText:''}}];
  }));
  return response({checks,issues:[],freshness:{checks:fresh},researchRequired:options.permanent&&r.stories.some(s=>s.id===ilva)?[ilva]:[]});
 });
 return counts;
}
const run=(j:TgJob)=>runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});}});
function ready(j:TgJob){
 assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.ok(j.audit!.passed&&j.scriptReview!.passed);
 assert.equal(j.audit!.scriptSha256,scriptDigest(j.script!));assert.equal(j.scriptReview!.scriptSha256,j.audit!.scriptSha256);
 assert.equal(j.textApproval,undefined);assert.equal(j.approvedAt,undefined);assert.deepEqual(j.assets,[]);
}

test('actual first Ilva script and A: supported speech plus requested missing current state routes to evidence, without mutating the capture',()=>{
 const j=job();assert.equal(scriptDigest(j.script!),real.provenance.scriptSha256);assert.equal(j.audit!.freshness!.checks.find(c=>c.storyId===ilva)!.status,'unverifiable');
 assert.deepEqual(j.audit!.checks!.filter(c=>['sentence_15','sentence_16'].includes(c.key)).map(c=>c.status),['supported','supported']);
 const findings=classifyEditorialFindings(j);
 assert.deepEqual(findings.map(f=>[f.kind,f.targets,f.storyIds]),[['local-text',[],[ilva]]]);assert.equal(JSON.stringify(real),immutable);
});

for(const negative of ['unsupported','unverifiable','missing','stale','duplicate','no-request','superseded'] as const)test(`the research precedence does not hide ${negative} evidence on the same story`,()=>{
 const j=job(),c=j.audit!.freshness!.checks.find(c=>c.storyId===ilva)!;
 if(['unsupported','unverifiable'].includes(negative))j.audit!.checks!.find(c=>c.key==='sentence_15')!.status=negative as 'unsupported'|'unverifiable';
 else if(negative==='missing')j.audit!.checks=j.audit!.checks!.filter(c=>c.key!=='sentence_15');
 else if(negative==='no-request')j.audit!.researchRequired=[];
 else if(negative==='superseded')c.latest!.status='superseded';
 else c.status=negative as 'stale'|'duplicate';
 assert.ok(classifyEditorialFindings(j).some(f=>f.kind==='unusable-story'&&f.storyIds.includes(ilva)));
});

test('a successful targeted renewal keeps all original speech and requires a new A on the actual new receipt',async t=>{
 const j=await setup(t),before=structuredClone(j.script),p=provider(t,j);await run(j);ready(j);
 assert.deepEqual(j.script,before);assert.deepEqual(p.web,[bollette,ilva]);assert.equal(p.A,1);assert.equal(p.replacement,0);assert.equal(p.patch,0);
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='evidence-request').length,1);assert.equal(j.research!.stories.length,8);
});

test('a blocking factual contradiction in the same story card cannot acquire the research precedence',()=>{
 const j=job();j.audit!.checks!.find(c=>c.key==='context_5')!.status='unsupported';
 assert.ok(classifyEditorialFindings(j).some(f=>f.kind==='unusable-story'&&f.storyIds.includes(ilva)));
});

test('a persisted grouped request is recognized per story when only Ilva remains unresolved, without another lookup',async t=>{
 const j=await setup(t);j.editorialRecovery={version:1,patchRequests:0,invalidPatches:0,reserveRequests:0,triedReserves:[],excludedStoryIds:[],decisions:[{
  at:at.toISOString(),action:'evidence-request',beforeSha256:scriptDigest(j.script!),reason:[ilva,j.research!.stories[0].id].sort().join(','),
 }]};
 const p=provider(t,j,{permanent:true});await run(j);ready(j);
 assert.equal(p.web.includes(ilva),false);assert.equal(p.A,1);assert.equal(j.research!.stories.length,7);
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='evidence-request').length,1);
});

test('inconclusive targeted research uses the actual corroborated Mps reserve, then independent A/B on the replacement hash',async t=>{
 const j=await setup(t);reserve(j);const before=structuredClone(j.script!),p=provider(t,j,{permanent:true});await run(j);ready(j);
 assert.deepEqual(p.web,[bollette,ilva]);assert.equal(p.A,2);assert.equal(p.replacement,1);assert.equal(p.patch,0);assert.equal(j.research!.stories.length,8,JSON.stringify(j.editorialRecovery!.decisions));
 assert.ok(!j.research!.stories.some(s=>s.id===ilva)&&j.research!.stories.some(s=>s.id===mps));assert.notEqual(p.hashes[0],p.hashes[1]);
 for(const s of before.sentences.filter(s=>s.storyId!==ilva))assert.ok(j.script!.sentences.some(v=>JSON.stringify(v)===JSON.stringify(s)));
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='evidence-request').length,1);
});

test('without a reserve, an unresolved Ilva is excluded locally while the other seven stories survive',async t=>{
 const j=await setup(t),before=structuredClone(j.script!),p=provider(t,j,{permanent:true});await run(j);ready(j);
 assert.deepEqual(p.web,[bollette,ilva]);assert.equal(p.replacement,0);assert.equal(p.A,2);assert.equal(j.research!.stories.length,7);
 assert.deepEqual(j.script!.sentences,before.sentences.filter(s=>s.storyId!==ilva));
});

test('mixed findings: Ilva research, another card patch and a third unusable story each use the existing recovery',async t=>{
 const j=await setup(t);j.script!.cards![0].context='Il testo del cartello è incompleto mentre.';
 const hash=scriptDigest(j.script!);j.audit!.scriptSha256=hash;j.audit!.freshness!.scriptSha256=hash;
 j.audit!.checks!.find(c=>c.key==='context_0')!.status='unverifiable';j.audit!.checks!.find(c=>c.key==='context_0')!.evidence='Cartello incompleto.';
 const other=j.audit!.freshness!.checks.find(c=>c.storyId===j.research!.stories[1].id)!;other.status='stale';
 j.audit!.freshness!.issues.push(`${other.storyId}: stale — stato non più ammissibile nella prova controllata`);j.audit!.issues=[...j.audit!.freshness!.issues];
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,at);
 const p=provider(t,j,{mixed:true});await run(j);ready(j);
 assert.equal(p.web.filter(id=>id===ilva).length,1);assert.equal(p.patch,1);assert.ok(j.research!.stories.some(s=>s.id===ilva));
 assert.equal(j.research!.stories.some(s=>s.id===other.storyId),false);assert.ok(p.order.indexOf('web:'+ilva)<p.order.indexOf('patch'));
 assert.equal(j.script!.cards![0].context,real.script.cards![0].context);
});

test('a genuine final coverage failure still blocks and preserves the last consultable draft',async t=>{
 const j=await setup(t);subset(j,[ilva]);const before=structuredClone(j.script),p=provider(t,j,{permanent:true});await run(j);
 assert.equal(j.state,'blocked');assert.equal(p.web.filter(id=>id===ilva).length,1);assert.equal(p.A,1);assert.deepEqual(j.script,before);
 assert.ok(j.issues.length);assert.equal(j.audit!.passed,false);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
});

test('a provider failure during the required renewal remains global and cannot admit or replace the story',async t=>{
 const j=await setup(t),before=structuredClone(j.script),p=provider(t,j,{renewFails:true});
 await assert.rejects(run(j),/credit|quota/i);assert.deepEqual(j.script,before);assert.equal(p.A,0);assert.equal(p.replacement,0);assert.equal(j.audit!.passed,false);
 assert.equal(recoveryState(j).decisions.filter(d=>d.action==='evidence-request').length,1);assert.equal(j.textApproval,undefined);
});
