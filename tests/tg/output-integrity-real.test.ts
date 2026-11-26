import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test,type TestContext} from 'node:test';
import {judgeEdition,reviewEditionScript,patchEdition,corroborateResearch} from '../../src/lib/tg/agents';
import {auditReferenceContract} from '../../src/lib/tg/audit-context';
import {scriptDigest,validateAudit} from '../../src/lib/tg/editorial';
import {applyEditorialPatch,bindEditorialPatch,patchRequestTargets,patchTargets} from '../../src/lib/tg/editorial-patch';
import {validateScriptReview} from '../../src/lib/tg/script-review';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {sourceReviewContract} from '../../src/lib/tg/selection-review';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgJob,TgResearch,TgScript} from '../../src/lib/tg/types';

const real=JSON.parse(readFileSync(new URL('./fixtures/output-integrity-20261103.json',import.meta.url),'utf8'));
const frame=real.frames.A[1],material=JSON.parse(frame.request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
const script=material.script as TgScript,research=real.research as TgResearch;
const trieste='c_8935e73c6b25f29d53d58896',weather='c_05726d20f3799ed62ce6b6c2';
const now=new Date(frame.request.input.match(/Current verification UTC (\S+)\./u)![1]);
function offline(t:TestContext,at=now){
 const env={TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline',PODCAST_OPENAI_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const old=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 for(const[k,v] of Object.entries(env))if(v===undefined)delete process.env[k];else process.env[k]=v;
 t.after(()=>{for(const[k,v] of Object.entries(old))if(v===undefined)delete process.env[k];else process.env[k]=v;});
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 t.mock.method(globalThis,'fetch',async()=>assert.fail('No real network in this regression'));
}
const answer=(value:unknown)=>Response.json({status:'completed',model:'gpt-5.4',usage:{input_tokens:1,output_tokens:1},output:[{content:[{type:'output_text',text:JSON.stringify(value)}]}]});
function auditMaterial(){
 const data=structuredClone(material.liveEvidence.data) as TgAuditEvidence['data'];
 const evidence:TgAuditEvidence={data,sources:[...new Map(data.flatMap(d=>d.sources).map(s=>[s.url,{url:s.url,title:s.title}])).values()],webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.latestSourceUrls??d.sources.map(s=>s.url)])),verification:{version:1,checkedAt:new Date(Math.min(...data.map(d=>Date.parse(d.retrievedAt!)))).toISOString(),scriptSha256:scriptDigest(script),researchSha256:researchDigest(research)}};
 const contract=auditReferenceContract(research,script,evidence),wire=structuredClone(frame.response);
 const encode=(ids:string[])=>contract.encode(ids.map(id=>material.evidenceReferences[id].url));
 for(const c of Object.values(wire.checks) as {evidenceIds:string[]}[])c.evidenceIds=encode(c.evidenceIds);
 for(const c of Object.values(wire.freshness.checks) as {webUrls:string[];latest:{webUrls:string[]}}[]){c.webUrls=encode(c.webUrls);c.latest.webUrls=encode(c.latest.webUrls);}
 return {evidence,contract,wire};
}

test('real completed writer output contains serialization debris; A receives cards, B receives narration only; no application truncation is inferred',()=>{
 const raw=real.frames.writer[0].response,id=research.stories.at(-1)!.id;
 assert.equal(raw.sentences[id][0].text.trim(),'}],');assert.match(raw.cards[id].context,/non è inclusa/u);
 assert.ok(raw.headlines[id].includes('assistant'));
 assert.equal(material.script.cards[8].context.length,150);assert.ok(material.script.cards[8].context.endsWith('altri og'));
 const b=JSON.parse(real.frames.B[1].request.input);
 assert.deepEqual(Object.keys(b.script),['sentences']);assert.equal('cards' in b.script,false);
 assert.equal(material.script.sentences[18].text,'Secondo le cronache, sono stati portati via gioielli e altri preziosi per circa 60 mila euro.');
 assert.ok(real.frames.B[1].response.findings.some((f:{severity:string;reason:string})=>f.severity==='advisory'&&f.reason.includes('referente')));
 const before=JSON.parse(real.frames.A[0].request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]).script as TgScript;
 const issues=real.audits[0].issues as string[],allowed=patchRequestTargets(before,issues);
 assert.throws(()=>applyEditorialPatch(before,bindEditorialPatch(before,real.frames.patch[0].response,allowed),real.product,research,allowed.map(t=>t.target)),/Patch non applicabile/u,'Duplicate targets were correctly rejected');
 assert.equal(real.frames.patch[1].response.changes.find((c:{target:string})=>c.target==='context_8').after,script.cards![8].context,'The historical accepted patch already contained the incomplete word');
 assert.throws(()=>applyEditorialPatch(before,bindEditorialPatch(before,real.frames.patch[1].response,allowed),real.product,research,allowed.map(t=>t.target)),/context_8: frase completa/u,'The current card-recovery contract rejects this unfinished replacement instead of counting it as a correction');
});

