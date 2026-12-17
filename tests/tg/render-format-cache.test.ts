import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,readdir,rm,symlink,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {completeDailyVideos,readVideo,recordVideo,renderInputBinding,type DailyVideoFormat} from '../../src/lib/tg/render-format-cache';
import {inspectArtifact,jobDirectory} from '../../src/lib/tg/artifacts';
import type {TgAsset,TgManifest} from '../../src/lib/tg/types';

const formats=['landscape','portrait'] as const;
const id='b'.repeat(24),renderer='c'.repeat(64);
const signal=()=>new AbortController().signal;
const asset=(f:DailyVideoFormat):TgAsset=>({name:f==='landscape'?'landscape.mp4':'portrait.mp4',sha256:'a'.repeat(64),bytes:120,duration:4});
const miss=async()=>undefined;
const delay=(n:number)=>new Promise(resolve=>setTimeout(resolve,n));

test('both browsers run concurrently, close before fallback and only retry the failed orientation',async()=>{
 const started:DailyVideoFormat[]=[],concurrent:number[]=[];let active=0;
 const result=await completeDailyVideos(formats,true,signal(),miss,async f=>{
  started.push(f);concurrent.push(++active);
  try{
   if(started.length===2)throw Error('short lived encoder error');
   if(started.length===1)await delay(10);
   else assert.equal(active,1);
   return asset(f);
  }finally{active--;}
 });
 assert.deepEqual(started,['landscape','portrait','portrait']);
 assert.deepEqual(concurrent,[1,2,1]);
 assert.deepEqual(result,formats.map(asset));assert.equal(active,0);
});

test('a whole-worker abort waits for cleanup and never starts a second attempt',async()=>{
 const controller=new AbortController(),reason=Error('lost lease');
 let started=0,closed=0;
 await assert.rejects(completeDailyVideos(formats,true,controller.signal,miss,async f=>{
  started++;
  try{
   if(f==='portrait'){controller.abort(reason);throw reason;}
   await delay(10);return asset(f);
  }finally{closed++;}
 }),e=>e===reason);
 assert.equal(started,2);assert.equal(closed,2);
});

test('a browser close error reuses the committed result, and a persistent failure cannot finalize',async()=>{
 let first=false,calls=0;
 assert.deepEqual(await completeDailyVideos(formats,true,signal(),async f=>first&&f==='portrait'?asset(f):undefined,async f=>{
  calls++;if(f==='portrait'){first=true;throw Error('late close');}return asset(f);
 }),formats.map(asset));assert.equal(calls,2);
 calls=0;
 await assert.rejects(completeDailyVideos(formats,true,signal(),miss,async f=>{
  calls++;if(f==='portrait')throw Error('persistent');return asset(f);
 }),/persistent/u);
 assert.equal(calls,3);
});

test('sequential fallback stays single, skips completed work and returns caller order',async()=>{
 let active=0;const calls:DailyVideoFormat[]=[];
 const render=async(f:DailyVideoFormat)=>{
  assert.equal(active++,0);calls.push(f);await delay(1);active--;return asset(f);
 };
 assert.deepEqual(await completeDailyVideos(formats,false,signal(),miss,render),formats.map(asset));
 assert.deepEqual([...calls],formats);
 calls.length=0;
 const reversed=[...formats].reverse();
 assert.deepEqual(await completeDailyVideos(reversed,true,signal(),async f=>f==='landscape'?asset(f):undefined,render),reversed.map(asset));
 assert.deepEqual(calls,['portrait']);
});

test('resume binds the actual track, words, profile, bookends, renderer, job and manifest and decodes only exact files',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'daily-video-cache-')),original=process.env.TG_ARTIFACT_DIR;
 t.after(async()=>{if(original===undefined)delete process.env.TG_ARTIFACT_DIR;else process.env.TG_ARTIFACT_DIR=original;await rm(root,{recursive:true,force:true});});
 process.env.TG_ARTIFACT_DIR=root;
 const dir=jobDirectory(id),target=path.join(dir,'landscape.mp4'),track=path.join(dir,'track.wav');
 await mkdir(dir);await writeFile(track,'pcm');await writeFile(target,'synthetic');
 const m={seconds:4,date:'2026-12-13'} as TgManifest;
 const bind=(data=m,app=renderer,words='words',fixed='opening')=>renderInputBinding(id,data,app,words,fixed,signal());
 const key=await bind();
 const file=await inspectArtifact(id,'landscape.mp4',4);
 await recordVideo(id,key,'landscape',4,file,signal());
 let decodes=0;
 const decode=async(p:string)=>{assert.equal(p,target);decodes++;};
 const read=(k=key)=>readVideo(id,k,'landscape',4,signal(),decode);
 assert.deepEqual(await read(),file);
 assert.equal(await readVideo(id,key,'portrait',4,signal(),decode),undefined);
 assert.equal(await readVideo(id,key,'landscape',5,signal(),decode),undefined);
 assert.equal(await readVideo(id,key,'landscape',4,signal(),async()=>{throw Error('broken video');}),undefined);
 for(const fresh of [await bind({...m,seconds:3}),await bind(m,'d'.repeat(64)),await bind(m,renderer,'revised'),await bind(m,renderer,'words','outro')]){
  assert.notEqual(key,fresh);assert.equal(await read(fresh),undefined);
 }
 await writeFile(track,'other pcm');assert.notEqual(key,await bind());
 await writeFile(target,'different');assert.equal(await read(),undefined);
 await unlink(target);await writeFile(track,'synthetic');await symlink(track,target);
 assert.equal(await read(),undefined);
 await unlink(target);await writeFile(target,'synthetic');
 const receipts=path.join(dir,'render-formats'),files=await readdir(receipts);
 assert.equal(files.length,1);
 const receipt=path.join(receipts,files[0]),json=JSON.parse(await readFile(receipt,'utf8'));
 for(const invalid of ['{',JSON.stringify({...json,approved:true}),JSON.stringify({...json,id:'a'.repeat(24)}),JSON.stringify({...json,sha256:'f'.repeat(64)})]){
  await writeFile(receipt,invalid);assert.equal(await read(),undefined);
 }
 await assert.rejects(recordVideo(id,key,'portrait',4,file,signal()));
 await assert.rejects(recordVideo(id,key,'landscape',4,file,AbortSignal.abort()));
 await assert.rejects(readVideo(id,key,'landscape',4,AbortSignal.abort(),decode));
 assert.equal(decodes,1);
});
