import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {classifyEditorialFindings,unavailableSourceFindings,usableReserves,recoveryState} from '../../src/lib/tg/editorial-recovery';
import {requireFreshCandidates} from '../../src/lib/tg/freshness';
import {sourceEvidenceStatus} from '../../src/lib/tg/selection-report';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {produceTg} from '../../src/lib/tg/pipeline';
import {runProductionJob} from '../../src/lib/tg/production-runner';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {freshnessFixture} from './freshness-fixture';
import type {TgJob,TgResearch,TgScript,TgProduct} from '../../src/lib/tg/types';

const at=new Date('2026-11-05T18:10:13Z');
const real=JSON.parse(readFileSync(new URL('./fixtures/patch-noop-real-20261105.json',import.meta.url),'utf8')) as {product:TgProduct;script:TgScript;research:TgResearch};
/** Actual text/source projection, synthetic positive verdicts solely for testing
 * persistence/orchestration. No inherited editorial approval or provider call. */
function job(){
 const j=reviewFixture(at);j.product={...real.product,productionMode:'editorial'};j.date='2026-11-05';j.state='verifying';j.assets=[];
 j.research=structuredClone(real.research);j.script=structuredClone(real.script);
 j.audit={...j.audit!,scriptSha256:scriptDigest(j.script),freshness:freshnessFixture(j.research,j.script,at)};
 j.scriptReview=scriptReviewFixture(j.product,j.date,j.research,j.script,at);return j;
}
const forbidden=async():Promise<never>=>assert.fail('No provider, complete rewrite, research or media in this offline test');
function reserve(sources:TgResearch['sources']){
 const j=job(),story={...structuredClone(j.research!.stories[0]),id:'controlled-reserve',headline:'Controlled distinct event',changedSinceYesterday:'A distinct supported state in the controlled fixture.',sourceIds:sources.map(s=>s.id),facts:[{text:'Controlled common claim for reserve selection, not actual news.',sourceIds:sources.map(s=>s.id)}]};
 j.research!.reservePool=[{story,sources,checkedAt:at.toISOString(),check:{coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',reason:'Controlled fixture with explicitly assessed references, not a factual judgement.',decisionReason:'admitted',sourceUrls:sources.map(s=>s.url)}}];
 return j;
}
function sources(){return [
 {id:'a',url:'https://www.ansa.it/test/original',independentGroup:'ansa',publisher:'ANSA'},
 {id:'b',url:'https://www.ansa.it/test/wire-copy',independentGroup:'bbc',publisher:'ANSA'},
 {id:'c',url:'https://www.bbc.com/test/original',independentGroup:'bbc',publisher:'BBC'},
 ].map(s=>({...s,publishedAt:new Date(at.getTime()-60000).toISOString(),title:'Controlled source',evidence:'Controlled common claim for branch verification.'}));}

test('two labels on the same publisher remain insufficient, but route to the affected story rather than a global register failure',()=>{
 const j=job(),r=j.research!,id=r.stories[0].id,a=r.sources.find(s=>s.id===r.stories[0].sourceIds[0])!;
 const used=new Set(r.stories[0].sourceIds);
 r.sources=r.sources.map((s,i)=>used.has(s.id)?{...s,url:a.url+'?copy='+i,independentGroup:'controlled-label-'+i}:s);
 assert.throws(()=>requireFreshCandidates(r,at,[]),/indipendenti/);
 const findings=unavailableSourceFindings(r,at,[]);
 assert.deepEqual(findings.map(f=>[f.kind,f.storyIds]),[['unusable-story',[id]]]);
});

test('verified reserves use an actually independent pair across all eligible sources, irrespective of source order',()=>{
 const list=sources(),j=reserve(list),before=JSON.stringify(j);
 assert.equal(sourceEvidenceStatus(list,at),'pair-present');
 assert.equal(usableReserves(j.research!,recoveryState(j),at).length,1,'The same-host second reference cannot hide the valid third original');
 j.research!.reservePool![0].sources=[list[1],list[0],list[2]];
 assert.equal(usableReserves(j.research!,recoveryState(j),at).length,1,'No valid partner for the first reference; a later independent pair still exists');
 const withoutIndependent=reserve(list.slice(0,2));
 assert.equal(usableReserves(withoutIndependent.research!,recoveryState(withoutIndependent),at).length,0);
 assert.equal(JSON.stringify(reserve(list)),before,'Selection must not mutate the input or create new provenance');
});

test('an expired first reserve source cannot hide two remaining current originals; expired or unassessed reserves still fail',()=>{
 const list=sources();list[0].publishedAt=new Date(at.getTime()-73*3600000).toISOString();list[1].independentGroup='ansa';
 const j=reserve(list);assert.equal(usableReserves(j.research!,recoveryState(j),at).length,1);
 list[1].publishedAt=list[0].publishedAt;
 const stale=reserve(list);assert.equal(usableReserves(stale.research!,recoveryState(stale),at).length,0);
 const unassessed=reserve(sources());unassessed.research!.reservePool![0].check.coreSupported=false;
 assert.equal(usableReserves(unassessed.research!,recoveryState(unassessed),at).length,0);
});

test('an update-proof gap keeps using the existing targeted path; an unverifiable central event still excludes',async()=>{
 const j=job(),id=j.research!.stories[0].id;let checks=0,patches=0;
 j.audit=undefined;j.scriptReview=undefined;
 await produceTg(j,'[]',{editorialOnly:true,editorialRecovery:true,now:()=>at,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,
  editorialReady:async()=>{},patch:async()=>{patches++;return forbidden();},verifyPair:async(r,s)=>{
   checks++;const baseline=job(),audit={...baseline.audit!,scriptSha256:scriptDigest(s)},b=scriptReviewFixture(j.product,j.date,r,s,at);
   if(checks===1){audit.passed=false;audit.researchRequired=[id];audit.freshness!.checks[0].latest!.status='unverifiable';audit.freshness!.checks[0].latest!.evidence='Controlled update-proof gap: the central event is supported, but A requests a pertinent current proof.';audit.freshness!.passed=false;audit.freshness!.issues=[`${id}: controlled current proof requested`];audit.issues=[...audit.freshness!.issues];}
   return {audit,scriptReview:b};
  },checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});},
 });
 assert.equal(j.state,'editorial_ready');assert.equal(checks,2);assert.equal(patches,0);assert.equal(j.research!.stories.length,7);
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='evidence-request').length,1);
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);
 const negative=job();negative.audit!.passed=false;negative.audit!.researchRequired=[];negative.audit!.freshness!.checks[0].status='unverifiable';
 assert.ok(classifyEditorialFindings(negative).some(f=>f.kind==='unusable-story'));
});

