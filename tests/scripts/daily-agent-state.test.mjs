import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {build} from 'esbuild';

// Run the real controller with every application/DB/provider dependency
// replaced at its import boundary. Only the temporary filesystem is writable.
async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'daily-agent-state-'));t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(path.join(root,'scripts/tg'),{recursive:true});await mkdir(path.join(root,'config/tg'),{recursive:true});
 await writeFile(path.join(root,'config/tg/daily-agent.json'),await readFile(new URL('../../config/tg/daily-agent.json',import.meta.url)));
 const runtime=`import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
  const write=name=>{mkdirSync('.daily-agent',{recursive:true});writeFileSync('.daily-agent/'+name,'true');};
  const product=JSON.parse(readFileSync('config/tg/daily-agent.json','utf8')).product;
  const state=process.env.DAILY_AGENT_TEST_STATE,date='2026-12-11';
  const job=state==='none'?undefined:{_id:'a'.repeat(24),id:'a'.repeat(24),date,edition:'it',state,issues:[],attempts:Number(process.env.DAILY_AGENT_TEST_ATTEMPTS??0),product:{...product,...(process.env.DAILY_AGENT_TEST_FOREIGN?{productionStandard:'foreign'}:{})}};
  export const parseAgentSchedule=value=>value,parseProduct=value=>value,localEditionDate=()=>date,sourceBasedDailyProduct=p=>p.editorialMode==='source-based'&&p.productionStandard==='cdaily-v1';
  export const agentDecision=()=>({date,due:true,reason:'due',slot:{}}),agentCalendar=()=>[];
  export const SOURCE_BASED_GENERATION={selection:{model:'gpt-6.2-sol'},writer:{model:'gpt-6.3-astra'}};
  export const alex2ConfigStatus=()=>({}),alex2SynthesisVerified=()=>false,macProductionStage=()=>undefined;
  export const exhaustedDailyRecovery=()=>undefined,blockedReleaseStoryPlan=()=>undefined,releaseCopyCorrectionPlan=()=>undefined;
  export const canFinalizeDailyRelease=()=>false;
  export const connectToDatabase=async()=>{},serializeJob=value=>value;
  export const prepareSourceBasedJournal=async(id,run)=>{
   if(id!==job.id||run!==job)throw Error('Wrong edition');
   write('journal-prepared');
  };
  export const TgEditionModel={findOne:()=>({lean:async()=>({product})})};
  export const TgRunModel={findOne:()=>({select(){return this;},lean:async()=>job})};
  export const TgControllerModel={updateOne:async()=>{write('heartbeat');return {};}};
  export const queueEdition=async()=>{write('queue-called');return {_id:'a'.repeat(24),date,product,state:process.env.DAILY_AGENT_TEST_RACE_STATE??'queued',issues:[]};};
  export const resumeEditorialJob=async()=>{write('resume-called');};
  export const productionRuntime=async()=>({}),readinessWithRuntime=()=>({}),publicationControl=async()=>({});
  export const checkChannels=async()=>[],auditIsCurrent=()=>false,approvalIsBound=()=>false;
  export const loadPublishedHistory=async()=>[],freshnessIsCurrent=()=>false,saveEditionTexts=async()=>({});
  export const publishReadyTg=async()=>{throw Error('No publication permitted');};`;
 const result=await build({entryPoints:[new URL('../../scripts/tg/daily-agent.ts',import.meta.url).pathname],outfile:path.join(root,'scripts/tg/daily-agent.mjs'),
  bundle:true,platform:'node',format:'esm',target:'node22',logLevel:'silent',metafile:true,plugins:[{name:'isolated-controller',setup(api){
   api.onResolve({filter:/^\.\.\/\.\.\/src\//},()=>({path:'runtime',namespace:'fixture'}));
   api.onResolve({filter:/^mongoose$/},()=>({path:'mongoose',namespace:'fixture'}));
   api.onResolve({filter:/^node:child_process$/},()=>({path:'process',namespace:'fixture'}));
   api.onLoad({filter:/.*/,namespace:'fixture'},({path:kind})=>({contents:kind==='runtime'?runtime:kind==='mongoose'?
    `export default {disconnect:async()=>{}};`:
    `import {writeFileSync} from 'node:fs';export function spawn(){writeFileSync('.daily-agent/worker-called','true');throw Error('No worker/provider process permitted');}`,loader:'js'}));
  }}]});
 assert.ok(Object.keys(result.metafile.inputs).every(file=>file.startsWith('fixture:')||file.endsWith('scripts/tg/daily-agent.ts')),'real application imports cannot enter the fixture');
 const run=(state,args=['tick'],extra={})=>spawnSync(process.execPath,[path.join(root,'scripts/tg/daily-agent.mjs'),...args],{
  cwd:root,encoding:'utf8',timeout:5000,env:{PATH:process.env.PATH,OPENAI_API_KEY:'',DAILY_AGENT_TEST_STATE:state,...extra},
 });
 const read=name=>readFile(path.join(root,'.daily-agent',name),'utf8');
 return {root,run,read};
}

test('terminal and waiting editions keep the heartbeat without an API key or worker',async t=>{
 const f=await fixture(t);
 for(const state of ['published','ready','publishing','blocked','failed','cancelled','editorial_ready','needs_review']){
  const result=f.run(state);assert.equal(result.status,0,result.stderr);
  const report=JSON.parse(result.stdout);assert.equal(report.action,'existing');assert.equal(report.state,state);
 }
 assert.equal(await f.read('heartbeat'),'true');
 for(const name of ['queue-called','resume-called','worker-called'])await assert.rejects(f.read(name),{code:'ENOENT'});
});

test('new or active work still stops before queueing, resuming or spawning when the API key is absent',async t=>{
 const f=await fixture(t);
 for(const state of ['none','queued','researching','writing','verifying','voicing','rendering','reviewing']){
  const result=f.run(state);assert.equal(result.status,1,result.stderr);
  assert.match(JSON.parse(result.stdout).issue,/Ricerca AI non configurata/u);
 }
 const resumed=f.run('editorial_ready',['run','--resume-editorial']);assert.equal(resumed.status,1,resumed.stderr);
 assert.match(JSON.parse(resumed.stdout).issue,/Ricerca AI non configurata/u);
 for(const name of ['queue-called','resume-called','worker-called'])await assert.rejects(f.read(name),{code:'ENOENT'});
});

test('only the initial automatic tick prepares the journal before its worker claims the job',async t=>{
 for(const attempts of [0,1]){
  const f=await fixture(t);
  const result=f.run('queued',['tick'],{OPENAI_API_KEY:'synthetic-only',TG_MEDIA_REVIEW_MODE:'ai',DAILY_AGENT_TEST_ATTEMPTS:String(attempts)});
  // The child process stub deliberately throws instead of running a producer.
  assert.equal(result.status,1,result.stderr);
  assert.equal(await f.read('worker-called'),'true');
  if(attempts===0)assert.equal(await f.read('journal-prepared'),'true');
  else await assert.rejects(f.read('journal-prepared'),{code:'ENOENT'});
 }
});

test('terminal shortcuts preserve frozen contracts and reconcile a concurrently completed edition',async t=>{
 const f=await fixture(t),foreign=f.run('published',['tick'],{DAILY_AGENT_TEST_FOREIGN:'true'});
 assert.equal(foreign.status,1,foreign.stderr);assert.match(JSON.parse(foreign.stdout).issue,/altro contratto/u);
 const raced=f.run('none',['tick'],{OPENAI_API_KEY:'synthetic-only',DAILY_AGENT_TEST_RACE_STATE:'published'});
 assert.equal(raced.status,0,raced.stderr);assert.equal(JSON.parse(raced.stdout).action,'existing');
 assert.equal(await f.read('queue-called'),'true');await assert.rejects(f.read('worker-called'),{code:'ENOENT'});
});

test('recovery probe never claims a job and a heartbeat-only tick cannot start raced production',async t=>{
 const f=await fixture(t);
 for(const state of ['none','ready','rendering','blocked']){
  const probe=f.run(state,['recovery-status']);
  assert.equal(probe.status,0,probe.stderr);
  const data=JSON.parse(probe.stdout);
  assert.equal(data.state,state==='none'?'missing':state);assert.equal(data.automatic,true);
  assert.equal(data.leased,false);assert.equal(data.receipt,false);
 }
 await assert.rejects(f.read('heartbeat'),{code:'ENOENT'});
 const beat=f.run('none',['tick','--heartbeat-only'],{OPENAI_API_KEY:'synthetic'});
 assert.equal(beat.status,0,beat.stderr);assert.equal(JSON.parse(beat.stdout).action,'heartbeat');
 assert.equal(await f.read('heartbeat'),'true');
 for(const name of ['queue-called','resume-called','worker-called'])await assert.rejects(f.read(name),{code:'ENOENT'});
});
