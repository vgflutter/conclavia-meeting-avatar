import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {chromium} from '@playwright/test';
import {renderMedia} from '../../src/lib/tg/media';
import {DAILY_RENDER_PROFILE} from '../../src/lib/tg/daily-render-profile';
import {DAILY_STUDIO_STYLE,STUDIO_DAILY_BOOKENDS} from '../../src/lib/tg/bookend-revision';
import {NEWS_SEPARATOR} from '../../src/lib/tg/news-separator-policy';
import {renderWatchdog,renderWatchdogEnabled,RENDER_IDLE_MS} from '../../src/lib/tg/render-watchdog';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import type {TgManifest} from '../../src/lib/tg/types';

const now=new Date('2026-12-13T05:05:00Z');
const manifest=async():Promise<TgManifest>=>({
  version:1,date:'2026-12-13',seconds:20,stories:[],sources:[],
  product:JSON.parse(await readFile('config/tg/daily-agent.json','utf8')).product,
  cues:[{text:'Prova.',storyId:'a',speaker:0,start:9,end:10,mood:'attention',intensity:.4,sourceIds:['s0']}],
  bookends:{revision:STUDIO_DAILY_BOOKENDS,openingSeconds:8.42,closingStart:10.36,stingStarts:[],
    newsSeparators:{revision:NEWS_SEPARATOR.revision,audioSha256:NEWS_SEPARATOR.sha256,seconds:NEWS_SEPARATOR.seconds,gain:1,transitions:[]}},
});

test('only the current source-based automatic full-bundle worker opts into the render watchdog',async()=>{
  const m=await manifest();
  assert.equal(renderWatchdogEnabled(m,true,now),true);
  assert.equal(renderWatchdogEnabled(m,false,now),false);
  assert.equal(renderWatchdogEnabled({...m,date:'2026-12-12'},true,now),false);
  assert.equal(renderWatchdogEnabled({...m,demo:true},true,now),false);
  for(const product of [{automatic:false},{editorialMode:undefined},{textReviewMode:'manual' as const},{programme:'ma-quindi' as const}])
    assert.equal(renderWatchdogEnabled({...m,product:{...m.product,...product}},true,now),false);
});

test('progress refreshes the entire interval for each operation and leaves no lease listeners',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const parent=new AbortController(),guard=renderWatchdog(parent.signal,true);
  for(let i=0;i<24;i++){
    const result=guard.wait('batch',()=>new Promise<number>(resolve=>setTimeout(()=>resolve(i),RENDER_IDLE_MS-1)));
    t.mock.timers.tick(RENDER_IDLE_MS-1);
    assert.equal(await result,i);
  }
  assert.equal(getEventListeners(parent.signal,'abort').length,0);
  const disabled=renderWatchdog(parent.signal,false);
  const normal=disabled.wait('manual',()=>new Promise<number>(resolve=>setTimeout(()=>resolve(1),2*RENDER_IDLE_MS)));
  t.mock.timers.tick(2*RENDER_IDLE_MS);
  assert.equal(await normal,1);
  assert.equal(parent.signal.aborted,false);
});

test('an existing or concurrent lease abort remains authoritative and cannot start another operation',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const parent=new AbortController(),guard=renderWatchdog(parent.signal,true),reason=Error('lease lost');
  const pending=guard.wait('prepare',()=>new Promise<never>(()=>{}));
  parent.abort(reason);
  await assert.rejects(pending,error=>error===reason);
  await assert.rejects(guard.wait('frame',async()=>assert.fail('already aborted')),error=>error===reason);
  await assert.rejects(guard.child('mux',async()=>assert.fail('already aborted')),error=>error===reason);
  assert.equal(getEventListeners(parent.signal,'abort').length,0);
});