test('an unchanged repeated proof request excludes only the unresolved story and rechecks the remaining draft',async()=>{
 const j=job(),id=j.research!.stories[0].id,original=structuredClone(j.script);let checks=0;
 j.audit=undefined;j.scriptReview=undefined;
 await produceTg(j,'[]',{editorialOnly:true,editorialRecovery:true,editorialReady:async()=>{},now:()=>at,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,patch:forbidden,
  verifyPair:async(r,s)=>{
   checks++;const a=job().audit!;a.scriptSha256=scriptDigest(s);a.freshness=freshnessFixture(r,s,at);
   if(r.stories.some(v=>v.id===id)){a.passed=false;a.researchRequired=[id];a.freshness.passed=false;a.freshness.checks[0].latest!.status='unverifiable';a.freshness.issues=[`${id}: controlled update-proof gap still unresolved`];a.issues=[...a.freshness.issues];}
   return {audit:a,scriptReview:scriptReviewFixture(j.product,j.date,r,s,at)};
  },checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});},
 });
 assert.equal(j.state,'editorial_ready');assert.equal(checks,3);assert.deepEqual(j.script!.sentences,original!.sentences.filter(s=>s.storyId!==id));
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='evidence-request').length,1);
 assert.equal(j.editorialRecovery!.decisions.at(-1)!.action,'story-excluded');assert.equal(j.audit!.passed,true);
 assert.equal(j.editorialRecovery!.decisions.filter(d=>d.action==='no-progress').length,1);assert.equal(j.textApproval,undefined);
});

async function persistenceSetup(t:TestContext){
 t.mock.timers.enable({apis:['Date'],now:at.getTime()});
 const root=await mkdtemp(path.join(os.tmpdir(),'cdaily-aux-export-')),old=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=root;
 t.after(async()=>{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(root,{recursive:true,force:true});});
 t.mock.method(globalThis,'fetch',forbidden);const j=job(),dir=path.join(root,j.id);await mkdir(dir,{recursive:true});
 return {j,dir};
}
test('an auxiliary draft export failure after canonical persistence does not block the already verified edition',async t=>{
 const {j,dir}=await persistenceSetup(t),warnings:unknown[][]=[];t.mock.method(console,'error',(...args:unknown[])=>warnings.push(args));
 await mkdir(path.join(dir,'draft-script.json')); // Reproduce an export rename failure, not a canonical save failure.
 await runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});}});
 assert.equal(j.state,'editorial_ready');assert.equal(j.script!.sentences.length,real.script.sentences.length);
 assert.equal((await readFile(path.join(dir,'narration.txt'),'utf8')).replace(/\s+/gu,' ').trim(),j.script!.sentences.map(s=>s.text).join(' '));
 assert.ok(warnings.some(v=>JSON.stringify(v).includes('tg_draft_export_unavailable')));
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.deepEqual(j.assets,[]);
});
test('a canonical checkpoint failure remains fatal; it is not treated as an optional export',async t=>{
 const {j}=await persistenceSetup(t),failure=new Error('Controlled canonical persistence failure');
 await assert.rejects(runProductionJob(j,[],{signal:new AbortController().signal,editorialOnly:true,readJob:async()=>j,checkpoint:async()=>{throw failure;}}),e=>e===failure);
});
