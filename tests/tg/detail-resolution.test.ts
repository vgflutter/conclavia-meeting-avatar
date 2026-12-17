import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {patchRequestTargets,applyEditorialPatch,editorialPatchSchema,canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {buildScriptReviewRequest,judgeEdition,patchEdition,writeEdition} from '../../src/lib/tg/agents';
import {scriptDigest,validateScript} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {factualAuditIsCurrent} from '../../src/lib/tg/review';
import {scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {produceTg} from '../../src/lib/tg/pipeline';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {DAILY_DETAIL_RESOLUTION_POLICY,disputedNumbersPolicy} from '../../src/lib/tg/narrative-policy';
import type {TgJob,TgScript} from '../../src/lib/tg/types';
const base=JSON.parse(readFileSync(new URL('./fixtures/budget-partial-b-20261029.json',import.meta.url),'utf8')) as {job:TgJob};
const capture=JSON.parse(readFileSync(new URL('./fixtures/detail-resolution-20261029.json',import.meta.url),'utf8'));
function fixture():TgJob{return {...structuredClone(base.job),...structuredClone(capture.jobDelta)};}
const reference=new Date(capture.provenance.referenceTime);
function findings(j:TgJob){return classifyEditorialFindings(j).map(f=>`${f.targets.join(', ')}: ${f.reason}`);}
function correction(s:TgScript){return {baseSha256:scriptDigest(s),changes:[
 {target:'sentence_8',before:s.sentences[8].text,after:'Per i trasporti le indicazioni restano discordanti: il perimetro effettivo delle adesioni non è ancora chiarito.'},
 {target:'change_2',before:s.cards![2].change!,after:''},
 {target:'context_4',before:s.cards![4].context,after:s.sentences[15].text},
]};}
function mockEnvironment(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-fixture-only',PODCAST_OPENAI_MODEL:'gpt-5.4'};
 const before=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(()=>Object.entries(before).forEach(([k,v])=>v===undefined?delete process.env[k]:process.env[k]=v));
}
const answer=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4',usage:{input_tokens:10,output_tokens:5},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});

test('real 29 findings allow one narrow patch for disputed detail and derivative cards; no whole-story rejection',()=>{
 const j=fixture(),original=JSON.stringify(j),f=classifyEditorialFindings(j),issues=findings(j),allowed=patchRequestTargets(j.script!,issues).map(t=>t.target);
 assert.ok(f.every(v=>v.kind!=='unusable-story'&&v.kind!=='global'));
 assert.ok(allowed.includes('change_2'));assert.ok(allowed.includes('context_4'));assert.ok(!allowed.includes('title'));assert.ok(!allowed.includes('headline_2'));assert.ok(!allowed.includes('context_0'));
 const final=applyEditorialPatch(j.script!,correction(j.script!),j.product,j.research!,allowed);
 assert.deepEqual(final.sentences.filter((_,i)=>i!==8),j.script!.sentences.filter((_,i)=>i!==8));
 assert.deepEqual(final.sentences.map(s=>({...s,text:undefined})),j.script!.sentences.map(s=>({...s,text:undefined})));
 assert.deepEqual(final.cards!.filter((_,i)=>![2,4].includes(i)),j.script!.cards!.filter((_,i)=>![2,4].includes(i)));
 assert.equal(final.cards![2].context,j.script!.cards![2].context);assert.equal(final.cards![4].change,j.script!.cards![4].change);
 assert.equal(final.cards![4].context,final.sentences[15].text,'Card reuses a spoken fact already supported by original A');
 assert.equal(j.audit!.checks!.find(c=>c.key==='sentence_15')!.status,'supported');
 assert.equal(final.cards![2].change,'');assert.equal(final.sentences[7].text,j.script!.sentences[7].text,'Central strike announcement preserved');
 assert.deepEqual(final.headlines,j.script!.headlines);assert.equal(final.description,j.script!.description);
 assert.equal(JSON.stringify(j),original);assert.equal(j.attempts,3);assert.equal(j.editorialRepairs,2);
 assert.equal(factualAuditIsCurrent({...j,script:final},reference),false);assert.equal(scriptReviewIsCurrent({...j,script:final},reference),false,'Patch never turns previous negative reports into a pass');
 assert.doesNotThrow(()=>validateScript(final,j.product,j.research!));
});

test('optional contested card detail can be removed; mandatory text and out-of-scope metadata stay protected',()=>{
 const j=fixture(),s=j.script!,schema=editorialPatchSchema(s,patchRequestTargets(s,findings(j)));
 assert.equal(schema.properties.changes.items.anyOf.find(v=>v.properties.target.enum[0]==='change_2')!.properties.after.minLength,0);
 for(const target of ['sentence_8','context_4','title']){
  const before=target==='title'?s.title:target==='context_4'?s.cards![4].context:s.sentences[8].text;
  assert.throws(()=>applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target,before,after:''}]},j.product,j.research!),/testo esatto/);
 }
 assert.throws(()=>applyEditorialPatch(s,{...correction(s),changes:[{target:'title',before:s.title,after:'Un altro titolo'}]},j.product,j.research!,patchRequestTargets(s,findings(j)).map(t=>t.target)),/non autorizzato/);
});

