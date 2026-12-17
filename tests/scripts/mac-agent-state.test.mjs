import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,writeFile,readFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync,spawn} from 'node:child_process';

// Exercise the actual controller in a temporary checkout. Every provider,
// process runner, upload, browser and desktop notification is replaced.
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'daily-controller-state-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const scripts=join(root,'scripts/tg'),state=join(root,'.daily-agent');await mkdir(scripts,{recursive:true});await mkdir(state);
 const controller=await readFile(new URL('../../scripts/tg/mac-agent.mjs',import.meta.url),'utf8');
 const controlled=controller.replace("import {execFileSync,spawn} from 'node:child_process';","import {execFileSync} from 'node:child_process';\nimport {spawn} from './mac-spawn-fixture.mjs';");
 assert.notEqual(controlled,controller,'the fixture must replace all detached worker launches');
 await writeFile(join(scripts,'mac-agent.mjs'),controlled);
 await copyFile(new URL('../../scripts/tg/mac-production-watch.mjs',import.meta.url),join(scripts,'mac-production-watch.mjs'));
 await copyFile(new URL('../../scripts/tg/mac-publication.mjs',import.meta.url),join(scripts,'mac-publication.mjs'));
 await copyFile(new URL('../../scripts/tg/mac-after-daily.mjs',import.meta.url),join(scripts,'mac-after-daily.mjs'));
 await copyFile(new URL('../../scripts/tg/mac-site-handoff.mjs',import.meta.url),join(scripts,'mac-site-handoff-real.mjs'));
 const stubs={
  'mac-render-server.mjs':"export async function macRenderServer(){throw Error('No renderer permitted');}",
  'mac-editorial-alert.mjs':"export async function notifyEditorialStop(){throw Error('No desktop notifications permitted');}",
  'mac-spawn-fixture.mjs':`import {writeFileSync,readFileSync} from 'node:fs';
   export function spawn(file,args,options){
    const kind=args.includes('ma-quindi')?'ma-quindi':args.includes('covers')?'cover':args.includes('shorts')?'short':undefined;
    if(!kind)throw Error('No other process launch permitted');
    const receipt=JSON.parse(readFileSync('.daily-agent/mac-last-run.json','utf8'));
    if(receipt.state!=='website-published')throw Error('Public receipt must precede auxiliary launch');
    writeFileSync('.daily-agent/'+kind+'-step-called.json',JSON.stringify({...receipt,worker:{args,detached:options.detached,stdio:options.stdio}}));
    return {once(){return this;},unref(){}};
   }`,
  'mac-site-handoff.mjs':`import {handoffReviewedEdition as realHandoff} from './mac-site-handoff-real.mjs';
   export async function handoffReviewedEdition(options){if(process.env.DAILY_STATE_TEST_MODE.startsWith('upload-'))return realHandoff(options);throw Error('No production permitted');}
   export async function verifyPublicDaily(date,_,{checkDelivery=false,expectedKey}={}){
    const mode=process.env.DAILY_STATE_TEST_MODE;
    const publicationKey=(checkDelivery&&mode==='cover-key-changed'?'d':'b').repeat(64);
    if(mode.endsWith('public-pending')||expectedKey&&expectedKey!==publicationKey)
     return {state:'website-verification-pending',date,issues:['Public metadata unavailable']};
    const deliveryReady=checkDelivery&&mode==='delivery-complete';
    const coversReady=deliveryReady||checkDelivery&&['cover-done','cover-backlog','cover-partial','shorts-late'].includes(mode);
    return {state:'website-published',date,url:'https://example.invalid/'+date,publicationKey,distributionEligible:true,coversReady,deliveryReady};}`,
  'mac-process.mjs':`import {readFileSync,writeFileSync,existsSync} from 'node:fs';
   export function macCommandFailure(error){return error?.safeFailure;}
   export async function runMacCommand(file,args,options={}){
   const mode=process.env.DAILY_STATE_TEST_MODE;
   let calls=[];try{calls=JSON.parse(readFileSync('.daily-agent/commands.json','utf8'));}catch{}
   writeFileSync('.daily-agent/commands.json',JSON.stringify([...calls,{mode,args,options:{timeout:options.timeout,killGraceMs:options.killGraceMs,rendererHash:options.env?.TG_DAILY_RENDER_SHA256}}]));
   if(process.env.DAILY_STATE_TEST_MODE==='diagnostic')throw Object.assign(Error('Private child detail'),{safeFailure:{kind:'exit',exitCode:255,signal:null,stderr:'ssh: Connection refused',stderrTruncated:false}});
   if(process.env.DAILY_STATE_TEST_MODE==='failure')throw Error('Simulated preflight failure');
   if(args.includes('covers')){
    if(mode==='cover-empty')return JSON.stringify({state:'waiting',ready:[],pending:[]});
    const date=mode==='cover-backlog'?'2026-12-07':'2026-12-08',publicationKey=(mode==='cover-backlog'?'a':'b').repeat(64);
    return JSON.stringify({state:mode==='cover-partial'?'covers-pending':'prepared',date,publicationKey,
     ready:[{kind:'instagramDaily',ready:true,date,publicationKey}],pending:mode==='cover-partial'?[{kind:'youtubeDaily'}]:[]});
   }
   if(args.includes('shorts'))return JSON.stringify({state:'shorts-ready',date:'2026-12-08',publicationKey:'b'.repeat(64)});
   if(args.includes('preflight')&&['delivery-complete','shorts-late'].includes(mode)){
    return JSON.stringify({automaticSite:true,sourceBased:true,decision:{due:true,date:'2026-12-08'},stage:'published',
     currentEdition:{id:'a'.repeat(24),date:'2026-12-08',state:'ready',approvalKey:'b'.repeat(64),receipt:true,websiteKey:'b'.repeat(64)}});
   }
   if(args.some(arg=>arg.endsWith('scripts/tg/ma-quindi.ts'))){
    writeFileSync('.daily-agent/ma-worker-started.json',JSON.stringify({args,timeout:options.timeout}));
    if(mode==='ma-pending')await new Promise(resolve=>{const timer=setInterval(()=>{if(existsSync('.daily-agent/finish-ma-worker')){clearInterval(timer);resolve();}},10);});
    return JSON.stringify({state:'ready',date:'2026-12-08',dailyPublicationKey:'b'.repeat(64),publicationKey:'c'.repeat(64),reused:true});
   }
   if(args.includes('preflight')&&mode==='upload-primary'){
    const passes=calls.filter(call=>call.args.includes('tick')).length;
    const job={id:'a'.repeat(24),date:'2026-12-08',leased:false,receipt:false};
    const currentEdition=passes===0?undefined:passes===1?{...job,state:'queued',retryable:true,nextProductionAttemptAt:new Date().toISOString()}:{...job,state:'ready',approvalKey:'b'.repeat(64)};
    return JSON.stringify({automaticSite:true,sourceBased:true,decision:{due:true,date:job.date},stage:passes<2?'media':'upload',currentEdition});
   }
   if(args.includes('preflight')&&mode==='upload-lost-receipt'){
    const committed=calls.some(call=>call.args.includes('upload'));
    return JSON.stringify({automaticSite:true,sourceBased:true,decision:{due:true,date:'2026-12-08'},stage:committed?'published':'upload',
     currentEdition:{id:'a'.repeat(24),date:'2026-12-08',state:'ready',approvalKey:'b'.repeat(64),receipt:committed,websiteKey:committed?'b'.repeat(64):undefined}});
   }
   if(args.includes('preflight'))return JSON.stringify({decision:{due:mode!=='idle',date:'2026-12-08',reason:'before_production'},stage:mode.startsWith('upload-')?'upload':mode==='waiting'?'waiting':'published',currentEdition:{state:'editorial_ready',textReviewMode:'manual'}});
   if(args.includes('status'))return JSON.stringify({currentEdition:{state:'ready',date:'2026-12-08',id:'a'.repeat(24)}});
   if(args.some(arg=>arg.endsWith('prepare-site-upload.ts')))throw Error('Deploy owns package preparation');
   if(args.includes('upload')){
    if(mode==='upload-lost-receipt')throw Object.assign(Error('Lost reply'),{safeFailure:{kind:'exit',exitCode:75}});
    if(mode==='upload-revoked')return JSON.stringify({published:false,date:'2026-12-08',state:'needs_review',issues:['Approval revoked']});
    if(['upload-transient','upload-timeout','upload-permanent'].includes(mode))throw Object.assign(Error('Upload stopped'),{safeFailure:{kind:mode==='upload-timeout'?'timeout':'exit',exitCode:mode==='upload-transient'?75:1,signal:null,stderr:'Private safe failure',stderrTruncated:false}});
    return JSON.stringify({published:true,url:mode.startsWith('upload-')?'https://daily.conclavia.me/edizioni/it/2026-12-08/':'https://example.invalid/2026-12-08'});
   }
   return '{}';
  }`,
 };
 for(const [name,source]of Object.entries(stubs))await writeFile(join(scripts,name),source);
 const receipt=()=>readFile(join(state,'mac-last-run.json'),'utf8');
 const options=mode=>({cwd:root,env:{PATH:process.env.PATH,DAILY_STATE_TEST_MODE:mode,TG_MA_QUINDI_ENABLED:mode==='ma-disabled'?'false':'true'}});
 const run=(mode,...args)=>spawnSync(process.execPath,[join(scripts,'mac-agent.mjs'),...args],{
  ...options(mode),encoding:'utf8',timeout:10000,
 });
 const start=(mode,...args)=>{
  const child=spawn(process.execPath,[join(scripts,'mac-agent.mjs'),...args],options(mode));let stdout='',stderr='';
  child.stdout.on('data',chunk=>{stdout+=chunk;});child.stderr.on('data',chunk=>{stderr+=chunk;});
  const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',status=>resolve({status,stdout,stderr}));});
  t.after(()=>{if(child.exitCode===null)child.kill('SIGKILL');});
  return {child,done};
 };
 return {root,state,receipt,run,start};
}

