import {factReferenceField} from './fixtures';
import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {createPrivateEditorialJob} from '../../src/lib/tg/private-editorial';
import {runProductionJob,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {auditTargets,scriptDigest,sentenceDigest} from '../../src/lib/tg/editorial';
import {auditIsCurrent} from '../../src/lib/tg/review';
import {freshnessIsCurrent} from '../../src/lib/tg/freshness';
import {qualityFixture} from './fixtures';
import type {TgJob,TgScript} from '../../src/lib/tg/types';
const base=JSON.parse(readFileSync(new URL('./fixtures/budget-partial-b-20261029.json',import.meta.url),'utf8')) as {job:TgJob};
const detail=JSON.parse(readFileSync(new URL('./fixtures/detail-resolution-20261029.json',import.meta.url),'utf8'));
const dossier=JSON.parse(readFileSync(new URL('./fixtures/complete-recovery-dossier-20261029.json',import.meta.url),'utf8'));
const at=new Date(dossier.provenance.referenceTime);
function setup(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only',PODCAST_OPENAI_MODEL:'gpt-5.4',TG_RESEARCH_MODEL:'gpt-5.4',TG_PUBLISH_ENABLED:'false',PODCAST_SPEECH_ENABLED:'false',TG_EDITORIAL_ONLY:'true'};
 const keys=[...Object.keys(values),'TG_ARTIFACT_DIR','TG_EDITORIAL_ADDITIONAL_USD_LIMIT','TG_RESEARCH_TRACE_DIR'],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 Object.assign(process.env,values);delete process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT;delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>Object.entries(old).forEach(([k,v])=>v===undefined?delete process.env[k]:process.env[k]=v));
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 return {...structuredClone(base.job),...structuredClone(detail.jobDelta)} as TgJob;
}
function patch(s:TgScript){return {baseSha256:scriptDigest(s),changes:[
 {target:'sentence_8',before:s.sentences[8].text,after:'Per i trasporti le indicazioni restano discordanti: il perimetro effettivo delle adesioni non è ancora chiarito.'},
 {target:'change_2',before:s.cards![2].change,after:''},
 {target:'context_4',before:s.cards![4].context,after:s.sentences[15].text},
]};}
const response=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4-2026-03-05',usage:{input_tokens:10,output_tokens:5},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});

