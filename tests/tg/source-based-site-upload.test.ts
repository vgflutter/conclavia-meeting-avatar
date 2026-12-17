import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {test,type TestContext} from 'node:test';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {createSourceBasedApproval} from '../../src/lib/tg/review';
import * as schedule from '../../src/lib/tg/schedule';
import {assertSiteReady} from '../../src/lib/tg/site-publication';
import {loadSiteHistory} from '../../src/lib/tg/history';
import {TgRunModel} from '../../src/models/tg/TgRun';
import type {TgJob} from '../../src/lib/tg/types';
import {checkedDailyFixture} from './editorial-fixture';

const at=new Date('2026-12-13T06:05:00Z');
const {product}=parseAgentSchedule(JSON.parse(readFileSync(new URL('../../config/tg/daily-agent.json',import.meta.url),'utf8')));
const source=readFileSync(new URL('../../scripts/tg/prepare-site-upload.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;

function approved():TgJob{
 const job=checkedDailyFixture(at,product);job.state='reviewing';
 delete job.audit;delete job.scriptReview;delete job.finalReview;
 const json=JSON.stringify(job.manifest),asset=job.assets.find(a=>a.name==='manifest.json')!;
 asset.bytes=Buffer.byteLength(json);asset.sha256=createHash('sha256').update(json).digest('hex');
 return {...job,...createSourceBasedApproval(job,at),state:'ready'};
}

// Exercise the CLI and the real package gate in memory. No storage, network or media.
async function prepare(job:TgJob,t:TestContext){
 const staged:string[]=[],process={argv:['node','prepare-site-upload.ts','--stage'],env:{},exitCode:0};
 let transfers=0;
 const history=t.mock.method(TgRunModel,'find',()=>{throw Error('History unavailable');});
 const mocks:Record<string,unknown>={
  'node:fs/promises':{async mkdir(){},async writeFile(){transfers++;}},'node:path':path,
  mongoose:{async disconnect(){}},'../../src/lib/mongodb':{async connectToDatabase(){}},
  '../../src/models/tg/TgRun':{TgRunModel:{findOne:()=>({lean:async()=>job})}},
  '../../src/lib/tg/store':{serializeJob:()=>job},'../../src/lib/tg/schedule':schedule,
  '../../src/lib/tg/history':{loadSiteHistory},
  '../../src/lib/tg/site-publication':{assertSiteReady},'../../src/lib/tg/artifacts':{jobDirectory:()=>'/fixture'},
  '../../src/lib/tg/site-upload-staging':{async stageSiteAsset(file:string,_destination:string,asset:unknown){staged.push(path.basename(file));return asset;}},
 };
 class Clock extends Date{constructor(value:string|number=at.getTime()){super(value);}}
 await runInNewContext(code,{process,exports:{},Date:Clock,require:(name:string)=>mocks[name],console:{log(){},error(){}}});
 history.mock.restore();
 return {historyReads:history.mock.callCount(),staged,transfers,exitCode:process.exitCode};
}

test('approved source-based upload stages all four assets without a weekly history dependency',async t=>{
 for(const state of ['ready','publishing'] as const){
  const job=approved();job.state=state;
  assert.deepEqual(await prepare(job,t),{historyReads:0,staged:['portrait.mp4','landscape.mp4','audio.mp3','captions.vtt'],transfers:1,exitCode:0});
 }
});

test('the website checks the approved package before and after transfer without reading last week',async t=>{
 const entry=readFileSync(new URL('../../scripts/tg/site-publisher.ts',import.meta.url),'utf8');
 const publisher=ts.transpileModule(entry,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
 const job=approved(),checked:string[]=[];
 const history=t.mock.method(TgRunModel,'find',()=>{throw Error('History unavailable');});
 const query={lean(){return this;},sort(){return this;},limit(){return this;},async orFail(){return job;}};
 const mocks:Record<string,unknown>={
  mongoose:{async disconnect(){}},'../../src/lib/mongodb':{async connectToDatabase(){}},
  '../../src/models/tg/TgRun':{TgRunModel:{findById:()=>query,find:()=>({...query,lean:async()=>[job]}),
   async updateOne(){checked.push('receipt');return {matchedCount:1};}}},
  '../../src/lib/tg/store':{serializeJob:()=>job},'../../src/lib/tg/history':{loadSiteHistory},
  '../../src/lib/tg/site-publication':{
   assertSiteReady(...args:Parameters<typeof assertSiteReady>){assertSiteReady(...args);checked.push('approved');},
   async reconcileSitePublication(){return undefined;},
   async publishEditionToSite(current:TgJob,_dir:string,week:[],now:Date,recheck:()=>Promise<void>){
    assertSiteReady(current,week,now);checked.push('transfer');await recheck();return {bundleSha256:current.review!.bundleSha256};
   },
  },
 };
 class Clock extends Date{constructor(value:string|number=at.getTime()){super(value);}}
 for(const action of ['validate-upload','tick']){
  const process={argv:['node','site-publisher.ts',action,'--job='+'a'.repeat(24)],env:{TG_SITE_PUBLISH_ENABLED:'true',TG_SITE_PUBLIC_DIR:'/fixture'},exitCode:0};
  await runInNewContext(publisher,{process,exports:{},Date:Clock,require:(name:string)=>mocks[name],console:{log(){},error(){}}});
  assert.equal(process.exitCode,0);
 }
 assert.equal(history.mock.callCount(),0);
 assert.deepEqual(checked,['approved','transfer','approved','receipt']);
});

test('a changed package still fails the release gate and other review paths retain history',async t=>{
 const changed=approved();changed.assets.find(a=>a.name==='portrait.mp4')!.bytes++;
 assert.deepEqual(await prepare(changed,t),{historyReads:0,staged:[],transfers:0,exitCode:1});
 for(const mutate of [(job:TgJob)=>{delete job.product.editorialMode;},(job:TgJob)=>{job.review!.mode='ai';}]){
  const job=approved();mutate(job);
  assert.deepEqual(await prepare(job,t),{historyReads:1,staged:[],transfers:0,exitCode:1});
 }
});