test('actual patch adapter receives general prudence/card rules and bound contrary evidence; one mocked call applies all findings',async t=>{
 mockEnvironment(t);const j=fixture();j.research!.dossier=[...j.research!.dossier??[],...capture.evidenceDossier];const before=JSON.stringify(j);let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input);
  assert.equal(q.text.format.name,'tg_editorial_patch');assert.ok(q.instructions.includes(DAILY_DETAIL_RESOLUTION_POLICY));
  assert.ok(m.research.retrievedContext.some((d:{storyId:string;brief:string})=>d.storyId===j.script!.sentences[8].storyId&&/MIT|discord|conflict|contradict|transport/iu.test(d.brief)));
  assert.ok(m.research.stories.every((s:{id:string})=>[j.script!.sentences[8].storyId,j.script!.cards![4].storyId].includes(s.id)));
  assert.doesNotMatch(q.instructions,/Istat|Fakir|Usb|Cobas|29 ottobre/u);
  return answer(correction(j.script!));
 });
 const final=await patchEdition(j.product,j.research!,j.script!,findings(j),new AbortController().signal,j.date);
 assert.equal(calls,1);assert.equal(final.cards![2].change,'');assert.deepEqual(final.headlines,j.script!.headlines);
 assert.equal(JSON.stringify(j),before);
});

test('actual writer receives the same general rule; no new factual explanations in card instructions',async t=>{
 mockEnvironment(t);const j=fixture(),s=applyEditorialPatch(j.script!,correction(j.script!),j.product,j.research!);let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.text.format.name,'tg_script');assert.equal(q.max_output_tokens,20000);assert.equal(q.reasoning.effort,'low');assert.ok(q.instructions.includes(DAILY_DETAIL_RESOLUTION_POLICY));assert.match(q.input,/Cards must only condense facts already in the same story/);
  return answer({...s,sentences:Object.fromEntries(j.research!.stories.map(story=>[story.id,s.sentences.filter(v=>v.storyId===story.id)])),headlines:Object.fromEntries(s.headlines!.map(h=>[h.storyId,h.title])),cards:Object.fromEntries(s.cards!.map(({storyId,...card})=>[storyId,card]))});
 });
 const written=await writeEdition(j.product,j.research!,new AbortController().signal,undefined,j.date);assert.equal(calls,1);assert.equal(written.cards![2].change,'');assert.deepEqual(written.headlines,s.headlines);
});

test('new Italian Daily requests omit disputed tallies and keep a verified story eligible for a local correction',async t=>{
 mockEnvironment(t);
 const j=fixture(),date='2026-12-03',now=new Date(date+'T06:00:00Z');
 const research={...j.research!,collectedAt:now.toISOString()},script=j.script!,numbers=disputedNumbersPolicy(j.product,date);
 const patch=correction(script);
 patch.changes=patch.changes.filter(change=>change.target==='sentence_8');
 const corrected=applyEditorialPatch(script,patch,j.product,research);
 const operations:string[]=[];
 const stop=Error('Offline request captured');
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body)),schema=q.text.format.name;
  operations.push(schema);
  assert.ok(q.instructions.includes(numbers));
  if(schema==='tg_editorial_patch')return answer(patch);
  if(schema==='tg_freshness_audit'){
   assert.match(q.instructions,/mark only the affected fields unsupported/u);
   assert.match(q.instructions,/solely for that removable detail/u);
   throw stop;
  }
  assert.equal(schema,'tg_script');
  return answer({...corrected,sentences:Object.fromEntries(research.stories.map(s=>[s.id,corrected.sentences.filter(line=>line.storyId===s.id)
   .map(line=>({...line,voice:{tone:'serious',pace:'measured'}}))])),
   headlines:Object.fromEntries(corrected.headlines!.map(h=>[h.storyId,h.title])),
   cards:Object.fromEntries(corrected.cards!.map(({storyId,...card})=>[storyId,card]))});
 });
 assert.match(numbers,/omit that tally and tell the verified event/u);
 assert.match(numbers,/narration, titles, summary and cards/u);
 assert.match(numbers,/Keep reliably supported figures, including explicit preliminary releases/u);
 const signal=new AbortController().signal;
 await writeEdition(j.product,research,signal,undefined,date);
 const patched=await patchEdition(j.product,research,script,['sentence_8: Eliminare il dettaglio contestato.'],signal,date);
 assert.deepEqual([...new Set(patched.sentences.map(s=>s.storyId))],[...new Set(script.sentences.map(s=>s.storyId))]);
 const live={data:research.stories.map(story=>({storyId:story.id,retrievedAt:now.toISOString(),brief:'Dossier test',sources:research.sources.filter(s=>story.sourceIds.includes(s.id))})),
  sources:research.sources,verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
 await assert.rejects(judgeEdition(j.product,research,script,live,signal,[],now),error=>error===stop||error instanceof Error&&error.cause===stop);
 assert.deepEqual(operations,['tg_script','tg_editorial_patch','tg_freshness_audit']);
 const review=buildScriptReviewRequest(j.product,date,research,corrected,script);
 assert.ok(review.instructions.includes(numbers));
 assert.match(review.instructions,/Do not request it under substantialOmissions or dossierChecks/u);
 assert.equal(disputedNumbersPolicy(j.product,'2026-12-02'),'');
});