test('A contract covers materially incomplete accessories without adding targets or a call; replaying the real semantic miss still passes',async t=>{
 offline(t);const {evidence,wire}=auditMaterial();let calls=0;const keys:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  assert.equal(q.model,frame.request.model);assert.deepEqual(q.reasoning,frame.request.reasoning);assert.equal(q.max_output_tokens,frame.request.max_output_tokens);
  assert.match(q.instructions,/materially unreadable accessory copy/u);assert.match(q.instructions,/visibly chopped word or unfinished required sentence/u);assert.match(q.instructions,/complete concise label, conventional abbreviation or optional empty change/u);
  assert.equal(m.script.cards[8].context,script.cards![8].context);assert.deepEqual(Object.keys(q.text.format.schema.properties.checks.properties).sort(),Object.keys(wire.checks).sort());
  return answer(wire); // Actual positive miss, deliberately not a corrected model judgement.
 });
 const result=await judgeEdition(real.product,research,script,evidence,new AbortController().signal,[],now,async(key,generate)=>{keys.push(key);return generate();});
 assert.equal(calls,1);assert.ok(keys.every(k=>k.includes('edition-complete-v9-qualified-claims')));
 assert.equal(result.passed,true,'A new contract does not retroactively turn an archived positive into a negative');
 assert.equal(result.checks!.find(c=>c.key==='context_8')!.status,'supported');
});

test('material accessory finding uses existing local recovery; no global veto or blanket rejection of short labels is added',()=>{
 const {contract,wire}=auditMaterial();wire.checks.context_8={...wire.checks.context_8,status:'unverifiable',evidence:'Il cartello termina con «altri og»: parola materialmente troncata, non testo completo.'};
 const report=validateAudit(contract.decode(wire),script,Object.values(contract.references),now,contract.scopes,{substantiveOnly:true});
 assert.equal(report.passed,false);const findings=classifyEditorialFindings({research,script,audit:report});
 assert.ok(findings.some(f=>f.kind==='local-text'&&f.targets.includes('context_8')));assert.ok(findings.every(f=>f.kind!=='global'));
 const compact=structuredClone(script);compact.cards![8].context='Furto in casa';compact.cards![8].change='';
 const target=patchTargets(compact).find(t=>t.target==='context_8')!;
 assert.equal(applyEditorialPatch(compact,{baseSha256:scriptDigest(compact),changes:[{...target,after:'Furto nell’abitazione romana.'}]},real.product,research,['context_8']).cards![8].context,'Furto nell’abitazione romana.');
});

test('B distinguishes missing entire-story referent from ordinary ellipsis in its existing contract; recorded advisories are not automatically promoted',async t=>{
 offline(t);let calls=0;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input);
  assert.match(q.instructions,/entire news item with no intelligible protagonist or event/u);assert.match(q.instructions,/elliptical segment remains valid/u);
  assert.equal(q.model,'gpt-6.1-sol');assert.equal(q.reasoning.effort,'low');assert.equal(q.max_output_tokens,3000);assert.deepEqual(m.script,{sentences:script.sentences});
  return answer(real.frames.B[1].response);
 });
 const b=await reviewEditionScript(real.product,real.date,research,script,auditMaterial().evidence,new AbortController().signal,now);
 assert.equal(calls,1);assert.equal(b.passed,true);assert.equal(b.advisories!.length,3,'No automatic escalation of every advisory');
 const understood=structuredClone(real.frames.B[1].response);understood.findings=understood.findings.filter((f:{criterion:string})=>f.criterion==='comprehension');understood.findings[0].severity='blocking';
 const negative=validateScriptReview(understood,real.product,real.date,research,script,'offline-contract-routing',now);
 assert.equal(negative.passed,false);assert.ok(negative.issues.some(i=>i.startsWith('sentence_18:')));
 assert.ok(classifyEditorialFindings({research,script,scriptReview:negative}).every(f=>f.kind==='local-text'));
});