async function waitFor(file){
 const deadline=Date.now()+3000;
 while(Date.now()<deadline){try{return await readFile(file,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;}await new Promise(resolve=>setTimeout(resolve,10));}
 throw Error('Fixture worker did not reach checkpoint');
}

test('one current receipt changes from failure to success; idle ticks and bad/offline commands leave it intact',async t=>{
 const f=await fixture(t);
 assert.equal(f.run('failure','tick').status,1);assert.equal(JSON.parse(await f.receipt()).state,'blocked');
 assert.equal(f.run('published','tick').status,0);assert.equal(JSON.parse(await f.receipt()).state,'website-published');
 assert.equal(JSON.parse(await readFile(join(f.state,'cover-step-called.json'),'utf8')).state,'website-published');
 await assert.rejects(readFile(join(f.state,'short-step-called.json')),{code:'ENOENT'});
 await assert.rejects(readFile(join(f.state,'mac-last-error.json')),{code:'ENOENT'});
 const success=await f.receipt();
 assert.equal(f.run('idle','tick').status,0);assert.equal(await f.receipt(),success);
 assert.equal(f.run('published','invalid-command').status,1);assert.equal(await f.receipt(),success);
 assert.equal(f.run('published','tick','--ma-quindi-proof=missing.json').status,1);assert.equal(await f.receipt(),success);
});

test('either Mac entry point completes a never-started edition and retries the worker with the same date, offline',async t=>{
 for(const args of [[],['--recovery-date=2026-12-08']]){
  const f=await fixture(t),scripts=join(f.root,'scripts/tg'),file=join(scripts,'mac-agent.mjs');
  const controller=await readFile(file,'utf8');
  const mocked=controller.replace(/async function checks\(\)\{[\s\S]*?\n\}/u,
   'async function checks(){return {mac:true,node:true,privateEnvironment:true,ai:true,browser:true};}');
  assert.notEqual(mocked,controller);
  await writeFile(file,mocked);
  await writeFile(join(scripts,'mac-render-server.mjs'),"export async function macRenderServer(){return {origin:'https://example.invalid',sha256:'c'.repeat(64),close:async()=>{}};}");
  const result=f.run('upload-primary','tick',...args);assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(await f.receipt()).state,'website-published');
  assert.doesNotMatch(result.stdout+await f.receipt(),/ma[-_ ]?quindi/iu);
  await assert.rejects(readFile(join(f.state,'short-step-called.json')),{code:'ENOENT'});
  const before=await f.receipt();
  const covers=f.run('cover-done','covers','--date=2026-12-08','--publication-key='+'b'.repeat(64));
  assert.equal(covers.status,0,covers.stderr);
  assert.equal(await f.receipt(),before);
  for(const task of ['short','cover']){
   const queued=JSON.parse(await readFile(join(f.state,task+'-step-called.json'),'utf8'));
   assert.equal(queued.worker.detached,true);
   assert.equal(queued.worker.stdio,'ignore');
   assert.ok(queued.worker.args.includes('--publication-key='+'b'.repeat(64)));
  }
  await assert.rejects(readFile(join(f.state,'ma-quindi-step-called.json')),{code:'ENOENT'});
  const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
  assert.ok(!calls.some(call=>call.args.some(arg=>arg.includes('ma-quindi'))));
  assert.deepEqual(calls.filter(c=>c.args.includes('tick')).map(c=>c.args.at(-1)),['--date=2026-12-08','--date=2026-12-08']);
  assert.ok(calls.filter(c=>c.args.includes('tick')).every(c=>c.options.rendererHash==='c'.repeat(64)));
  assert.equal(calls.filter(c=>c.args.includes('upload')).length,1);
  assert.equal(calls.filter(c=>c.args.includes('preflight')).length,3);
 }
});

