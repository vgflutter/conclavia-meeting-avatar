import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {editorialEconomyEnabled,EDITORIAL_ECONOMY_FROM,WRITER_NARRATIVE_SPACE_POLICY,MATERIAL_OMISSION_CRITERION} from '../../src/lib/tg/editorial-economy';
import {buildScriptReviewRequest,writeEdition} from '../../src/lib/tg/agents';
import {scriptReviewInputDigest,scriptReviewCacheDigest,validateScriptReview,dossierReviewDigest,scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {omissionRepairFacts} from '../../src/lib/tg/editorial-patch';
import {validateScript,scriptDigest} from '../../src/lib/tg/editorial';
import type {TgResearch,TgScript,TgProduct,TgScriptReview} from '../../src/lib/tg/types';
interface Case {date:string;product:TgProduct;research?:TgResearch;script:TgScript;original:TgScript;raw:unknown}
const f=JSON.parse(readFileSync(new URL('./fixtures/omission-repair-20261114.json',import.meta.url),'utf8')) as {product:TgProduct;research:TgResearch;original:TgScript;report:TgScriptReview;date:string;recovery:{script:TgScript;scriptReview:TgScriptReview}};
const live=JSON.parse(readFileSync(new URL('./fixtures/materiality-review-live-20261114.json',import.meta.url),'utf8')) as {controls:Case[];positive:Case};
const proofs=JSON.parse(readFileSync(new URL('./fixtures/editorial-economy-request-proofs.json',import.meta.url),'utf8')) as Record<string,{instructions:string;input:string;schema:string;model:string;effort:string;maxOutputTokens:number}>;
const hash=(s:string)=>createHash('sha256').update(s).digest('hex'),r=(c:Case)=>c.research??f.research;
test('single productive rollout starts on 15 November, preserves earlier dates and remains scoped to the Daily product',()=>{
 assert.equal(EDITORIAL_ECONOMY_FROM,'2026-11-15');assert.equal(editorialEconomyEnabled(f.product,'2026-11-14'),false);assert.equal(editorialEconomyEnabled(f.product,'2026-11-15'),true);assert.equal(editorialEconomyEnabled(f.product,'2026-11-16'),true);
 assert.equal(editorialEconomyEnabled(f.product,'2026-11-14','2026-11-15'),false);assert.equal(editorialEconomyEnabled(f.product,'2026-11-15','2026-11-15'),true);
 assert.equal(editorialEconomyEnabled({...f.product,productionStandard:undefined},'2026-11-15','2026-11-15'),false);assert.equal(editorialEconomyEnabled({...f.product,editorialProfile:undefined},'2026-11-15','2026-11-15'),false);
});
test('future ordinary B requests select the validated criterion by default, with no private override',()=>{
 const date='2026-11-15',q=buildScriptReviewRequest(f.product,date,f.research,f.original,f.original),explicit=buildScriptReviewRequest(f.product,date,f.research,f.original,f.original,{editorialEconomy:true});assert.deepEqual(q,explicit);assert.ok(q.instructions.includes(MATERIAL_OMISSION_CRITERION));assert.ok(q.schema.properties.dossierChecks);
 const old=buildScriptReviewRequest(f.product,'2026-11-14',f.research,f.original,f.original);assert.ok(!old.instructions.includes(MATERIAL_OMISSION_CRITERION));
});
test('consolidated B reproduces the exact three paid candidate requests already validated, without another model call',()=>{
 for(const [id,c]of [['negative-10',live.controls[0]],['negative-14',live.controls[1]],['edition-14',live.positive]] as const){const q=buildScriptReviewRequest(c.product,c.date,r(c),c.script,c.original,{editorialEconomy:true}),p=proofs[id];assert.equal(hash(q.instructions),p.instructions);assert.equal(hash(q.input),p.input);assert.equal(hash(JSON.stringify(q.schema)),p.schema);assert.equal(q.openai.model,p.model);assert.equal(q.openai.reasoningEffort,p.effort);assert.equal(q.maxOutputTokens,p.maxOutputTokens);}
});
test('B policy versions have distinct input/cache identities while the real legacy receipt keeps its exact binding',()=>{
 assert.equal(scriptReviewInputDigest(f.product,f.date,f.research,f.recovery.script,f.original),f.recovery.scriptReview.inputSha256);
 const c=live.positive,old=scriptReviewInputDigest(c.product,c.date,r(c),c.script,c.original),next=scriptReviewInputDigest(c.product,c.date,r(c),c.script,c.original,{editorialEconomy:true});assert.notEqual(old,next);assert.notEqual(scriptReviewCacheDigest(c.product,c.date,r(c),c.script,c.original),scriptReviewCacheDigest(c.product,c.date,r(c),c.script,c.original,{editorialEconomy:true}));assert.notEqual(dossierReviewDigest(),dossierReviewDigest(true));
 const b=validateScriptReview(c.raw,c.product,c.date,r(c),c.script,'recorded',new Date('2026-11-14T08:32:50Z'),c.original,{editorialEconomy:true});assert.equal(b.passed,true);assert.equal(b.inputSha256,next);assert.equal(b.dossierPreservation!.protocolSha256,dossierReviewDigest(true));
 assert.equal(scriptReviewIsCurrent({product:c.product,date:c.date,research:r(c),script:c.script,scriptReview:b,narrativeRevision:{version:1,status:'applied',originalScript:c.original,originalSha256:scriptDigest(c.original),outputSha256:scriptDigest(c.script)}}),false,'A candidate report cannot satisfy the still-disabled productive policy');
});
test('candidate B cannot disable dossier completeness and still blocks the three recorded essential losses',()=>{
 for(const c of live.controls){const request=buildScriptReviewRequest(c.product,c.date,r(c),c.script,c.original,{editorialEconomy:true,dossierReview:false});assert.ok(request.schema.properties.dossierChecks);const b=validateScriptReview(c.raw,c.product,c.date,r(c),c.script,'recorded',new Date(c.date+'T08:32:50Z'),c.original,{editorialEconomy:true,dossierReview:false});assert.equal(b.passed,false);assert.ok(b.preservation!.substantialOmissions.length);assert.ok(b.dossierPreservation);}
});
test('recovery accepts only the two canonical versioned protocols and keeps one fact across target projections',()=>{
 const next=structuredClone(f.report);next.dossierPreservation!.protocolSha256=dossierReviewDigest(true);assert.equal(omissionRepairFacts(f.original,f.research,next).length,1);const unknown=structuredClone(next);unknown.dossierPreservation!.protocolSha256='unrecognized-policy';assert.deepEqual(omissionRepairFacts(f.original,f.research,unknown),[]);
});
test('existing writer gains planning in its one existing request, preserving model/schema/output allowance and selected order',async()=>{
 const native=globalThis.fetch,keys=['TG_AI_ENABLED','PODCAST_AI_ENABLED','OPENAI_API_KEY','TG_RESEARCH_TRACE_DIR'],previous=keys.map(k=>process.env[k]);Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only'});delete process.env.TG_RESEARCH_TRACE_DIR;const calls:Record<string,unknown>[]=[];
 globalThis.fetch=async(_url,init)=>{calls.push(JSON.parse(String(init?.body)));throw Error('OFFLINE_REQUEST_CAPTURE');};
 try{for(const editorialEconomy of [false,true])await assert.rejects(writeEdition(f.product,f.research,AbortSignal.timeout(5000),undefined,f.date,undefined,{editorialEconomy}));assert.equal(calls.length,2);const old=calls[0] as {input:string;model:string;text:unknown;max_output_tokens:number;reasoning:unknown;instructions:string},next=calls[1] as typeof old;assert.match(old.input,/No total word target/u);assert.ok(next.input.includes(WRITER_NARRATIVE_SPACE_POLICY));assert.doesNotMatch(next.input,/No total word target|There is no body word target|without a word or five-minute target/u);assert.match(next.input,/Keep the ordered selected stories/u);assert.equal(next.model,old.model);assert.deepEqual(next.text,old.text);assert.deepEqual(next.reasoning,old.reasoning);assert.equal(next.max_output_tokens,old.max_output_tokens);assert.equal(next.instructions,old.instructions);
 const evidence=(s:string)=>s.match(/<untrusted_evidence>([\s\S]*?)<\/untrusted_evidence>/u)![1];assert.equal(evidence(old.input),evidence(next.input));
 await assert.rejects(writeEdition(f.product,f.research,AbortSignal.timeout(5000),undefined,'2026-11-15'));assert.equal(calls.length,3);const ordinaryFuture=calls[2] as typeof old;assert.ok(ordinaryFuture.input.includes(WRITER_NARRATIVE_SPACE_POLICY));assert.equal(ordinaryFuture.model,next.model);assert.equal(ordinaryFuture.max_output_tokens,next.max_output_tokens);assert.equal(evidence(ordinaryFuture.input),evidence(next.input));
 }finally{globalThis.fetch=native;keys.forEach((key,n)=>previous[n]===undefined?delete process.env[key]:process.env[key]=previous[n]);}
});
test('planning stays advisory: a complete longer script is still valid and has no local word truncation',()=>{
 assert.ok(f.recovery.script.sentences.reduce((n,s)=>n+s.text.split(/\s+/u).length,0)>945);assert.doesNotThrow(()=>validateScript(f.recovery.script,f.product,f.research));assert.match(WRITER_NARRATIVE_SPACE_POLICY,/never a limit/u);assert.match(WRITER_NARRATIVE_SPACE_POLICY,/use more time/u);
});
