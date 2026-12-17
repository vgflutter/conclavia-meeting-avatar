import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,readFile,writeFile,readdir,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';

// The actual controller runs in a private temporary checkout. Only lock file
// I/O is fault-injected; providers, DB, renderer and detached workers are absent.
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'daily-lock-')),scripts=join(root,'scripts/tg'),state=join(root,'.daily-agent');
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(scripts,{recursive:true});await mkdir(state);
 const source=await readFile(new URL('../../scripts/tg/mac-agent.mjs',import.meta.url),'utf8');
 const controller=source.replace(/^import \{([^}]+)\} from 'node:fs\/promises';/mu,(_line,names)=>
  `import {${names.split(',').filter(name=>!['writeFile','link','open','unlink'].includes(name.trim())).join(',')}} from 'node:fs/promises';\nimport {writeFile,link,open,unlink} from './lock-io-fixture.mjs';`)
  .replace("import {execFileSync,spawn} from 'node:child_process';","import {execFileSync} from 'node:child_process';\nimport {spawn} from './no-worker-fixture.mjs';");
 assert.notEqual(controller,source);
 await writeFile(join(scripts,'mac-agent.mjs'),controller);
 await writeFile(join(scripts,'mac-publication.mjs'),await readFile(new URL('../../scripts/tg/mac-publication.mjs',import.meta.url)));
 await writeFile(join(scripts,'lock-io-fixture.mjs'),`
 import * as fs from 'node:fs/promises';
 import {join} from 'node:path';
 const state=join(process.cwd(),'.daily-agent'),canonical=join(state,'mac-producer.lock');
 const mode=process.env.LOCK_FIXTURE_MODE;
 const pause=async(kind,file)=>{await fs.writeFile(join(state,'paused.json'),JSON.stringify({kind,file,pid:process.pid}));await new Promise(()=>{setInterval(()=>{},1000)});};
 export async function open(file,...args){
  const handle=await fs.open(file,...args);
  if(file===canonical&&mode==='delayed-contender'){
   await fs.writeFile(join(state,'paused.json'),JSON.stringify({kind:'opened',pid:process.pid}));
   while(!(await fs.readFile(join(state,'continue-open'),'utf8').catch(()=>'')))await new Promise(resolve=>setTimeout(resolve,10));
  }
  return handle;
 }
 export async function unlink(file){
  if(file===canonical&&mode==='crash-reclaiming')await pause('reclaiming',file);
  return fs.unlink(file);
 }
 export async function writeFile(file,data,options){
  const acquiring=options?.flag==='wx'&&String(file).includes('mac-producer.lock');
  if(acquiring&&(mode==='crash-during-write'||mode==='write-error')){
   const handle=await fs.open(file,'wx',0o600);
   try{
    if(mode==='write-error')throw Object.assign(Error('Synthetic write failure'),{code:'EIO'});
    await pause('writing',file);
   }finally{await handle.close()}
  }
  const result=await fs.writeFile(file,data,options);
  if(acquiring&&file===canonical&&mode==='crash-after-publish')await pause('published',file);
  return result;
 }
 export async function link(from,to){
  const result=await fs.link(from,to);
  if(to===canonical&&mode==='crash-after-publish')await pause('published',to);
  return result;
 }`);
 await writeFile(join(scripts,'mac-process.mjs'),`
 import {readFile,writeFile,appendFile} from 'node:fs/promises';
 export const macCommandFailure=()=>undefined;
 export async function runMacCommand(_file,args){
  if(args.includes('preflight')){
   await appendFile('.daily-agent/claims.txt',process.pid+'\\n');
   if(process.env.LOCK_FIXTURE_MODE==='hold-owner'){
    await writeFile('.daily-agent/paused.json',JSON.stringify({kind:'owned',pid:process.pid}));
    while(!(await readFile('.daily-agent/release-owner','utf8').catch(()=>'')))await new Promise(resolve=>setTimeout(resolve,10));
   }
   return JSON.stringify({decision:{due:true,date:'2026-12-11'},stage:'published'});
  }
  if(args.includes('tick'))return '{}';
  throw Error('No other command or provider is permitted');
 }`);
 await writeFile(join(scripts,'no-worker-fixture.mjs'),"export function spawn(){throw Error('Auxiliary workers disabled in lock fixture');}\n");
 await writeFile(join(scripts,'mac-render-server.mjs'),"export async function macRenderServer(){throw Error('No renderer permitted');}\n");
 await writeFile(join(scripts,'mac-editorial-alert.mjs'),"export async function notifyEditorialStop(){throw Error('No notifications permitted');}\n");
 await writeFile(join(scripts,'mac-site-handoff.mjs'),"export async function handoffReviewedEdition(){throw Error('No upload permitted');} export async function verifyPublicDaily(date){return {state:'website-published',date,url:'https://example.invalid/',publicationKey:'b'.repeat(64),distributionEligible:true};}\n");
 await writeFile(join(scripts,'mac-after-daily.mjs'),"export async function afterDaily(value){return value;} export const queueDailyShorts=value=>value;export const queueDailyCovers=value=>value;export const queueMaQuindi=value=>value;\n");
 const options=mode=>({cwd:root,env:{PATH:process.env.PATH,LOCK_FIXTURE_MODE:mode,TG_MA_QUINDI_ENABLED:'false'}});
 const args=[join(scripts,'mac-agent.mjs'),'tick'];
 const run=()=>spawnSync(process.execPath,args,{...options('normal'),encoding:'utf8',timeout:5000});
 const start=mode=>{
  const child=spawn(process.execPath,args,{...options(mode),stdio:['ignore','pipe','pipe']});let stdout='',stderr='';
  child.stdout.on('data',chunk=>{stdout+=chunk;});child.stderr.on('data',chunk=>{stderr+=chunk;});
  const done=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal,stdout,stderr}));});
  t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');await done;});
  return {child,done};
 };
 return {state,file:join(state,'mac-producer.lock'),run,start};
}
async function paused(f){
 const deadline=Date.now()+3000;
 while(Date.now()<deadline){
  const value=await readFile(join(f.state,'paused.json'),'utf8').catch(()=>undefined);
  if(value)try{return JSON.parse(value)}catch{/* Wait for the private fixture marker to finish. */}
  await new Promise(resolve=>setTimeout(resolve,10));
 }
 throw Error('Synthetic controller did not reach the lock checkpoint');
}
function published(result){
 assert.equal(result.status,0,result.stderr);
 assert.equal(JSON.parse(result.stdout).state,'website-published');
}