test('completed delivery keeps the heartbeat and drains older cover jobs without rerunning Shorts',async t=>{
 const f=await fixture(t);
 for(const args of [[],['--recovery-date=2026-12-08']]){
  const result=f.run('delivery-complete','tick',...args);
  assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(await f.receipt()).state,'website-published');
  for(const kind of ['cover','short'])await assert.rejects(readFile(join(f.state,kind+'-step-called.json')),{code:'ENOENT'});
 }
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.equal(calls.filter(c=>c.args.includes('--heartbeat-only')).length,2);
 const queue=join(f.root,'.tg-artifacts','.daily-covers');
 await mkdir(queue,{recursive:true});await writeFile(join(queue,'f'.repeat(24)),'');
 assert.equal(f.run('delivery-complete','tick').status,0);
 assert.ok(await readFile(join(f.state,'cover-step-called.json')));
 await assert.rejects(readFile(join(f.state,'short-step-called.json')),{code:'ENOENT'});
});

test('late Shorts resume from the public manifest despite an old ready receipt without a new cover upload',async t=>{
 const f=await fixture(t);
 await writeFile(join(f.state,'mac-last-shorts.json'),JSON.stringify({state:'shorts-ready',publicationKey:'b'.repeat(64)}));
 const result=f.run('shorts-late','tick','--recovery-date=2026-12-08');
 assert.equal(result.status,0,result.stderr);
 await assert.rejects(readFile(join(f.state,'cover-step-called.json')),{code:'ENOENT'});
 const {worker}=JSON.parse(await readFile(join(f.state,'short-step-called.json'),'utf8'));
 assert.equal(f.run('shorts-late',...worker.args.slice(worker.args.indexOf('shorts'))).status,0);
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.equal(calls.filter(c=>c.args.includes('shorts')).length,1);
 assert.equal(calls.filter(c=>c.args.includes('upload')).length,0);
});