test('patch request explicitly requires complete accessory wording and a spoken protagonist, with the actual fields/evidence only',async t=>{
 offline(t);let calls=0;const allowedIssues=['sentence_18: il referente della notizia manca nel parlato','context_8: cartello incompleto'];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body)),m=JSON.parse(q.input);
  assert.match(q.instructions,/shorter complete wording/u);assert.match(q.instructions,/identify the documented protagonist and event/u);assert.match(q.instructions,/A headline or card is not spoken context/u);
  assert.deepEqual(m.targets.map((t:{target:string})=>t.target),['sentence_18','context_8']);assert.equal(m.targets[0].before,script.sentences[18].text);
  assert.ok(m.research.stories.some((s:{proposedHeadline:string})=>s.proposedHeadline.includes('Caprioglio')));
  return answer({...real.frames.patch[1].response,baseSha256:scriptDigest(script),changes:real.frames.patch[1].response.changes.filter((c:{target:string})=>c.target!=='headline_8').map((c:{target:string;after:string})=>({...c,after:c.target==='sentence_18'?c.after+' ':c.after+' '}))});
 });
 // The recorded bad model replacements remain semantically bad; mocks prove
 // the request contract and local validation, not future model compliance.
 await assert.rejects(patchEdition(real.product,research,script,allowedIssues,new AbortController().signal,real.date),/oltre il limite/u);
 assert.equal(calls,1);
});

test('a small meaningful local repair is allowed, preserves metadata, invalidates old A/B and cannot approve without a new real pair',async t=>{
 offline(t);const {contract,wire}=auditMaterial(),audit=validateAudit(contract.decode(wire),script,Object.values(contract.references),now,contract.scopes,{substantiveOnly:true});
 const rawB=structuredClone(real.frames.B[1].response);rawB.findings=rawB.findings.filter((f:{criterion:string})=>f.criterion==='comprehension');rawB.findings[0].severity='blocking';
 const b=validateScriptReview(rawB,real.product,real.date,research,script,'offline-routing',now);
 const job={id:'f'.repeat(24),product:real.product,date:real.date,edition:'it',research:structuredClone(research),script:structuredClone(script),audit,scriptReview:b,state:'verifying',attempts:1,editorialRepairs:0,assets:[],issues:[],events:[],deliveries:[],createdAt:now.toISOString(),updatedAt:now.toISOString()} as TgJob;
 const before=JSON.stringify(job.script),needsReview=new Error('New A/B deliberately not fabricated');let patches=0;
 const forbidden=async():Promise<never>=>assert.fail('No selection, writer, research, media or publication');
 await assert.rejects(produceTg(job,'[]',{editorialOnly:true,editorialRecovery:true,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,checkpoint:async(state,data)=>{Object.assign(job,data,{state});},patch:async(r,s)=>{
  patches++;return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_18',before:s.sentences[18].text,after:'A Roma, nella casa di Debora Caprioglio, sono stati rubati gioielli e preziosi per circa 60 mila euro.'}]},real.product,r,['sentence_18']);
 },verifyPair:async()=>{assert.equal(job.audit,undefined);assert.equal(job.scriptReview,undefined);throw needsReview;}}),e=>e===needsReview);
 assert.equal(patches,1);assert.equal(job.editorialRepairs,1);assert.notEqual(JSON.stringify(job.script),before);assert.notEqual(scriptDigest(job.script!),audit.scriptSha256);assert.notEqual(job.state,'editorial_ready');assert.equal(job.textApproval,undefined);
 assert.deepEqual(job.script!.sentences.filter((_,i)=>i!==18),script.sentences.filter((_,i)=>i!==18));assert.deepEqual(job.script!.cards,script.cards);assert.deepEqual(job.script!.headlines,script.headlines);
});

