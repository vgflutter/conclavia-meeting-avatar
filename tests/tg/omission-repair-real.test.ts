import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {omissionRepairFacts,omissionRepairIssue,writerOmissionReason,patchRequestTargets,editorialPatchSchema,bindEditorialPatch,applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {scriptReviewEvidenceDigest} from '../../src/lib/tg/script-review';
import {patchEdition} from '../../src/lib/tg/agents';
import type {TgScript,TgScriptReview,TgResearch,TgProduct,TgAudit,TgJob} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/omission-repair-20261114.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch;original:TgScript;report:TgScriptReview;date:string;recovery:{script:TgScript;audit:TgAudit;scriptReview:TgScriptReview};provenance:{originalSha256:string;dossierSha256:string}};
const facts=()=>omissionRepairFacts(f.original,f.research,f.report);
const setup=()=>{const fs=facts(),issues=fs.map(omissionRepairIssue);return {fs,issues,targets:patchRequestTargets(f.original,issues)};};
const replacement=(index=15)=>f.original.sentences[index].text+' Secondo gli oncologi, tre miliardi di euro del Fondo per i farmaci innovativi sono rimasti inutilizzati in nove anni.';
test('14 November: one source-bound omission projected to two clauses becomes ONE insertion task',()=>{
 assert.equal(scriptDigest(f.original),f.provenance.originalSha256);assert.equal(scriptReviewEvidenceDigest(f.research),f.provenance.dossierSha256);
 assert.equal(f.report.clauses.filter(c=>!c.content).length,2);const fs=facts();assert.equal(fs.length,1);assert.deepEqual(fs[0].targets,['sentence_15','sentence_16']);
 const findings=classifyEditorialFindings({script:f.original,research:f.research,scriptReview:f.report});assert.equal(findings.length,1);assert.equal(findings[0].reason,writerOmissionReason(fs[0]));assert.deepEqual(findings[0].targets,fs[0].targets);
});
test('duplicate exact evidence identity collapses; same amount, sources or words do not merge distinct facts',()=>{
 const r=structuredClone(f.report),o=r.dossierPreservation!.writerOmissions[0];r.dossierPreservation!.writerOmissions.push({...o,sourceUrls:[...o.sourceUrls].reverse()});assert.equal(omissionRepairFacts(f.original,f.research,r).length,1);
 r.dossierPreservation!.writerOmissions.push({...o,missingInformation:o.missingInformation.replace('nove anni','un anno')});assert.equal(omissionRepairFacts(f.original,f.research,r).length,2);
 r.dossierPreservation!.writerOmissions.push({...o,missingInformation:o.missingInformation.replace('sono rimasti inutilizzati','non sono rimasti inutilizzati')});assert.equal(omissionRepairFacts(f.original,f.research,r).length,3);
 r.dossierPreservation!.writerOmissions.push({...o,storyId:f.research.stories[0].id,sourceUrls:[f.research.sources.find(s=>f.research.stories[0].sourceIds.includes(s.id))!.url]});assert.equal(omissionRepairFacts(f.original,f.research,r).length,4);
});
test('stale copy/evidence and missing evidence are never trusted as deduplication identity',()=>{
 const r=structuredClone(f.report);r.scriptSha256='stale';assert.deepEqual(omissionRepairFacts(f.original,f.research,r),[]);r.scriptSha256=scriptDigest(f.original);r.dossierPreservation!.documentedContextSha256='stale';assert.deepEqual(omissionRepairFacts(f.original,f.research,r),[]);r.dossierPreservation!.documentedContextSha256=scriptReviewEvidenceDigest(f.research);r.dossierPreservation!.writerOmissions[0].sourceUrls=[];assert.throws(()=>omissionRepairFacts(f.original,f.research,r),/Omissione obbligatoria/u);
});
test('an independent blocking finding on the same clause remains in recovery',()=>{
 const r=structuredClone(f.report),other='La frase contiene una diversa attribuzione sostanzialmente errata.';r.clauses[15].reason=other+'; '+r.clauses[15].reason;
 const findings=classifyEditorialFindings({script:f.original,research:f.research,scriptReview:r});assert.equal(findings.length,2);assert.equal(findings[1].reason,other);
});
test('one omission can be bound once to either authorized paragraph, preserving all other exact text',()=>{
 for(const index of [15,16]){const {fs,targets}=setup(),raw={baseSha256:scriptDigest(f.original),changes:[{target:`sentence_${index}`,after:replacement(index),resolves:[fs[0].id]}]},bound=bindEditorialPatch(f.original,raw,targets,fs),candidate=applyEditorialPatch(f.original,bound,f.product,f.research,targets.map(t=>t.target),fs);
 assert.equal(candidate.sentences.map(s=>s.text).join(' ').match(/tre miliardi/gu)?.length,1);candidate.sentences.forEach((s,i)=>{if(i!==index)assert.deepEqual(s,f.original.sentences[i]);});assert.deepEqual(candidate.cards,f.original.cards);assert.deepEqual(candidate.headlines,f.original.headlines);assert.ok(candidate.sentences[index].text.includes('in nove anni'));
 }
});
test('reject duplicated, unknown, unresolved or cross-story insertion bindings',()=>{
 const {fs,targets}=setup(),base={baseSha256:scriptDigest(f.original)},change={target:'sentence_15',after:replacement(),resolves:[fs[0].id]};
 for(const changes of [[change,{...change,target:'sentence_16'}],[{...change,resolves:[fs[0].id,fs[0].id]}],[{...change,resolves:['unknown']}],[{...change,resolves:[]}],[{...change,resolves:undefined}],[{...change,after:f.original.sentences[15].text}]])assert.throws(()=>bindEditorialPatch(f.original,{...base,changes},targets,fs));
 assert.throws(()=>bindEditorialPatch(f.original,{...base,changes:[{...change,target:'sentence_1'}]},[...targets,{target:'sentence_1',before:f.original.sentences[1].text}],fs));
 const schema=editorialPatchSchema(f.original,targets,fs,true);assert.equal(schema.properties.changes.maxItems,1);assert.equal(editorialPatchSchema(f.original,targets).properties.changes.maxItems,16);
 const two=[...fs,{...fs[0],id:'distinct',missingInformation:'Un fatto diverso con lo stesso importo.'}];assert.doesNotThrow(()=>bindEditorialPatch(f.original,{...base,changes:[{...change,resolves:two.map(o=>o.id)}]},targets,two));assert.throws(()=>bindEditorialPatch(f.original,{...base,changes:[change]},targets,two));
});
test('real patch adapter sends omission once outside target issues; provider and historical input stay unchanged',async()=>{
 const originalFetch=globalThis.fetch,names=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],prior=names.map(k=>process.env[k]);let calls=0;
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'test-no-provider'});delete process.env.TG_RESEARCH_TRACE_DIR;
 const {fs,issues}=setup(),before=JSON.stringify(f);
 globalThis.fetch=async(_url,init)=>{calls++;const q=JSON.parse(String(init?.body)),input=JSON.parse(q.input);assert.equal(input.omissionRepairs.length,1);assert.deepEqual(input.targets.map((t:{issues:string[]})=>t.issues),[[],[]]);assert.equal(q.text.format.schema.properties.resolutions.required.length,1);
 return new Response(JSON.stringify({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({baseSha256:scriptDigest(f.original),replacements:{sentence_15:replacement(),sentence_16:null},resolutions:{[fs[0].id]:'sentence_15'}})}]}],usage:{input_tokens:1,output_tokens:1}}),{status:200});};
 try{const s=await patchEdition(f.product,f.research,f.original,issues,AbortSignal.timeout(10000),f.date,fs);assert.equal(calls,1);assert.equal(s.sentences[16].text,f.original.sentences[16].text);assert.equal(JSON.stringify(f),before);}finally{globalThis.fetch=originalFetch;names.forEach((k,i)=>{if(prior[i]===undefined)delete process.env[k];else process.env[k]=prior[i];});}
});

