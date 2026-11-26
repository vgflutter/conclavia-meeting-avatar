import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdir,rm,readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {editorialFixture} from './editorial-fixture';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {auditIsCurrent,approvalIsBound,createEditorialApproval} from '../../src/lib/tg/review';
import {validateHistoricalSource,createHistoricalReceipt,assertHistoricalMediaPermit} from '../../src/lib/tg/historical-rehearsal';
import {synthesize} from '../../src/lib/tg/media';
import type {TgManifest} from '../../src/lib/tg/types';
const fixture=()=>{const job=editorialFixture(new Date('2026-10-20T07:40:00Z'));job.state='editorial_ready';job.revision=26;job.assets=[];return job;};
test('original historical reviews validate their frozen text without becoming fresh today',()=>{
 const job=fixture(),before=JSON.stringify(job),hash=scriptDigest(job.script!);
 assert.equal(auditIsCurrent(job),false);assert.equal(validateHistoricalSource(job,hash,26).scriptSha256,hash);assert.equal(JSON.stringify(job),before);
 const bad=structuredClone(job);bad.script!.sentences[0].text+='Changed';assert.throws(()=>validateHistoricalSource(bad,hash,26),/Snapshot/u);
 for(const key of ['audit','scriptReview'] as const){const bad=structuredClone(job);bad[key]!.passed=false;assert.throws(()=>validateHistoricalSource(bad,hash,26),/A\/B/u);}
 const changed=structuredClone(job);changed.research!.sources[0].evidence+=' Changed';assert.throws(()=>validateHistoricalSource(changed,hash,26),/A\/B/u);
});
test('historical permission is bound to private output, source version, explicit confirmation and immutable content',async()=>{
 const job=fixture(),base=path.resolve('.tg-artifacts/rehearsals',job.date);await mkdir(base,{recursive:true});const dir=path.join(base,'historical-fixture-'+randomBytes(4).toString('hex')),root=path.join(dir,'artifacts');await mkdir(root,{recursive:true});
 const savedRoot=process.env.TG_ARTIFACT_DIR,savedPublish=process.env.TG_PUBLISH_ENABLED;process.env.TG_ARTIFACT_DIR=root;process.env.TG_PUBLISH_ENABLED='false';
 try{
  const input={confirmed:true,reviewer:'Fixture user',scriptSha256:scriptDigest(job.script!),revision:26,privateJobId:'b'.repeat(24),artifactRoot:root};
  const receipt=createHistoricalReceipt(job,input),permit={source:job,receipt};
  assert.equal(assertHistoricalMediaPermit(input.privateJobId,job.product,job.date,job.research!,job.script!,permit).publicationEligible,false);
  assert.throws(()=>createHistoricalReceipt(job,{...input,confirmed:false}),/esplicita/u);
  const changed=structuredClone(job.script!);changed.description+='change';assert.throws(()=>assertHistoricalMediaPermit(input.privateJobId,job.product,job.date,job.research!,changed,permit),/isolamento/u);
  process.env.TG_PUBLISH_ENABLED='true';assert.throws(()=>assertHistoricalMediaPermit(input.privateJobId,job.product,job.date,job.research!,job.script!,permit),/isolamento/u);process.env.TG_PUBLISH_ENABLED='false';
  process.env.TG_ARTIFACT_DIR=path.resolve('.tg-artifacts');assert.throws(()=>assertHistoricalMediaPermit(input.privateJobId,job.product,job.date,job.research!,job.script!,permit),/isolamento/u);
 }finally{if(savedRoot===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=savedRoot;if(savedPublish===undefined)delete process.env.TG_PUBLISH_ENABLED;else process.env.TG_PUBLISH_ENABLED=savedPublish;await rm(dir,{recursive:true,force:true});}
});
test('normal synthesis still demands its manual approval and never calls a provider',async()=>{
 const job=fixture();job.product.textReviewMode='manual';let calls=0;const original=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error('Provider forbidden');};
 try{await assert.rejects(synthesize(job.id,job.product,job.date,job.research!,job.script!,AbortSignal.timeout(1000)),/OK manuale/u);assert.equal(calls,0);}finally{globalThis.fetch=original;}
});
test('historical and demo media are rejected by public approval even with an approval-looking job',()=>{
 const job=fixture();job.product.productionMode='full';job.manifest={demo:true,historicalRehearsal:{kind:'historical-private',publicationEligible:false}} as TgManifest;
 job.approvedAt=new Date().toISOString();assert.equal(approvalIsBound(job),false);
 assert.throws(()=>createEditorialApproval({...job,product:{...job.product,automatic:false},state:'needs_review'},{reviewer:'Fixture'}),/verifica|privata/u);
});
test('historical adapter has no editorial, database or publication port',async()=>{
 const text=await readFile('scripts/tg/historical-rehearsal-media.ts','utf8');
 for(const forbidden of ['produceTg','writeEdition','researchEdition','judgeEdition','connectToDatabase','publishReadyTg','upload'])assert.ok(!text.includes(forbidden),forbidden);
 assert.match(text,/audio\/transcriptions/u);assert.match(await readFile('scripts/tg/daily-render-surface.ts','utf8'),/NON PUBBLICABILE/u);
});