function corroborationMaterial(){
 const research=structuredClone(real.corroborationResearch) as TgResearch,source=real.frames.corroboration[0];
 const old=JSON.parse(source.request.input.split('<untrusted_evidence>')[1].split('</untrusted_evidence>')[0]);
 const data=structuredClone(real.research.dossier) as TgAuditEvidence['data'];
 const evidence:TgAuditEvidence={data,sources:data.flatMap(d=>d.sources),webByStory:Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]))};
 const at=new Date(source.request.input.match(/Current UTC (\S+)\./u)![1]),contract=sourceReviewContract(research,evidence,at),wire=structuredClone(source.response);
 for(const c of Object.values(wire.checks) as {evidenceRefs:number[]}[])c.evidenceRefs=c.evidenceRefs.map(n=>Number(Object.entries(contract.material.references).find(([,s])=>s.url===old.references[n].url)![0]));
 return {research,evidence,at,contract,wire,old,source};
}

test('actual weather admit pools different occurrences; the existing adapter cannot infer semantic equivalence from publisher counts',()=>{
 const {contract,wire,old,source}=corroborationMaterial();assert.deepEqual(source.response.checks[weather].evidenceRefs,[44,46,47,49]);
 assert.ok(old.references[44].title.includes('Rodi'));assert.ok(old.references[46].title.includes('salentina'));assert.ok(old.references[47].title.includes('Abruzzo'));
 const checked=contract.validate(wire).checks[weather];assert.equal(checked.coreSupported,true);assert.equal(checked.coherentSources,true,'Replay the real semantic failure, not an invented rejection');
 assert.equal(new Set(checked.sources!.map(s=>s.independentGroup)).size,3);
});

test('corroborator uses the same central occurrence, not a union of topics; a scoped negative retains the other real admitted candidates',async t=>{
 const {research,evidence,at,wire,source}=corroborationMaterial();offline(t,at);let calls=0;
 wire.checks[weather]={...wire.checks[weather],decision:'sources',reason:'Le origini citate descrivono episodi distinti, non due conferme del medesimo fatto centrale.'};
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  calls++;const q=JSON.parse(String(init?.body));assert.equal(q.model,source.request.model);assert.deepEqual(q.reasoning,source.request.reasoning);assert.equal(q.max_output_tokens,source.request.max_output_tokens);
  assert.match(q.input,/SAME concrete central occurrence/u);assert.match(q.input,/do not pool one origin for each occurrence/u);assert.match(q.input,/does not require two sources for every accessory detail/u);assert.match(q.input,/state the material exclusion or limitation in reason/u);
  assert.deepEqual(Object.keys(q.text.format.schema.properties.checks.properties),Object.keys(wire.checks));return answer(wire);
 });
 const result=await corroborateResearch(research,evidence,new AbortController().signal,at,real.product);
 assert.equal(calls,1);assert.equal(result.review.checks[weather].coherentSources,false);assert.equal(result.research.stories.length,8);assert.ok(!result.research.stories.some(s=>s.id===weather));
 assert.deepEqual(result.research.stories.map(s=>s.id),real.research.stories.filter((s:{id:string})=>s.id!==weather).map((s:{id:string})=>s.id));
});

test('Trieste chronology miss is explicitly preserved: eventDate was generated by A, not supplied as an independently verified input field',()=>{
 const check=frame.response.freshness.checks[trieste],story=material.research.stories.find((s:{id:string})=>s.id===trieste);
 assert.equal('eventDate' in story,false);assert.equal(check.eventDate,'2026-11-02');assert.match(check.evidence,/tra il 2 e il 3 novembre/u);
 assert.ok(script.sentences[12].text.includes('nella notte tra ieri e oggi'));
 assert.ok(material.research.sources.some((s:{publishedAt:string;url:string})=>s.url.includes('trieste-incendio-capannone')&&s.publishedAt.startsWith('2026-11-02T08:17')));
 assert.equal(real.audits[1].passed,true);assert.equal(real.audits[1].checks.find((c:{key:string})=>c.key==='sentence_12').status,'supported');
 assert.match(real.frames.A[1].request.instructions,/Distinguish an old event/u,'The existing request already required chronology; no redundant time instruction added');
});