test('cover retries, previous editions, a changed key and unconfirmed or complete manifests never launch Shorts',async t=>{
 const f=await fixture(t),args=['covers','--date=2026-12-08','--publication-key='+'b'.repeat(64)];
 assert.equal(f.run('published','tick').status,0);
 for(const mode of ['cover-partial','cover-backlog','cover-key-changed','cover-unconfirmed','delivery-complete']){
  const result=f.run(mode,...args);assert.equal(result.status,0,result.stderr);
  await assert.rejects(readFile(join(f.state,'short-step-called.json')),{code:'ENOENT'});
 }
 const receipt=()=>readFile(join(f.state,'mac-last-covers.json'),'utf8');
 const ready=await receipt();
 assert.equal(f.run('cover-empty',...args).status,0);
 assert.equal(await receipt(),ready);
});

test('automatic Mac tick reconciles a lost upload reply before releasing the lock; a stale backup cannot run',async t=>{
 const f=await fixture(t);
 const stale=f.run('upload-lost-receipt','tick','--recovery-date=2026-12-07');
 assert.equal(stale.status,0,stale.stderr);assert.equal(JSON.parse(stale.stdout).state,'skipped');
 const run=f.run('upload-lost-receipt','tick');
 assert.equal(run.status,0,run.stderr);
 const result=JSON.parse(await f.receipt());
 assert.equal(result.state,'website-published');assert.equal(result.alreadyPublished,true);
 assert.equal(result.publicationKey,'b'.repeat(64));
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.deepEqual(calls.map(c=>c.args.includes('upload')?'upload':c.args.includes('preflight')?'read':'unexpected'),['read','read','upload','read']);
 await assert.rejects(readFile(join(f.state,'mac-producer.lock')),{code:'ENOENT'});
});

