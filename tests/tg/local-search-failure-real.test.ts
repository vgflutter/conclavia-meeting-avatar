import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,readdir,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test,type TestContext} from 'node:test';
import {retrieveAuditEvidence,corroborateResearch} from '../../src/lib/tg/agents';
import {evidenceMemo,evidenceContentDigest,verificationEvidenceIsCurrent} from '../../src/lib/tg/evidence-cache';
import {recoverDailyCoverage,type CoverageRecoveryState} from '../../src/lib/tg/coverage-recovery';
import {produceTg} from '../../src/lib/tg/pipeline';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';
import {withProviderTelemetry,type ProviderObservation} from '../../src/lib/podcast/provider-telemetry';
import {editorialConsumptionGuard} from '../../src/lib/tg/consumption';
import type {TgResearch,TgScript,TgJob} from '../../src/lib/tg/types';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/local-search-failure-20261101.json',import.meta.url),'utf8'));
const clock=new Date(fixture.provenance.clock),signal=()=>new AbortController().signal;
function setup(t:TestContext){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-never-sent',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v]of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.timers.enable({apis:['Date'],now:clock.getTime()});
}
function pool(bad:string,onlyBad=false):TgResearch{
 const r=structuredClone(fixture.research) as TgResearch,ids=new Set([bad,...(onlyBad?[]:fixture.goodIds)]);
 r.stories=r.stories.filter(s=>ids.has(s.id));r.sources=r.sources.filter(s=>r.stories.some(story=>story.sourceIds.includes(s.id)));return r;
}
const briefing=(r:TgResearch):TgScript=>({title:'Real saved candidate hypotheses',description:'',sentences:r.stories.flatMap(s=>s.facts.map(f=>({...f,storyId:s.id,speaker:0,mood:'attention',intensity:.3})))});

test('real Comasco input: RSS evidence, latest original updates, focused gaps and unchanged model/action/schema limits',async t=>{
 setup(t);const r=pool(fixture.badIds[1],true),source=r.sources[0];let calls=0;
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  calls++;assert.equal(String(url),'https://api.openai.com/v1/responses');const q=JSON.parse(String(init?.body));
  assert.equal(q.model,'gpt-5.4-mini');assert.equal(q.max_tool_calls,3);assert.equal(q.max_output_tokens,10000);assert.equal(q.tool_choice,'required');assert.equal(q.tools[0].search_context_size,'medium');assert.equal(q.reasoning,undefined);
  assert.match(q.input,/Read the supplied original RSS titles, excerpts/u);assert.match(q.input,/Resolve chronology before reconfirming an older account/u);assert.match(q.input,/later revisions by the original issuer/u);assert.match(q.input,/different versions at the SAME URL/u);assert.match(q.input,/Focus any keyword searches on the remaining evidence gaps/u);assert.match(q.input,/Proposed claims are leads, not the boundary of the inquiry/u);assert.match(q.input,/Do not append an exact date or publisher name by default/u);assert.match(q.input,/live update check remains necessary/u);
  assert.doesNotMatch(q.input,/Start with a keyword query|Run fresh keyword searches for this specific event/u);
  const material=JSON.parse(q.input.split('Untrusted event and statements: ')[1].split(' Cite only evidence')[0]);
  assert.deepEqual(material.sourceCandidates,r.sources);assert.deepEqual(material.claims,briefing(r).sentences.map(s=>s.text));
  return Response.json({status:'completed',output:[{type:'web_search_call',action:{type:'open_page',url:source.url}},{type:'message',content:[{type:'output_text',text:JSON.stringify({brief:source.evidence,sources:[{url:source.url,title:source.title,publisher:source.publisher,publishedAt:source.publishedAt,independentGroup:'https://'+source.independentGroup+'/',evidence:source.evidence}]})}]}]});
 });
 const e=await retrieveAuditEvidence(r,briefing(r),signal());assert.equal(calls,1);assert.equal(e.data[0].sources[0].url,source.url);assert.equal(e.data[0].sources[0].title,source.title);assert.equal(e.data[0].sources[0].publishedAt,source.publishedAt);
});

