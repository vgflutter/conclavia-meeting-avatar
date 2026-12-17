import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import {createAiApproval,approvalIsBound} from '../../src/lib/tg/review';
import {finalReviewInputDigest} from '../../src/lib/tg/final-review-policy';
import {assertSiteReady,publishEditionToSite,publicSiteEdition,publicEditionHtml,reconcileSitePublication,recordedSiteContext,observedSiteReviewDigest,publishRecordedEditionToSite,type RecordedSiteRequest} from '../../src/lib/tg/site-publication';
import {publishedHistory,publishedStories} from '../../src/lib/tg/history';
import type {TgJob} from '../../src/lib/tg/types';
const now=new Date('2026-10-24T08:40:00Z');
function fixture(){
 const job=reviewFixture(now);job.product={...job.product,automatic:true,siteFirst:true,productionMode:'full',productionTime:'08:00',publishTime:'09:00'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,now);
 job.manifest={version:1,product:job.product,date:job.date,seconds:180,stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
 job.finalReview={version:1,checkedAt:now.toISOString(),inputSha256:finalReviewInputDigest(job),model:'fixture-only',passed:true,checks:{visual:true,headlines:true,captions:true,emotion:true,publication:true},issues:[],summary:'Synthetic verification only.',media:([{format:'landscape',width:1920,height:1080},{format:'portrait',width:1080,height:1920}] as const).map(m=>({...m,seconds:180,rms:.1,peak:.8,clippedRatio:0,leadingSilence:0,trailingSilence:1})),samples:['landscape','portrait'].flatMap(format=>[1,90,177].map(at=>({format:format as 'portrait'|'landscape',at})))};
 return job;
}
function approve(job:TgJob){job.finalReview!.inputSha256=finalReviewInputDigest(job);return{...job,...createAiApproval(job,now,{}),state:'ready' as const};}
test('website approval binds both media and AI gates without pretending social credentials exist',()=>{
 const job=approve(fixture());assert.equal(approvalIsBound(job,{},now),true);assert.equal(job.review.scope,'website');assert.deepEqual(job.publicationPlan.platforms,[]);assert.deepEqual(Object.keys(job.review.destinations!),['website']);assert.doesNotThrow(()=>assertSiteReady(job,[],now));
 for(const mutate of[(j:TgJob)=>{j.product.siteFirst=false},(j:TgJob)=>{j.assets[0].sha256='c'.repeat(64)},(j:TgJob)=>{j.script!.title='Changed'},(j:TgJob)=>{j.finalReview!.checks.visual=false},(j:TgJob)=>{j.scriptReview!.passed=false}]){const c=structuredClone(job);mutate(c);assert.throws(()=>assertSiteReady(c,[],now));}
 const demo=structuredClone(job);demo.manifest!.demo=true;assert.throws(()=>assertSiteReady(demo,[],now));
 assert.throws(()=>assertSiteReady(job,[],new Date('2026-10-24T10:00:00Z')));
});
test('public metadata is an allowlist and HTML escapes editorial text',()=>{
 const job=approve(fixture());const data=publicSiteEdition(job,now.toISOString()),json=JSON.stringify(data);
 assert.doesNotMatch(json,/inputSha256|voiceConfig|destinations|leaseOwner|evidence|fixture-only/u);assert.equal(data.media['portrait.mp4'].sha256,job.assets[1].sha256);assert.equal(data.distribution.eligible,true);
 const html=publicEditionHtml({...data,title:'<img src=x onerror=alert(1)>'});assert.match(html,/&lt;img/u);assert.doesNotMatch(html,/<img src=x/u);assert.match(html,/data-portrait=/u);assert.match(html,/data-landscape=/u);
 assert.match(html,/<section id="copione"/u);assert.match(html,/Il copione integrale/u);
 assert.match(html,/data-daily-media="portrait"/u);assert.match(html,/data-daily-media="landscape"/u);
 for(const line of job.script!.sentences)assert.ok(html.includes(line.text),'Every spoken passage remains in the public transcript');
});
test('the website package requires its four verified media independently of auxiliary covers',()=>{
 const job=approve(fixture());assert.doesNotThrow(()=>assertSiteReady(job,[],now));
 const release=publicSiteEdition(job,now.toISOString());
 assert.deepEqual(Object.keys(release.media).sort(),['audio.mp3','captions.vtt','landscape.mp4','portrait.mp4']);
 assert.equal(release.distribution.eligible,true);assert.equal(Object.hasOwn(release,'coversUrl'),false);
 for(const name of Object.keys(release.media)){
  const broken=structuredClone(job);broken.assets=broken.assets.filter(asset=>asset.name!==name);
  assert.throws(()=>publicSiteEdition(broken,now.toISOString()),/Asset pubblico non verificato/u);
 }
});
test('hash mismatch or changed approval cannot commit the public index; successful publication is idempotent',async()=>{
 const base=await mkdtemp(path.join(tmpdir(),'cdaily-site-')),old=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=path.join(base,'private');
 try{
  const raw=fixture(),dir=path.join(process.env.TG_ARTIFACT_DIR,raw.id);await mkdir(dir,{recursive:true});
  for(const asset of raw.assets){const bytes=Buffer.from('synthetic fixture '+asset.name);await writeFile(path.join(dir,asset.name),bytes);asset.bytes=bytes.length;asset.sha256=createHash('sha256').update(bytes).digest('hex');}
  const job=approve(raw),root=path.join(base,'public');
  await writeFile(path.join(dir,'portrait.mp4'),'changed');await assert.rejects(publishEditionToSite(job,root,[],now,async()=>{}),/Asset cambiato/u);await assert.rejects(readFile(path.join(root,'index.json')));
  await writeFile(path.join(dir,'portrait.mp4'),'synthetic fixture portrait.mp4');await assert.rejects(publishEditionToSite(job,root,[],now,async()=>{throw Error('changed approval')}),/changed approval/u);await assert.rejects(readFile(path.join(root,'index.json')));
  let calls=0;const a=await publishEditionToSite(job,root,[],now,async()=>{calls++}),b=await publishEditionToSite(job,root,[],new Date(now.getTime()+1000),async()=>{calls++});assert.deepEqual(a,b);assert.equal(calls,2);
  const index=JSON.parse(await readFile(path.join(root,'index.json'),'utf8'));assert.equal(index.editions.length,1);assert.equal(index.editions[0].kind,'daily');assert.doesNotMatch(await readFile(path.join(root,'it',job.date,'index.html'),'utf8'),/fixture-only/u);
  const late=new Date('2026-10-24T11:00:00Z');assert.throws(()=>assertSiteReady(job,[],late));
  const latest=path.join(root,'it','latest.json');
  await rm(latest); // Interrupted after the catalog commit but before the public pointer.
  assert.deepEqual(await reconcileSitePublication(job,root,late),a);
  const pointer=JSON.parse(await readFile(latest,'utf8'));
  assert.equal(pointer.publicationKey,a.bundleSha256);
  const release=JSON.parse(await readFile(path.join(root,'it',job.date,pointer.publicationKey,'release.json'),'utf8'));
  assert.equal(release.distribution.eligible,true);
  const changed=structuredClone(job);changed.script!.title='A later unapproved draft';assert.equal(await reconcileSitePublication(changed,root,late),undefined);
 }finally{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(base,{recursive:true,force:true});}
});
test('a confirmed website release enters the actual published history before any social delivery',()=>{
 const job=approve(fixture());job.sitePublication={url:'https://daily.conclavia.me/edizioni/it/2026-10-24/',releaseUrl:'https://daily.conclavia.me/edizioni/it/2026-10-24/r/release.json',bundleSha256:job.review.bundleSha256!,publishedAt:now.toISOString(),stories:publishedStories(job)};
 const result=publishedHistory([job],[],new Date(now.getTime()+1000));assert.equal(result.length,1);assert.equal(result[0].stories.length,3);
 const original=result[0].stories[0].claims[0];job.manifest!.cues[0].text='A later draft that was never published';assert.equal(publishedHistory([job],[],new Date(now.getTime()+1000))[0].stories[0].claims[0],original);
});
function recordedFixture(raw=fixture()){
 const approved=approve(raw),recorded=structuredClone(raw),current:TgJob=structuredClone(approved);
 const story=current.research!.stories[0].id,index=current.script!.sentences.findIndex(s=>s.storyId===story),key=`sentence_${index}`,url='https://example.com/later-development';
 current.state='blocked';current.revision=7;delete current.review;delete current.approvedAt;delete current.publicationPlan;delete current.finalReview;
 current.audit!.passed=false;current.audit!.checks=[{key,status:'unsupported',evidence:'The early count is now superseded by a later count.',sourceUrls:[url]}];
 current.audit!.issues=[key+': Later count must be identified as an update.',story+': stale — later development'];
 const freshness=current.audit!.freshness!,check=freshness.checks.find(c=>c.storyId===story)!;
 check.status='stale';check.latest={status:'superseded',evidence:'The count was correct when recorded and changed later.',webUrls:[url],supersededText:'Early count',replacementText:'Later count'};
 freshness.passed=false;freshness.issues=[story+': stale — later development'];current.issues=[...current.audit!.issues];
 const input:RecordedSiteRequest={schema:1,approved,recorded,expectedRevision:7,observedReviewSha256:observedSiteReviewDigest(current),label:'Recorded morning edition: figures refer to the time of recording.',updates:[{storyId:story,factKeys:[key],text:'The count in the morning edition was subsequently updated; this note reports the later development.',sourceUrls:[url]}]};
 return{input,current};
}
test('recorded publication preserves original verdict times and discloses later developments without promoting a negative A',()=>{
 const {input,current}=recordedFixture(),later=new Date(now.getTime()+8*3600000),before=JSON.stringify({input,current});
 assert.throws(()=>assertSiteReady(current,[],later));
 const context=recordedSiteContext(input,current,later),data=publicSiteEdition(input.approved,later.toISOString(),context),html=publicEditionHtml(data);
 assert.equal(context.checksAt.facts,input.recorded.audit!.checkedAt);assert.equal(context.approvalAt,input.approved.approvedAt);
 assert.equal(data.review.reference,'recorded-inputs');assert.equal(data.review.latestCheck?.current,false);assert.equal(data.recording?.mode,'recorded');
 assert.notEqual(data.publicationKey,input.approved.review!.bundleSha256);assert.equal(data.transcript,publicSiteEdition(input.approved,now.toISOString()).transcript);
 assert.deepEqual(Object.values(data.media).map(m=>m.sha256),Object.values(publicSiteEdition(input.approved,now.toISOString()).media).map(m=>m.sha256));
 assert.ok(html.indexOf('id="aggiornamenti"')<html.indexOf('<video'));assert.match(html,/The count in the morning edition/u);
 assert.equal(JSON.stringify({input,current}),before);assert.equal(current.audit!.passed,false);
});
test('recorded publication refuses uncovered findings, unrelated evidence, failed B, modified content and invalid original approval',()=>{
 const later=new Date(now.getTime()+8*3600000);
 const mutations=[
  (i:RecordedSiteRequest)=>{i.updates=[]},
  (i:RecordedSiteRequest)=>{i.updates.push(structuredClone(i.updates[0]))},
  (i:RecordedSiteRequest)=>{i.updates[0].factKeys=[]},
  (i:RecordedSiteRequest)=>{i.updates[0].sourceUrls=['https://example.com/unrelated']},
  (i:RecordedSiteRequest)=>{i.updates[0].storyId='other-story'},
  (_:RecordedSiteRequest,c:TgJob)=>{c.scriptReview!.passed=false},
  (_:RecordedSiteRequest,c:TgJob)=>{c.script!.sentences[0].text+=' changed'},
  (i:RecordedSiteRequest)=>{i.recorded.audit!.passed=false},
  (i:RecordedSiteRequest)=>{i.approved.finalReview!.checks.visual=false},
  (_:RecordedSiteRequest,c:TgJob)=>{c.audit!.issues.push('title: Unrelated factual defect')},
  (_:RecordedSiteRequest,c:TgJob)=>{c.audit!.freshness!.checks[0].latest!.status='unverifiable'},
  (_:RecordedSiteRequest,c:TgJob)=>{c.finalReview=structuredClone(fixture().finalReview!);c.finalReview.passed=false},
 ];
 for(const mutate of mutations){const {input,current}=recordedFixture();mutate(input,current);input.observedReviewSha256=observedSiteReviewDigest(current);assert.throws(()=>recordedSiteContext(input,current,later));}
});
test('a mislabeled later finding needs an exact unique spoken quote; no audit key or verdict is changed',()=>{
 const {input,current}=recordedFixture(),update=input.updates[0],key=update.factKeys[0],fact=current.audit!.checks![0];
 const spoken=current.script!.sentences.find(s=>s.storyId===update.storyId)!.text;
 const wrongIndex=current.script!.sentences.findIndex(s=>s.storyId!==update.storyId&&!['intro','outro'].includes(s.storyId));
 const wrongKey=`sentence_${wrongIndex}`;fact.key=wrongKey;fact.sourceUrls=['https://example.com/wrong-story'];fact.evidence='Later update to this quoted passage: '+spoken;
 current.audit!.issues=current.audit!.issues.map(s=>s.replace(key+':',wrongKey+':'));update.factKeys=[wrongKey];input.observedReviewSha256=observedSiteReviewDigest(current);
 const later=new Date(now.getTime()+8*3600000);assert.throws(()=>recordedSiteContext(input,current,later));
 update.quotedFindings={[wrongKey]:spoken};assert.doesNotThrow(()=>recordedSiteContext(input,current,later));assert.equal(fact.key,wrongKey);assert.equal(current.audit!.passed,false);
 update.quotedFindings[wrongKey]='A quote that does not occur in the saved script or in the audit report.';assert.throws(()=>recordedSiteContext(input,current,later));
});
test('recorded media publication is atomic, hash checked and idempotent',async()=>{
 const base=await mkdtemp(path.join(tmpdir(),'cdaily-recorded-')),old=process.env.TG_ARTIFACT_DIR;process.env.TG_ARTIFACT_DIR=path.join(base,'private');
 try{
  const raw=fixture(),dir=path.join(process.env.TG_ARTIFACT_DIR,raw.id);await mkdir(dir,{recursive:true});
  for(const asset of raw.assets){const bytes=Buffer.from('recorded fixture '+asset.name);await writeFile(path.join(dir,asset.name),bytes);asset.bytes=bytes.length;asset.sha256=createHash('sha256').update(bytes).digest('hex');}
  const {input,current}=recordedFixture(raw),later=new Date(now.getTime()+8*3600000),root=path.join(base,'public');
  await assert.rejects(publishRecordedEditionToSite(input,current,root,later,async()=>{throw Error('job changed')}),/job changed/u);await assert.rejects(readFile(path.join(root,'index.json')));
  await writeFile(path.join(dir,'portrait.mp4'),'tampered');await assert.rejects(publishRecordedEditionToSite(input,current,root,later,async()=>{}),/Asset cambiato/u);await assert.rejects(readFile(path.join(root,'index.json')));
  await writeFile(path.join(dir,'portrait.mp4'),'recorded fixture portrait.mp4');
  const a=await publishRecordedEditionToSite(input,current,root,later,async()=>{}),b=await publishRecordedEditionToSite(input,current,root,new Date(later.getTime()+1000),async()=>{});
  assert.deepEqual(a,b);assert.equal(a.mode,'recorded');assert.equal(JSON.parse(await readFile(path.join(root,'index.json'),'utf8')).editions.length,1);
 }finally{if(old===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=old;await rm(base,{recursive:true,force:true});}
});