for(const failFinal of [false,true])test(`full real-runner/private-file regression: negative A/B → coordinated patch → current final A/B → ${failFinal?'safe block':'manual gate and full export'}`,async t=>{
 const started=performance.now(),original=setup(t),originalBytes=JSON.stringify(original),root=await mkdtemp(path.join(tmpdir(),'cdaily-complete-regression-'));
 let release=async()=>{};t.after(async()=>{await release();await rm(root,{recursive:true,force:true});});
 const session=await createPrivateEditorialJob(root,original.product,at);release=session.release;
 await session.checkpoint('queued',{research:structuredClone(original.research),script:structuredClone(original.script)},'Frozen 29 October inputs in isolated offline regression, not production');
 const initial=await session.beginAttempt();process.env.TG_ARTIFACT_DIR=path.dirname(session.directory);
 await writeFile(path.join(session.directory,'evidence-dossier.json'),JSON.stringify(dossier.evidenceDossier));
 const events:{op:string;phase:'initial'|'final';scriptSha256?:string}[]=[],pairedHashes={A:[] as string[],B:[] as string[]},aSentenceHashes:string[]=[];
 let patched=false,patchCalls=0,webCalls=0;const strikeId=initial.script!.sentences[8].storyId;
 const originalWeb=Object.fromEntries(dossier.evidenceDossier.map((d:{storyId:string;latestSourceUrls?:string[];sources:{url:string}[]})=>[d.storyId,(d.latestSourceUrls??d.sources.map(s=>s.url)).slice(0,4)])) as Record<string,string[]>;
 const globalUrls=new Set(dossier.evidenceDossier.flatMap((d:{sources:{url:string}[]})=>d.sources.map(s=>s.url)));
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','Every possible provider call is intercepted locally');
  const q=JSON.parse(String(init?.body)),phase=patched?'final' as const:'initial' as const;
  if(q.tools){
   webCalls++;
   const id=original.research!.stories.find(s=>q.input.includes(`"storyId":"${s.id}"`))!.id;
   if(patched)assert.equal(id,strikeId,'After correction only the explicitly requested story refreshes');
   events.push({op:'web',phase});
   const d=dossier.evidenceDossier.find((d:{storyId:string})=>d.storyId===id),urls=originalWeb[id];
   return Response.json({status:'completed',model:'gpt-5.4-2026-03-05',usage:{input_tokens:10,output_tokens:5},output:[{type:'web_search_call',action:{sources:urls.map(url=>({url,title:'Synthetic retrieval of retained fixture evidence'}))}},{type:'message',content:[{type:'output_text',text:String(d.brief)+' '+urls.join(' '),annotations:urls.map(url=>({type:'url_citation',url,title:'Offline fixture source'}))}]}]});
  }
  const name=q.text?.format?.name;events.push({op:name,phase});
  assert.ok(['tg_independent_audit','tg_freshness_audit','tg_script_review_b','tg_editorial_patch'].includes(name),'No selection, writer, reserve or media generation permitted');
  if(name==='tg_editorial_patch'){
   patchCalls++;assert.equal(patchCalls,1,'One coordinated correction only');
   assert.equal(pairedHashes.A.length,1);assert.equal(pairedHashes.B.length,1,'Both initial independent reviews completed before correction');
   const m=JSON.parse(q.input);assert.equal(m.baseSha256,scriptDigest(initial.script!));
   assert.ok(m.targets.some((t:{target:string})=>t.target==='context_4'));assert.ok(m.targets.some((t:{target:string})=>t.target==='change_2'));
   assert.ok(!m.targets.some((t:{target:string})=>t.target==='title'));
   patched=true;return response(patch(initial.script!));
  }
  if(name==='tg_script_review_b'){
   const m=JSON.parse(q.input);
   assert.doesNotMatch(q.input,/checkedStoryClaims|researchRequired/,'B does not receive A verdicts');
   const sha=sentenceDigest(m.script.sentences);pairedHashes.B.push(sha);
   const quality=qualityFixture();
   if(!patched)quality.contextRelevance={passed:false,reason:original.scriptReview!.quality!.contextRelevance.reason,clauseIndices:[8]};
   return response({issues:patched?failFinal?['Synthetic unscoped final impartiality failure; never approve.']:[]:[original.scriptReview!.issues[0]],quality,checks:{coherence:true,impartiality:!patched||!failFinal,opening:true,closing:true,coverage:patched},clauses:Object.fromEntries(m.script.sentences.map((_:unknown,i:number)=>[`sentence_${i}`,{content:patched||i!==8,form:true,delivery:true,reason:!patched&&i===8?original.scriptReview!.clauses[8].reason:'Synthetic complete independent B contract check; no actual journalistic approval.'}]))});
  }
  const schema=q.text.format.schema;
  const checks=Object.fromEntries(Object.entries(schema.properties.checks.properties).map(([key,value])=>{
   const p=factReferenceField(value);
   const allowed:string[]=p.items.$ref?schema.$defs[p.items.$ref.split('/').at(-1)!].enum:[];
   const references=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]).evidenceReferences;
   const allowedWeb=allowed.filter(id=>references?.[id]?.webFor.length>0||!references&&globalUrls.has(id)),bad=!patched&&key==='context_4';
   return [key,{status:bad?'unverifiable':'supported',evidence:bad?original.audit!.checks!.find(c=>c.key==='context_4')!.evidence:'Synthetic source-bound factual contract check; not a real factual judgement.',sourceUrls:p.maxItems===0?[]:(allowedWeb.length?allowedWeb:allowed).slice(0,key==='description'?8:1)}];
  }));
  if(name==='tg_freshness_audit'){
   const m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
   const sha=scriptDigest(m.script);pairedHashes.A.push(sha);aSentenceHashes.push(sentenceDigest(m.script.sentences));events.at(-1)!.scriptSha256=sha;
   const fresh=Object.fromEntries(original.audit!.freshness!.checks.map(c=>{
    const bad=!patched&&c.storyId===strikeId,urls=originalWeb[c.storyId];
    return [c.storyId,{...c,webUrls:urls,latest:{...c.latest!,status:bad?'unverifiable':'current',webUrls:urls,evidence:bad?c.latest!.evidence:'Synthetic latest-evidence comparison supports the prudently limited fixture wording.',supersededText:'',replacementText:''}}];
   }));
   return response({issues:[],checks,researchRequired:patched?[]:[strikeId],freshness:{checks:fresh}});
  }
  return response({issues:[],checks});
 });
 const checkpoints:{state:string;sha?:string;a?:boolean;b?:boolean}[]=[];
 const runtime={signal:new AbortController().signal,editorialOnly:true,readJob:session.readJob,checkpoint:async(...args:Parameters<typeof session.checkpoint>)=>{
  const [state,data]=args;checkpoints.push({state,sha:data.script?scriptDigest(data.script):undefined,a:data.audit?.passed,b:data.scriptReview?.passed});await session.checkpoint(...args);
 }};
 await runProductionJob(initial,[],runtime);await saveProductionDiagnostics(initial.id,runtime);
 const final=await session.readJob(),trace=JSON.parse(await readFile(path.join(session.directory,'editorial-consumption.json'),'utf8'));
 assert.equal(final.state,failFinal?'blocked':'editorial_ready',JSON.stringify(final.issues));assert.equal(patchCalls,1);assert.equal(webCalls,8,'Seven archived receipts predate the current factual-policy fingerprint; then only one targeted refresh after correction');
 assert.equal(pairedHashes.A.length,2);assert.equal(pairedHashes.B.length,2);
 assert.deepEqual(aSentenceHashes,pairedHashes.B,'A and B receive the same spoken clauses; B intentionally has no accessories');assert.notEqual(pairedHashes.A[0],pairedHashes.A[1]);assert.equal(pairedHashes.A[1],scriptDigest(final.script!));
 assert.equal(final.audit!.scriptSha256,final.scriptReview!.scriptSha256,'Both complete reports bind the same final package');
 assert.equal(final.audit!.checks!.length,auditTargets(final.script!).length);assert.equal(final.audit!.freshness!.checks.length,7);assert.equal(final.scriptReview!.clauses.length,final.script!.sentences.length);
 assert.equal(freshnessIsCurrent(final,at,[]),true);assert.equal(auditIsCurrent(final,at),!failFinal);
 assert.equal(final.attempts,1);assert.equal(final.editorialRepairs,1);assert.equal(final.editorialRecovery!.patchRequests,1);assert.equal(final.editorialRecovery!.invalidPatches,0);
 assert.equal(final.textApproval,undefined);assert.equal(final.approvedAt,undefined);assert.deepEqual(final.assets,[]);assert.deepEqual(final.deliveries,[]);assert.equal(final.sitePublication,undefined);
 assert.deepEqual(final.research,initial.research);assert.deepEqual(final.script!.sentences.filter((_,i)=>i!==8),initial.script!.sentences.filter((_,i)=>i!==8));assert.deepEqual(final.script!.headlines,initial.script!.headlines);assert.equal(final.script!.description,initial.script!.description);
 const failedPair=checkpoints.findIndex(c=>c.a===false&&c.b===false),corrected=checkpoints.findIndex(c=>c.sha===pairedHashes.A[1]);assert.ok(failedPair>=0&&corrected>failedPair);
 if(!failFinal){
  const text=await readFile(path.join(session.directory,'narration.txt'),'utf8');assert.ok(text.includes(final.script!.sentences[8].text));assert.ok(!text.includes(initial.script!.sentences[8].text));
  for(const file of ['script.json','edition-dossier.md','selection-report.json','social-summary.txt'])assert.ok((await readFile(path.join(session.directory,file),'utf8')).length>0,file);
  assert.equal(trace.manualApprovalPending,true);
 }
 assert.equal(JSON.stringify(original),originalBytes);assert.equal(original.attempts,3,'Exhausted production-job fixture never reset; test owns a separate private session');
 t.diagnostic(JSON.stringify({synthetic:true,realApiCalls:0,actualApiCostUsd:0,wallMs:Math.round(performance.now()-started),mockedProviderCalls:trace.requests,initialAndFinalA:pairedHashes.A,initialAndFinalBSpokenClauses:pairedHashes.B,targetsPerA:final.audit!.checks!.length,clausesPerB:final.scriptReview!.clauses.length,webRefreshes:webCalls,finalState:final.state}));
});
