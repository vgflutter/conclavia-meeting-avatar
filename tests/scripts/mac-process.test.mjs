import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {runMacCommand,MacCommandError,macCommandFailure} from '../../scripts/tg/mac-process.mjs';

test('Mac commands return bounded stdout and reject a cancelled launch',async()=>{
 assert.equal(await runMacCommand(process.execPath,['-e','process.stdout.write("ready")']),'ready');
 assert.equal(await runMacCommand(process.execPath,['-e','process.stderr.write("private warning\\n");process.stdout.write(JSON.stringify({ready:true}));']),'{"ready":true}');
 await assert.rejects(runMacCommand(process.execPath,['-e','process.exit(0)'],{signal:AbortSignal.abort()}),/interrotto/u);
});

test('failed child retains a bounded private diagnostic and a stable exit code without changing its public message',async()=>{
 let failure;
 try{await runMacCommand(process.execPath,['-e','process.stdout.write("not-json");process.stderr.write("rsync: write failed: No space left on device (28)\\n");process.exitCode=42;']);}
 catch(error){failure=error;}
 assert.ok(failure instanceof MacCommandError);
 assert.equal(failure.kind,'exit');assert.equal(failure.exitCode,42);
 assert.match(failure.message,/non completato.*uscita 42/u);
 assert.doesNotMatch(failure.message,/rsync|space|not-json/u);
 assert.match(macCommandFailure(failure).stderr,/No space left on device/u);
 assert.equal(macCommandFailure(Error('unclassified')),undefined);
});

test('private child diagnostic removes known env secrets, auth headers, API tokens and URI credentials',async()=>{
 const secret='synthetic-super-secret-credential';
 const source='process.stderr.write([process.env.OPENAI_API_KEY,"Authorization: Bearer other-synthetic-token","xi-api-key: another-secret","mongodb://user:password@private.invalid/db","sk-proj-synthetic-key-value"].join("\\n"));process.exitCode=1;';
 await assert.rejects(runMacCommand(process.execPath,['-e',source],{env:{...process.env,OPENAI_API_KEY:secret}}),error=>{
  const diagnostic=macCommandFailure(error);
  assert.equal(diagnostic.kind,'exit');assert.equal(diagnostic.exitCode,1);
  for(const value of [secret,'other-synthetic-token','another-secret','user:password','sk-proj-synthetic-key-value'])assert.ok(!diagnostic.stderr.includes(value));
  assert.match(diagnostic.stderr,/REDACTED/u);return true;
 });
});

test('oversized child stderr stays bounded, drains fully and omits a potentially partial first line',async()=>{
 const source='process.stderr.write("sensitive-partial-line".repeat(5000)+"\\nssh: connect to host example.invalid port 22: Connection refused\\n");process.exitCode=255;';
 await assert.rejects(runMacCommand(process.execPath,['-e',source]),error=>{
  const diagnostic=macCommandFailure(error);
  assert.equal(diagnostic.exitCode,255);assert.equal(diagnostic.stderrTruncated,true);
  assert.ok(diagnostic.stderr.length<=8000);assert.doesNotMatch(diagnostic.stderr,/sensitive-partial-line/u);
  assert.match(diagnostic.stderr,/Connection refused/u);return true;
 });
});

test('spawn, timeout and cancellation failures remain distinct without exposing executable arguments',async()=>{
 await assert.rejects(runMacCommand('/definitely/not/a/conclavia-command',['private-token']),error=>{
  assert.equal(error.kind,'spawn');assert.equal(error.spawnCode,'ENOENT');
  assert.doesNotMatch(error.message,/private-token|definitely/u);return true;
 });
 await assert.rejects(runMacCommand(process.execPath,['-e','setInterval(()=>{},1000);'],{timeout:30}),error=>error.kind==='timeout');
 const controller=new AbortController();
 const pending=runMacCommand(process.execPath,['-e','setInterval(()=>{},1000);'],{signal:controller.signal});
 controller.abort();await assert.rejects(pending,error=>error.kind==='aborted');
});

test('a caller can bound termination grace without retaining a SIGTERM-resistant command',async()=>{
 await assert.rejects(runMacCommand(process.execPath,['-e','process.on("SIGTERM",()=>{});setInterval(()=>{},1000);'],{timeout:150,killGraceMs:50}),error=>error.kind==='timeout'&&error.signal==='SIGKILL');
 for(const killGraceMs of [-1,Infinity,30001])await assert.rejects(runMacCommand(process.execPath,['-e','process.exit(0)'],{killGraceMs}),/termination grace/u);
});

test('a production deadline terminates the child and its resistant descendant',{skip:process.platform==='win32'},async()=>{
 const directory=await mkdtemp(join(tmpdir(),'cdaily-process-')),file=join(directory,'pids.json');
 let pids=[];
 try{
  const descendant='process.on("SIGTERM",()=>{});setInterval(()=>{},1000);';
  const source=`const {spawn}=require("node:child_process");const child=spawn(process.execPath,["-e",${JSON.stringify(descendant)}],{stdio:"ignore"});require("node:fs").writeFileSync(process.argv[1],JSON.stringify([process.pid,child.pid]));setInterval(()=>{},1000);`;
  await assert.rejects(runMacCommand(process.execPath,['-e',source,file],{timeout:1000}),/non completato/u);
  pids=JSON.parse(await readFile(file,'utf8'));
  for(let retry=0;retry<30;retry++){
   const alive=pids.filter(pid=>{try{process.kill(pid,0);return true;}catch{return false;}});
   if(!alive.length)break;
   await delay(50);
  }
  for(const pid of pids)assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 }finally{
  for(const pid of pids)try{process.kill(pid,'SIGKILL');}catch{}
  await rm(directory,{recursive:true,force:true});
 }
});