test('a hard crash during PID write leaves no blocking lock and the next two ticks are free',async t=>{
 const f=await fixture(t),worker=f.start('crash-during-write'),checkpoint=await paused(f);
 assert.equal(checkpoint.kind,'writing');
 worker.child.kill('SIGKILL');assert.equal((await worker.done).signal,'SIGKILL');
 published(f.run());published(f.run());
 await assert.rejects(readFile(f.file),{code:'ENOENT'});
 assert.notEqual(checkpoint.file,f.file,'an interrupted write must only affect an unpublished temporary file');
 assert.equal((await readFile(checkpoint.file)).length,0,'the crash fixture really interrupted before writing PID bytes');
});

test('a live owner keeps its exclusive lock and a concurrent tick cannot claim or remove it',async t=>{
 const f=await fixture(t),worker=f.start('hold-owner'),checkpoint=await paused(f);
 assert.equal(checkpoint.kind,'owned');assert.equal(Number(await readFile(f.file,'utf8')),worker.child.pid);
 assert.equal((await stat(f.file)).mode&0o777,0o600,'the published owner file stays private');
 const duplicate=f.run();assert.equal(duplicate.status,0,duplicate.stderr);
 assert.equal(JSON.parse(duplicate.stdout).state,'already-running');
 assert.equal(Number(await readFile(f.file,'utf8')),worker.child.pid);
 assert.deepEqual((await readFile(join(f.state,'claims.txt'),'utf8')).trim().split('\n'),[String(worker.child.pid)]);
 await writeFile(join(f.state,'release-owner'),'finish');
 assert.equal((await worker.done).code,0);
 published(f.run());
 assert.deepEqual((await readdir(f.state)).filter(name=>name.startsWith('mac-producer.lock')),[],'normal temporary files and the completed lock are cleaned');
});

test('a crash after atomic publication leaves a valid dead PID that the ordinary next tick reclaims',async t=>{
 const f=await fixture(t),worker=f.start('crash-after-publish'),checkpoint=await paused(f);
 assert.equal(checkpoint.kind,'published');assert.equal(Number(await readFile(f.file,'utf8')),worker.child.pid);
 worker.child.kill('SIGKILL');assert.equal((await worker.done).signal,'SIGKILL');
 published(f.run());published(f.run());
 await assert.rejects(readFile(f.file),{code:'ENOENT'});
});

test('only one timer may remove a dead PID and a crash in recovery releases the kernel lock',async t=>{
 const f=await fixture(t);
 await writeFile(f.file,'2147483646');
 const worker=f.start('crash-reclaiming');
 assert.equal((await paused(f)).kind,'reclaiming');
 const other=f.run();
 assert.equal(other.status,0,other.stderr);
 assert.equal(JSON.parse(other.stdout).state,'already-running');
 assert.equal(await readFile(f.file,'utf8'),'2147483646');
 await assert.rejects(readFile(join(f.state,'claims.txt')),{code:'ENOENT'});
 worker.child.kill('SIGKILL');assert.equal((await worker.done).signal,'SIGKILL');
 published(f.run());
});

test('a delayed timer cannot unlink a new owner after opening the previous dead PID',async t=>{
 const f=await fixture(t);
 await writeFile(f.file,'2147483646');
 const delayed=f.start('delayed-contender');
 assert.equal((await paused(f)).kind,'opened');
 await rm(join(f.state,'paused.json'));
 const owner=f.start('hold-owner');
 assert.equal((await paused(f)).kind,'owned');
 await writeFile(join(f.state,'continue-open'),'continue');
 const result=await delayed.done;
 assert.equal(result.code,0,result.stderr);
 assert.equal(JSON.parse(result.stdout).state,'already-running');
 assert.equal(Number(await readFile(f.file,'utf8')),owner.child.pid);
 assert.equal((await readFile(join(f.state,'claims.txt'),'utf8')).trim(),String(owner.child.pid));
 await writeFile(join(f.state,'release-owner'),'finish');
 assert.equal((await owner.done).code,0);
 published(f.run());
});

test('pre-existing malformed or empty lock owners are not silently ignored',async t=>{
 for(const content of ['', 'unknown-owner']){
  const f=await fixture(t);await writeFile(f.file,content);
  const result=f.run();assert.equal(result.status,1);assert.match(result.stderr,/Lock produttore da controllare/u);
  assert.equal(await readFile(f.file,'utf8'),content);
  await assert.rejects(readFile(join(f.state,'claims.txt')),{code:'ENOENT'});
 }
});

test('a failed PID write cleans its own temporary file without publishing a lock',async t=>{
 const f=await fixture(t),worker=f.start('write-error');assert.equal((await worker.done).code,1);
 assert.deepEqual((await readdir(f.state)).filter(name=>name.startsWith('mac-producer.lock')),[]);
 published(f.run());
});
