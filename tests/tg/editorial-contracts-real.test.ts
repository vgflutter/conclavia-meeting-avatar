import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {writingEvidence,DAILY_CONTEXT_POLICY,DAILY_REVIEW_SCOPE} from '../../src/lib/tg/narrative-policy';
import {patchEdition,reviewEditionScript,judgeEdition,writeEdition} from '../../src/lib/tg/agents';
import {validateScriptReview,scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {validateAudit,scriptDigest} from '../../src/lib/tg/editorial';
import {patchTargets,patchRequestTargets,applyEditorialPatch,canResumeEditorial} from '../../src/lib/tg/editorial-patch';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {factualAuditIsCurrent} from '../../src/lib/tg/review';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';

const real=JSON.parse(readFileSync(new URL('./fixtures/editorial-contracts-20261030.json',import.meta.url),'utf8'));
const older=JSON.parse(readFileSync(new URL('./fixtures/ab-patch-real-20261029.json',import.meta.url),'utf8'));
const calls=(operation:string)=>real.calls.filter((c:{operation:string})=>c.operation===operation);
const a=calls('tg_freshness_audit'),b=calls('tg_script_review_b'),w=calls('tg_script')[0],oldPatch=calls('tg_editorial_patch')[0];
const job=real.job as TgJob,reference=new Date(job.updatedAt);
const material=(frame:typeof a[number])=>JSON.parse(frame.request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
function audit(frame:typeof a[number]){
 const m=material(frame),data=m.liveEvidence.data;
 const e={data,sources:data.flatMap((d:{sources:{url:string;title:string}[]})=>d.sources),webByStory:Object.fromEntries(data.map((d:{storyId:string;latestSourceUrls?:string[];sources:{url:string}[]})=>[d.storyId,d.latestSourceUrls??d.sources.map(s=>s.url)]))};
 const contract=auditReferenceContract(m.research,m.script,e),response=structuredClone(frame.response);
 const encode=(ids:string[])=>contract.encode(ids.map(id=>m.evidenceReferences[id].url));
 for(const c of Object.values(response.checks) as {evidenceIds:string[]}[])c.evidenceIds=encode(c.evidenceIds);
 for(const c of Object.values(response.freshness.checks) as {webUrls:string[];latest:{webUrls:string[]}}[]){c.webUrls=encode(c.webUrls);c.latest.webUrls=encode(c.latest.webUrls);}
 const decoded=contract.decode(response);
 return {report:validateAudit(decoded,m.script,Object.values(contract.references),reference,contract.scopes,{substantiveOnly:true}),m,contract,decoded,wireResponse:response,searched:e};
}
function environment(t:TestContext){
 const values={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-not-a-key',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const saved=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
 for(const [k,v]of Object.entries(values))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const [k,v]of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;});
}
const answer=(response:unknown)=>Response.json({status:'completed',model:'gpt-5.4-mini',usage:{input_tokens:1,output_tokens:1},output:[{content:[{type:'output_text',text:JSON.stringify(response)}]}]});
const replacements={
 description:job.script!.description.replace('offerte su Mediobanca e Banca Generali','offerte su Banco Bpm e Banca Generali e la fusione con Mediobanca'),
 headline_4:'Mps: no alle offerte su Banco Bpm e Banca Generali e alla fusione con Mediobanca',
 change_4:'Respinte le offerte su Banco Bpm e Banca Generali e la fusione con Mediobanca.',
 headline_5:job.script!.headlines![5].title.replace('sale a','rettificato a'),
} as Record<string,string>;

test('real 30 trace proves competing proposed wording, coherent speech and inconsistent accessories; no historical data is rewritten',()=>{
 const evidence=JSON.parse(w.request.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]),story=evidence.stories[4];
 assert.ok(story.facts.some((f:{text:string})=>f.text.includes('offerte su Mediobanca')));
 assert.ok(job.script!.sentences[13].text.includes('progetto di fusione con Mediobanca'));
 const brief=evidence.retrievedContext.find((d:{storyId:string})=>d.storyId===story.id).brief;
 assert.match(brief,/merger with Mediobanca/u);assert.match(brief,/offers on Mediobanca and Banca Generali/u,'The same brief contains a generic positive label for imprecise wording');
 const before=JSON.stringify(job.research),projection=writingEvidence(job.research!);
 assert.deepEqual(projection.stories[4].proposedFacts,story.facts);assert.equal(projection.stories[4].proposedHeadline,story.headline);
 assert.equal('facts' in projection.stories[4],false);assert.equal(JSON.stringify(job.research),before);
 const first=material(a[0]).script as TgScript,last=material(a[1]).script as TgScript;
 assert.equal(first.description,last.description);assert.equal(first.headlines![5].title,last.headlines![5].title);
 assert.equal(a[0].response.checks.description.status,'supported');assert.equal(a[1].response.checks.description.status,'unsupported','Real A failed to catch an unchanged accessory claim on the first pass');
});