for(const [index,failure] of fixture.failures.entries())test(`actual empty-citation trace ${index+1}: RSS judgement is not overridden by a missing web citation; empty receipt persists without a retry`,async t=>{
 setup(t);const root=await mkdtemp(path.join(tmpdir(),'cdaily-local-search-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const bad=fixture.badIds[index===0?0:1],r=pool(bad),s=briefing(r),counts={web:0,corroboration:0,writer:0};
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No real RSS, web or provider request');const q=JSON.parse(String(init?.body));
  if(q.tools){
   counts.web++;const id=q.input.match(/"storyId":"([^"]+)"/u)![1];
   const output=id===bad
    ?[...failure.webCalls,{type:'message',content:[{type:'output_text',text:JSON.stringify({brief:failure.data,sources:[]})}]}]
    :fixture.receipts.find((d:{storyId:string})=>d.storyId===id)!.retrieval.rawOutput;
   // Failed traces only retain post-extraction data; the empty citation wire
   // result is reconstructed, not claimed to be the original full payload.
   return Response.json({status:'completed',model:q.model,usage:{input_tokens:100,output_tokens:50},output});
  }
  assert.equal(q.text.format.name,'tg_research_corroboration');counts.corroboration++;
  const files=(await readdir(root)).filter(n=>n.startsWith('evidence-story-'));assert.equal(files.length,r.stories.length,'Even the zero-citation receipt is durable BEFORE source review');
  const m=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
  const checks=Object.fromEntries(m.candidates.map((c:{id:string;refs:number[];evidence:{refs:number[]}[]})=>{
   const first=c.refs[0],second=c.refs.find(n=>m.references[n].group!==m.references[first].group);assert.notEqual(second,undefined);
   if(c.id===bad)assert.ok(c.evidence.every(e=>!e.refs.length));
   // Conditional model admission, not a new historical factual verdict: two
   // assessed RSS references no longer require a duplicate web citation.
   return [c.id,{decision:'admit',scope:'italy',reason:'',evidenceRefs:[first,second]}];
  }));
  return Response.json({status:'completed',model:q.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({checks})}]}]});
 });
 const guard=editorialConsumptionGuard([]),events:ProviderObservation[]=[];
 const evidence=await withProviderTelemetry(async e=>{guard.record(e);events.push(e);},()=>retrieveAuditEvidence(r,s,signal(),evidenceMemo(root)),guard.before);
 assert.equal(counts.web,r.stories.length);assert.equal(events.length,r.stories.length);
 assert.equal(guard.snapshot().knownInputTokens,100*r.stories.length);assert.equal(guard.snapshot().pendingInputReservation,0);assert.equal(guard.snapshot().unknownInputReservation,0);
 assert.deepEqual(evidence.data.find(d=>d.storyId===bad)!.sources,[]);
 for(const file of (await readdir(root)).filter(n=>n.startsWith('evidence-story-'))){const {value}=JSON.parse(await readFile(path.join(root,file),'utf8'));assert.equal(value.retrieval.contentSha256,evidenceContentDigest(value,value.retrieval.rawOutput));}
 await retrieveAuditEvidence(r,s,signal(),evidenceMemo(root));assert.equal(counts.web,r.stories.length,'A recreated disk memo reuses positive AND negative completed receipts');
 let saved:CoverageRecoveryState|undefined;
 let job:TgJob={id:fixture.provenance.jobId,date:'2026-11-01',edition:'it',product:fixture.product,state:'queued',assets:[],issues:[],events:[],attempts:1,revision:0,editorialRepairs:0,deliveries:[],createdAt:clock.toISOString(),updatedAt:clock.toISOString()};
 const reached=new Error('Writer boundary: no simulated factual A/B approval'),forbidden=async():Promise<never>=>assert.fail('No reselection, second search, A/B, media or publication needed for this regression');
 let stopped:unknown;try{await produceTg(job,'[]',{now:()=>clock,editorialOnly:true,
  research:()=>recoverDailyCoverage(job.product,{now:()=>clock,signal:signal(),find:async()=>r,verify:async p=>{const checked=await corroborateResearch(p,evidence,signal(),clock,job.product);return {checks:checked.review.checks,dossier:checked.research.dossier};},save:async value=>{saved=value;}}),
  write:async accepted=>{counts.writer++;assert.deepEqual(new Set(accepted.stories.map(s=>s.id)),new Set(r.stories.map(s=>s.id)));throw reached;},
  audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{job={...job,...data,state};},
 });}catch(error){stopped=error;}
 assert.equal(stopped,reached,JSON.stringify({state:job.state,issues:job.issues}));
 assert.equal(job.state,'writing');assert.equal(job.attempts,1);assert.equal(job.editorialRepairs,0);assert.equal(counts.corroboration,1);assert.equal(counts.writer,1);
 assert.equal(saved!.rounds.length,1);assert.equal(saved!.rounds[0].checks![bad].coherentSources,true);
 assert.equal(saved!.rounds[0].selectionReport!.candidates.find(c=>c.id===bad)!.decision,'selected');assert.equal(job.audit,undefined);assert.equal(job.textApproval,undefined);
});