test('a transient upload resumes the same validated job on the next tick without restarting production',async t=>{
 const f=await fixture(t);
 assert.equal(f.run('upload-transient','tick').status,75);
 const pending=JSON.parse(await f.receipt());
 assert.equal(pending.state,'website-upload-retry-pending');assert.equal(pending.date,'2026-12-08');assert.equal(pending.job,'a'.repeat(24));
 assert.equal(pending.retry.when,'next-scheduled-tick');assert.equal(pending.retry.generationRestartRequested,false);
 assert.equal(f.run('upload-success','tick').status,0);
 assert.equal(JSON.parse(await f.receipt()).state,'website-published');
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.deepEqual(calls.filter(call=>call.args.includes('upload')).map(call=>call.args.find(arg=>arg.startsWith('--job='))),['--job='+'a'.repeat(24),'--job='+'a'.repeat(24)]);
 assert.ok(calls.filter(call=>call.args.includes('upload')).every(call=>call.options.killGraceMs===3000));
 assert.equal(calls.filter(call=>call.args.includes('preflight')).length,2);
 assert.ok(!calls.some(call=>call.args.some(arg=>arg.endsWith('prepare-site-upload.ts'))),'only Deploy prepares the package');
 assert.ok(!calls.some(call=>call.args.includes('tick')||call.args.some(arg=>/worker|render|voic/u.test(arg))),'no production, provider or renderer process starts');
});

test('upload deadlines are pending but permanent failures and revoked approval keep their normal gates',async t=>{
 const f=await fixture(t);
 assert.equal(f.run('upload-timeout','tick').status,75);assert.equal(JSON.parse(await f.receipt()).state,'website-upload-retry-pending');
 assert.equal(f.run('upload-permanent','tick').status,1);assert.equal(JSON.parse(await f.receipt()).state,'blocked');
 const before=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8')).filter(call=>call.args.includes('upload')).length;
 assert.equal(f.run('upload-revoked','tick').status,0);
 const denied=JSON.parse(await f.receipt());assert.equal(denied.state,'needs_review');assert.deepEqual(denied.issues,['Approval revoked']);
 assert.equal(JSON.parse(await readFile(join(f.state,'commands.json'),'utf8')).filter(call=>call.args.includes('upload')).length,before+1,'Deploy checks the current approval once');
});

test('public verification must pass before covers and any after-Daily task in either publication branch',async t=>{
 for(const mode of ['public-pending','upload-public-pending','waiting']){
  const f=await fixture(t),result=f.run(mode,'tick');assert.equal(result.status,0,result.stderr);
  const receipt=JSON.parse(await f.receipt());
  assert.equal(receipt.state,mode==='waiting'?'editorial_ready':'website-verification-pending');
  const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
  assert.ok(!calls.some(call=>call.args.includes('covers')));
  await assert.rejects(readFile(join(f.state,'short-step-called.json')),{code:'ENOENT'});
 }
});

test('the separate Short worker cannot overwrite or block the Daily on failure',async t=>{
 const f=await fixture(t);await writeFile(join(f.state,'mac-last-run.json'),JSON.stringify({state:'website-published'}));
 const before=await f.receipt(),result=f.run('failure','shorts','--publication-key='+'a'.repeat(64));
 assert.equal(result.status,0,result.stderr);assert.equal(await f.receipt(),before);
 assert.equal(JSON.parse(await readFile(join(f.state,'mac-last-shorts.json'),'utf8')).state,'shorts-pending');
});

test('publication queues covers without running them under the producer lock, and their failure preserves the Daily',async t=>{
 const f=await fixture(t);
 const published=f.run('published','tick');assert.equal(published.status,0,published.stderr);
 const before=await f.receipt();
 const cover=JSON.parse(await readFile(join(f.state,'cover-step-called.json'),'utf8'));
 assert.equal(cover.publicationKey,'b'.repeat(64));
 assert.equal(cover.worker.detached,true);assert.equal(cover.worker.stdio,'ignore');
 assert.ok(cover.worker.args.includes('--publication-key='+'b'.repeat(64)));assert.ok(cover.worker.args.includes('--date=2026-12-08'));
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.ok(!calls.some(call=>call.args.includes('covers')),'the publication controller must only enqueue the cover worker');
 await writeFile(join(f.state,'mac-producer.lock'),String(process.pid));
 const failed=f.run('failure','covers','--date=2026-12-08','--publication-key='+'b'.repeat(64));
 assert.equal(failed.status,0,failed.stderr);assert.equal(await f.receipt(),before);
 assert.equal(JSON.parse(await readFile(join(f.state,'mac-last-covers.json'),'utf8')).state,'covers-pending');
});

