import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,mkdir,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {macRenderServer} from '../../scripts/tg/mac-render-server.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('@playwright/test');
const {mixDailyBookends,renderMedia,wave}=require('../../src/lib/tg/media.ts');
const {DAILY_RENDER_PROFILE,dailyProductionRenderOptions}=require('../../src/lib/tg/daily-render-profile.ts');
const {assembleAlex2Take,dailyBookendPassage,readDailyBookends}=require('../../src/lib/tg/alex2-speech.ts');
const {DAILY_SEATED_STUDIO_STYLE,dailyBookendRevision}=require('../../src/lib/tg/bookend-revision.ts');

test('a renderer deadline while Chromium returns frames rejects through the media entrypoint', {
 skip:process.env.TG_VISUAL_TESTS!=='1',timeout:15000,
},async t=>{
 const directory=await mkdtemp(path.join(tmpdir(),'daily-aborted-render-')),id='000000000000000000000003';
 const keys=['TG_ARTIFACT_DIR','TG_RENDER_ORIGIN','TG_RENDER_PATH','TG_CHROME_CHANNEL'];
 const saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 const controller=new AbortController(),deadline=new DOMException('Fixture rendering deadline','TimeoutError');
 const server=createServer((request,response)=>{
  if(request.url==='/frame-begin'){
   controller.abort(deadline);
   response.writeHead(204).end();
   return;
  }
  response.setHeader('Content-Type','text/html');
  response.end(`<script>
   let started=false;
   window.conclaviaTgRender={prepare(){},frame(){
    if(!started){started=true;fetch('/frame-begin');}
    const stop=performance.now()+30;
    while(performance.now()<stop){}
    return '';
   }};
  </script>`);
 });
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve));
  for(const key of keys)if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
  await rm(directory,{recursive:true,force:true});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 Object.assign(process.env,{TG_ARTIFACT_DIR:directory,TG_RENDER_ORIGIN:'http://127.0.0.1:'+server.address().port,TG_RENDER_PATH:'/render',TG_CHROME_CHANNEL:'chrome'});
 const job=path.join(directory,id);
 await mkdir(job);
 await writeFile(path.join(job,'track.wav'),wave(Buffer.alloc(24000*2)));
 const manifest={version:1,seconds:1,date:'2026-10-28',product:{edition:'it',name:'Synthetic fixture'},stories:[],sources:[],cues:[]};
 await assert.rejects(renderMedia(id,manifest,AbortSignal.any([controller.signal,AbortSignal.timeout(10000)]),['landscape']),error=>error===deadline);
 assert.ok(!(await readdir(job)).includes('landscape.mp4'));
});