test('14 November pipeline: one repair fact, one patch, new A/B on the changed hash and manual editorial gate',async()=>{
 const {produceTg}=await import('../../src/lib/tg/pipeline'),{freshnessFixture}=await import('./freshness-fixture');
 const at=new Date(f.recovery.audit.checkedAt!),job:TgJob={id:'f'.repeat(24),edition:'it',date:f.date,state:'verifying',product:f.product,research:structuredClone(f.research),script:structuredClone(f.original),narrativeRevision:{version:1,status:'applied',originalSha256:scriptDigest(f.original),originalScript:structuredClone(f.original),outputSha256:scriptDigest(f.original)},assets:[],issues:[],events:[],attempts:1,deliveries:[],createdAt:at.toISOString(),updatedAt:at.toISOString()};let pairs=0,patches=0;
 await produceTg(structuredClone(job),'[]',{now:()=>at,editorialOnly:true,editorialRecovery:true,research:async()=>assert.fail('No research'),write:async()=>assert.fail('No writer'),audit:async()=>assert.fail('Pair only'),reviewScript:async()=>assert.fail('Pair only'),voice:async()=>assert.fail('No media'),render:async()=>assert.fail('No media'),editorialReady:async()=>{},checkpoint:async(state,data)=>{Object.assign(job,data,{state});},
 verifyPair:async(r,s)=>{pairs++;if(pairs===1)return {audit:{...f.recovery.audit,scriptSha256:scriptDigest(s),freshness:freshnessFixture(r,s,at)},scriptReview:structuredClone(f.report)};assert.equal(scriptDigest(s),scriptDigest(f.recovery.script));return {audit:structuredClone(f.recovery.audit),scriptReview:structuredClone(f.recovery.scriptReview)};},
 patch:async(_r,s,issues,repairFacts)=>{patches++;assert.equal(issues.length,1);assert.deepEqual(repairFacts,facts());assert.equal(scriptDigest(s),scriptDigest(f.original));return structuredClone(f.recovery.script);}});
 assert.equal(pairs,2);assert.equal(patches,1);assert.equal(job.state,'editorial_ready',JSON.stringify({issues:job.issues,recovery:job.editorialRecovery}));assert.equal(job.editorialRecovery!.patchRequests,1);assert.equal(job.scriptReview!.passed,true);assert.equal(job.audit!.passed,true);assert.equal(job.approvedAt,undefined);assert.equal(job.manifest,undefined);
});