test('recorded negative A remains blocking on every affected field; incomplete citations never become approval',()=>{
 const {report,m,contract,decoded}=audit(a[1]);
 assert.equal(report.passed,false);assert.deepEqual(report.checks!.filter(c=>c.status!=='supported').map(c=>c.key).sort(),Object.keys(replacements).sort());
 assert.equal(report.checks!.find(c=>c.key==='sentence_13')!.status,'supported','The same current spoken qualification is already correct');
 const poisoned=structuredClone(decoded);poisoned.checks.sentence_13.sourceUrls=[];
 const incomplete=validateAudit(poisoned,m.script,Object.values(contract.references),reference,contract.scopes,{substantiveOnly:true});
 assert.equal(incomplete.passed,false);assert.equal(incomplete.checks!.find(c=>c.key==='sentence_13')!.status,'unverifiable');
 const unscoped=structuredClone(a[1].response);delete unscoped.checks.sentence_13;
 assert.throws(()=>validateAudit(unscoped,m.script,Object.values(contract.references),reference,contract.scopes,{substantiveOnly:true}),/incompleta/);
});

test('real 29 style-only veto is advisory, while its material comprehension finding and real A rejection remain blocking',()=>{
 const prior=older.calls.filter((c:{operation:string})=>c.operation==='tg_script_review_b').at(-1);
 const result=validateScriptReview(prior.response,older.job.product,older.job.date,older.job.research,prior.material.script,'recorded-offline',reference);
 assert.equal(result.passed,false);assert.equal(result.clauses.filter(c=>!c.content).length,1);assert.ok(result.advisories!.some(s=>s.includes('successore')));
 assert.ok(Object.values(result.quality!).filter(q=>!q.passed).length<=1,'One finding is not four failed compatibility summaries');
 const absent=structuredClone(prior.response);absent.findings=[{...absent.findings[0],passages:['A statement which is absent from this real script.']}];
 const invalid=validateScriptReview(absent,older.job.product,older.job.date,older.job.research,prior.material.script,'recorded-offline',reference);
 assert.equal(invalid.passed,false);assert.ok(invalid.issues.some(s=>s.includes('non univoco')));assert.ok(invalid.clauses.every(c=>c.content),'No neighbouring sentence is made editable');
});

test('actual writer preserves source material and draft checkpoint, while labelling proposals and retaining the narrated identity',async t=>{
 environment(t);const m=material(a[1]),r={...job.research!,dossier:m.liveEvidence.data};let requests=0,preserved=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  requests++;const q=JSON.parse(String(init?.body));assert.equal(q.model,'gpt-6.1-sol','Daily writer only; archived request stays unchanged');assert.deepEqual(q.reasoning,w.request.reasoning);assert.equal(q.max_output_tokens,w.request.max_output_tokens);
  const sent=JSON.parse(q.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]),old=JSON.parse(w.request.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
  assert.deepEqual(sent.sources,old.sources);
  sent.stories.forEach((s:{proposedFacts:unknown;proposedHeadline:string},i:number)=>{assert.deepEqual(s.proposedFacts,old.stories[i].facts);assert.equal(s.proposedHeadline,old.stories[i].headline);});
  assert.match(q.instructions,/Establish the spoken account first/u);assert.match(q.instructions,/derive all accessory fields from that same account/u);
  t.diagnostic(JSON.stringify({operation:'writer',basis:'request bytes, not billed tokens',before:Buffer.byteLength(w.request.instructions)+Buffer.byteLength(w.request.input),after:Buffer.byteLength(q.instructions)+Buffer.byteLength(q.input)}));
  return answer(w.response);
 });
 const copy=await writeEdition(job.product,r,new AbortController().signal,undefined,job.date,async draft=>{preserved++;assert.equal(draft.sentences[13].text,job.script!.sentences[13].text);});
 assert.equal(requests,1);assert.equal(preserved,1);assert.deepEqual(copy.sentences,job.script!.sentences);
});

