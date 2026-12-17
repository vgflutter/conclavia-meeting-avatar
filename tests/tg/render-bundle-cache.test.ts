import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {readRenderBundleCache,renderBundleCacheAllowed,writeRenderBundleReceipt} from '../../src/lib/tg/render-bundle-cache';
import {renderMedia} from '../../src/lib/tg/media';
import {inspectArtifact,jobDirectory} from '../../src/lib/tg/artifacts';
import {produceTg} from '../../src/lib/tg/pipeline';
import {tgSpeechPlan} from '../../src/lib/tg/speech-plan';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import type {TgAsset,TgJob,TgManifest} from '../../src/lib/tg/types';

const id='000000000000000000000012',signal=()=>new AbortController().signal;
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const names=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'] as const;
const at=new Date('2026-12-12T10:00:00Z');
const manifest=():TgManifest=>({version:1,date:'2026-12-12',seconds:2,product:{edition:'it',timezone:'Europe/Rome'} as TgManifest['product'],stories:[],sources:[],cues:[]});
async function setup(t:{after:(callback:()=>Promise<void>)=>void}){
 const directory=await mkdtemp(path.join(tmpdir(),'render-bundle-')),keys=['TG_ARTIFACT_DIR','TG_RENDER_ORIGIN'] as const,old=keys.map(key=>process.env[key]);
 process.env.TG_ARTIFACT_DIR=directory;process.env.TG_RENDER_ORIGIN='file:///no-renderer-should-start';
 t.after(async()=>{keys.forEach((key,i)=>old[i]===undefined?delete process.env[key]:process.env[key]=old[i]);await rm(directory,{recursive:true,force:true});});
 return directory;
}
async function files(m:TgManifest){
 await mkdir(jobDirectory(id),{recursive:true});
 for(const name of names)await writeFile(path.join(jobDirectory(id),name),name==='manifest.json'?JSON.stringify(m):'Synthetic locally validated fixture: '+name);
 const assets:TgAsset[]=[];for(const name of names)assets.push(await inspectArtifact(id,name,name.endsWith('.mp4')?m.seconds:undefined));return assets;
}
const receiptFile=(m:TgManifest)=>path.join(jobDirectory(id),'render-bundles',sha(JSON.stringify(m))+'.json');

test('a bound bundle cannot be restored by another renderer or a legacy receipt',async t=>{
 await setup(t);const m=manifest(),assets=await files(m),binding=sha('renderer and actual audio');
 await writeRenderBundleReceipt(id,m,assets,signal());
 assert.equal(await readRenderBundleCache(id,m,signal(),binding),undefined);
 await writeRenderBundleReceipt(id,m,assets,signal(),binding);
 assert.deepEqual(await readRenderBundleCache(id,m,signal(),binding),assets);
 assert.equal(await readRenderBundleCache(id,m,signal(),sha('changed')),undefined);
});

test('a completed local bundle has an atomic private receipt and reuses only the exact five asset hashes',async t=>{
 await setup(t);const m=manifest(),assets=await files(m),original=structuredClone(assets);
 await writeRenderBundleReceipt(id,m,assets,signal());assert.deepEqual(await readRenderBundleCache(id,m,signal()),assets);
 assert.deepEqual(assets,original);assert.equal((await stat(receiptFile(m))).mode&0o777,0o600);
 assert.deepEqual(await readdir(path.dirname(receiptFile(m))),[path.basename(receiptFile(m))]);
 const receipt=JSON.parse(await readFile(receiptFile(m),'utf8'));assert.equal(receipt.state,'render-complete');assert.equal(receipt.manifestSha256,sha(JSON.stringify(m)));
 assert.doesNotMatch(JSON.stringify(receipt),/finalReview|approvedAt|publicationPlan|ready/u);
});

