import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {createSourceBasedApproval,sourceBasedMediaIsBound,approvalIsBound,createAiApproval} from '../../src/lib/tg/review';
import {assertSiteReady,publicSiteEdition,publicEditionHtml,publishEditionToSite,reconcileSitePublication} from '../../src/lib/tg/site-publication';
import {checkedDailyFixture} from './editorial-fixture';
import type {TgJob} from '../../src/lib/tg/types';

const at=new Date('2026-12-12T06:05:00Z');
function sealManifest(job:TgJob){
 const json=JSON.stringify(job.manifest),asset=job.assets.find(a=>a.name==='manifest.json')!;
 asset.bytes=Buffer.byteLength(json);asset.sha256=createHash('sha256').update(json).digest('hex');
}
function fixture(clock=at){
 const product={...parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8'))).product,editorialMode:'source-based' as const,productionTime:'06:00',textReviewMode:'ai' as const};
 const job=checkedDailyFixture(clock,product);job.state='reviewing';
 delete job.audit;delete job.scriptReview;delete job.finalReview;delete job.releaseFreshness;
 sealManifest(job);return job;
}
function approved(){const job=fixture();return {...job,...createSourceBasedApproval(job,at),state:'ready' as const};}

test('brief edition binds both ranked IDs to the receipt and keeps the full title distinct from the lead',()=>{
 const now=new Date('2026-12-14T05:42:00Z');
 const job=fixture(now);
 job.script!.title='Aurora, il nuovo centro e le misure per le famiglie';
 job.script!.headlines=job.research!.stories.map(s=>({storyId:s.id,title:s.headline}));
 const ids=job.script!.headlines!.map(h=>h.storyId);
 job.script!.shortStoryIds=[ids[1],ids[0]];
 sealManifest(job);
 const ready={...job,...createSourceBasedApproval(job,now),state:'ready' as const};
 assertSiteReady(ready,[],now);
 const release=publicSiteEdition(ready,now.toISOString());
 assert.equal(release.title,job.script!.title+' | 2026-12-14');
 assert.equal(release.socialPosts.youtube.title,release.title);
 assert.equal(release.stories[0].title,job.script!.headlines![0].title);
 assert.equal(JSON.stringify(release).includes('shortStoryIds'),false);
 ready.script!.shortStoryIds!.reverse();
 assert.equal(approvalIsBound(ready,{},now),false);
});

test('source-based approval publishes a source-bound technical package without any AI verdict',()=>{
 const job=approved();assert.equal(sourceBasedMediaIsBound(job,at),true);assert.equal(approvalIsBound(job,{},at),true);
 assert.doesNotThrow(()=>assertSiteReady(job,[],at));assert.deepEqual(job.review.checks,{sources:true,mediaIntegrity:true});
 assert.equal(job.review.mode,'source-based');assert.deepEqual(job.publicationPlan.platforms,[]);
 assert.equal(job.audit,undefined);assert.equal(job.scriptReview,undefined);assert.equal(job.finalReview,undefined);
 const data=publicSiteEdition(job,at.toISOString());
 assert.deepEqual(data.review,{mode:'source-based',scope:'website',facts:false,editorial:false,video:false,technicalMedia:true,sourcesCollectedAt:job.research!.collectedAt});
 assert.equal(data.distribution.eligible,true);assert.equal(data.media['portrait.mp4'].sha256,job.assets.find(a=>a.name==='portrait.mp4')!.sha256);
 assert.ok(data.sources.length);assert.match(publicEditionHtml(data),/nessuna revisione AI indipendente successiva/u);
 assert.match(publicEditionHtml(data),/Fonti e copione sono riportati sotto/u);
 const {sha256,...body}=data;assert.equal(sha256,createHash('sha256').update(JSON.stringify(body)).digest('hex'));
});

test('the approval binds every source, text, product and technical asset without retimestamping source collection',()=>{
 const job=approved(),collected=job.research!.collectedAt;
 for(const mutate of [
  (j:TgJob)=>{j.research!.sources[0].evidence+=' changed';},
  (j:TgJob)=>{j.research!.collectedAt='2026-12-12T06:04:59Z';},
  (j:TgJob)=>{j.script!.sentences[1].text+=' Changed';},
  (j:TgJob)=>{j.product.productionTime='05:59';},
  (j:TgJob)=>{j.assets[0].sha256='c'.repeat(64);},
  (j:TgJob)=>{j.assets[0].bytes++;},
  (j:TgJob)=>{j.review!.checks.facts=true;},
  (j:TgJob)=>{j.approvedAt=new Date(at.getTime()+1000).toISOString();},
 ]){const changed=structuredClone(job);mutate(changed);assert.equal(approvalIsBound(changed,{},at),false);assert.throws(()=>assertSiteReady(changed,[],at));}
 assert.equal(job.research!.collectedAt,collected);
 assert.equal(approvalIsBound(job,{},new Date(at.getTime()+12*3600000)),true,'Source collection is a dated snapshot, without a new live AI freshness gate');
});

test('missing, duplicate, corrupt or mistimed files and mismatched manifest cannot receive a technical approval',()=>{
 for(const mutate of [
  (j:TgJob)=>{j.assets.pop();},
  (j:TgJob)=>{j.assets.push({...j.assets[0]});},
  (j:TgJob)=>{j.assets[0].sha256='invalid';},
  (j:TgJob)=>{j.assets[0].bytes=NaN;},
  (j:TgJob)=>{j.assets[0].duration=j.manifest!.seconds+1;},
  (j:TgJob)=>{delete j.assets[0].duration;},
  (j:TgJob)=>{j.manifest!.cues[1].text+=' Different';sealManifest(j);},
  (j:TgJob)=>{j.manifest!.product={...j.product,productionTime:'05:59'};sealManifest(j);},
  (j:TgJob)=>{j.manifest!.date='2026-12-11';sealManifest(j);},
  (j:TgJob)=>{j.assets.find(a=>a.name==='manifest.json')!.sha256='e'.repeat(64);},
  (j:TgJob)=>{j.assets.find(a=>a.name==='manifest.json')!.bytes++;},
  (j:TgJob)=>{j.script!.sentences[1].sourceIds=['missing-source'];j.manifest!.cues[1].sourceIds=['missing-source'];sealManifest(j);},
  (j:TgJob)=>{j.research!.sources[0].url='http://example.test/insecure';},
 ]){const job=fixture();mutate(job);assert.equal(sourceBasedMediaIsBound(job,at),false);assert.throws(()=>createSourceBasedApproval(job,at));}
});

test('explicit current automatic policy never admits manual, historical, private, terminal or other products',()=>{
 for(const mutate of [
  (j:TgJob)=>{delete j.product.editorialMode;},(j:TgJob)=>{j.product.automatic=false;},
  (j:TgJob)=>{j.product.textReviewMode='manual';},(j:TgJob)=>{j.product.productionMode='editorial';},
  (j:TgJob)=>{j.product.siteFirst=false;},(j:TgJob)=>{j.product.programme='ma-quindi';},
  (j:TgJob)=>{j.privateEditorial={kind:'private-editorial',publicationEligible:false,startedAt:at.toISOString(),deadline:at.toISOString()};},
  (j:TgJob)=>{j.manifest!.demo=true;},
  (j:TgJob)=>{Object.assign(j.manifest!,{historicalRehearsal:{schema:1}});},
  ...(['failed','blocked','cancelled'] as const).map(state=>(j:TgJob)=>{j.state=state;}),
 ]){const job=fixture();mutate(job);sealManifest(job);assert.throws(()=>createSourceBasedApproval(job,at));}
 const job=approved();assert.equal(approvalIsBound(job,{},new Date('2026-12-13T06:05:00Z')),false);
 assert.throws(()=>assertSiteReady(job,[],new Date('2026-12-13T06:05:00Z')));
 assert.throws(()=>createSourceBasedApproval(fixture(),new Date('2026-12-12T04:59:00Z')));
 assert.throws(()=>createAiApproval(fixture(),at,{}),'Source-based production cannot be advertised as independently AI-reviewed');
});

test('a committed source-based release recovers its lost ACK the next day, never authorizing a new publication',async()=>{
 const base=await mkdtemp(path.join(tmpdir(),'cdaily-source-ack-')),old=process.env.TG_ARTIFACT_DIR;
 process.env.TG_ARTIFACT_DIR=path.join(base,'private');
 try{
  const raw=fixture(),directory=path.join(process.env.TG_ARTIFACT_DIR,raw.id),root=path.join(base,'public');await mkdir(directory,{recursive:true});
  // Synthetic bytes exercise the real copy/hash/commit path, not video decoding.
  for(const asset of raw.assets){const bytes=Buffer.from(asset.name==='manifest.json'?JSON.stringify(raw.manifest):'Synthetic ACK fixture '+asset.name);await writeFile(path.join(directory,asset.name),bytes);asset.bytes=bytes.length;asset.sha256=createHash('sha256').update(bytes).digest('hex');}
  const job={...raw,...createSourceBasedApproval(raw,at),state:'ready' as const},publishedAt=new Date('2026-12-12T22:59:59Z'),later=new Date('2026-12-13T06:05:00Z');
  const receipt=await publishEditionToSite(job,root,[],publishedAt,async()=>{});
  assert.equal(job.sitePublication,undefined,'The simulated DB ACK was never saved');
  assert.equal(approvalIsBound(job,{},later),false);await assert.rejects(publishEditionToSite(job,root,[],later,async()=>{}));
  const latest=path.join(root,'it','latest.json');await rm(latest);
  assert.deepEqual(await reconcileSitePublication(job,root,later),receipt);
  assert.equal(JSON.parse(await readFile(latest,'utf8')).publicationKey,receipt.bundleSha256);
  const folder=path.join(root,'it',job.date,receipt.bundleSha256),releaseFile=path.join(folder,'release.json'),original=await readFile(releaseFile,'utf8');
  for(const invalid of ['2026-12-12T06:04:59Z','2026-12-12T23:00:00Z']){
   await writeFile(releaseFile,JSON.stringify(publicSiteEdition(job,invalid)));
   await assert.rejects(reconcileSitePublication(job,root,later),/Invalid published clock/u);
  }
  await writeFile(releaseFile,original);
  const media=path.join(folder,'portrait.mp4');await writeFile(media,'altered');
  await assert.rejects(reconcileSitePublication(job,root,later),/Committed website media altered/u);
  const changed=structuredClone(job);changed.assets[0].bytes++;
  assert.equal(await reconcileSitePublication(changed,root,later),undefined,'A changed approval cannot recover another package receipt');
 }finally{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(base,{recursive:true,force:true});}
});
