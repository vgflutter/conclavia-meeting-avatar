import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MacCommandError} from '../../scripts/tg/mac-process.mjs';
import {primaryLaunchSchedule,publishMorningEdition,readMorningPlan} from '../../scripts/tg/mac-publication.mjs';

test('one primary LaunchAgent polls every minute and also wakes at the selected wall time',()=>{
 assert.equal(primaryLaunchSchedule('06:00'),'<key>StartInterval</key><integer>60</integer><key>StartCalendarInterval</key><dict><key>Hour</key><integer>6</integer><key>Minute</key><integer>0</integer></dict>');
 assert.match(primaryLaunchSchedule('14:15'),/Hour<\/key><integer>14<\/integer><key>Minute<\/key><integer>15/u);
 for(const invalid of ['06:60','24:00','',undefined,'<key>Label</key>'])assert.throws(()=>primaryLaunchSchedule(invalid));
});

const date='2026-12-13',six=Date.parse(date+'T05:00:00Z'),id='a'.repeat(24),key='b'.repeat(64);
const url='https://daily.conclavia.me/edizioni/it/'+date+'/';
const base={decision:{date,due:true},sourceBased:true,automaticSite:true,stage:'media'};
const plan=(stage,state,fields={})=>({...base,stage,currentEdition:{date,id,state,leased:false,receipt:false,...fields}});
const ready=plan('upload','ready',{approvalKey:key});
const live=plan('published','ready',{approvalKey:key,websiteKey:key,receipt:true});
const technical=(ms=120000)=>plan('media','queued',{retryable:true,nextProductionAttemptAt:new Date(six+ms).toISOString()});
const accepted={published:true,jobId:id,url};
const unavailable={state:'website-verification-pending',date};
const confirmed={state:'website-published',date,publicationKey:key,url,distributionEligible:true};
const temporary=()=>new MacCommandError('exit',{exitCode:75});
function scenario(first,plans=[],transfers=[accepted],checks=[confirmed]){
 let clock=six;
 const events=[];
 const next=items=>{assert.ok(items.length,'unexpected extra operation: '+events.join(','));const item=items.shift();if(item instanceof Error)throw item;return item;};
 const options={first,now:()=>clock,wait:async ms=>{events.push(ms);clock+=ms;},
  read:async()=>{events.push('read');return next(plans);},
  produce:async p=>{assert.equal(p.stage,'media');events.push('produce');},
  upload:async job=>{assert.equal(job,id);events.push('upload');return next(transfers);},
  verify:async(day,_,opts)=>{assert.equal(day,date);assert.equal(opts.expectedKey,key);events.push('verify');return next(checks);}};
 return {events,options,run:()=>publishMorningEdition(options)};
}

test('06:00 completes production, transfer and public verification without a second scheduler',async()=>{
 const s=scenario(base,[ready]);
 assert.equal((await s.run()).state,'website-published');
 assert.deepEqual(s.events,['produce','read','upload','verify']);
});
test('a queued technical failure resumes from Mongo after the prescribed backoff within the same invocation',async()=>{
 const s=scenario(base,[technical(),technical(),ready,ready],[temporary(),accepted],[unavailable,confirmed]);
 assert.equal((await s.run()).state,'website-published');
 assert.deepEqual(s.events,['produce','read',120000,'read','produce','read','upload',5000,'read','upload','verify',2000,'verify']);
});
test('timeout after commit verifies the exact receipt, with no second upload or generation',async()=>{
 const s=scenario(ready,[live],[new MacCommandError('timeout')],[unavailable,unavailable,confirmed]);
 const result=await s.run();
 assert.equal(result.alreadyPublished,true);assert.equal(result.publicationKey,key);
 assert.deepEqual(s.events,['upload',5000,'read','verify',2000,'verify',6000,'verify']);
});
test('the public index cannot be presumed live and there is no new upload for a saved receipt',async()=>{
 const s=scenario(live,[],[],[unavailable,unavailable,unavailable]);
 assert.equal((await s.run()).state,unavailable.state);
 assert.deepEqual(s.events,['verify',2000,'verify',6000,'verify']);
});
test('permanent transfer errors, changed approval, receipt, edition or paused automation cannot retry',async()=>{
 const denied=scenario(ready,[],[new MacCommandError('exit',{exitCode:1})]);
 await assert.rejects(denied.run(),MacCommandError);assert.deepEqual(denied.events,['upload']);
 for(const changed of [
  plan('upload','ready',{approvalKey:'d'.repeat(64)}),plan('upload','ready',{approvalKey:key,receipt:true,websiteKey:'d'.repeat(64)}),
  plan('upload','ready',{approvalKey:key,id:'c'.repeat(24)}),{...ready,automaticSite:false},
  {...ready,decision:{date,due:false}},{...ready,decision:{date:'2026-12-14',due:true}},
 ]){
  const s=scenario(ready,[changed],[temporary()]);
  await assert.rejects(s.run(),/cambiata|cambiato|non coerente/u);
  assert.deepEqual(s.events,['upload',5000,'read']);
 }
 for(const change of [plan('stopped','needs_review'),plan('upload','publishing',{approvalKey:key,leased:true}),technical()]){
  const s=scenario(ready,[change],[temporary()]);
  assert.equal((await s.run()).state,change.currentEdition.state);
  assert.deepEqual(s.events,['upload',5000,'read']);
 }
});
test('bounded attempts leave the original temporary error available for the normal minute timer',async()=>{
 const s=scenario(ready,[ready,ready],[temporary(),temporary(),temporary()]);
 await assert.rejects(s.run(),{exitCode:75});
 assert.deepEqual(s.events,['upload',5000,'read','upload',15000,'read','upload']);
 const q=scenario(base,[technical(0),technical(0),technical(0)]);
 assert.equal((await q.run()).state,'queued');
 assert.deepEqual(q.events,['produce','read','produce','read','produce','read']);
});
test('a live lease, a deferred retry or a nontechnical decision prevents reentry',async()=>{
 for(const changed of [plan('media','queued',{leased:true}),plan('media','queued'),technical(301000),plan('stopped','failed'),plan('stopped','blocked')]){
  const s=scenario(base,[changed]);
  assert.equal((await s.run()).state,changed.currentEdition.state);
  assert.deepEqual(s.events,['produce','read']);
 }
 for(const changed of [plan('media','queued',{leased:true}),technical(240000),plan('stopped','cancelled')]){
  const s=scenario(base,[technical(),changed]);
  await s.run();assert.deepEqual(s.events,['produce','read',120000,'read']);
 }
});
test('a lost worker reply after a durable ready checkpoint permits transfer but never another production attempt',async()=>{
 const s=scenario(base,[ready]);
 s.options.produce=async()=>{s.events.push('interrupted');throw new MacCommandError('exit',{exitCode:1});};
 assert.equal((await s.run()).state,'website-published');
 assert.deepEqual(s.events,['interrupted','read','upload','verify']);
});
test('only read-only failures retry without a durable production decision, and shutdown interrupts the wait',async()=>{
 const delays=[];let count=0;
 assert.equal(await readMorningPlan(async()=>{if(++count<3)throw new MacCommandError('timeout');return ready;},undefined,async ms=>delays.push(ms)),ready);
 assert.deepEqual(delays,[2000,5000]);
 const s=scenario(base,[plan('media','rendering')]);s.options.produce=async()=>{throw temporary();};
 await assert.rejects(s.run(),{exitCode:75});assert.deepEqual(s.events,['read']);
 const stop=new AbortController();stop.abort();
 await assert.rejects(publishMorningEdition({...s.options,signal:stop.signal}),{name:'AbortError'});
});
