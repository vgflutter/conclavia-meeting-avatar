import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {validateScriptReview,bindReviewPassages,scriptReviewSchema} from '../../src/lib/tg/script-review';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {validateAudit,scriptDigest,validateScript} from '../../src/lib/tg/editorial';
import {patchRequestTargets,patchTargets,bindEditorialPatch,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {classifyEditorialFindings,composeStoryRecovery} from '../../src/lib/tg/editorial-recovery';
import {patchEdition,judgeEdition,writeEdition} from '../../src/lib/tg/agents';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import {saveEditionDraft,saveEditionTexts} from '../../src/lib/tg/edition-text-files';
import {freshnessFixture} from './freshness-fixture';
import type {TgJob,TgScript,TgResearch} from '../../src/lib/tg/types';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/ab-patch-real-20261029.json',import.meta.url),'utf8'));
const original=fixture.job as TgJob,at=new Date(fixture.provenance.referenceTime);
const aCalls=fixture.calls.filter((c:{operation:string})=>c.operation==='tg_freshness_audit');
const bCalls=fixture.calls.filter((c:{operation:string})=>c.operation==='tg_script_review_b');
const patches=fixture.calls.filter((c:{operation:string})=>c.operation==='tg_editorial_patch');
function searched(material:typeof aCalls[number]['material']){
 const data=material.liveEvidence.data,sources=[...new Map<string,{url:string;title:string}>(data.flatMap((d:{sources:{url:string;title:string}[]})=>d.sources.map(s=>[s.url,s] as [string,typeof s]))).values()];
 return {data,sources,webByStory:Object.fromEntries(data.map((d:{storyId:string;latestSourceUrls?:string[];sources:{url:string}[]})=>[d.storyId,d.latestSourceUrls??d.sources.map(s=>s.url)]))};
}
const finalSearch=searched(aCalls.at(-1).material);
const finalScript=original.script!,research=original.research!;
function realB(call:typeof bCalls[number]){return validateScriptReview(call.response,original.product,original.date,research,call.material.script,'recorded-provider-output',at);}

test('real B outputs: quotations bind to 6, 2/8, 10/16 rather than the incorrect model ordinals',()=>{
 assert.deepEqual(realB(bCalls[0]).clauses.filter(c=>!c.content).map(c=>c.index),[6]);
 assert.deepEqual(realB(bCalls[1]).clauses.filter(c=>!c.content).map(c=>c.index),[2,8]);
 assert.deepEqual(realB(bCalls[2]).clauses.filter(c=>!c.content).map(c=>c.index),[10]);
 assert.ok(realB(bCalls[2]).advisories?.some(s=>s.includes('il nome del successore')),'Information-value advice cannot become an independent factual veto');
 assert.equal('clauseIndices' in (scriptReviewSchema(finalScript).properties.findings as {items:{properties:Record<string,unknown>}}).items.properties,false);
 const b=realB(bCalls[2]);assert.equal(classifyEditorialFindings({...original,audit:undefined,scriptReview:b}).length,1,'No style-only or four duplicated compatibility findings');
 const ambiguous=structuredClone(finalScript);ambiguous.sentences[11].text=ambiguous.sentences[10].text;
 assert.equal(bindReviewPassages(ambiguous,['nonostante la precettazione']),undefined);
 const unresolved=validateScriptReview({reviewedSentenceCount:ambiguous.sentences.length,summary:'Problema simulato per verificare soltanto la sicurezza dei riferimenti.',findings:[{severity:'blocking',criterion:'comprehension',reason:'Il passaggio contestato non è identificabile in modo univoco nel copione.',passages:['nonostante la precettazione'],clauseIndices:[12]}]},original.product,original.date,research,ambiguous,'offline',at);
 assert.equal(unresolved.passed,false);assert.ok(unresolved.clauses.every(c=>c.content));assert.ok(classifyEditorialFindings({...original,script:ambiguous,audit:undefined,scriptReview:unresolved}).some(f=>f.kind==='global'));
 assert.deepEqual(patchRequestTargets(ambiguous,unresolved.issues),[],'Ambiguity never authorizes another sentence');
 const disagreement=validateScriptReview({reviewedSentenceCount:finalScript.sentences.length,summary:'Verifica offline del disaccordo fra citazione nel motivo e passaggio indicato.',findings:[{severity:'blocking',criterion:'comprehension',reason:`La frase «${finalScript.sentences[10].text}» contiene il dettaglio contestato.`,passages:[finalScript.sentences[12].text]}]},original.product,original.date,research,finalScript,'offline',at);
 assert.equal(disagreement.passed,false);assert.ok(disagreement.clauses.every(c=>c.content));
 assert.deepEqual(patchRequestTargets(finalScript,disagreement.issues),[],'A valid but wrong passage cannot redirect a finding quoted elsewhere');
});

test('real A adapter resolves short IDs and reuses the exact cached response; writer accepts the recorded shorter copy with a nonbinding 600–700-word target',async t=>{
 const keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'],prior=keys.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(()=>keys.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]));t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const frame=aCalls.at(-1),r=frame.material.research as TgResearch,s=frame.material.script as TgScript,e={...searched(frame.material),verification:{version:1 as const,checkedAt:new Date(Math.min(...frame.material.liveEvidence.data.map((d:{retrievedAt:string})=>Date.parse(d.retrievedAt)))).toISOString(),researchSha256:researchDigest(r),scriptSha256:scriptDigest(s)}};
 let aRequests=0,writers=0,preserved=0;
 const response=(data:unknown)=>Response.json({status:'completed',usage:{input_tokens:1,output_tokens:1},output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const q=JSON.parse(String(init?.body));assert.ok(!q.tools,'Existing valid evidence is reused without another search');
  if(q.text.format.name==='tg_freshness_audit'){
   aRequests++;assert.equal(q.model,'gpt-5.4');const material=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]),table=material.evidenceReferences;
   const ids=new Map(Object.entries(table).map(([id,v])=>[(v as {url:string}).url,id]));
   const encode=(urls:string[])=>urls.map(url=>{assert.ok(ids.has(url));return ids.get(url);});
   const result=structuredClone(frame.response);
   for(const c of Object.values(result.checks) as {evidenceIds?:unknown[];sourceUrls?:string[]}[]){c.evidenceIds=encode(c.sourceUrls!);delete c.sourceUrls;}
   for(const c of Object.values(result.freshness.checks) as {webUrls:unknown[];latest:{webUrls:unknown[]}}[]){c.webUrls=encode(c.webUrls as string[]);c.latest.webUrls=encode(c.latest.webUrls as string[]);}
   assert.match(q.instructions,/MUST retain nonempty evidenceIds/);return response(result);
  }
  assert.equal(q.text.format.name,'tg_script');writers++;assert.match(q.input,/600–700 spoken words/);assert.match(q.input,/shorter complete edition/);assert.equal(q.max_output_tokens,20000);
  return response({title:s.title,description:s.description,sentences:Object.fromEntries(r.stories.map(st=>[st.id,s.sentences.filter(v=>v.storyId===st.id).map(v=>({...v,voice:v.voice??{tone:'engaged',pace:'flowing'}}))])),headlines:Object.fromEntries(s.headlines!.map(h=>[h.storyId,h.title])),cards:Object.fromEntries(s.cards!.map(c=>[c.storyId,{context:c.context,change:c.change}]))});
 });
 const cached=new Map<string,Promise<unknown>>(),cache=async<T>(key:string,work:()=>Promise<T>)=>{if(!cached.has(key))cached.set(key,work());return await cached.get(key) as T;};
 const first=await judgeEdition(original.product,r,s,e,new AbortController().signal,[],at,cache),second=await judgeEdition(original.product,r,s,e,new AbortController().signal,[],at,cache);
 assert.equal(first.passed,false,'The recorded disputed attribution must remain blocked');assert.deepEqual(first,second);assert.equal(aRequests,1,'Valid citations/response decoded locally, never an identical whole-A repeat');
 const copy=await writeEdition(original.product,r,new AbortController().signal,undefined,original.date,async draft=>{preserved++;assert.ok(draft.sentences.length);});
 assert.equal(writers,1);assert.equal(preserved,1);assert.ok(copy.sentences.map(s=>s.text).join(' ').split(/\s+/u).length<650,'A short complete copy is not rejected for word count');
});

