import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {MacCommandError} from '../../scripts/tg/mac-process.mjs';
import {recoveryWindow,serviceAction,supervise,watchProduction,runBackup} from '../../scripts/tg/mac-recovery.mjs';
import {verifyPublicDaily} from '../../scripts/tg/mac-site-handoff.mjs';

const date='2026-12-13',now=new Date(date+'T06:00:00Z'),key='d'.repeat(64);
const base={date,due:true,automatic:true,leased:false,deferred:false,receipt:false,state:'rendering',revision:5};
const published={state:'website-published',publicationKey:key,deliveryReady:true};
const receipt={state:'ready',receipt:true,publicationKey:key};
async function check(changes={},options={}){
 const calls=[];
 const result=await supervise({now,probe:async()=>({...base,...changes}),
  backup:async day=>{calls.push(['backup',day]);return 'checked';},
  service:async(kind,options)=>{calls.push([kind,options?.wake]);return options?.wake?'requested':'loaded';},
  verify:async()=>({state:'website-verification-pending'}),...options});
 return {result,calls};
}
test('Rome calendar checks services before six and starts recovery at seven, including DST and late wakeups',async()=>{
 assert.equal(recoveryWindow(new Date('2026-12-12T20:00:00Z')).mode,'idle');
 assert.equal(recoveryWindow(new Date(date+'T04:54:59Z')).mode,'idle');
 for(const time of ['04:55','05:00','05:59']){
  const {result,calls}=await check({state:'missing'},{now:new Date(date+'T'+time+':00Z')});
  assert.equal(result.state,'preflight');assert.deepEqual(calls,[['production',undefined]]);
 }
 assert.equal(recoveryWindow(now).mode,'recovery');
 assert.equal(recoveryWindow(new Date('2027-03-28T04:59:00Z')).mode,'preflight');
 assert.equal(recoveryWindow(new Date('2027-03-28T05:00:00Z')).mode,'recovery');
 assert.equal(recoveryWindow(new Date('2027-10-31T06:00:00Z')).mode,'recovery');
 assert.equal(recoveryWindow(new Date('2026-12-13T11:05:00Z')).mode,'recovery');
 assert.equal(recoveryWindow(new Date('2026-12-13T23:00:00Z')).mode,'idle');
});
test('07:00 runs its own guarded command even with a recent primary heartbeat or a never-started job',async()=>{
 for(const state of ['missing','queued','researching','writing','voicing','rendering','reviewing','ready','publishing']){
  const {calls,result}=await check({state},{latest:{at:now.toISOString(),date,state:'queued'}});
  assert.deepEqual(calls,[['backup',date]]);
  assert.equal(result.producer,'checked');assert.equal(result.state,'pending');
 }
});
test('backup uses the common lock without starting, loading or requiring the 06:00 LaunchAgent',async()=>{
 const commands=[];
 const run=async(file,args)=>{
  assert.equal(file,process.execPath);
  assert.deepEqual(args.slice(-3),['scripts/tg/mac-agent.mjs','tick','--recovery-date='+date]);
  commands.push(args);
  return JSON.stringify({state:'already-running'});
 };
 const execute=cmd=>{assert.equal(cmd,'print-disabled');return '';};
 assert.equal(await runBackup(date,run,execute),'running');
 assert.equal(await runBackup(date,run,()=>'"me.conclavia.daily-production" => disabled'),'disabled');
 assert.equal(commands.length,1);
});
test('lease and retry delays, disabled plans, manual/terminal jobs and other dates cannot wake production',async()=>{
 for(const changes of [{leased:true},{deferred:true},{automatic:false},{due:false},{date:'2026-12-12'},
  ...['blocked','cancelled','failed','needs_review','editorial_ready','other'].map(state=>({state}))]){
  assert.deepEqual((await check(changes)).calls,[]);
 }
 const outage=await check({},{probe:async()=>{throw Error('No Mongo');}});
 assert.equal(outage.result.state,'database-unavailable');assert.deepEqual(outage.calls,[['mongo',true]]);
});
test('07:00 retries only the failed read and runs the guarded backup once after the tunnel recovers',async()=>{
 const delays=[];let reads=0;
 const {calls,result}=await check({},{
  probe:async()=>{
   if(++reads===1)throw new MacCommandError('exit',{exitCode:1});
   if(reads===2)throw new MacCommandError('timeout');
   return base;
  },
  wait:async ms=>delays.push(ms),
 });
 assert.equal(reads,3);assert.deepEqual(delays,[2000,5000]);
 assert.deepEqual(calls,[['mongo',true],['backup',date]]);
 assert.equal(result.producer,'checked');
});
test('a disabled tunnel stops immediately and a persistent outage never launches a producer',async()=>{
 for(const tunnel of ['disabled','running','requested','restored']){
  let reads=0,wakes=0;const delays=[];
  const {result,calls}=await check({},{
   probe:async()=>{reads++;throw new MacCommandError('timeout');},
   service:async(kind,options)=>{wakes++;assert.equal(kind,'mongo');assert.equal(options.wake,true);return tunnel;},
   wait:async ms=>delays.push(ms),
  });
  assert.deepEqual(result,{date,state:'database-unavailable',tunnel});
  assert.deepEqual(calls,[]);assert.equal(wakes,1);
  assert.equal(reads,tunnel==='disabled'?1:3);
  assert.deepEqual(delays,tunnel==='disabled'?[]:[2000,5000]);
 }
});
test('cancellation and malformed probes stop retries before production',async()=>{
 for(const failure of [new MacCommandError('aborted'),new MacCommandError('spawn'),new SyntaxError('invalid JSON')]){
  await assert.rejects(check({},{
   probe:async()=>{throw failure;},service:async()=>assert.fail('Unexpected wake'),wait:async()=>assert.fail('Unexpected retry'),
  }),error=>error===failure);
 }
 const stop=new AbortController();let reads=0;
 await assert.rejects(check({},{
  signal:stop.signal,
  probe:async signal=>{reads++;assert.equal(signal,stop.signal);throw new MacCommandError('timeout');},
  wait:async(_,signal)=>{assert.equal(signal,stop.signal);stop.abort();},
 }),{name:'AbortError'});
 assert.equal(reads,1);
});
test('a failed backup is never repeated after the connection recovers',async()=>{
 let reads=0,launches=0;
 await assert.rejects(check({},{
  probe:async()=>{if(++reads===1)throw new MacCommandError('timeout');return base;},wait:async()=>{},
  backup:async()=>{launches++;throw new MacCommandError('timeout');},
 }),{kind:'timeout'});
 assert.equal(reads,2);assert.equal(launches,1);
});
test('a fresh read after an outage always respects the current edition, pause, lease and protected job',async()=>{
 for(const [changes,state] of [
  [{date:'2026-12-14'},'out-of-scope'],[{automatic:false},'out-of-scope'],[{due:false},'not-due'],
  [{leased:true},'active-lease'],[{deferred:true},'retry-scheduled'],[{state:'blocked'},'protected'],
  [{state:'needs_review'},'protected'],[{...receipt,publicationKey:undefined},'receipt-mismatch'],
 ]){
  let reads=0;
  const {result,calls}=await check({},{
   probe:async()=>{if(++reads===1)throw new MacCommandError('timeout');return {...base,...changes};},
   wait:async()=>{},
  });
  assert.equal(result.state,state);assert.equal(reads,2);
  assert.deepEqual(calls,[['mongo',true]]);
 }
});
test('a completed or ambiguous publication is never a reason to regenerate, one verified delivery ends the daily checks',async()=>{
 const done=await check(receipt,{verify:async(d,_,options)=>{
  assert.equal(d,date);assert.deepEqual(options,{expectedKey:key,checkDelivery:true});return published;
 }});
 assert.equal(done.result.state,'delivery-ready');assert.deepEqual(done.calls,[]);
 const again=await check({},{previous:done.result,probe:async()=>assert.fail('Already confirmed')});
 assert.deepEqual(again.result,done.result);assert.deepEqual(again.calls,[]);
 assert.equal((await check({state:'missing'},{verify:async()=>published})).result.state,'receipt-mismatch');
 assert.equal((await check({...receipt,publicationKey:undefined})).result.state,'receipt-mismatch');
 assert.equal((await check(receipt)).result.state,'verification-pending');
 assert.deepEqual((await check(receipt,{verify:async()=>({...published,publicationKey:'a'.repeat(64)})})).calls,[]);
 const derivatives=await check(receipt,{verify:async()=>({...published,deliveryReady:false})});
 assert.equal(derivatives.result.state,'website-published');assert.deepEqual(derivatives.calls,[['backup',date]]);
});
test('public and derivative receipts must have matching keys, dates and release SHA',async()=>{
 const url='https://daily.conclavia.me/edizioni/it/'+date+'/',prefix=url+key+'/',sha256='b'.repeat(64);
 const latest={date,kind:'daily',edition:'it',publicationKey:key,releaseUrl:prefix+'release.json',coversUrl:prefix+'covers/covers.json'};
 const release={...latest,url,sha256,distribution:{eligible:true}};
 const delivery={state:'ready',pending:[],releaseSha256:sha256};
 const read=async(manifest,expectedKey=key,index=latest)=>verifyPublicDaily(date,async link=>{
  if(link.endsWith('/latest.json'))return Response.json(index);
  if(link===latest.releaseUrl)return Response.json(release);
  assert.equal(link,latest.coversUrl);
  return Response.json({date,edition:'it',publicationKey:key,delivery,...manifest});
 },{expectedKey,checkDelivery:true});
 assert.equal((await read({})).deliveryReady,true);
 assert.equal((await read({},'a'.repeat(64))).state,'website-verification-pending');
 for(const bad of [{date:'2026-12-12'},{publicationKey:'a'.repeat(64)},{delivery:{...delivery,pending:['serale']}},
  {delivery:{...delivery,releaseSha256:key}},{delivery:undefined}]){
  const result=await read(bad);assert.equal(result.state,'website-published');assert.equal(result.deliveryReady,false);
 }
 assert.equal((await read({},key,{...latest,coversUrl:'https://example.invalid/'})).deliveryReady,false);
});
test('a worker is interrupted only after two consecutive identical unleased DB reads, even if stuck returning ready',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const inputs=[base,{...base,leased:true},base,null,base,{...base,revision:6},{...base,state:'ready'},{...base,state:'ready'}];
 const watch=watchProduction(date,async()=>{const next=inputs.shift();if(!next)throw Error('Read failed');return next;});
 try{
  for(let i=0;i<8;i++){
   t.mock.timers.tick(180000);await Promise.resolve();
   assert.equal(watch.signal.aborted,i===7);
  }
 }finally{watch.stop();}
});
test('a managed LaunchAgent is restored after unload, without force, duplicates or override of a pause',async t=>{
 const home=await mkdtemp(join(tmpdir(),'daily-recovery-')),state=join(home,'.daily-agent'),agents=join(home,'Library/LaunchAgents');
 t.after(()=>rm(home,{recursive:true,force:true}));
 await mkdir(agents,{recursive:true});await mkdir(state);
 const label='me.conclavia.daily-production',file=join(state,label+'.plist'),target='gui/'+process.getuid()+'/'+label;
 await writeFile(file,'Managed by Conclavia Daily Mac<string>'+label+'</string><string>scripts/tg/mac-agent.mjs</string><string>tick</string>');
 await symlink(file,join(agents,label+'.plist'));
 for(const mode of ['missing','running','disabled','idle','other']){
  const changes=[];let installed=mode!=='missing';
  const execute=(cmd,...args)=>{
   if(cmd==='print-disabled')return mode==='disabled'?'"'+label+'" => disabled':'';
   if(cmd==='print'){
    if(!installed)throw Object.assign(Error('Absent'),{status:113});
    return 'path = '+(mode==='other'?'foreign':file)+(mode==='running'?'\n pid = 398\n':'');
   }
   changes.push([cmd,...args]);installed=true;
  };
  const run=()=>serviceAction('production',{wake:true},execute,{home,state});
  if(mode==='other')await assert.rejects(run(),/Unexpected/u);
  else assert.equal(await run(),{missing:'restored',running:'running',disabled:'disabled',idle:'requested'}[mode]);
  assert.deepEqual(changes,mode==='missing'?[['bootstrap','gui/'+process.getuid(),file]]:mode==='idle'?[['kickstart',target]]:[]);
 }
});
