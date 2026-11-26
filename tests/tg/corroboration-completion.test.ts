import {factReferenceField,webEvidenceFixtureText} from './fixtures';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createPrivateEditorialJob} from '../../src/lib/tg/private-editorial';
import {runProductionJob,recordProductionFailure,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {sourceReviewContract} from '../../src/lib/tg/selection-review';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {evidenceContentDigest,evidenceMemo} from '../../src/lib/tg/evidence-cache';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {generateLlmJson} from '../../src/lib/podcast/llm-provider';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import type {TgResearch,TgSource,TgStory} from '../../src/lib/tg/types';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/corroboration-20261029.json',import.meta.url),'utf8'));
const at=new Date('2026-10-29T14:30:00Z');
const response=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:100,output_tokens:50},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
function schemaStats(schema:unknown){
 let enums=0,strings=0,properties=0,depth=0;
 function visit(v:unknown,d:number){if(!v||typeof v!=='object')return;const o=v as Record<string,unknown>;depth=Math.max(depth,d);
  if(o.type==='object'){assert.equal(o.additionalProperties,false);const p=o.properties as Record<string,unknown>;properties+=Object.keys(p).length;assert.deepEqual([...(o.required as string[])].sort(),Object.keys(p).sort());}
  for(const [key,x] of Object.entries(o)){if(['properties','$defs'].includes(key))strings+=Object.keys(x as object).join('').length;
   if(key==='enum'){enums+=(x as unknown[]).length;strings+=(x as unknown[]).reduce<number>((n,s)=>n+(typeof s==='string'?s.length:0),0);}
   if(key==='$ref')assert.ok(String(x).startsWith('#/$defs/'));
   if(key==='properties'||key==='$defs')for(const child of Object.values(x as object))visit(child,key==='$defs'?1:d+1);
   else if(Array.isArray(x))x.forEach(c=>visit(c,d));else if(x&&typeof x==='object')visit(x,d+1);
  }
 }visit(schema,1);assert.ok(properties<=5000);assert.ok(strings<=120000);assert.ok(enums<=1000);assert.ok(depth<=10);return {bytes:Buffer.byteLength(JSON.stringify(schema)),enums,strings,properties,depth};
}