test('real rejected proposals remain atomic; corrected canonical targets need no model echo of before',()=>{
 const bad=patches[1],s=bad.material.script as TgScript,b=realB(bCalls[1]);
 const issues=[...b.issues,'sentence_5: correggere attribuzione secondo il rilievo A registrato.','description: correggere il risultato Mps contestato da A.','headline_6: correggere il risultato Mps contestato da A.','sentence_13: correggere il risultato Mps contestato da A.'];
 const allowed=patchRequestTargets(s,issues),before=JSON.stringify(s);
 assert.throws(()=>bindEditorialPatch(s,bad.response,allowed),/non autorizzato|testo esatto/);assert.equal(JSON.stringify(s),before);
 const fields=patchTargets(s);
 // Reuse the recorded proposed replacements. Canonical references are derived
 // from their exact original text; no new factual text is manufactured here.
 const changes=bad.response.changes.map((c:{before:string;after:string})=>{const found=fields.filter(f=>f.before===c.before);assert.equal(found.length,1);return {target:found[0].target,after:c.after};});
 const bound=bindEditorialPatch(s,{baseSha256:scriptDigest(s),changes},allowed),fixed=applyEditorialPatch(s,bound,original.product,research,allowed.map(t=>t.target));
 assert.equal(fixed.sentences[2].text,changes.find((c:{target:string})=>c.target==='sentence_2')!.after);
 assert.equal(fixed.sentences[8].text,changes.find((c:{target:string})=>c.target==='sentence_8')!.after);
 assert.deepEqual(fixed.sentences[3],s.sentences[3]);assert.deepEqual(fixed.sentences[9],s.sentences[9]);
 fixed.sentences.forEach((v,i)=>assert.deepEqual({...v,text:s.sentences[i].text},s.sentences[i],'Source IDs, mood, intent and speaker remain locked'));
 const last=patches.at(-1),canonical=patchRequestTargets(last.material.script,['sentence_5: attribuzione A contestata.',...realB(bCalls[2]).issues]);
 assert.throws(()=>bindEditorialPatch(last.material.script,last.response,canonical),/non autorizzato/);
 const noOp={baseSha256:scriptDigest(s),changes:[{target:'sentence_2',after:s.sentences[2].text}]};
 assert.throws(()=>applyEditorialPatch(s,bindEditorialPatch(s,noOp,allowed),original.product,research,allowed.map(t=>t.target)),/senza modifiche effettive/);assert.equal(JSON.stringify(s),before);
});