test('the independent cover worker rechecks the exact public key before any auxiliary upload',async t=>{
 const f=await fixture(t);
 for(const [mode,key] of [['public-pending','b'.repeat(64)],['published','a'.repeat(64)]]){
  const result=f.run(mode,'covers','--date=2026-12-08','--publication-key='+key);assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(await readFile(join(f.state,'mac-last-covers.json'),'utf8')).state,'covers-pending');
 }
 await assert.rejects(readFile(join(f.state,'commands.json')),{code:'ENOENT'});
 await assert.rejects(f.receipt(),{code:'ENOENT'});
});

test('status and doctor omit the discontinued programme even with legacy settings and stored receipts',async t=>{
 const f=await fixture(t),file=join(f.root,'scripts/tg/mac-agent.mjs');
 const controller=await readFile(file,'utf8');
 const mocked=controller.replace(/async function checks\(\)\{[\s\S]*?\n\}/u,'async function checks(){return {mac:true};}');
 assert.notEqual(mocked,controller);
 await writeFile(file,mocked);
 const archived=JSON.stringify({state:'ready',date:'2026-12-08'});
 const prior=JSON.stringify({state:'website-published',maQuindi:JSON.parse(archived),maQuindiEnabled:true});
 await writeFile(join(f.state,'mac-last-ma-quindi.json'),archived);
 await writeFile(join(f.state,'mac-last-run.json'),prior);
 for(const command of ['status','doctor']){
  const result=f.run('published',command);assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stdout,/ma[-_ ]?quindi/iu);
  assert.deepEqual(JSON.parse(result.stdout).lastRun,{state:'website-published'});
 }
 assert.equal(await f.receipt(),prior);
 assert.equal(await readFile(join(f.state,'mac-last-ma-quindi.json'),'utf8'),archived);
});

test('even with a legacy worker already running, published ticks never queue the discontinued programme',async t=>{
 const f=await fixture(t),args=['ma-quindi','--date=2026-12-08','--publication-key='+'b'.repeat(64)];
 const worker=f.start('ma-pending',...args);
 const started=JSON.parse(await waitFor(join(f.state,'ma-worker-started.json')));
 assert.equal(started.timeout,35*60_000);
 const published=f.run('published','tick');assert.equal(published.status,0,published.stderr);
 await assert.rejects(readFile(join(f.state,'mac-producer.lock')),{code:'ENOENT'});
 await assert.rejects(readFile(join(f.state,'ma-quindi-step-called.json')),{code:'ENOENT'});
 const duplicate=f.run('published',...args);assert.equal(duplicate.status,0,duplicate.stderr);
 assert.equal(JSON.parse(duplicate.stdout).state,'already-running');
 assert.equal(f.run('published','tick').status,0,'a running rubric cannot retain the Daily lock');
 const before=await f.receipt();
 const calls=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8'));
 assert.equal(calls.filter(call=>call.args.some(arg=>arg.endsWith('scripts/tg/ma-quindi.ts'))).length,1);
 await writeFile(join(f.state,'finish-ma-worker'),'');
 const completed=await worker.done;assert.equal(completed.status,0,completed.stderr);
 assert.equal(await f.receipt(),before,'the rubric never writes the Daily receipt');
 const own=JSON.parse(await readFile(join(f.state,'mac-last-ma-quindi.json'),'utf8'));
 assert.equal(own.state,'ready');assert.equal(own.reused,true);assert.equal(own.dailyPublicationKey,'b'.repeat(64));
 await assert.rejects(readFile(join(f.state,'mac-ma-quindi.lock')),{code:'ENOENT'});
});

