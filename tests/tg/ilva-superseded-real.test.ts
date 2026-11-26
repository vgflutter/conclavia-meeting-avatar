import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test,type TestContext} from 'node:test';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {applyEditorialPatch,bindEditorialPatch,patchTargets} from '../../src/lib/tg/editorial-patch';
import {editorialConsumptionLimits} from '../../src/lib/tg/consumption';
import {jobDirectory} from '../../src/lib/tg/artifacts';
import type {TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {targetStoryId} from '../../src/lib/tg/audit-context';
import {independentOrigins} from '../../src/lib/tg/sources';
import {scriptReviewFixture} from './fixtures';
import type {TgAudit,TgFreshnessCheck,TgJob,TgResearch,TgScript,TgStory} from '../../src/lib/tg/types';

type RawCheck={status:'supported'|'unsupported'|'unverifiable';evidence:string;evidenceIds:string[]};
const real=JSON.parse(readFileSync(new URL('./fixtures/ilva-recovery-real-20261109.json',import.meta.url),'utf8')) as {
 provenance:{scriptSha256:string};research:Omit<TgResearch,'stories'>&{stories:(Omit<TgStory,'facts'>&{proposedFacts:TgStory['facts']})[]};
 script:TgScript;writerContext:{storyId:string;brief:string;sources:{url:string}[]}[];
 audit:{checks:Record<string,RawCheck>;researchRequired:string[];freshness:{checks:Record<string,Omit<TgFreshnessCheck,'storyId'>>}};
 evidenceReferences:Record<string,{url:string}>;
};
const archived=JSON.parse(readFileSync(new URL('./fixtures/card-recovery-real-20261109.json',import.meta.url),'utf8')) as {job:TgJob};
const actual=JSON.parse(readFileSync(new URL('./fixtures/ilva-superseded-real-20261109.json',import.meta.url),'utf8')) as {audit:TgAudit;dossier:TgEvidenceStory[]};
const immutable=JSON.stringify(real),at=new Date('2026-11-09T09:28:32.000Z');
const ilva='c_607ad375ec1821291c6d842f';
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
 j.audit=structuredClone(actual.audit);j.research.dossier=[...(j.research.dossier??[]),...structuredClone(actual.dossier)];
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research,j.script,at);
 j.editorialRecovery=undefined;j.editorialRepairs=0;j.issues=[...j.audit.issues];j.assets=[];j.deliveries=[];
 delete j.manifest;delete j.textApproval;delete j.approvedAt;delete j.technicalFailure;delete j.finalReview;delete j.review;
 return j;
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

const updated='Dopo la scadenza di mezzanotte sono arrivate due offerte per l’ex Ilva, da Jindal e Arvedi, secondo le nuove fonti consultate.';
const freshSources=[
 {url:'https://www.ansa.it/collaudo/ex-ilva-offerte',title:'Ex Ilva: due offerte dopo la scadenza',publisher:'ANSA',publishedAt:'2026-11-09T09:07:00Z',evidence:'Synthetic dated agency passage for the offline test: two offers received from Jindal and Arvedi after the deadline.',independentGroup:'https://www.ansa.it'},
 {url:'https://www.rainews.it/collaudo/ex-ilva-offerte',title:'Ex Ilva: offerte Jindal e Arvedi',publisher:'RaiNews',publishedAt:'2026-11-09T09:10:00Z',evidence:'Synthetic separately reported dated passage for the offline test: Jindal and Arvedi submitted two offers after the deadline.',independentGroup:'https://www.rainews.it'},
];
/** Real production adapters, synthetic provider decisions. These tests establish
 * routing/bindings/termination, not actual independent reporting or accuracy. */