test('A short IDs preserve real existing citations; missing, unrelated or fabricated proofs never become positive',()=>{
 for(const frame of aCalls){
  const r=frame.material.research as TgResearch,s=frame.material.script as TgScript,e=searched(frame.material),contract=auditReferenceContract(r,s,e),raw=structuredClone(frame.response);
  for(const c of Object.values(raw.checks) as {sourceUrls:string[];evidenceIds?:string[]}[]){c.evidenceIds=contract.encode(c.sourceUrls);delete (c as Partial<typeof c>).sourceUrls;}
  for(const c of Object.values(raw.freshness.checks) as {webUrls:string[];latest:{webUrls:string[]}}[]){c.webUrls=contract.encode(c.webUrls);c.latest.webUrls=contract.encode(c.latest.webUrls);}
  const decoded=contract.decode(raw),catalog=Object.values(contract.references);
  for(const [key,c] of Object.entries(frame.response.checks) as [string,{sourceUrls:string[]}][])assert.deepEqual(decoded.checks[key].sourceUrls,c.sourceUrls,'Already valid references resolve locally without re-verification');
  const audit=validateAudit(decoded,s,catalog,at,contract.scopes,{substantiveOnly:true});assert.equal(audit.passed,false);assert.ok(audit.issues.some(x=>x.startsWith('sentence_5:')));
  const positive=Object.entries((contract.schema.properties.checks as {properties:Record<string,unknown>}).properties).find(([key])=>key==='sentence_1')![1] as {anyOf:{properties:{evidenceIds:{minItems:number}}}[]};
  assert.equal(positive.anyOf[0].properties.evidenceIds.minItems,1);
  const poisoned=structuredClone(raw);poisoned.checks.sentence_1.evidenceIds=['e999999'];assert.throws(()=>contract.decode(poisoned),/sconosciuto|pertinente/);
  const other=contract.encode(e.webByStory[r.stories.at(-1)!.id])[0];poisoned.checks.sentence_1.evidenceIds=[other];assert.throws(()=>contract.decode(poisoned),/pertinente/);
 }
 const old=aCalls[0],audit=validateAudit(old.response,old.material.script,Object.values(auditReferenceContract(old.material.research,old.material.script,searched(old.material)).references),at,undefined,{substantiveOnly:true});
 assert.ok(audit.checks!.some(c=>c.status==='unverifiable'&&!c.sourceUrls.length),'Replay the actual empty-positive-citation defect, not a fabricated perfect report');
});