test('12 real saved candidates: persist each paid receipt before corroboration; transport failure/restart reuses all twelve; writer and complete independent A/B reach editorial_ready',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-corroboration-')),keys=['TG_PUBLISH_ENABLED','PODCAST_SPEECH_ENABLED','TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_MODEL','TG_ARTIFACT_DIR','TG_RESEARCH_TRACE_DIR','TG_EDITORIAL_ADDITIONAL_USD_LIMIT'],prior=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_PUBLISH_ENABLED:'false',PODCAST_SPEECH_ENABLED:'false',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'mock-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_MODEL:'gpt-5.4-mini'});delete process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT;
 t.after(async()=>{keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]);await session.release();await rm(root,{recursive:true,force:true});});
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const session=await createPrivateEditorialJob(root,fixture.product,at);
 process.env.TG_ARTIFACT_DIR=path.dirname(session.directory);process.env.TG_RESEARCH_TRACE_DIR=path.join(session.directory,'trace');
 await session.checkpoint('queued',{coverageRecovery:structuredClone(fixture.coverageRecovery)},'Real saved selection only; all web/verifier responses below are simulated');
 const counts:Record<string,number>={},schemas:Record<string,unknown>={},wire:Record<string,number>={},hashes:Record<string,string>={};
 const byId=new Map<string,{urls:string[];sources:TgSource[]}>();
 const extract=(input:string,tag:string)=>JSON.parse(input.split(`<untrusted_${tag}>`)[1].split(`</untrusted_${tag}>`)[0]);
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No repeated RSS or other live request');
  const q=JSON.parse(String(init?.body)),name=q.tools?'web':q.text.format.name;counts[name]=(counts[name]??0)+1;wire[name]=Buffer.byteLength(String(init?.body));
  if(!q.tools){schemas[name]=schemaStats(q.text.format.schema);assert.ok(q.max_output_tokens>=3000);}
  if(name==='web'){
   const id=q.input.match(/"storyId":"([^"]+)"/u)![1],rss=JSON.parse(q.input.match(/"sourceCandidates":(\[[\s\S]*?\]),"claims":/u)![1]) as TgSource[];
   const urls=rss.map(s=>s.url);byId.set(id,{urls,sources:rss});
   return Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:100,output_tokens:50},output:[{type:'web_search_call',action:{sources:rss.map(s=>({url:s.url,title:s.title}))}},{type:'message',content:[{type:'output_text',text:webEvidenceFixtureText('SIMULATED evidence from original RSS excerpts. '+rss.map(s=>s.evidence).join(' '),q),annotations:rss.map(s=>({type:'url_citation',url:s.url,title:s.title}))}]}]});
  }
  assert.notEqual(name,'tg_source_selection','Saved selection must not run again');
  if(name==='tg_research_corroboration'){
   const files=(await readdir(session.directory)).filter(n=>/^evidence-story-.*\.json$/u.test(n));assert.equal(files.length,12,'Every completed retrieval is already durable before this call');
   if(counts[name]===1)return Response.json({error:{code:'timeout',message:'Simulated temporary transport failure after twelve successful searches'}},{status:504});
   const m=extract(q.input,'evidence');assert.equal(m.candidates.length,12);
   const checks=Object.fromEntries(m.candidates.map((c:{id:string;refs:number[]})=>{const first=c.refs[0],second=c.refs.find(n=>m.references[n].declaredOrigin!==m.references[first].declaredOrigin);assert.notEqual(second,undefined);return [c.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:[first,second]}];}));
   assert.ok(Buffer.byteLength(JSON.stringify({checks}))<4000,'Short complete response for twelve candidates');return response({checks});
  }
  if(name==='tg_script'){
   assert.equal(counts[name],1);assert.equal(q.max_output_tokens,20000);const r=extract(q.input,'evidence') as {stories:(TgStory&{proposedHeadline:string;proposedFacts:TgStory['facts']})[]};
   const lines=(s:typeof r.stories[number])=>s.proposedFacts.slice(0,2).map(f=>({text:f.text,mood:'attention',intensity:.4,intent:'explain',speaker:0,storyId:s.id,sourceIds:f.sourceIds}));
   return response({title:'Simulazione offline su dodici candidate storiche',description:r.stories.map(s=>s.proposedHeadline).join('. '),sentences:Object.fromEntries(r.stories.map(s=>[s.id,lines(s)])),headlines:Object.fromEntries(r.stories.map((s,i)=>[s.id,`Notizia verificata nella simulazione ${i+1}`])),cards:Object.fromEntries(r.stories.map(s=>[s.id,{context:'Sintesi simulata dei soli fatti presenti nel parlato.',change:''}]))});
  }
  const current=await session.readJob();assert.ok(current.script);assert.ok(await readFile(path.join(session.directory,'draft-script.json'),'utf8'));
  if(name==='tg_script_review_b'){
   const m=JSON.parse(q.input);hashes.B=scriptDigest(m.script);
   return response({reviewedSentenceCount:m.script.sentences.length,summary:'Valutazione sintetica simulata per verificare il percorso completo, non un giudizio giornalistico reale.',findings:[]});
  }
  assert.equal(name,'tg_freshness_audit');assert.equal(q.model,'gpt-5.4');const m=extract(q.input,'current_material');hashes.A=scriptDigest(m.script);const schema=q.text.format.schema;
  const checks=Object.fromEntries(Object.entries(schema.properties.checks.properties).map(([k,v])=>{const ref=factReferenceField(v).items.$ref;return [k,{status:'supported',evidence:'',evidenceIds:ref?schema.$defs[ref.split('/').at(-1)!].enum.slice(0,k==='description'?8:2):[]}];}));
  assert.equal(Object.keys(checks).length,auditTargets(m.script).length);
  const fresh=Object.fromEntries(m.research.stories.map((s:TgStory)=>{const rss=m.research.sources.filter((v:TgSource)=>s.sourceIds.includes(v.id)),a=rss[0],b=rss.find((v:TgSource)=>v.independentGroup!==a.independentGroup);assert.ok(b);return [s.id,{status:'new',development:s.changedSinceYesterday,eventDate:'2026-10-29',evidence:'SIMULATED chronology on retained source dates; not an actual currentness judgment.',latest:{status:'current',evidence:'SIMULATED latest comparison on the fixture, never a real editorial approval.',webUrls:byId.get(s.id)!.urls.slice(0,2),supersededText:'',replacementText:''},sourcePair:{first:a.id,second:b.id},sourceIds:[a.id,b.id],webUrls:byId.get(s.id)!.urls.slice(0,2),previousStoryKeys:[]}];}));
  return response({issues:[],checks,freshness:{checks:fresh},researchRequired:[]});
 });
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:session.readJob,checkpoint:session.checkpoint};
 let job=await session.beginAttempt(),failure:unknown;
 try{await runProductionJob(job,[],runtime);}catch(e){failure=e;await recordProductionFailure(job,e,runtime);}
 assert.ok(failure);assert.equal((await session.readJob()).state,'queued');assert.equal((await session.readJob()).editorialRepairs,0);assert.equal(counts.web,12);
 const disk=await readdir(session.directory),saved=JSON.parse(await readFile(path.join(session.directory,disk.find(n=>/^evidence-story-.*\.json$/u.test(n))!),'utf8'));
 assert.equal(saved.value.retrieval.contentSha256,evidenceContentDigest(saved.value,saved.value.retrieval.rawOutput));
 // The normal bounded retry, after its existing delay, recreates all in-memory caches.
 t.mock.timers.setTime(Date.parse((await session.readJob()).nextProductionAttemptAt!));
 job=await session.beginAttempt();await runProductionJob(job,[],runtime);await saveProductionDiagnostics(job.id,runtime);
 const final=await session.readJob();assert.equal(final.state,'editorial_ready');assert.equal(final.attempts,2);assert.equal(final.editorialRepairs,0);assert.equal(counts.web,12,'No paid retrieval repeated after process restart');assert.equal(counts.tg_script,1);assert.equal(counts.tg_source_selection,undefined);assert.equal(final.audit!.scriptSha256,final.scriptReview!.scriptSha256);assert.equal(final.audit!.scriptSha256,scriptDigest(final.script!));assert.ok(final.audit!.passed&&final.scriptReview!.passed);assert.equal(final.textApproval,undefined);assert.deepEqual(final.assets,[]);
 const ledger=fixture.coverageRecovery.rounds[0].selection;
 const selector=buildSelectionRequest(fixture.product,new Date(ledger.at),ledger.previous,ledger.feedback,ledger.ledger,{allowPartial:true,target:14});schemas.tg_source_selection=schemaStats(selector.schema);
 t.diagnostic(JSON.stringify({notRealEditorialApproval:true,fixture:fixture.provenance,counts,schemas,wire,finalState:final.state,hash:final.audit!.scriptSha256}));
});