function provider(t:TestContext,j:TgJob,options:{insufficient?:boolean;noop?:boolean;obsolete?:boolean}={}){
 const counts={web:[] as string[],A:0,B:0,patch:0,corroboration:0,hashes:[] as string[],order:[] as string[]};
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body));
  const response=(data:unknown)=>Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  if(q.tools){
   const id=q.input.match(/"storyId":"([^"]+)"/u)![1];counts.web.push(id);counts.order.push('web');
   const structured=!!q.text?.format;
   const sources=id===ilva?freshSources:j.research!.sources.filter(s=>j.research!.stories.find(v=>v.id===id)!.sourceIds.includes(s.id)).slice(0,2);
   const text=structured?JSON.stringify({brief:updated,sources}):sources.map(s=>s.evidence+' '+s.url).join('\n');
   return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{type:'search',sources:sources.map(s=>({url:s.url}))}},{type:'message',content:[{type:'output_text',text}]}]});
  }
  const name=q.text.format.name;
  if(name==='tg_research_corroboration'){
   counts.corroboration++;counts.order.push('corroboration');
   const m=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
   assert.deepEqual(m.candidates.map((c:{id:string})=>c.id),[ilva]);
   const refs=Object.entries(m.references as Record<string,{url:string}>).filter(([,v])=>freshSources.some(s=>s.url===v.url)).map(([id])=>Number(id));
   return response({checks:{[ilva]:{decision:options.obsolete?'stale':options.insufficient?'sources':'admit',scope:'italy',reason:options.obsolete?'This event is no longer relevant to the current edition in the controlled test.':options.insufficient?'The supplied passages do not establish two independent reporting origins for the updated central occurrence.':'',evidenceRefs:options.insufficient?refs.slice(0,1):refs}}});
  }
  if(name==='tg_editorial_patch'){
   counts.patch++;counts.order.push('patch');const m=JSON.parse(q.input);
   const changes=m.targets.map((v:{target:string;before:string})=>({target:v.target,after:options.noop?v.before:v.target==='sentence_15'?updated:v.before.replace(actual.audit.freshness!.checks.find(v=>v.storyId===ilva)!.latest!.supersededText,updated)}));
   return response({baseSha256:m.baseSha256,changes});
  }
  if(name==='tg_script_review_b'){
   counts.B++;const m=JSON.parse(q.input);return response({reviewedSentenceCount:m.script.sentences.length,summary:'Synthetic independent B for recovery testing only.',findings:[]});
  }
  assert.equal(name,'tg_freshness_audit','No full writer, selector, enrichment, replacement or media');counts.A++;counts.order.push('A');
  const m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  const r=m.research as TgResearch,s=m.script as TgScript;counts.hashes.push(scriptDigest(s));
  if(r.stories.some(v=>v.id===ilva)){
   assert.equal(s.sentences.find(v=>v.storyId===ilva)!.text,updated);
   assert.ok(m.liveEvidence.data.some((v:{storyId:string;brief:unknown})=>v.storyId===ilva&&JSON.stringify(v.brief).includes('due offerte')));
  }
  const refs=m.evidenceReferences as Record<string,{url:string;webFor:string[]}>;
  const checks=Object.fromEntries(Object.keys(q.text.format.schema.properties.checks.properties).map(key=>{
   const id=targetStoryId(s,key),evidenceIds=Object.entries(refs).filter(([,v])=>!id||v.webFor.includes(id)).slice(0,2).map(([id])=>id);
   return [key,{status:'supported',evidence:'',evidenceIds}];
  }));
  const fresh=Object.fromEntries(r.stories.map(story=>{
   const sources=r.sources.filter(v=>story.sourceIds.includes(v.id)),first=story.id===ilva?sources.find(v=>v.url===freshSources[0].url)!:sources[0],second=story.id===ilva?sources.find(v=>v.url===freshSources[1].url)!:sources.find(v=>independentOrigins(first,v))!;
   const webUrls=Object.entries(refs).filter(([,v])=>v.webFor.includes(story.id)).slice(0,4).map(([id])=>id);
   return [story.id,{status:'update',eventDate:'2026-11-09',development:story.changedSinceYesterday,evidence:'Controlled fresh comparison, not real factual approval.',sourcePair:{first:first.id,second:second.id},sourceIds:[first.id,second.id],webUrls,previousStoryKeys:[],latest:{status:'current',evidence:'Controlled latest comparison for this regression.',webUrls,supersededText:'',replacementText:''}}];
  }));
  return response({checks,issues:[],freshness:{checks:fresh},researchRequired:[]});
 });return counts;
}
const run=(j:TgJob)=>runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});}});
function ready(j:TgJob){assert.equal(j.state,'editorial_ready',j.issues.join('; '));assert.ok(j.audit!.passed&&j.scriptReview!.passed);assert.equal(j.audit!.scriptSha256,scriptDigest(j.script!));assert.equal(j.scriptReview!.scriptSha256,j.audit!.scriptSha256);assert.equal(j.approvedAt,undefined);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);}