test('the child timeout waits for shutdown and preserves an actual processing failure',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const parent=new AbortController(),guard=renderWatchdog(parent.signal,true);
  let closing=false,finished=false;
  const result=guard.child('montaggio',signal=>new Promise<never>((_,reject)=>{
    signal.addEventListener('abort',()=>{closing=true;setTimeout(()=>{finished=true;reject(new Error('child exited'));},1500);});
  }));
  t.mock.timers.tick(RENDER_IDLE_MS);assert.equal(closing,true);assert.equal(finished,false);
  t.mock.timers.tick(1500);await assert.rejects(result,{name:'TimeoutError'});assert.equal(finished,true);
  const failure=Error('media mismatch');
  await assert.rejects(guard.child('probe',async()=>{throw failure;}),error=>error===failure);
  assert.equal(parent.signal.aborted,false);
});

for(const mode of ['evaluate','drain'] as const)test('renderMedia reaps the encoder and closes its browser on stalled '+mode,{timeout:15000},async t=>{
  const root=await mkdtemp(path.join(tmpdir(),'daily-render-timeout-')),id='a'.repeat(24);
  const pidFile=path.join(root,'pid'),job=path.join(root,id);
  const old={PATH:process.env.PATH,TG_ARTIFACT_DIR:process.env.TG_ARTIFACT_DIR};
  let pid:number|undefined,closed=0,started=false;
  t.after(async()=>{
    if(pid)try{process.kill(pid,'SIGKILL');}catch{}
    for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    await rm(root,{recursive:true,force:true});
  });
  await mkdir(job);
  await writeFile(path.join(job,'word-timings.json'),JSON.stringify({version:1,words:[{text:'Prova.',start:9,end:10}]}));
  // The owned child deliberately never reads stdin. No external browser, live
  // audio, network, DB, published files or real encoder is used in this test.
  await writeFile(path.join(root,'ffmpeg'),`#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(pidFile)},String(process.pid));setInterval(()=>{},1000);\n`,{mode:0o700});
  process.env.PATH=root+path.delimiter+old.PATH;process.env.TG_ARTIFACT_DIR=root;
  const page={
    route:async()=>{},goto:async()=>{},waitForFunction:async()=>{},
    evaluate:async(_fn:unknown,arg:Record<string,unknown>)=>{
      if(arg.manifest)return {profile:DAILY_RENDER_PROFILE,styleReference:DAILY_STUDIO_STYLE};
      if(!arg.count)return;
      started=true;
      return mode==='evaluate'?new Promise<never>(()=>{}):[Buffer.alloc(4*1024*1024).toString('base64')];
    },
  };
  t.mock.method(chromium,'launch',async()=>({newPage:async()=>page,close:async()=>{closed++;if(mode==='evaluate')throw Error('browser already disconnected');}}));
  t.mock.timers.enable({apis:['setTimeout','Date'],now:+now});
  const controller=new AbortController(),result=renderMedia(id,await manifest(),controller.signal,undefined,undefined,{reuseCompletedBundle:true});
  void result.catch(()=>undefined);
  const deadline=performance.now()+4000;
  while(!pid&&performance.now()<deadline){
    try{pid=Number(await readFile(pidFile,'utf8'));}catch{await new Promise(resolve=>setImmediate(resolve));}
  }
  if(!pid)await Promise.race([result,Promise.reject(Error('Encoder never started'))]);
  assert.ok(pid);assert.equal(started,true);
  t.mock.timers.tick(RENDER_IDLE_MS-1);assert.equal(closed,0);
  t.mock.timers.tick(1);
  await assert.rejects(result,(error:Error)=>{
    assert.equal(error.name,'TimeoutError');
    assert.match(error.message,mode==='evaluate'?/fotogrammi landscape/u:/scrittura landscape/u);
    const decision=technicalRetryDecision(error,9,now,true);
    assert.equal(decision.retry,true);assert.equal(decision.failure.kind,'timeout');
    return true;
  });
  assert.equal(controller.signal.aborted,false);assert.equal(closed,1);
  assert.throws(()=>process.kill(pid!,0),(error:NodeJS.ErrnoException)=>error.code==='ESRCH');
  pid=undefined;
  assert.deepEqual(await readdir(job),['word-timings.json']);
});
