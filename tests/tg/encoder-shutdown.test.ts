import assert from 'node:assert/strict';
import {spawn,type ChildProcess} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {PassThrough} from 'node:stream';
import {observeDailyEncoder,shutdownDailyEncoder,waitForEncoderDrain} from '../../src/lib/tg/encoder-shutdown';
import {command} from '../../src/lib/tg/media';

test('encoder stdin errors are contained outside drain waits and no frame listeners accumulate',async()=>{
 const pipe=new PassThrough(),child=Object.assign(new EventEmitter(),{stdin:pipe});
 const observed=observeDailyEncoder(child as unknown as ChildProcess);
 for(let i=0;i<500;i++){
  const pending=waitForEncoderDrain(pipe);pipe.emit('drain');await pending;
 }
 assert.equal(pipe.listenerCount('drain'),0);assert.equal(pipe.listenerCount('close'),0);
 assert.equal(pipe.listenerCount('error'),1);
 const failure=Error('EPIPE');
 pipe.emit('error',failure);
 await assert.rejects(observed.completed,e=>e===failure);
 const blocked=waitForEncoderDrain(pipe);pipe.destroy();await assert.rejects(blocked,/interrotto/u);
 child.emit('close',1,null);await observed.closed;
 assert.equal(pipe.listenerCount('error'),0);assert.equal(pipe.listenerCount('drain'),0);
 await assert.rejects(waitForEncoderDrain(pipe),/interrotto/u);
});

test('an owned encoder ignoring TERM is killed and reaped after the short deadline',async t=>{
 const child=spawn(process.execPath,['-e',"process.on('SIGTERM',()=>{});process.stdout.write('ready');setInterval(()=>{},1000);"],{stdio:['pipe','pipe','pipe']});
 t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');});
 const observed=observeDailyEncoder(child);await once(child.stdout!,'data');
 const started=performance.now();await shutdownDailyEncoder(child,observed.closed,40);
 const exit=await observed.closed;assert.equal(exit.signal,'SIGKILL');assert.equal(child.stdin!.destroyed,true);
 assert.ok(performance.now()-started<2000,'shutdown must not wait for an encoder that ignores TERM');
 assert.throws(()=>process.kill(child.pid!,0),(error:unknown)=>(error as NodeJS.ErrnoException).code==='ESRCH');
});
test('a spawn error rejects completion but shutdown still waits for the real close event',async()=>{
 const encoder=new EventEmitter() as EventEmitter&{stdin:{destroy():void};exitCode:null;signalCode:null;kill(signal:NodeJS.Signals):boolean};
 let destroyed=false;const signals:NodeJS.Signals[]=[];encoder.stdin={destroy(){destroyed=true;}};encoder.exitCode=null;encoder.signalCode=null;
 encoder.kill=signal=>{signals.push(signal);if(signal==='SIGKILL')setImmediate(()=>encoder.emit('close',null,'SIGKILL'));return true;};
 const child=encoder as unknown as ChildProcess,observed=observeDailyEncoder(child),failure=Error('original encoder error');
 encoder.emit('error',failure);await assert.rejects(observed.completed,error=>error===failure);
 let reaped=false;observed.closed.then(()=>{reaped=true;});assert.equal(reaped,false);
 await shutdownDailyEncoder(child,observed.closed,15);assert.equal(destroyed,true);assert.deepEqual(signals,['SIGTERM','SIGKILL']);assert.equal(reaped,true);
});
test('a finished encoder is not signalled again and retains its exit result',async()=>{
 const encoder=new EventEmitter() as EventEmitter&{stdin:{destroy():void};exitCode:number;signalCode:null;kill():boolean};
 encoder.stdin={destroy(){}};encoder.exitCode=0;encoder.signalCode=null;encoder.kill=()=>assert.fail('No signal after exit');
 const child=encoder as unknown as ChildProcess,observed=observeDailyEncoder(child);encoder.emit('close',0,null);
 await shutdownDailyEncoder(child,observed.closed,1);assert.deepEqual(await observed.completed,{code:0,signal:null});
});
test('cleanup preserves the original render error or abort after the real encoder closes',async()=>{
 for(const abort of [false,true]){
  const encoder=new EventEmitter() as EventEmitter&{stdin:{destroy():void};exitCode:null;signalCode:null;kill(signal:NodeJS.Signals):boolean};
  encoder.stdin={destroy(){}};encoder.exitCode=null;encoder.signalCode=null;
  encoder.kill=signal=>{if(signal==='SIGKILL')setImmediate(()=>encoder.emit('close',null,'SIGKILL'));return true;};
  const child=encoder as unknown as ChildProcess,{closed}=observeDailyEncoder(child),controller=new AbortController(),original=Error('original rendering failure');
  if(abort)controller.abort();
  await assert.rejects((async()=>{try{throw original;}catch(error){await shutdownDailyEncoder(child,closed,10);controller.signal.throwIfAborted();throw error;}})(),
   error=>abort?(error as Error).name==='AbortError':error===original);
 }
});
test('the actual media command abort reaps a child that ignores TERM before returning the abort',async t=>{
 const directory=await mkdtemp(path.join(tmpdir(),'daily-command-abort-')),ready=path.join(directory,'ready');
 let pid:number|undefined;t.after(async()=>{if(pid)try{process.kill(pid,'SIGKILL');}catch{}await rm(directory,{recursive:true,force:true});});
 const abort=new AbortController();
 const running=command(process.execPath,['-e',"process.on('SIGTERM',()=>{});require('node:fs').writeFileSync(process.argv[1],String(process.pid));setInterval(()=>{},1000);",ready],abort.signal);
 void running.catch(()=>undefined);
 const deadline=performance.now()+3000;
 while(!pid&&performance.now()<deadline){try{pid=Number(await readFile(ready,'utf8'));}catch{await new Promise(resolve=>setTimeout(resolve,10));}}
 assert.ok(pid,'the isolated test child must reach its TERM handler');
 const started=performance.now();abort.abort();await assert.rejects(running,{name:'AbortError'});
 assert.ok(performance.now()-started<4000);
 assert.throws(()=>process.kill(pid!,0),(error:unknown)=>(error as NodeJS.ErrnoException).code==='ESRCH','command must not return while its encoder is still alive');
});
test('the actual media command retains the original nonzero-exit diagnostic after cleanup',async()=>{
 await assert.rejects(command(process.execPath,['-e',"process.stderr.write('No such file');process.exit(7);"],new AbortController().signal),
  /elaborazione media non riuscita \(7\); file non disponibile/u);
});
test('a pre-existing abort is returned unchanged before starting a media command',async()=>{
 const controller=new AbortController(),reason=Error('original stop reason');controller.abort(reason);
 await assert.rejects(command('/no-process-may-start',[],controller.signal),error=>error===reason);
});