// Real renderer and mux, synthetic body, no providers or database.
test('standard Mac media entrypoint renders the combined and seated profiles in both formats',{
 skip:process.env.TG_VISUAL_TESTS!=='1',timeout:90000,
},async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'daily-production-render-')),id='000000000000000000000001';
 const keys=['TG_ARTIFACT_DIR','TG_RENDER_ORIGIN','TG_RENDER_PATH','TG_CHROME_CHANNEL'];
 const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));let server;
 try{
  server=await macRenderServer();
  Object.assign(process.env,{TG_ARTIFACT_DIR:dir,TG_RENDER_ORIGIN:server.origin,TG_RENDER_PATH:'/__cdaily-render__/',TG_CHROME_CHANNEL:'chrome'});
  const job=path.join(dir,id);await mkdir(job);
  await writeFile(path.join(job,'track.wav'),wave(Buffer.alloc(24000*2*2)));
  await writeFile(path.join(job,'word-timings.json'),JSON.stringify({version:1,words:[{text:'Fixture',start:.2,end:.6},{text:'locale.',start:.7,end:1.3}]}));
  const manifest={version:1,seconds:2,date:'2026-10-28',demo:true,product:{edition:'it',name:'Synthetic fixture',productionStandard:'cdaily-v1',presenters:1},stories:[],sources:[],
   cues:[{storyId:'intro',text:'Fixture locale.',speaker:0,start:0,end:2,mood:'attention',intensity:.6,intent:'explain',sourceIds:[],frameSeconds:.02,levels:[],phones:[]}]};
  const assets=await renderMedia(id,manifest,AbortSignal.timeout(60000));
  for(const name of ['landscape.mp4','portrait.mp4']){
   const asset=assets.find(a=>a.name===name);assert.ok(asset?.bytes>1000);assert.equal(asset.duration,2);
  }
  const profile=JSON.parse(await readFile(path.join(job,'render-profile.json'),'utf8'));
  assert.equal(profile.profile,DAILY_RENDER_PROFILE);assert.equal(profile.direction,'adaptive');assert.equal(profile.performance,'conversational');
  assert.equal(profile.state,'video-rendered');
  assert.match(profile.wordTimingsSha256,/^[a-f\d]{64}$/u);

  const date='2026-11-22',revision=dailyBookendRevision(date),seatedId='000000000000000000000002';
  const bookends=await readDailyBookends(date,revision),seatedJob=path.join(dir,seatedId);
  await mkdir(seatedJob);
  const body={sentences:[{...manifest.cues[0],storyId:'fixture'}],pcm:Buffer.alloc(24000*2*2),
   words:[{text:'Fixture',start:.2,end:.6},{text:'locale.',start:.7,end:1.3}]};
  const take=assembleAlex2Take([await dailyBookendPassage(bookends,'opening'),body,await dailyBookendPassage(bookends,'closing')],date,{newsSeparators:true});
  const receipt={revision,openingSeconds:bookends.opening.seconds,closingStart:take.seconds-bookends.closing.seconds,
   stingStarts:[],newsSeparators:take.newsSeparators};
  const seated={...manifest,date,seconds:take.seconds,cues:take.cues,bookends:receipt,fps:50,
   stories:[{id:'fixture',headline:'Fixture locale',category:'society',sourceIds:[]}]};
  await writeFile(path.join(seatedJob,'raw.wav'),wave(take.pcm));
  const timing={version:1,words:take.words};
  await writeFile(path.join(seatedJob,'word-timings.json'),JSON.stringify(timing));
  const playback=await chromium.launch({channel:'chrome'});
  try{
   const page=await playback.newPage();
   await page.route('**/*',route=>route.request().method()==='GET'&&new URL(route.request().url()).origin===server.origin?route.continue():route.abort());
   await page.goto(server.origin+'/__cdaily-render__/');
   await page.waitForFunction(()=>window.conclaviaTgRender);
   const options=dailyProductionRenderOptions(seated,timing);
   for(const portrait of [false,true]){
    const frame=await page.evaluate(async({seated,options,portrait})=>{
     const renderer=window.conclaviaTgRender;
     const {styleReference}=await renderer.prepare(seated,portrait,options);
     renderer.frame(seated.bookends.openingSeconds+1,false);
     const {actor}=renderer.sample();
     return {styleReference,seated:!!actor.seatedKinematics,spatial:actor.headGeometry==='spatial'};
    },{seated,options,portrait});
    assert.deepEqual(frame,{styleReference:DAILY_SEATED_STUDIO_STYLE,seated:true,spatial:true});
   }
  }finally{await playback.close();}
  await mixDailyBookends(seatedJob,bookends,receipt,AbortSignal.timeout(15000));
  const seatedAssets=await renderMedia(seatedId,seated,AbortSignal.timeout(60000));
  for(const name of ['landscape.mp4','portrait.mp4'])assert.ok(Math.abs(seatedAssets.find(a=>a.name===name).duration-take.seconds)<.04);
  const seatedProfile=JSON.parse(await readFile(path.join(seatedJob,'render-profile.json'),'utf8'));
  assert.equal(seatedProfile.styleReference,DAILY_SEATED_STUDIO_STYLE);
  assert.equal(seatedProfile.profile,DAILY_RENDER_PROFILE);

  const legacy=createServer((request,response)=>{response.setHeader('Content-Type','text/html');response.end('<script>window.conclaviaTgRender={prepare(){},frame(){throw Error("must not render")}}</script>');});
  try{
   await new Promise(ok=>legacy.listen(0,'127.0.0.1',ok));process.env.TG_RENDER_ORIGIN='http://127.0.0.1:'+legacy.address().port;
   await assert.rejects(()=>renderMedia(id,manifest,AbortSignal.timeout(15000)),/Renderer non aggiornato/u);
  }finally{await new Promise(ok=>legacy.close(ok));}
 }finally{
  await server?.close();for(const key of keys){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
  await rm(dir,{recursive:true,force:true});
 }
});
