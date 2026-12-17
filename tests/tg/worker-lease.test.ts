import assert from 'node:assert/strict';
import {test} from 'node:test';
import {watchWorkerLease} from '../../src/lib/tg/worker-lease';

const flush=()=>new Promise<void>(resolve=>setImmediate(resolve));

test('one Mongo transport failure leaves production under its existing lease',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval','setTimeout']});
 let attempts=0;
 const lease=watchWorkerLease(new Date(120_000),async()=>{
  if(attempts++===0)throw Error('tunnel temporarily unavailable');
  return new Date(Date.now()+120_000);
 });
 t.mock.timers.tick(30_000);
 await flush();
 assert.equal(lease.signal.aborted,false);
 t.mock.timers.tick(30_000);
 await flush();
 assert.equal(attempts,2);
 t.mock.timers.tick(61_000);
 await flush();
 assert.equal(lease.signal.aborted,false);
 lease.stop();
});

test('a refused renewal aborts immediately, and a pending renewal cannot extend an expired lease',async t=>{
 t.mock.timers.enable({apis:['Date','setInterval','setTimeout']});
 let verify:(value:Date)=>void=()=>{};
 const refused=watchWorkerLease(new Date(120_000),async()=>undefined);
 const missingReply=watchWorkerLease(new Date(120_000),()=>new Promise<Date>(resolve=>{verify=resolve;}));
 t.mock.timers.tick(30_000);
 await flush();
 assert.equal(refused.signal.aborted,true);
 assert.equal(missingReply.signal.aborted,false);
 t.mock.timers.tick(90_000);
 assert.equal(missingReply.signal.aborted,true);
 verify(new Date(150_000));
 await flush();
 assert.equal(missingReply.signal.aborted,true);
});