test('real runner applies the coordinated patch before any renewed search, then requires final A/B with current evidence',async t=>{
 mockEnvironment(t);t.mock.timers.enable({apis:['Date'],now:reference.getTime()});
 const dir=await mkdtemp(path.join(tmpdir(),'cdaily-detail-')),old=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=dir;
 const j=fixture(),original=JSON.stringify(j),checkpoints:{state:string;script?:TgScript}[]=[];let calls=0;
 t.after(async()=>{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(dir,{recursive:true,force:true});});
 await mkdir(path.join(dir,j.id),{recursive:true});
 await writeFile(path.join(dir,j.id,'provider-calls.jsonl'),JSON.stringify({kind:'provider',operation:'tg_script',model:'gpt-5.4',inputTokens:10,outputTokens:5})+'\n');
 await writeFile(path.join(dir,j.id,'evidence-dossier.json'),JSON.stringify(capture.evidenceDossier));
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));calls++;
  if(calls===1){assert.equal(q.text?.format?.name,'tg_editorial_patch','No pre-patch web call');return answer(correction(j.script!));}
  assert.ok(checkpoints.some(c=>c.script?.cards?.[2].change===''),'Corrected copy checkpointed before refreshing evidence');
  assert.equal(q.tools?.[0]?.type,'web_search');throw Object.assign(Error('Offline stop before any live provider; final A/B require actual current evidence'),{name:'AbortError'});
 });
 await assert.rejects(runProductionJob(j,[],{editorialOnly:true,signal:new AbortController().signal,readJob:async()=>j,checkpoint:async(state,data)=>{checkpoints.push({state,script:data.script});}}),/Offline stop/);
 assert.ok(checkpoints.some(c=>c.script?.cards?.[4].context===j.script!.sentences[15].text));assert.ok(!checkpoints.some(c=>c.state==='editorial_ready'));
 assert.equal(JSON.stringify(j),original,'Exhausted job and its counters remain unchanged; only offline adapter checkpoints are inspected');
});

test('uncertain central facts and unscoped global problems do not become harmless detail patches',async()=>{
 const central=fixture(),id=central.script!.sentences[8].storyId;
 central.audit!.freshness!.checks.find(c=>c.storyId===id)!.status='unverifiable';
 assert.ok(classifyEditorialFindings(central).some(f=>f.kind==='local-text'&&!f.targets.length&&f.storyIds.includes(id)),'Supported speech with an explicit current-proof request reaches research, never a harmless text patch');
 central.audit!.researchRequired=[];
 assert.ok(classifyEditorialFindings(central).some(f=>f.kind==='unusable-story'&&f.storyIds.includes(id)));
 const j=fixture();j.scriptReview!.checks.impartiality=false;j.scriptReview!.issues.push('Global unscoped impartiality failure');
 const forbidden=async():Promise<never>=>assert.fail('No correction/provider/review on an unscoped global failure');
 await produceTg(j,'[]',{editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>reference,research:forbidden,write:forbidden,patch:forbidden,audit:forbidden,reviewScript:forbidden,verifyPair:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{Object.assign(j,data,{state});}});
 assert.equal(j.state,'blocked');assert.equal(j.attempts,3);assert.equal(j.editorialRepairs,2);assert.equal(canResumeEditorial(j),false,'Exhausted attempts remain exhausted');
});

test('a finding from a different script hash cannot trigger a speculative pre-review patch',async()=>{
 const j=fixture();j.scriptReview!.scriptSha256='0'.repeat(64);let paired=0;
 const forbidden=async():Promise<never>=>assert.fail('No speculative rewrite or selection');
 await assert.rejects(produceTg(j,'[]',{editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>reference,research:forbidden,write:forbidden,patch:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async()=>{},verifyPair:async()=>{paired++;throw Error('Fresh independent review required');}}),/Fresh independent review/);
 assert.equal(paired,1);assert.equal(j.attempts,3);assert.equal(j.editorialRepairs,2);
});
