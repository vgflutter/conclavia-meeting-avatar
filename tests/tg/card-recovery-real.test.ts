import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {withProviderTelemetry} from '../../src/lib/podcast/provider-telemetry';
import {dailyOpenAiRetry} from '../../src/lib/tg/technical-retry';
import {patchEdition} from '../../src/lib/tg/agents';
import {applyEditorialPatch,patchRequestTargets,editorialPatchSchema,canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import {scriptReviewFixture} from './fixtures';
import type {TgJob,TgScript} from '../../src/lib/tg/types';
const real=JSON.parse(readFileSync(new URL('./fixtures/card-recovery-real-20261109.json',import.meta.url),'utf8')) as {job:TgJob;patches:{targets:{target:string;before:string;issues:string[]}[];output:{baseSha256:string;changes:{target:string;after:string}[]}}[]};
const context='La Consob ha approvato il documento e il prospetto dell’Opas di Intesa Sanpaolo su Mps.';
const change='Secondo Adnkronos, l’offerta va dal 24 novembre al 22 gennaio 2027, salvo proroghe.';
const issues=real.job.issues;
const fixed=(s:TgScript)=>({baseSha256:scriptDigest(s),changes:[{target:'context_5',before:s.cards![5].context,after:context},{target:'change_5',before:s.cards![5].change,after:change}]});
function env(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'};
 const old=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(()=>{for(const[k,v]of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
}
const answer=(data:unknown,inputTokens=10,model='gpt-5.4-mini')=>Response.json({status:'completed',model,usage:{input_tokens:inputTokens,output_tokens:10},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
const forbidden=async():Promise<never>=>assert.fail('No real API, selector, enrichment, corroboration, writer or media');
function runnerFixture(){
 const j=structuredClone(real.job);
 // Controlled test verdict on a punctuation-compliant but semantically broken
 // card: A must still reject it; no historical verdict is relabelled a pass.
 j.script!.cards![5].context=real.patches[0].targets.find(t=>t.target==='context_5')!.before;j.script!.cards![5].change=real.patches[0].targets.find(t=>t.target==='change_5')!.before;
 j.audit!.scriptSha256=scriptDigest(j.script!);j.scriptReview=scriptReviewFixture(j.product,j.date,j.research!,j.script!,new Date(j.audit!.checkedAt));
 j.editorialRecovery={version:1,patchRequests:0,invalidPatches:0,reserveRequests:0,triedReserves:[],excludedStoryIds:[],decisions:[]};
 return j;
}

test('the five real outputs explain two no-ops and three ineffective changes; captured history is not rewritten',()=>{
 assert.equal(real.patches.length,5);
 const unchanged=real.patches.map(p=>p.output.changes.every(c=>c.after===p.targets.find(t=>t.target===c.target)!.before));
 assert.deepEqual(unchanged,[true,false,false,false,true]);
 assert.equal(real.job.editorialRecovery!.invalidPatches,2);assert.equal(real.job.editorialRecovery!.patchRequests,5);
 assert.equal(real.job.editorialRecovery!.decisions.filter(d=>d.action==='patch-applied').length,3);
 assert.equal(real.job.audit!.passed,false);assert.equal(real.job.audit!.scriptSha256,scriptDigest(real.job.script!));
});

test('whole card replacement preserves speech, bindings and all unrelated fields and cannot inherit A/B',()=>{
 const j=structuredClone(real.job),before=JSON.stringify(j),s=j.script!,allowed=patchRequestTargets(s,issues);
 const q=editorialPatchSchema(s,allowed);for(const branch of q.properties.changes.items.anyOf)assert.ok(branch.properties.after.pattern);
 const patched=applyEditorialPatch(s,fixed(s),j.product,j.research!,allowed.map(t=>t.target));
 assert.deepEqual(patched.sentences,s.sentences);assert.deepEqual(patched.headlines,s.headlines);assert.equal(patched.description,s.description);
 assert.deepEqual(patched.cards!.filter((_,i)=>i!==5),s.cards!.filter((_,i)=>i!==5));assert.equal(patched.cards![5].storyId,s.cards![5].storyId);
 assert.notEqual(scriptDigest(patched),j.audit!.scriptSha256);assert.notEqual(scriptDigest(patched),j.scriptReview!.scriptSha256);
 assert.equal(canResumeEditorial(j),true,'Existing assisted-resume state remains eligible; counters are not reset');
 assert.equal(JSON.stringify(j),before);
});

test('a changed but still unfinished card is rejected atomically instead of consuming an editorial correction',()=>{
 const j=real.job,s=j.script!,before=JSON.stringify(s);
 for(const target of ['context_5','change_5']){
  const p=fixed(s);p.changes.find(c=>c.target===target)!.after='Una frase che si interrompe mentre';
  assert.throws(()=>applyEditorialPatch(s,p,j.product,j.research!),new RegExp(target+': frase completa'));
 }
 assert.equal(JSON.stringify(s),before);
});

for(const mode of ['unchanged','omitted','whitespace','partial'] as const)test(`actual patch adapter rejects ${mode} defective card even if another field changed`,async t=>{
 env(t);const j=structuredClone(real.job),s=j.script!;let calls=0;
 if(mode==='whitespace')s.cards![5].context='La Consob ha approvato il prospetto.';
 t.mock.method(globalThis,'fetch',async()=>{
  calls++;const p=fixed(s);
  if(mode==='omitted')p.changes=p.changes.filter(c=>c.target!=='context_5');
  else p.changes[0].after=mode==='unchanged'?s.cards![5].context:mode==='whitespace'?' '+s.cards![5].context+' ':'Una frase lasciata a metà';
  return answer(p);
 });
 await assert.rejects(patchEdition(j.product,j.research!,s,issues,new AbortController().signal,j.date),/senza modifiche effettive|frase completa/);
 assert.equal(calls,1,'No internal retry added');
});

test('actual adapter requests whole fields, accepts a complete rewrite and never derives edit permission from failure feedback',async t=>{
 env(t);const j=real.job,s=j.script!;let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input);
  assert.deepEqual(m.targets.map((t:{target:string})=>t.target),['context_5','change_5']);
  assert.ok(m.targets.every((t:{replacement:string})=>t.replacement.includes('entire authorized field')));
  assert.ok(m.readOnlyContext.some((t:{target:string;before:string})=>t.target==='sentence_15'&&t.before.includes('Consob')));
  assert.ok(m.research.retrievedContext.length);assert.equal(m.rejectedPatch.length,1);
  assert.equal(q.model,'gpt-5.4-mini');assert.equal(q.max_output_tokens,6000);return answer(fixed(s));
 });
 const patched=await patchEdition(j.product,j.research!,s,[...issues,'Patch precedente non applicata: Campo non autorizzato title; non ripetere.'],new AbortController().signal,j.date);
 assert.equal(calls,1);assert.equal(patched.cards![5].context,context);assert.equal(patched.cards![5].change,change);assert.equal(patched.title,s.title);
});

test('the 27 November patch anomaly retries the same request on Sol without an editorial rejection',async t=>{
 env(t);const j=structuredClone(real.job),script=j.script!,research=j.research!;
 const context=research.dossier!.find(entry=>entry.storyId===script.cards![5].storyId)!;
 context.brief+=' Contesto documentato per il test del trasporto.'.repeat(3200);
 const bodies:string[]=[],models:string[]=[],billedModels:string[]=[],delays:number[]=[];
 let time=Date.parse(j.audit!.checkedAt);
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const {model,...body}=JSON.parse(String(init?.body));
  models.push(model);bodies.push(JSON.stringify(body));
  assert.ok(Buffer.byteLength(body.input)>=128*1024);
  return bodies.length===1?answer({changes:[{target:'description',after:']'}]},166):answer(fixed(script),69_000,model);
 });
 const retry=dailyOpenAiRetry(undefined,async event=>{
  assert.equal(event.operation,'tg_editorial_patch');
  assert.equal(event.failure.code,'daily_patch_input_anomaly');
 },{now:()=>time,wait:async ms=>{delays.push(ms);time+=ms;}});
 const patched=await withProviderTelemetry(async()=>{},()=>patchEdition(j.product,research,script,issues,new AbortController().signal,j.date),meta=>{billedModels.push(meta.model);},undefined,retry);
 assert.deepEqual(models,['gpt-5.4-mini','gpt-6.1-sol']);
 assert.deepEqual(billedModels,models);
 assert.equal(bodies.length,2);assert.equal(bodies[0],bodies[1]);assert.deepEqual(delays,[30_000]);
 assert.equal(patched.cards![5].context,fixed(script).changes[0].after);
});

test('existing runner feeds back the failed no-op once, retains counters and requires new A/B on the corrected hash',async t=>{
 env(t);const j=runnerFixture(),now=new Date(j.audit!.checkedAt);
 const oldHash=scriptDigest(j.script!),repairs=j.editorialRepairs!;let calls=0,checks=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const m=JSON.parse(JSON.parse(String(init?.body)).input);calls++;
  if(calls===1)return answer({baseSha256:oldHash,changes:[{target:'context_5',after:j.script!.cards![5].context},{target:'change_5',after:j.script!.cards![5].change}]});
  assert.equal(calls,2);assert.ok(m.rejectedPatch[0].includes('senza modifiche effettive'));return answer(fixed(j.script!));
 });
 await produceTg(j,'[]',{editorialRecovery:true,editorialOnly:true,editorialReady:async()=>{},now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  patch:(r,s,f)=>patchEdition(j.product,r,s,f,new AbortController().signal,j.date),
  checkpoint:async(state,data)=>{Object.assign(j,data,{state});},
  verifyPair:async(r,s)=>{checks++;assert.equal(j.audit,undefined);assert.equal(j.scriptReview,undefined);assert.equal(s.cards![5].context,context);assert.notEqual(scriptDigest(s),oldHash);
   return {audit:{...real.job.audit!,passed:true,issues:[],researchRequired:[],checks:[],scriptSha256:scriptDigest(s),checkedAt:now.toISOString(),freshness:{...structuredClone(real.job.audit!.freshness!),researchSha256:researchDigest(r),scriptSha256:scriptDigest(s)}},scriptReview:scriptReviewFixture(j.product,j.date,r,s,now)};
  }});
 assert.equal(calls,2);assert.equal(checks,1);assert.equal(j.editorialRecovery!.invalidPatches,1);assert.equal(j.editorialRepairs,repairs+1);assert.equal(j.state,'editorial_ready',JSON.stringify(j.issues));
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.approvedAt,undefined);assert.equal(j.textApproval,undefined);assert.deepEqual(j.assets,[]);
});

test('two ineffective responses stop through the existing limit without repeating an identical request or approving',async t=>{
 env(t);const j=runnerFixture(),now=new Date(j.audit!.checkedAt);
 const before=scriptDigest(j.script!),repairs=j.editorialRepairs;const inputs:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{inputs.push(JSON.parse(String(init?.body)).input);return answer({baseSha256:before,changes:[{target:'context_5',after:j.script!.cards![5].context},{target:'change_5',after:j.script!.cards![5].change}]});});
 await produceTg(j,'[]',{editorialRecovery:true,editorialOnly:true,editorialReady:async()=>{},now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,verifyPair:forbidden,patch:(r,s,f)=>patchEdition(j.product,r,s,f,new AbortController().signal,j.date),checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(inputs.length,2);assert.notEqual(inputs[0],inputs[1]);assert.equal(j.state,'blocked');assert.equal(j.editorialRepairs,repairs);assert.equal(scriptDigest(j.script!),before);assert.equal(j.editorialRecovery!.invalidPatches,2);
});