test('Ma quindi errors, a changed public key and the disabled flag remain independent of the Daily',async t=>{
 const f=await fixture(t);assert.equal(f.run('published','tick').status,0);const before=await f.receipt();
 const failed=f.run('diagnostic','ma-quindi','--date=2026-12-08','--publication-key='+'b'.repeat(64));
 assert.equal(failed.status,0,failed.stderr);assert.doesNotMatch(failed.stdout+failed.stderr,/Connection refused|Private child detail/u);
 assert.equal(await f.receipt(),before);
 const own=JSON.parse(await readFile(join(f.state,'mac-last-ma-quindi.json'),'utf8'));
 assert.equal(own.state,'preparing');assert.equal(own.commandFailure.exitCode,255);
 const callsBefore=JSON.parse(await readFile(join(f.state,'commands.json'),'utf8')).length;
 const mismatched=f.run('published','ma-quindi','--date=2026-12-08','--publication-key='+'a'.repeat(64));
 assert.equal(mismatched.status,0,mismatched.stderr);
 assert.equal(JSON.parse(await readFile(join(f.state,'commands.json'),'utf8')).length,callsBefore);
 assert.equal(await f.receipt(),before);
 const disabled=await fixture(t);assert.equal(disabled.run('ma-disabled','tick').status,0);
 await assert.rejects(readFile(join(disabled.state,'ma-quindi-step-called.json')),{code:'ENOENT'});
 const manual=disabled.run('ma-disabled','ma-quindi','--date=2026-12-08','--publication-key='+'b'.repeat(64));
 assert.equal(manual.status,1);
 await assert.rejects(readFile(join(disabled.state,'ma-worker-started.json')),{code:'ENOENT'});
});

test('the rubric worker delegates previous absent results to the existing runtime without altering its checkpoints',async t=>{
 const f=await fixture(t),directory=join(f.state,'ma-quindi','2026-12-08');await mkdir(directory,{recursive:true});
 const saved=JSON.stringify({state:'absent',code:'already-explained',uncertainCharge:true,requests:3});
 await writeFile(join(directory,'selection.json'),saved);
 await writeFile(join(f.state,'mac-last-ma-quindi.json'),JSON.stringify({state:'absent',date:'2026-12-08'}));
 const result=f.run('published','ma-quindi','--date=2026-12-08','--publication-key='+'b'.repeat(64));
 assert.equal(result.status,0,result.stderr);
 assert.equal(await readFile(join(directory,'selection.json'),'utf8'),saved);
 assert.ok(await readFile(join(f.state,'ma-worker-started.json'),'utf8'),'the durable runtime decides whether an alternative is admissible');
 assert.equal(JSON.parse(await readFile(join(f.state,'mac-last-ma-quindi.json'),'utf8')).reused,true);
 await assert.rejects(f.receipt(),{code:'ENOENT'});
});

test('a production failure records safe child diagnostics privately without exposing them in console output',async t=>{
 const f=await fixture(t),result=f.run('diagnostic','tick');
 assert.equal(result.status,1);
 const receipt=JSON.parse(await f.receipt());
 assert.equal(receipt.phase,'preflight');assert.equal(receipt.commandFailure.kind,'exit');assert.equal(receipt.commandFailure.exitCode,255);
 assert.equal(receipt.commandFailure.stderr,'ssh: Connection refused');
 assert.doesNotMatch(result.stdout+result.stderr,/Connection refused|Private child detail/u);
});

test('an explicit release completion updates the same receipt after verified upload',async t=>{
 const f=await fixture(t),id='a'.repeat(24),dir=join(f.state,'release-completion-'+id);await mkdir(dir);
 await writeFile(join(dir,'result.json'),JSON.stringify({state:'ready',requestsAdded:0}));
 const result=f.run('published','complete-site-release','--job='+id);
 assert.equal(result.status,0,result.stderr);
 assert.equal(JSON.parse(await f.receipt()).state,'website-published');
});

test('explicit historical upload failures do not claim an automatic retry by the current-edition timer',async t=>{
 for(const [action,prefix,date]of [['complete-site-release','release-completion-',undefined],['revalidate-site','release-validation-','2020-01-01']]){
  const f=await fixture(t),id='a'.repeat(24),dir=join(f.state,prefix+id);await mkdir(dir);
  await writeFile(join(dir,'result.json'),JSON.stringify({state:'ready',date,requestsAdded:0}));
  const result=f.run('upload-transient',action,'--job='+id);
  assert.equal(result.status,1,result.stderr);
  const receipt=JSON.parse(await f.receipt());assert.equal(receipt.state,'blocked');assert.equal(receipt.phase,'website-upload');
  assert.equal(receipt.retry,undefined);assert.doesNotMatch(result.stdout+result.stderr,/prossimo tick/u);
 }
});