test('the real renderMedia entry keeps the fresh-render default and reuses a complete receipt only with explicit opt-in',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);await writeRenderBundleReceipt(id,m,assets,signal());
 await assert.rejects(renderMedia(id,m,signal()),/Origine renderer TG non valida/u);
 await assert.rejects(renderMedia(id,m,signal(),undefined,undefined,{reuseCompletedBundle:false}),/Origine renderer TG non valida/u);
 assert.deepEqual(await renderMedia(id,m,signal(),undefined,undefined,{reuseCompletedBundle:true}),assets);
 await assert.rejects(renderMedia(id,m,signal(),['landscape'],undefined,{reuseCompletedBundle:true}),/Origine renderer TG non valida/u);
});

test('malformed, incomplete, altered and approval-bearing receipts are misses and fall back to the ordinary render path',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);await writeRenderBundleReceipt(id,m,assets,signal());
 const saved=await readFile(receiptFile(m),'utf8');
 for(const invalid of ['{partial',JSON.stringify({...JSON.parse(saved),state:'ready'}),JSON.stringify({...JSON.parse(saved),sha256:'f'.repeat(64)}),JSON.stringify({...JSON.parse(saved),approvedAt:at.toISOString()})]){
  await writeFile(receiptFile(m),invalid);assert.equal(await readRenderBundleCache(id,m,signal()),undefined);
  await assert.rejects(renderMedia(id,m,signal(),undefined,undefined,{reuseCompletedBundle:true}),/Origine renderer TG non valida/u);
 }
 await writeRenderBundleReceipt(id,m,assets,signal());assert.deepEqual(await readRenderBundleCache(id,m,signal()),assets,'a later complete render can replace an invalid receipt');
});

test('missing or changed output bytes never restore and a new validated completion replaces the old receipt',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);await writeRenderBundleReceipt(id,m,assets,signal());
 await writeFile(path.join(jobDirectory(id),'landscape.mp4'),'Changed after completion');assert.equal(await readRenderBundleCache(id,m,signal()),undefined);
 await rm(path.join(jobDirectory(id),'portrait.mp4'));assert.equal(await readRenderBundleCache(id,m,signal()),undefined);
 const regenerated=await files(m);await writeRenderBundleReceipt(id,m,regenerated,signal());assert.deepEqual(await readRenderBundleCache(id,m,signal()),regenerated);
});

test('legacy files without a receipt and a different manifest never acquire automatic admission',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);assert.equal(await readRenderBundleCache(id,m,signal()),undefined);
 assert.equal(await stat(receiptFile(m)).then(()=>true,()=>false),false);
 await writeRenderBundleReceipt(id,m,assets,signal());assert.equal(await readRenderBundleCache(id,{...m,seconds:3},signal()),undefined);
});

test('duplicate, missing, foreign, zero-byte and wrong-duration assets cannot produce a complete receipt',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);
 const cases=[assets.slice(1),[...assets.slice(0,4),assets[0]],assets.map(a=>({...a,name:a.name==='audio.mp3'?'foreign.mp3':a.name})),
  assets.map(a=>({...a,bytes:0})),assets.map(a=>({...a,...(a.name.endsWith('.mp4')?{duration:10}:{})})),
  assets.map(a=>({...a,...(a.name==='manifest.json'?{sha256:'a'.repeat(64)}:{})}))];
 for(const candidate of cases)await assert.rejects(writeRenderBundleReceipt(id,m,candidate as TgAsset[],signal()),/Pacchetto render/u);
 assert.equal(await stat(receiptFile(m)).then(()=>true,()=>false),false);
});

test('an abort before or during cache inspection propagates instead of restoring or starting a fallback render',async t=>{
 await setup(t);const m=manifest(),assets=await files(m);await writeRenderBundleReceipt(id,m,assets,signal());
 const reason=new DOMException('Synthetic shutdown','AbortError'),aborted=AbortSignal.abort(reason);
 await assert.rejects(readRenderBundleCache(id,m,aborted),error=>error===reason);
 await assert.rejects(writeRenderBundleReceipt(id,m,assets,aborted),error=>error===reason);
 const controller=new AbortController(),pending=renderMedia(id,m,controller.signal,undefined,undefined,{reuseCompletedBundle:true});queueMicrotask(()=>controller.abort(reason));
 await assert.rejects(pending,error=>error===reason);
});

