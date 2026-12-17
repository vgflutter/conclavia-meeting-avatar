import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdir,mkdtemp,readFile,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import {MongoClient} from 'mongodb';
import {supervise} from '../../scripts/tg/mac-recovery.mjs';

test('the real Rome recovery projection respects Mongo leases, backoff and the frozen edition without writes',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true',timeout:60000},async t=>{
 const uri=process.env.MONGODB_URI,dbName=process.env.MONGODB_DB_NAME;
 assert.equal(uri,'mongodb://127.0.0.1:27018');assert.match(dbName??'',/^conclavia_e2e_/u);
 const client=await MongoClient.connect(uri,{serverSelectionTimeoutMS:4000}),db=client.db(dbName+'_recovery_'+process.pid);
 const temp=await mkdtemp(join(tmpdir(),'daily-recovery-probe-'));
 t.after(async()=>{await db.dropDatabase();await client.close();await rm(temp,{recursive:true,force:true});});
 const clock=join(temp,'clock.cjs'),now=new Date('2026-12-13T06:00:00Z'),date='2026-12-13';
 await writeFile(clock,`const Native=Date;const delta=${now.getTime()}-Native.now();
 global.Date=new Proxy(Native,{
  construct(target,args){return Reflect.construct(target,args.length?args:[Native.now()+delta]);},
  get(target,name){return name==='now'?()=>Native.now()+delta:Reflect.get(target,name);}
 });
 global.fetch=async()=>{throw Error('Provider access denied');};`);
 // daily-agent resolves its diagnostics relative to its entry file. A failed
 // preflight must not replace the Mac's actual .daily-agent/last-error.json.
 await mkdir(join(temp,'scripts/tg'),{recursive:true});
 await mkdir(join(temp,'config/tg'),{recursive:true});
 for(const name of ['src','node_modules'])await symlink(join(process.cwd(),name),join(temp,name),'dir');
 for(const file of ['scripts/tg/daily-agent.ts','config/tg/daily-agent.json','tsconfig.json','package.json'])
  await copyFile(file,join(temp,file));
 const config=join(temp,'config/tg/daily-agent.json');
 const {product}=JSON.parse(await readFile(config,'utf8'));
 await db.collection('tg_editions').insertOne({edition:'it',product,revision:1});
 const runs=db.collection('tg_runs'),key='c'.repeat(64);
 const probe=async(command='recovery-status')=>{
  const {stdout}=await promisify(execFile)(process.execPath,['--require',clock,'--conditions=react-server','--import','tsx','scripts/tg/daily-agent.ts',command],
   {cwd:temp,env:{PATH:process.env.PATH,MONGODB_URI:uri,MONGODB_DB_NAME:db.databaseName,CONCLAVIA_MONGO_COMPRESSORS:'zlib'},timeout:12000});
  return JSON.parse(stdout);
 };
 const first=await probe();assert.equal(first.date,date);assert.equal(first.state,'missing');assert.equal(first.automatic,true);assert.equal(first.due,true);
 assert.equal(await runs.countDocuments(),0);
 const base={edition:'it',date,state:'rendering',product,revision:4,attempts:1};
 const active=new Date(now.getTime()+120000),expired=new Date(now.getTime()-120000);
 const initial=await probe('preflight');
 assert.equal(initial.stage,'media');assert.equal(initial.automaticSite,true);assert.equal(initial.currentEdition,undefined);
 const {insertedId}=await runs.insertOne({...base,state:'queued',technicalFailure:{retryable:true},nextProductionAttemptAt:active.toISOString(),publicationLeaseUntil:active});
 const queued=await probe('preflight');
 assert.equal(queued.currentEdition.id,insertedId.toString());
 assert.equal(queued.currentEdition.leased,true);assert.equal(queued.currentEdition.retryable,true);
 assert.equal(queued.currentEdition.nextProductionAttemptAt,active.toISOString());
 await runs.replaceOne({_id:insertedId},{...base,state:'ready',review:{bundleSha256:key},sitePublication:{bundleSha256:key}});
 const delivered=await probe('preflight');
 assert.equal(delivered.stage,'published');assert.equal(delivered.currentEdition.receipt,true);
 assert.equal(delivered.currentEdition.websiteKey,key);assert.equal(delivered.currentEdition.approvalKey,key);
 assert.equal(delivered.currentEdition.leased,false);
 for(const [fields,expected] of [
  [{leaseUntil:active},'active-lease'],[{publicationLeaseUntil:active},'active-lease'],
  [{nextProductionAttemptAt:active.toISOString()},'retry-scheduled'],
  [{leaseUntil:expired,publicationLeaseUntil:expired,nextProductionAttemptAt:expired.toISOString()},'pending'],
  [{state:'failed'},'protected'],[{product:{...product,textReviewMode:'manual'}},'out-of-scope'],
  [{state:'ready',review:{bundleSha256:key},sitePublication:{bundleSha256:key}},'delivery-ready'],
  [{state:'ready',review:{bundleSha256:key},sitePublication:{bundleSha256:'b'.repeat(64)}},'receipt-mismatch'],
 ]){
  await runs.replaceOne({edition:'it',date},{...base,...fields},{upsert:true});
  const before=await runs.findOne({edition:'it',date});
  const calls=[];
  const outcome=await supervise({now,probe,backup:async day=>{calls.push(['backup',day]);return 'checked';},
   service:async()=>assert.fail('No dependency on the regular timer'),
   verify:async()=>({state:'website-published',publicationKey:key,deliveryReady:true})});
  assert.equal(outcome.state,expected);
  assert.deepEqual(calls,expected==='pending'?[['backup',date]]:[]);
  assert.deepEqual(await runs.findOne({edition:'it',date}),before);
 }
 assert.equal(await db.collection('tg_controllers').countDocuments(),0);
 await writeFile(config,'{}');
 await assert.rejects(probe('preflight'));
 const failure=JSON.parse(await readFile(join(temp,'.daily-agent/last-error.json'),'utf8'));
 assert.equal(failure.command,'preflight');
 assert.equal(failure.state,'blocked');
});