test('actual A adapter retains all recorded targets, negative findings and citations in one cached request',async t=>{
 environment(t);const frame=a[1],capture=audit(frame),{m}=capture;
 const at=new Date(frame.request.input.match(/Current verification UTC ([^.]+\.\d+Z)/u)![1]);
 const e={...capture.searched,verification:{version:1 as const,checkedAt:new Date(Math.min(...capture.searched.data.map((d:{retrievedAt:string})=>Date.parse(d.retrievedAt)))).toISOString(),researchSha256:researchDigest(m.research),scriptSha256:scriptDigest(m.script)}};
 const cache=new Map<string,Promise<unknown>>();let requests=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  requests++;const q=JSON.parse(String(init?.body));assert.equal(q.tools,undefined,'No repeated research with still-valid frozen evidence');
  assert.equal(q.model,frame.request.model);assert.deepEqual(q.reasoning,frame.request.reasoning);assert.equal(q.max_output_tokens,frame.request.max_output_tokens);
  assert.deepEqual(Object.keys(q.text.format.schema.properties.checks.properties).sort(),Object.keys(frame.response.checks).sort());
  assert.match(q.instructions,/For each negative target quote its actual contested wording/u);assert.match(q.instructions,/Read each accessory alongside its current spoken story/u);
  assert.match(q.instructions,/Judge ALL factual assertions inside each news target/u);
  assert.match(q.instructions,/that exact role to that exact person/u);
  assert.match(q.instructions,/without demanding unrelated external news citations for programme identity/u);
  assert.match(q.instructions,/sources about the same event do not by themselves support/u);
  t.diagnostic(JSON.stringify({operation:'A',basis:'request bytes, not billed tokens',targets:Object.keys(frame.response.checks).length,before:Buffer.byteLength(frame.request.instructions)+Buffer.byteLength(frame.request.input),after:Buffer.byteLength(q.instructions)+Buffer.byteLength(q.input)}));
  return answer(capture.wireResponse);
 });
 const completed=async<T>(key:string,run:()=>Promise<T>)=>{if(!cache.has(key))cache.set(key,run());return await cache.get(key) as T;};
 const first=await judgeEdition(job.product,m.research,m.script,e,new AbortController().signal,[],at,completed);
 const second=await judgeEdition(job.product,m.research,m.script,e,new AbortController().signal,[],at,completed);
 assert.equal(requests,1);assert.deepEqual(first,second);assert.equal(first.passed,false);
 assert.ok([...cache.keys()].every(key=>key.includes('edition-complete-v7-accessory-integrity')),'Old positive A cache entries cannot satisfy the revised contract');
 assert.deepEqual(first.checks!.filter(c=>c.status!=='supported').map(c=>c.key).sort(),Object.keys(replacements).sort());
});

test('actual B adapter receives current speech, registered identity and documented context, without proposed facts or writer instructions; old false positive is not relabelled a pass',async t=>{
 environment(t);let count=0;
 const frame=b[1],m=JSON.parse(frame.request.input);
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  count++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input);
  assert.equal(q.model,'gpt-6.1-sol');assert.deepEqual(q.reasoning,{effort:'low'});assert.equal(q.max_output_tokens,frame.request.max_output_tokens);
  assert.deepEqual(input.script,{sentences:m.script.sentences});assert.deepEqual(input.selectedStories,m.selectedStories.map((s:{id:string})=>({id:s.id})));
  assert.ok(q.instructions.includes(DAILY_CONTEXT_POLICY));assert.ok(q.instructions.includes(DAILY_REVIEW_SCOPE));assert.doesNotMatch(q.instructions,/Preserve the exact ordered text\/source\/score contract/u);
  assert.deepEqual(input.documentedContext.sources,job.research!.sources);assert.equal('stories' in input.documentedContext,false);assert.equal('proposedFacts' in input.documentedContext,false);assert.equal(q.max_output_tokens,3000,'Context does not add a call or change output budget');
  t.diagnostic(JSON.stringify({kind:'measured-request-bytes-not-billed-tokens',before:Buffer.byteLength(frame.request.instructions)+Buffer.byteLength(frame.request.input),after:Buffer.byteLength(q.instructions)+Buffer.byteLength(q.input)}));
  return answer(frame.response);
 });
 const result=await reviewEditionScript(job.product,job.date,job.research!,job.script!,{data:[],sources:job.research!.sources.map(s=>({url:s.url,title:s.title})),webByStory:{}},new AbortController().signal,reference);
 assert.equal(count,1);assert.equal(result.passed,false,'A semantically wrong but text-bound archived judgement is not discarded automatically');
 assert.ok(result.issues.some(s=>s.includes('terremoto')));assert.ok(!job.script!.sentences.some(s=>s.text.includes('terremoto')),'Real unsupported premise reproduced, not a perfect replacement verdict');
});

