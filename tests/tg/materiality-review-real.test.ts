import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {validateScriptReview,scriptReviewIsCurrent,scriptReviewEvidenceDigest} from '../../src/lib/tg/script-review';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {buildScriptReviewRequest} from '../../src/lib/tg/agents';
import type {TgProduct,TgResearch,TgScript,TgScriptReview} from '../../src/lib/tg/types';
interface ReplayCase {id?:string;date:string;product:TgProduct;research?:TgResearch;researchFixture?:string;script:TgScript;original:TgScript;expectedNegativeStoryIds:string[];expectedLegitimateOmissions?:string[];raw:unknown;privateReport?:TgScriptReview}
const data=JSON.parse(readFileSync(new URL('./fixtures/materiality-review-live-20261114.json',import.meta.url),'utf8')) as {policy:{common:string;preservation:string;dossier:string};controls:ReplayCase[];positive:ReplayCase;extraFindingAdjudication:{additionalFinding:{storyId:string;evidence:{text:string;urls:string[]}}}};
const source=JSON.parse(readFileSync(new URL('./fixtures/omission-repair-20261114.json',import.meta.url),'utf8')) as {research:TgResearch};
const research=(c:ReplayCase)=>c.research??source.research;
const verdict=(c:ReplayCase)=>validateScriptReview(c.raw,c.product,c.date,research(c),c.script,'recorded-gpt-6.1-sol',new Date(c.date+'T08:32:50Z'),c.original,{dossierReview:true});
test('real candidate B blocks loss of the permanent-revenue proportion and binding offers with explicit meaning consequences',()=>{
 const c=data.controls[0],b=verdict(c);assert.equal(b.passed,false);const losses=b.preservation!.substantialOmissions;
 assert.ok(losses.some(o=>o.storyId===c.expectedNegativeStoryIds[0]&&/30|trenta/u.test(o.missingInformation)&&/permanent/iu.test(o.missingInformation)));
 assert.ok(losses.some(o=>o.storyId===c.expectedNegativeStoryIds[1]&&/vincolant/iu.test(o.missingInformation)));
 assert.ok(losses.every(o=>o.reason.length>=20));
 const extra=b.dossierPreservation!.writerOmissions.find(o=>o.storyId===data.extraFindingAdjudication.additionalFinding.storyId)!;assert.ok(extra);assert.match(extra.missingInformation,/Tajani/u);assert.match(data.extraFindingAdjudication.additionalFinding.evidence.text,/Tajani[\s\S]*firmato da tutti/u);assert.ok(extra.sourceUrls.some(u=>data.extraFindingAdjudication.additionalFinding.evidence.urls.includes(u)));
});
test('real B protects renewal conditions while admitting collateral omissions, including the local judicial branch',()=>{
 const c=data.controls[1],b=verdict(c);assert.equal(b.passed,false);const losses=[...b.preservation!.substantialOmissions,...b.dossierPreservation!.writerOmissions];assert.deepEqual([...new Set(losses.map(o=>o.storyId))],c.expectedNegativeStoryIds);assert.match(losses[0].missingInformation,/requisiti[\s\S]*verifiche[\s\S]*obblighi[\s\S]*qualità/u);
 for(const id of c.expectedLegitimateOmissions!)assert.ok(!losses.some(o=>o.storyId===id));assert.ok(c.script.sentences.some(s=>s.text.includes('salvo che emergano ulteriori elementi concreti')),'Safety qualification retained in the legitimate school synthesis');
});
test('recorded positive compact copy preserves necessary positions and receives complete positive B with the candidate criterion',()=>{
 const c=data.positive,b=verdict(c);assert.equal(b.passed,true);assert.deepEqual(b.issues,[]);assert.deepEqual(b.preservation!.substantialOmissions,[]);assert.deepEqual(b.dossierPreservation!.writerOmissions,[]);assert.equal(b.scriptSha256,scriptDigest(c.script));assert.equal(b.preservation!.originalScriptSha256,scriptDigest(c.original));assert.equal(b.dossierPreservation!.documentedContextSha256,scriptReviewEvidenceDigest(research(c)));
 const spoken=c.script.sentences.map(s=>s.text).join(' ');assert.match(spoken,/Unione europea, Regno Unito e piccoli Stati insulari/u);assert.match(spoken,/requisiti, verifiche periodiche, obblighi contrattuali e standard di qualità/u);assert.equal(spoken.match(/tre miliardi/gu)?.length,1);assert.match(spoken,/in nove anni/u);
});
test('private semantic results cannot satisfy the production receipt contract, and missing review evidence still blocks',()=>{
 const c=data.positive,at=new Date(c.date+'T08:32:50Z'),base={product:c.product,date:c.date,research:research(c),script:c.script,narrativeRevision:{version:1 as const,status:'applied' as const,originalScript:c.original,originalSha256:scriptDigest(c.original),outputSha256:scriptDigest(c.script)}};
 assert.equal(scriptReviewIsCurrent({...base,scriptReview:c.privateReport},at),false,'Private request/protocol hashes must not silently approve a production job');
 const raw=structuredClone(c.raw) as {originalScriptSha256:string;dossierChecks:Record<string,unknown>};raw.originalScriptSha256='wrong';assert.throws(()=>validateScriptReview(raw,c.product,c.date,research(c),c.script,'offline',at,c.original,{dossierReview:true}),/non attestato/u);raw.originalScriptSha256=scriptDigest(c.original);delete raw.dossierChecks[Object.keys(raw.dossierChecks)[0]];assert.throws(()=>validateScriptReview(raw,c.product,c.date,research(c),c.script,'offline',at,c.original,{dossierReview:true}),/incompleto/u);
});
test('the general criterion contains no named-news exception and has not changed productive B',()=>{
 const policy=[data.policy.common,data.policy.preservation,data.policy.dossier].join(' ');assert.doesNotMatch(policy,/Milano|Linate|COP31|Ilva|Tajani|30%|trenta|evacuaz/iu);
 const c=data.positive,q=buildScriptReviewRequest(c.product,c.date,research(c),c.script,c.original);assert.ok(!q.instructions.includes(data.policy.common),'Candidate criterion remains private until rollout validation is complete');
});
