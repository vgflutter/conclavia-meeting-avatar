import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {notifyEditorialStop,editorialAlertMessage} from '../../scripts/tg/mac-editorial-alert.mjs';
test('an open Daily notice describes no deadline instead of a zero-minute expiry',()=>{
 const message=editorialAlertMessage({date:'2026-11-15',state:'blocked',editorialNotice:{reason:'Controllo da completare',uncontestedStoryIds:[],recoverable:true,secondsRemaining:null,attemptsRemaining:2}});
 assert.match(message,/nessuna scadenza oraria/u);assert.doesNotMatch(message,/NaN|0 min/u);
});
test('local blocking alert includes cause, remaining options and deduplicates the same verdict',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cdaily-alert-'));let calls=0;
 const result={date:'2026-10-28',state:'blocked',editorialNotice:{at:'now',reason:'Una notizia fuori finestra',uncontestedStoryIds:['one','two'],recoverable:false,secondsRemaining:600,attemptsRemaining:1,repairsRemaining:0}};
 try{const message=editorialAlertMessage(result);assert.match(message,/fuori finestra/);assert.match(message,/2 notizie/);assert.match(message,/10 min, 1 tentativi tecnici/);
  assert.equal((await notifyEditorialStop(result,dir,()=>{calls++;})).sent,true);assert.equal((await notifyEditorialStop(result,dir,()=>{calls++;})).duplicate,true);assert.equal(calls,1);
  assert.equal(editorialAlertMessage({...result,state:'editorial_ready'}),undefined);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('a failed notification is retried on the next tick and deduplicated only after delivery',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cdaily-alert-failed-'));
 const result={date:'2026-10-28',state:'failed',editorialNotice:{at:'now',reason:'Errore',uncontestedStoryIds:[],recoverable:false,secondsRemaining:0,attemptsRemaining:0,repairsRemaining:0}};
 let calls=0;const notify=()=>{if(++calls===1)throw Error('Notifications unavailable');};
 try{
  assert.equal((await notifyEditorialStop(result,dir,notify)).sent,false);
  assert.equal(JSON.parse(await readFile(join(dir,'mac-last-editorial-alert.json'),'utf8')).sent,false);
  assert.equal((await notifyEditorialStop(result,dir,notify)).sent,true);
  assert.equal((await notifyEditorialStop(result,dir,notify)).duplicate,true);
  assert.equal(calls,2);
 }finally{await rm(dir,{recursive:true,force:true});}
});
