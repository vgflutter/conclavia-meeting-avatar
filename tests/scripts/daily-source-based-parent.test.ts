import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';

const date='2026-12-12',key='a'.repeat(64),url=`https://daily.conclavia.me/edizioni/it/${date}/${key}/release.json`;
const review=()=>({mode:'source-based',scope:'website',facts:false,editorial:false,video:false,technicalMedia:true,sourcesCollectedAt:'2026-12-11T23:00:00Z'});
async function archives(change:(release:Record<string,unknown>)=>void=()=>{}){
 const release:Record<string,unknown>={kind:'daily',edition:'it',date,publicationKey:key,releaseUrl:url,publishedAt:date+'T06:00:00Z',
  transcript:'Synthetic parent narration.',review:review(),distribution:{eligible:true,notBefore:date+'T06:00:00Z'}};
 change(release);
 const file=new URL('../../scripts/tg/ma-quindi.ts',import.meta.url),require=createRequire(file),output={exports:{}};
 const source=readFileSync(file,'utf8').split('void main().catch')[0]+'\nmodule.exports={inputFor};';
 const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const calls:string[]=[],job={research:{stories:[]},script:{sentences:[{text:'Synthetic parent narration.'}]},manifest:{cues:[]}};
 const mocks:Record<string,unknown>={
  'node:fs/promises':{async readdir(){return[];}},'node:path':require('node:path'),
  '../../src/lib/mongodb':{async connectToDatabase(){}},'../../src/models/tg/TgRun':{TgRunModel:{findOne(){return{async lean(){return job;}};}}},
  '../../src/lib/tg/store':{serializeJob:(value:unknown)=>value},'../../src/lib/tg/site-contract':require('../../src/lib/tg/site-contract'),
  '../../src/lib/tg/schedule':require('../../src/lib/tg/schedule'),
 };
 runInNewContext(code,{module:output,exports:output.exports,require:(name:string)=>mocks[name]??{},Date,AbortSignal,AbortController,process:{env:{}},
  fetch:async(input:string)=>{calls.push(input);if(input.endsWith('/index.json'))return Response.json({editions:[{kind:'daily',edition:'it',date,publicationKey:key,releaseUrl:url}]});assert.equal(input,url);return Response.json(release);}});
 const result=await (output.exports as {inputFor:(date:string,key:string,signal:AbortSignal)=>Promise<{archives:unknown[]}>}).inputFor(date,key,new AbortController().signal);
 assert.deepEqual(calls,['https://daily.conclavia.me/edizioni/index.json',url]);
 return result.archives;
}
test('Ma quindi input accepts the committed source-based parent without inventing editorial positives; legacy AI remains valid',async()=>{
 assert.equal((await archives()).length,1);
 assert.equal((await archives(release=>{release.review={mode:'ai',scope:'website',facts:true,editorial:true,video:true};})).length,1);
});
test('source-based parent needs technical integrity and an actual source acquisition no later than publication',async()=>{
 for(const change of [
  {technicalMedia:false},{technicalMedia:undefined},{sourcesCollectedAt:undefined},{sourcesCollectedAt:'not-a-date'},
  {sourcesCollectedAt:'2026-12-12'},{sourcesCollectedAt:'2026-12-12T06:00:00.001Z'},{facts:true},{scope:'social'},
 ])assert.equal((await archives(release=>{release.review={...review(),...change};})).length,0);
 assert.equal((await archives(release=>{release.publishedAt='invalid';})).length,0);
});
test('new parent provenance keeps existing public identity, distribution and legacy-review restrictions',async()=>{
 for(const change of [
  (release:Record<string,unknown>)=>{release.publicationKey='b'.repeat(64);},
  (release:Record<string,unknown>)=>{release.distribution={eligible:false,notBefore:date+'T06:00:00Z'};},
  (release:Record<string,unknown>)=>{release.review={mode:'human',scope:'website',facts:true,editorial:true,video:true};},
 ])assert.equal((await archives(change)).length,0);
});