test('actual renewed Ilva: stale plus superseded and exact replacement is locally repairable, never already approved',()=>{
 const j=job(),f=classifyEditorialFindings(j);assert.ok(f.some(v=>v.kind==='local-text'&&v.targets.includes('sentence_15')&&v.storyIds.includes(ilva)));assert.ok(!f.some(v=>v.kind==='unusable-story'&&v.storyIds.includes(ilva)));assert.equal(j.audit!.passed,false);
});
for(const fault of ['no-update','no-evidence','different-copy','research-pending','obsolete'] as const)test(`no repair precedence with ${fault}`,()=>{
 const j=job(),c=j.audit!.freshness!.checks.find(c=>c.storyId===ilva)!;
 if(fault==='no-update')c.latest!.replacementText='';if(fault==='no-evidence')c.latest!.webUrls=[];if(fault==='different-copy')c.latest!.supersededText='Not a passage in this script';if(fault==='research-pending')j.audit!.researchRequired=[ilva];if(fault==='obsolete')c.latest!.status='current';
 assert.ok(classifyEditorialFindings(j).some(f=>f.kind==='unusable-story'&&f.storyIds.includes(ilva)));
});
test('real runner recorroborates only Ilva, patches facts and admitted references, then obtains independent A/B on the new hash',async t=>{
 const j=await setup(t),before=structuredClone(j.script!),oldStory=structuredClone(j.research!.stories.find(v=>v.id===ilva)!),p=provider(t,j);await run(j);ready(j);
 assert.equal(p.corroboration,1);assert.equal(p.patch,1);assert.equal(p.A,1);assert.equal(p.B,1);assert.equal(j.editorialRepairs,1);
 assert.deepEqual(p.web,[ilva],'The seven recent independent receipts are reused; the corroborated fresh update also retains its retrieval clock');
 assert.ok(p.order.indexOf('corroboration')<p.order.indexOf('patch')&&p.order.indexOf('patch')<p.order.indexOf('A'));
 assert.notEqual(scriptDigest(j.script!),scriptDigest(before));
 const story=j.research!.stories.find(v=>v.id===ilva)!;assert.equal(story.importance,oldStory.importance);assert.equal(story.id,oldStory.id);
 const changed=j.script!.sentences.find(v=>v.storyId===ilva)!;assert.equal(changed.text,updated);assert.ok(changed.sourceIds.some(v=>v.startsWith('web_')));
 for(const [i,s]of before.sentences.entries())if(s.storyId!==ilva)assert.deepEqual(j.script!.sentences[i],s);
 for(const d of actual.dossier.filter(v=>v.storyId!==ilva))assert.ok(j.research!.dossier!.some(v=>v.retrieval!.id===d.retrieval!.id&&v.retrievedAt===d.retrievedAt));
});
for(const failure of ['insufficient','obsolete','noop'] as const)test(`a ${failure} local update uses exclusion, not unconditional admission or a global stop`,async t=>{
 const j=await setup(t),p=provider(t,j,{[failure]:true});await run(j);ready(j);
 assert.equal(j.research!.stories.some(v=>v.id===ilva),false);assert.equal(j.research!.stories.length,7);assert.equal(j.script!.sentences.some(v=>v.storyId===ilva),false);
 assert.ok(p.corroboration>=1);assert.equal(p.patch,failure==='noop'?2:0);assert.equal(p.A,1);assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='story-excluded').length,1);
});
test('budget exhausted remains global: no patch, no admission, no reset of prior consumption',async t=>{
 const j=await setup(t),p=provider(t,j),limit=editorialConsumptionLimits();
 await writeFile(jobDirectory(j.id)+'/provider-calls.jsonl',JSON.stringify({kind:'provider',operation:'tg_script',inputTokens:limit.inputTokens,outputTokens:1,ok:true})+'\n').catch(async e=>{if(e.code!=='ENOENT')throw e;const {mkdir}=await import('node:fs/promises');await mkdir(jobDirectory(j.id),{recursive:true});await writeFile(jobDirectory(j.id)+'/provider-calls.jsonl',JSON.stringify({kind:'provider',operation:'tg_script',inputTokens:limit.inputTokens,outputTokens:1,ok:true})+'\n');});
 const before=structuredClone(j.script);await assert.rejects(run(j),/Budget tecnico editoriale/);assert.equal(p.web.length,0);assert.equal(p.patch,0);assert.deepEqual(j.script,before);assert.equal(j.audit!.passed,false);
});
test('reference binding remains locked to sources admitted for this story; raw LLM cannot attach IDs',()=>{
 const j=job(),index=j.script!.sentences.findIndex(v=>v.storyId===ilva),target=`sentence_${index}`;
 const raw={baseSha256:scriptDigest(j.script!),changes:[{target,after:updated,sourceIds:['invented']}]};
 const bound=bindEditorialPatch(j.script!,raw,patchTargets(j.script!));assert.equal(bound.changes[0].sourceIds,undefined);
 assert.throws(()=>applyEditorialPatch(j.script!,{...bound,changes:[{...bound.changes[0],sourceIds:[...j.script!.sentences[index].sourceIds,'invented']}]},j.product,j.research!),/non corroborati/);
 const other=j.research!.sources.find(v=>!j.research!.stories.find(v=>v.id===ilva)!.sourceIds.includes(v.id))!;
 assert.throws(()=>applyEditorialPatch(j.script!,{...bound,changes:[{...bound.changes[0],sourceIds:[...j.script!.sentences[index].sourceIds,other.id]}]},j.product,j.research!),/non corroborati/);
 assert.throws(()=>applyEditorialPatch(j.script!,{...bound,changes:[{...bound.changes[0],sourceIds:[]}]},j.product,j.research!),/non corroborati/);
});