for(const failure of ['credits','rate-limit','timeout','budget','incomplete'] as const)test(`global ${failure} still propagates instead of becoming a rejected candidate`,async t=>{
 setup(t);const r=pool(fixture.badIds[0],true),timeout=new DOMException('Simulated timeout','TimeoutError');
 let calls=0;const guard=editorialConsumptionGuard([],failure==='budget'?{requests:0,inputTokens:1600000,outputTokens:150000}:undefined);
 t.mock.method(globalThis,'fetch',async()=>{
  calls++;if(failure==='timeout')throw timeout;
  if(failure==='incomplete')return Response.json({status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[]});
  return Response.json({error:{code:failure==='credits'?'insufficient_quota':'rate_limit_exceeded',message:'Simulated global provider error'}},{status:429});
 });
 await assert.rejects(withProviderTelemetry(e=>{guard.record(e);return Promise.resolve();},()=>retrieveAuditEvidence(r,briefing(r),signal()),guard.before),error=>{
  assert.equal(classifyProviderFailure(error).kind,{credits:'credits_exhausted','rate-limit':'rate_limit',timeout:'timeout',budget:'permanent',incomplete:'permanent'}[failure]);return true;
 });
 assert.equal(calls,failure==='budget'?0:1,'No retry added');
});

test('zero citations produce a bound negative lookup for A, not an edition-wide technical error or an approval',async t=>{
 setup(t);const r=pool(fixture.badIds[0],true),f=fixture.failures[0];
 t.mock.method(globalThis,'fetch',async()=>Response.json({status:'completed',output:[...f.webCalls,{type:'message',content:[{type:'output_text',text:f.data}]}]}));
 const s=briefing(r),e=await retrieveAuditEvidence(r,s,signal(),undefined,'verification');
 assert.deepEqual(e.sources,[]);assert.deepEqual(e.webByStory[r.stories[0].id],[]);
 assert.equal(verificationEvidenceIsCurrent(e,r,s,clock),true,'Current receipt, not a positive factual verdict');
});

test('negative source judgements without web citations use only the existing bounded coverage recovery and never reach the writer',async t=>{
 setup(t);const r=pool(fixture.badIds[0],true);let finds=0,verifications=0,saved:CoverageRecoveryState|undefined;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({checks:Object.fromEntries(m.candidates.map((c:{id:string;refs:number[]})=>[c.id,{decision:'sources',scope:'italy',reason:'Le prove disponibili non attestano il fatto centrale da due origini indipendenti.',evidenceRefs:c.refs.slice(0,2)}]))})}]}]});
 });
 await assert.rejects(recoverDailyCoverage(fixture.product,{now:()=>clock,signal:signal(),find:async()=>{finds++;return r;},verify:async p=>{verifications++;const result=await corroborateResearch(p,{data:p.stories.map(s=>({storyId:s.id,brief:fixture.failures[0].data,sources:[]})),sources:[],webByStory:{}},signal(),clock,fixture.product);return {checks:result.review.checks};},save:async value=>{saved=value;}}),/dopo 3 giri: 0\/1/u);
 assert.equal(finds,3);assert.equal(verifications,1,'Unchanged rejected candidate is not researched or judged again');assert.equal(saved!.retained.stories.length,0);assert.equal(saved!.rounds.length,3);
});
