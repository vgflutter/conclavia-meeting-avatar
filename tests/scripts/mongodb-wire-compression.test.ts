import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import path from 'node:path';
import test from 'node:test';
import {MongoClient} from 'mongodb';
import mongoose from 'mongoose';
import ts from 'typescript';
import {getMongoConnectionOptions} from '../../src/lib/mongodb-options';

// Inspect the installed driver's encoder and handshake state entirely in
// memory. No client is connected and no configured database URI is read.
const require=createRequire(import.meta.url),driverRoot=path.dirname(require.resolve('mongodb/package.json'));
const {StreamDescription}=require(path.join(driverRoot,'lib/cmap/stream_description.js'));
const {OpMsgRequest}=require(path.join(driverRoot,'lib/cmap/commands.js'));
const {compressCommand,decompress}=require(path.join(driverRoot,'lib/cmap/wire_protocol/compression.js'));

test('apps with no compression environment retain their exact old options',()=>{
 const expected={bufferCommands:false,serverSelectionTimeoutMS:10000};
 for(const value of [undefined,'',' ','\t\n']){
  assert.deepEqual(getMongoConnectionOptions({CONCLAVIA_MONGO_COMPRESSORS:value}),expected);
  assert.deepEqual(getMongoConnectionOptions({CONCLAVIA_MONGO_COMPRESSORS:value,MONGODB_DB_NAME:'offline-only',CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS:'60000'}),
   {...expected,dbName:'offline-only',socketTimeoutMS:60000});
 }
});
test('only explicit zlib is enabled and other connection limits remain unchanged',()=>{
 for(const value of ['zlib',' zlib ']){
  assert.deepEqual(getMongoConnectionOptions({CONCLAVIA_MONGO_COMPRESSORS:value,MONGODB_DB_NAME:'offline-only',CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS:'60000'}),
   {dbName:'offline-only',bufferCommands:false,serverSelectionTimeoutMS:10000,socketTimeoutMS:60000,compressors:['zlib']});
 }
});
test('unsupported compressors fail with a fixed message without exposing the input',()=>{
 for(const value of ['none','snappy','zstd','zlib,snappy','ZLIB','zlib,zlib','private-invalid-value']){
  assert.throws(()=>getMongoConnectionOptions({CONCLAVIA_MONGO_COMPRESSORS:value}),{
   message:'CONCLAVIA_MONGO_COMPRESSORS must be zlib when configured',
  });
 }
});
test('the actual native driver used by Mongoose accepts opt-in zlib without connecting',async()=>{
 const options=getMongoConnectionOptions({CONCLAVIA_MONGO_COMPRESSORS:'zlib',CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS:'60000',MONGODB_DB_NAME:'offline-only'});
 // Mongoose consumes bufferCommands before constructing this same client.
 const {bufferCommands,...driverOptions}=options;assert.equal(bufferCommands,false);
 assert.equal(mongoose.mongo.MongoClient,MongoClient);
 const client=new MongoClient('mongodb://127.0.0.1:1/offline-only',driverOptions);
 assert.deepEqual(client.options.compressors,['zlib']);assert.equal(client.options.socketTimeoutMS,60000);assert.equal(client.options.dbName,'offline-only');
 await client.close();
});
test('hello negotiates zlib only when both peers offer it',()=>{
 const matching=new StreamDescription('offline',{compressors:['zlib']});
 matching.receiveResponse({ismaster:true,ok:1,compression:['zlib']});assert.equal(matching.compressor,'zlib');
 for(const offer of [undefined,[],['snappy']]){
  const peer=new StreamDescription('offline',{compressors:['zlib']});
  peer.receiveResponse({ismaster:true,ok:1,...(offer?{compression:offer}:{})});assert.equal(peer.compressor,undefined);
 }
});
test('the installed driver compresses a large command with zlib and preserves its exact BSON bytes',async()=>{
 const synthetic='offline-compression-no-provider-no-database-'.repeat(75000);
 const raw=await compressCommand(new OpMsgRequest('admin',{ping:1,synthetic},{requestId:1}),{agreedCompressor:'none'});
 const wire=await compressCommand(new OpMsgRequest('admin',{ping:1,synthetic},{requestId:1}),{agreedCompressor:'zlib'});
 assert.equal(raw.readInt32LE(12),2013);assert.equal(wire.readInt32LE(12),2012);assert.equal(wire[24],2);
 assert.deepEqual(await decompress(wire[24],wire.subarray(25)),raw.subarray(16));
 assert.ok(wire.length<raw.length,'the synthetic repeated payload should actually be compressed');
});
test('the actual Mac wrapper opts only its cloned child environment into zlib',async()=>{
 const file=new URL('../../scripts/tg/mac-agent.mjs',import.meta.url),localRequire=createRequire(file);
 const environment={PATH:'/offline-path',UNRELATED_APP_SETTING:'retained'},before=structuredClone(environment);
 const children:{env:Record<string,string|undefined>;args:string[]}[]=[];const logs:string[]=[];
 const forbidden=()=>assert.fail('No process, provider, renderer, disk write or notification is permitted');
 const mocks:Record<string,unknown>={
  'node:fs/promises':{access:async()=>{},readFile:async()=>{throw Object.assign(Error('No saved fixture receipt'),{code:'ENOENT'});},writeFile:forbidden,mkdir:forbidden,rename:forbidden,readlink:forbidden,symlink:forbidden,unlink:forbidden,link:forbidden},
  'node:child_process':{execFileSync:()=>'',spawn:forbidden},
  '@playwright/test':{chromium:{executablePath:()=>'/offline-browser'}},
  './mac-render-server.mjs':{macRenderServer:forbidden},
  './mac-editorial-alert.mjs':{notifyEditorialStop:forbidden},
  './mac-site-handoff.mjs':{handoffReviewedEdition:forbidden,verifyPublicDaily:forbidden},
  './mac-after-daily.mjs':{afterDaily:forbidden,queueDailyShorts:forbidden,queueDailyCovers:forbidden,queueMaQuindi:forbidden},
  './mac-process.mjs':{macCommandFailure:()=>undefined,runMacCommand:async(_file:string,args:string[],options:{env:Record<string,string|undefined>})=>{
   children.push({args,env:structuredClone(options.env)});return JSON.stringify({database:'offline-only',runtime:{},plan:{product:{edition:'it'}},calendar:[]});
  }},
 };
 const source=readFileSync(file,'utf8').replaceAll('import.meta.url',JSON.stringify(file.href));
 const code=ts.transpileModule(source,{compilerOptions:{allowJs:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const mod={exports:{}};
 await runInNewContext('(async()=>{'+code+'})()',{module:mod,exports:mod.exports,require:(name:string)=>mocks[name]??localRequire(name),
  process:{argv:['node',file.pathname,'status'],env:environment,platform:'darwin',versions:{node:'22.0.0'},pid:12345,execPath:'/offline-node',getuid:()=>1000,once(){}},
  Date,URL,AbortController,console:{log:(value:unknown)=>logs.push(String(value)),error:forbidden}});
 assert.equal(children.length,1);assert.ok(children[0].args.includes('status'));
 assert.equal(children[0].env.CONCLAVIA_MONGO_COMPRESSORS,'zlib');assert.equal(children[0].env.CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS,'60000');
 assert.equal(children[0].env.UNRELATED_APP_SETTING,'retained');assert.deepEqual(environment,before);
 assert.equal(Object.hasOwn(getMongoConnectionOptions(environment),'compressors'),false,'other app processes remain at the unset default');
 assert.deepEqual(getMongoConnectionOptions(children[0].env).compressors,['zlib']);assert.equal(JSON.parse(logs[0]).database,'offline-only');
});
