import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {alignAlex2Pcm} from '../../src/lib/tg/alex2-alignment';
import {verifyLocalTerminal} from '../../src/lib/tg/alex2-local-terminal';

function fixture(){
 const pcm=Buffer.alloc(5*48000);
 for (let i=4*24000;i<4.4*24000;i++) pcm.writeInt16LE(3000,2*i);
 const prefix=['coinvolto','dieci','milioni','di'].map((text,i)=>({text,start:i,end:i+.9}));
 const words=['coinvolto','10','milioni','di','europei.'].map((text,i)=>({
   text,probability:.92,start:i,end:i===4?4.4:i+.9,
 }));
 const models=['base','tiny'].map((name,i)=>({name,sha256:String(i).repeat(64),text:'coinvolto 10 milioni di europei.',words:structuredClone(words)}));
 return {pcm,prefix,models};
}

test('two literal clocks must enclose the native onset and agree with the measured PCM end',()=>{
 const {pcm,prefix,models}=fixture();
 models[0].words[4].end=4.39;models[1].words[4].end=4.41;
 const check=()=>verifyLocalTerminal(pcm,prefix,'europei.',4.1,4.4,models);
 assert.deepEqual(check(),{text:'europei.',start:4.1,end:4.4});
 models[1].words[4].start=4.11;assert.equal(check(),undefined);
 models[1].words[4].start=4;models[1].words[4].end=4.45;assert.equal(check(),undefined);
 models[1].words[4].end=4.41;pcm.fill(0);assert.equal(check(),undefined);
});

test('missing, low confidence, altered or ambiguous local recognition cannot unlock a take',()=>{
 const {pcm,prefix,models}=fixture();
 const check=()=>verifyLocalTerminal(pcm,prefix,'europei.',4.1,4.4,models);
 const original=structuredClone(models[0]);
 for (const [at,text] of [[1,'11'],[1,'1.0'],[2,'miliardi'],[4,'europee.']] as const){
  models[0].words[at].text=text;
  models[0].text=models[0].words.map(w=>w.text).join(' ');
  assert.equal(check(),undefined);
  models[0]=structuredClone(original);
 }
 models[0].words[4].probability=.2;assert.equal(check(),undefined);
 models[0]=structuredClone(original);models[0].text+=' altro';assert.equal(check(),undefined);
 models.pop();assert.equal(check(),undefined);
});

test('an uncertain narrow attempt belonging to another PCM stays protected and never causes an API retry',async t=>{
 const {pcm,prefix}=fixture();
 const dir=await mkdtemp(path.join(tmpdir(),'daily-local-terminal-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'take'),marker=file+'.asr-targeted-v3-attempt.json';
 const payload=JSON.stringify({binding:'0'.repeat(64),startedAt:new Date().toISOString()});
 await writeFile(marker,payload);
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Network disabled');});
 await assert.rejects(alignAlex2Pcm(file,['coinvolto dieci milioni di europei.'],pcm,new AbortController().signal,
  prefix,{text:'europei.',start:4.1},true,true,true),/esito incerto/u);
 assert.equal(calls,0);
 assert.equal(await readFile(marker,'utf8'),payload);
 assert.deepEqual(await readdir(dir),[path.basename(marker)]);
});