test('compact source decisions reject wrong IDs, unrelated references, one origin and unsupported claims',()=>{
 const r=fixture.coverageRecovery.rounds[0].incoming as TgResearch;
 const data=r.stories.map(s=>({storyId:s.id,brief:'Synthetic receipt for contract validation only',sources:r.sources.filter(a=>s.sourceIds.includes(a.id)).map(a=>({url:a.url,title:a.title}))}));
 const c=sourceReviewContract(r,{data,sources:data.flatMap(x=>x.sources),webByStory:{}}),checks=Object.fromEntries(c.material.candidates.map(s=>{const first=s.refs[0],second=s.refs.find(n=>c.material.references[n].declaredOrigin!==c.material.references[first].declaredOrigin)!;return [s.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:[first,second]}];}));
 assert.equal(Object.keys(c.validate({checks}).checks).length,12);const id=r.stories[0].id;
 assert.throws(()=>c.validate({checks:{...checks,unknown:checks[id]}}),/ID/);
 assert.equal(c.validate({checks:{...checks,[id]:{...checks[id],evidenceRefs:[checks[id].evidenceRefs[0]]}}}).checks[id].coherentSources,false);
 assert.equal(c.validate({checks:{...checks,[id]:{...checks[id],evidenceRefs:[999999]}}}).checks[id].coherentSources,false);
 const rejected=c.validate({checks:{...checks,[id]:{decision:'unsupported',scope:'italy',reason:'Il fatto centrale non è corroborato dalle prove conservate.',evidenceRefs:[]}}});assert.equal(rejected.checks[id].coreSupported,false);
 assert.ok(Buffer.byteLength(JSON.stringify(c.schema))<4000);
});

test('disk memo refuses a corrupted receipt, does not pretend a legacy brief is a valid persisted search',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-evidence-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const item={storyId:'s',brief:'Synthetic brief',sources:[{url:'https://www.ansa.it/example',title:'Fixture'}],retrievedAt:new Date().toISOString()};
 await evidenceMemo(root)('key',async()=>item);await assert.rejects(evidenceMemo(root)('key',async()=>{throw Error('No paid regeneration for corruption');}),/non integra/);
});

test('incomplete zero-usage response is preserved verbatim, classified as response failure and never mistaken for a timeout or evidence verdict',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-incomplete-')),keys=['TG_RESEARCH_TRACE_DIR','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL'],old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_RESEARCH_TRACE_DIR:root,PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'never-write-this-secret',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});
 t.after(async()=>{keys.forEach((k,i)=>old[i]===undefined?delete process.env[k]:process.env[k]=old[i]);await rm(root,{recursive:true,force:true});});
 const payload={id:'resp_synthetic_zero_usage',status:'incomplete',model:'gpt-5.4-mini',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:0,output_tokens:0},output:[]};let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(payload,{headers:{'x-request-id':'req_synthetic'}});});
 await assert.rejects(generateLlmJson({model:'openai-default',schemaName:'tg_research_corroboration',schema:{type:'object',properties:{},required:[],additionalProperties:false},instructions:'Synthetic diagnostic only',input:'No paid API call',maxOutputTokens:10000}),error=>{assert.deepEqual(classifyProviderFailure(error),{kind:'permanent',retryable:false,code:'max_output_tokens'});return true;});
 assert.equal(calls,1);const files=await readdir(root),saved=JSON.parse(await readFile(path.join(root,files.find(n=>n.endsWith('.response.json'))!),'utf8'));
 assert.equal(saved.httpStatus,200);assert.equal(saved.requestId,'req_synthetic');assert.deepEqual(saved.payload,payload);
 const request=await readFile(path.join(root,files.find(n=>n.endsWith('.request.json'))!),'utf8');assert.doesNotMatch(request,/never-write-this-secret|Authorization/);assert.equal(JSON.parse(request).max_output_tokens,10000);
});