test('worker cache eligibility excludes manual, private, historical, other-day and interactive paths',()=>{
 const product={edition:'it',timezone:'Europe/Rome',automatic:true,productionStandard:'cdaily-v1',publicationDriver:'chatgpt-work',siteFirst:true,productionMode:'full',textReviewMode:'ai'};
 const job={id,edition:'it',date:'2026-12-12',product} as TgJob,m={...manifest(),product:job.product},context={macDaily:true,mediaReviewMode:'ai',now:at};
 assert.equal(renderBundleCacheAllowed(job,m,context),true);
 for(const changed of [{...context,macDaily:false},{...context,mediaReviewMode:'manual'},{...context,now:new Date('2026-12-13T10:00:00Z')}])assert.equal(renderBundleCacheAllowed(job,m,changed),false);
 for(const changed of [{...m,demo:true},{...m,historicalRehearsal:{}} as TgManifest,{...m,date:'2026-12-11'}])assert.equal(renderBundleCacheAllowed(job,changed,context),false);
 for(const mutate of [(j:TgJob)=>{j.product.automatic=false;},(j:TgJob)=>{j.product.textReviewMode='manual';},(j:TgJob)=>{j.product.productionMode='editorial';},
  (j:TgJob)=>{j.product.programme='ma-quindi';},(j:TgJob)=>{j.privateEditorial={} as never;},(j:TgJob)=>{j.textApproval={} as never;}]){
  const changed=structuredClone(job);mutate(changed);assert.equal(renderBundleCacheAllowed(changed,m,context),false);
 }
});

test('a lost Mongo asset checkpoint resumes the same local completion and still reaches the separate final reviewer',async t=>{
 await setup(t);const clock=new Date('2026-10-20T18:50:00Z'),job=reviewFixture(clock);job.id=id;job.product={...job.product,automatic:true,textReviewMode:'ai'};
 job.scriptReview=scriptReviewFixture(job.product,job.date,job.research!,job.script!,clock);job.audit!.scriptSha256=scriptDigest(job.script!);
 job.manifest={version:1,product:job.product,date:job.date,seconds:job.product.seconds,speech:tgSpeechPlan(job.product),stories:[],sources:job.research!.sources,cues:job.script!.sentences.map((s,i)=>({...s,start:i*10,end:i*10+9}))};
 job.assets=[];job.state='rendering';delete job.finalReview;delete job.review;delete job.approvedAt;
 const assets=await files(job.manifest),lost=new Error('Synthetic Mongo asset checkpoint timeout'),review=new Error('Compulsory final reviewer reached');let rendered=0,reviewed=0,failCheckpoint=true;
 const forbidden=async():Promise<never>=>assert.fail('No editorial or speech regeneration');
 const ports={now:()=>clock,research:forbidden,write:forbidden,voice:forbidden,audit:async()=>job.audit!,reviewScript:async()=>job.scriptReview!,
  render:async(m:TgManifest)=>{const saved=await readRenderBundleCache(id,m,signal());if(saved)return saved;rendered++;await writeRenderBundleReceipt(id,m,assets,signal());return assets;},
  finalReview:async()=>{reviewed++;throw review;},checkpoint:async(state:TgJob['state'],data:Partial<TgJob>)=>{if(state==='reviewing'&&data.assets&&failCheckpoint)throw lost;}};
 await assert.rejects(produceTg(job,'[]',ports),error=>error===lost);assert.equal(rendered,1);assert.equal(reviewed,0);assert.deepEqual(job.assets,[]);
 failCheckpoint=false;await assert.rejects(produceTg(job,'[]',ports),error=>error===review);
 assert.equal(rendered,1,'completed output is not rendered twice after Mongo failure');assert.equal(reviewed,1);assert.equal(job.approvedAt,undefined);assert.equal(job.finalReview,undefined);
});