test('patch gets current read-only speech for all affected fields; repairs only the four real A issues in one existing request',async t=>{
 environment(t);const {report,m}=audit(a[1]),s=m.script as TgScript,r={...job.research!,dossier:m.liveEvidence.data} as TgResearch;let requests=0;
 const before=JSON.stringify(s);
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  requests++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input);
  assert.equal(q.text.format.name,'tg_editorial_patch');assert.equal(q.model,oldPatch.request.model);assert.deepEqual(q.reasoning,oldPatch.request.reasoning);
  assert.deepEqual(input.targets.map((v:{target:string})=>v.target).sort(),Object.keys(replacements).sort());
  assert.ok(input.readOnlyContext.some((v:{target:string;before:string})=>v.target==='sentence_13'&&v.before===s.sentences[13].text));
  assert.ok(input.targets.every((v:{target:string})=>!input.readOnlyContext.some((c:{target:string})=>c.target===v.target)));
  t.diagnostic(JSON.stringify({operation:'patch',basis:'additional read-only context bytes for the four-field correction',bytes:Buffer.byteLength(JSON.stringify(input.readOnlyContext)),authorizedTargets:input.targets.length}));
  return answer({baseSha256:input.baseSha256,changes:input.targets.map((v:{target:string})=>({target:v.target,after:replacements[v.target]}))});
 });
 const next=await patchEdition(job.product,r,s,report.issues,new AbortController().signal,job.date);
 assert.equal(requests,1);assert.deepEqual(next.sentences,s.sentences);assert.equal(JSON.stringify(s),before);
 const changes=patchTargets(next).filter(v=>patchTargets(s).find(old=>old.target===v.target)!.before!==v.before).map(v=>v.target).sort();
 assert.deepEqual(changes,Object.keys(replacements).sort());assert.notEqual(scriptDigest(next),scriptDigest(s));
 assert.equal(factualAuditIsCurrent({...job,script:next},reference),false);assert.equal(scriptReviewIsCurrent({...job,script:next},reference),false);
 assert.throws(()=>applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_13',before:s.sentences[13].text,after:'Unrelated collateral rewrite.'}]},job.product,r,patchRequestTargets(s,report.issues).map(v=>v.target)),/non autorizzato/);
});

test('real 30 uneditable/global B is not bypassed; runner keeps the draft and counters without another review or speculative patch',async()=>{
 const copy={...structuredClone(job),events:[],assets:[],deliveries:[],createdAt:reference.toISOString(),updatedAt:reference.toISOString()} as TgJob;
 const before=JSON.stringify(job),saved:Partial<TgJob>[]=[],forbidden=async():Promise<never>=>assert.fail('No additional LLM, collection, writer, patch or media call');
 await produceTg(copy,'[]',{editorialOnly:true,editorialRecovery:true,maximumEditorialRepairs:3,now:()=>reference,research:forbidden,write:forbidden,patch:forbidden,verifyPair:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{saved.push(data);Object.assign(copy,data,{state});}});
 assert.equal(copy.state,'blocked');assert.equal(copy.attempts,job.attempts);assert.equal(copy.editorialRepairs,job.editorialRepairs);
 assert.deepEqual(copy.script,job.script);assert.ok(saved.some(s=>s.script));assert.equal(JSON.stringify(job),before);
 assert.ok(classifyEditorialFindings(job).some(f=>f.kind==='global'));assert.equal(canResumeEditorial(copy),true,'State alone is resumable, but the existing runner still refuses the unresolved global finding');
});
