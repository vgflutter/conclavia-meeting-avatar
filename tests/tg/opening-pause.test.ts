import assert from 'node:assert/strict';
import {test} from 'node:test';
import {insertDailyOpeningPause} from '../../src/lib/tg/opening-pause';

test('the opening edit creates a measured two-second word gap without changing speech or earlier anchors',()=>{
 const rate=24000,pcm=Buffer.alloc(rate*3*2);
 for(let i=0;i<rate;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.08)*4000),i*2);
 for(let i=Math.round(rate*1.2);i<rate*3;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.07)*3500),i*2);
 const words=[{text:'Introduzione.',start:0,end:1},{text:'Prima',start:1.2,end:1.7},{text:'notizia.',start:1.8,end:2.7}];
 const original=Buffer.from(pcm),result=insertDailyOpeningPause(pcm,words,rate,1,1.2,2),cut=Math.round(result.edit.atSeconds*rate),added=Math.round(result.edit.addedSeconds*rate),fade=Math.round(result.edit.fadeSeconds*rate);
 assert.equal(result.edit.wordGapSeconds,2);
 assert.deepEqual(pcm,original,'source recording is preserved');
 assert.deepEqual(result.words[0],words[0]);assert.equal(result.words[1].start-result.words[0].end,2);
 assert.deepEqual(result.pcm.subarray(0,(cut-fade)*2),pcm.subarray(0,(cut-fade)*2));
 assert.deepEqual(result.pcm.subarray((cut+added+fade)*2),pcm.subarray((cut+fade)*2));
 assert.ok(result.pcm.subarray(cut*2,(cut+added)*2).every(x=>x===0));
 assert.equal(result.pcm.readInt16LE((cut-1)*2),0);assert.equal(result.pcm.readInt16LE((cut+added)*2),0);
 assert.equal(result.pcm.length-pcm.length,added*2);
});

test('an unsafe or unmeasured opening cut fails instead of cutting a word or assuming silence',()=>{
 const rate=24000,pcm=Buffer.alloc(rate*2*2);for(let i=0;i<pcm.length;i+=2)pcm.writeInt16LE(5000,i);
 assert.throws(()=>insertDailyOpeningPause(pcm,[],rate,.8,1,2),/not safely quiet/);
 assert.throws(()=>insertDailyOpeningPause(Buffer.alloc(rate*2*2),[{text:'Parola',start:.7,end:1.2}],rate,.8,1,2),/not safely quiet/);
 assert.throws(()=>insertDailyOpeningPause(pcm,[],rate,1,1.005,2),/No measured word-free/);
});

test('the shorter opening edits only a measured quiet corridor, preserving spoken samples and shifting later word anchors together',()=>{
 const rate=24000,pcm=Buffer.alloc(rate*4*2);
 for(const [start,end] of [[0,1],[3,4]])for(let i=start*rate;i<end*rate;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.08)*4000),i*2);
 const words=[{text:'Introduzione.',start:0,end:1},{text:'Notizia.',start:3,end:4}],original=Buffer.from(pcm);
 const result=insertDailyOpeningPause(pcm,words,rate,1,3);
 assert.equal(result.edit.wordGapSeconds,.5);assert.equal(result.edit.addedSeconds,-1.5);
 assert.deepEqual(result.words,[words[0],{text:'Notizia.',start:1.5,end:2.5}]);
 assert.deepEqual(result.pcm.subarray(0,rate*2),pcm.subarray(0,rate*2));
 assert.deepEqual(result.pcm.subarray(rate*1.5*2),pcm.subarray(rate*3*2));assert.deepEqual(pcm,original);
});

test('news separation inserts two seconds on the measured clock while preserving every original PCM sample',async()=>{
 const {insertDailyNewsPause}=await import('../../src/lib/tg/opening-pause');
 const rate=24000,pcm=Buffer.alloc(rate*3*2);
 for(let i=0;i<pcm.length/2;i++)pcm.writeInt16LE(Math.round(Math.sin(i*.09)*8000),i*2);
 const words=[{text:'Prima.',start:.1,end:1},{text:'Seconda.',start:1.08,end:2.7}],copy=Buffer.from(pcm);
 const result=insertDailyNewsPause(pcm,words,rate,1,1.08),added=result.pcm.length-pcm.length;
 assert.ok(Math.abs(result.words[1].start-result.words[0].end-2)<1/rate);
 assert.deepEqual(result.words[0],words[0]);assert.equal(result.words[1].end-words[1].end,added/(rate*2));
 // The first inserted zero can coincide with an original zero. Search the
 // valid corridor for the exact preserved prefix/suffix, without altering it.
 const exact=Array.from({length:Math.floor(.08*rate)},(_,i)=>Math.ceil(rate)+i).some(at=>result.pcm.subarray(0,at*2).equals(copy.subarray(0,at*2))&&result.pcm.subarray((at*2)+added).equals(copy.subarray(at*2))&&result.pcm.subarray(at*2,at*2+added).every(x=>x===0));
 assert.ok(exact);assert.deepEqual(pcm,copy);
 assert.throws(()=>insertDailyNewsPause(pcm,[...words,{text:'Overlap',start:.99,end:1.1}],rate,1,1.08),/split a measured word/);
 assert.deepEqual(insertDailyNewsPause(pcm,[{text:'A',start:0,end:.2},{text:'B',start:2.3,end:2.8}],rate,.2,2.3).pcm,pcm,'already long pauses are not shortened');
});