test('controversial item can be excluded coherently by existing composition; other seven stories remain untouched',()=>{
 const id=finalScript.sentences[5].storyId,changed=composeStoryRecovery(original.product,research,finalScript,id);
 assert.equal(changed.research.stories.length,7);assert.ok(changed.script.sentences.every(s=>s.storyId!==id));assert.ok(changed.script.headlines!.every(s=>s.storyId!==id));assert.ok(changed.script.cards!.every(s=>s.storyId!==id));
 assert.deepEqual(changed.script.sentences,finalScript.sentences.filter(s=>s.storyId!==id));assert.doesNotThrow(()=>validateScript(changed.script,original.product,changed.research));assert.deepEqual(original.script,finalScript);
});

test('real adapter input is limited to authorized fields; complete flow with recorded negative A/B retains draft and reaches manual gate on corrected copy',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-ab-real-')),names=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_ARTIFACT_DIR','TG_RESEARCH_TRACE_DIR'],prior=names.map(k=>process.env[k]);
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'mock-no-provider',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_ARTIFACT_DIR:root});delete process.env.TG_RESEARCH_TRACE_DIR;
 t.after(async()=>{names.forEach((k,i)=>prior[i]===undefined?delete process.env[k]:process.env[k]=prior[i]);await rm(root,{recursive:true,force:true});});t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const job:TgJob={id:'ef'.repeat(12),date:original.date,edition:original.edition,product:structuredClone(original.product),script:structuredClone(finalScript),research:structuredClone(research),state:'verifying',attempts:1,editorialRepairs:0,issues:[],events:[],assets:[],deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString(),privateEditorial:{kind:'private-editorial',publicationEligible:false,startedAt:at.toISOString(),deadline:new Date(at.getTime()+3600000).toISOString()}};
 const historical=JSON.stringify(original),base=aCalls.at(-1),rawA=base.response,rawB=bCalls.at(-1).response;let round=0,patched=false,providerCalls=0;const hashes:string[]=[];
 const edits={sentence_5:'Dopo lo scontro tra treni in Spagna, l’aggiornamento ANSA indica che due italiane risultano ancora disperse.',sentence_10:finalScript.sentences[10].text.replace(' nonostante la precettazione','')} as Record<string,string>;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  providerCalls++;const q=JSON.parse(String(init?.body));assert.equal(q.text.format.name,'tg_editorial_patch');const m=JSON.parse(q.input);assert.equal(m.script,undefined);assert.equal(m.issues,undefined);
  assert.deepEqual(m.targets.map((x:{target:string})=>x.target).sort(),Object.keys(edits).sort());
  for(const field of m.targets){assert.equal(field.before,patchTargets(job.script!).find(t=>t.target===field.target)!.before);assert.ok(field.issues.length,JSON.stringify(field));}
  assert.ok(q.text.format.schema.properties.changes.items.anyOf.every((v:{properties:Record<string,unknown>})=>!('before' in v.properties)));
  return Response.json({status:'completed',usage:{input_tokens:1,output_tokens:1},output:[{content:[{type:'output_text',text:JSON.stringify({baseSha256:m.baseSha256,changes:m.targets.map((x:{target:string})=>({target:x.target,after:edits[x.target]}))})}]}]});
 });
 const forbidden=async():Promise<never>=>{throw Error('No collection, writer, search, media or actual provider permitted');};
 await produceTg(job,'[]',{privateEditorial:job.privateEditorial,editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>at,editorialReady:async j=>{await saveEditionTexts(j);},research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  patch:async(r,s,issues)=>{const value=await patchEdition(job.product,r,s,issues,new AbortController().signal,job.date);patched=true;return value;},
  verifyPair:async(r,s)=>{
   round++;hashes.push(scriptDigest(s));const contract=auditReferenceContract(r,s,finalSearch),data=structuredClone(rawA);
   if(patched){
    assert.ok(!s.sentences[5].text.includes('Rai News'));assert.ok(!s.sentences[10].text.includes('nonostante la precettazione'));assert.equal(s.sentences[16].text,finalScript.sentences[16].text,'Advisory-only text stays unchanged');
    const web=finalSearch.webByStory[s.sentences[5].storyId],ansa=web.find((u:string)=>new URL(u).hostname.endsWith('ansa.it'));assert.ok(ansa,'Recorded latest evidence already contains ANSA, no new source is invented');data.checks.sentence_5={status:'supported',evidence:'',sourceUrls:[ansa]};
    // Simulated final reviewer explicitly cites the supplied actual web proofs.
    // This checks the contract; it is not a new real factual approval.
    for(const [i,h] of s.headlines!.entries())data.checks[`headline_${i}`].sourceUrls=finalSearch.webByStory[h.storyId].slice(0,1);
   }
   const decoded=contract.decode(data),audit=validateAudit(decoded,s,Object.values(contract.references),at,contract.scopes,{substantiveOnly:true});audit.freshness=freshnessFixture(r,s,at);
   const scriptReview=validateScriptReview(patched?{reviewedSentenceCount:s.sentences.length,summary:'Giudizio finale simulato dopo le correzioni locali verificabili nella fixture, non una nuova approvazione reale.',findings:[]}:rawB,job.product,job.date,r,s,'offline-replay',at);
   return {audit,scriptReview};
  },checkpoint:async(state,data,detail)=>{Object.assign(job,data,{state});job.events.push({at:at.toISOString(),stage:state,detail});if(job.script)await saveEditionDraft(job);}});
 assert.equal(job.state,'editorial_ready');assert.equal(round,2);assert.equal(providerCalls,1);assert.notEqual(hashes[0],hashes[1]);assert.equal(job.audit!.scriptSha256,job.scriptReview!.scriptSha256);assert.equal(job.textApproval,undefined);assert.deepEqual(job.assets,[]);assert.equal(JSON.stringify(original),historical);
 assert.ok(await readFile(path.join(root,job.id,'draft-narration.txt'),'utf8'));assert.ok(job.events.some(e=>e.stage==='verifying'));
 t.diagnostic(JSON.stringify({kind:'recorded-defects-offline-replay',realProviderCalls:0,actualHistoricalJobUnchanged:true,initialVerdicts:'recorded negative A/B',finalVerdicts:'simulated contract judgments, not real approval',rounds:round,patchCalls:providerCalls,finalState:job.state,hashes}));
});
