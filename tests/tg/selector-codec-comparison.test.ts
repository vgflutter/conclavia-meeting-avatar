import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {preparePair,inspectSelection,singleCall,usageCost,codecLegend} from '../../scripts/tg/experiments/selector-codec';
import {decodeCatalog,digest} from '../../src/lib/tg/shadow/compact';
import {editorialFixture} from './editorial-fixture';

const at=new Date('2026-10-27T09:54:10.944Z');
const job=editorialFixture(at);
job.product.editorialProfile='italia-morning-v2';
const ledger=job.research!.sources.map((s,i)=>({...s,id:'original-'+i,independentGroup:'origin-'+i,extra:{attribution:['original'],number:0},publishedAt:at.toISOString()}));
const pair=()=>preparePair(job.product,ledger,at,'[]','same frozen feedback','gpt-5.4',10);
test('experiment changes only catalog representation and the explicit decoding legend',()=>{
 const {requests:{current,compact},view,manifest}=pair();
 assert.equal(current.instructions,compact.instructions);assert.deepEqual(current.text,compact.text);
 assert.deepEqual({...current,input:''},{...compact,input:''});
 const parse=(text:string)=>JSON.parse(text.match(/<untrusted_source_ledger>([\s\S]*)<\/untrusted_source_ledger>/u)![1]);
 assert.deepEqual(decodeCatalog(parse(compact.input)),parse(current.input));
 assert.equal(current.input.replace(JSON.stringify(view),''),compact.input.replace(codecLegend+'\n','').replace(JSON.stringify(parse(compact.input)),''));
 assert.equal(manifest.maximumEstimatedUsd,11.22);assert.equal(manifest.maxProviderCalls,2);assert.equal(manifest.actualTokens,null);
 assert.throws(()=>preparePair(job.product,ledger,at,'[]',undefined,'gpt-5.4-mini',10),/priced/u);
});
test('usage billing excludes cached tokens from full input, includes reasoning in reported output, unknown stays unknown',()=>{
 assert.equal(usageCost({input_tokens:100_000,output_tokens:4000,input_tokens_details:{cached_tokens:20_000},output_tokens_details:{reasoning_tokens:1000}},'gpt-5.4-2026-03-05','default').usd,0.265);
 assert.equal(usageCost({input_tokens:300_000,output_tokens:1000,input_tokens_details:{cached_tokens:0}},'gpt-5.4','default').usd,1.5225);
 assert.equal(usageCost(undefined,'gpt-5.4','default').usd,null);
 assert.equal(usageCost({input_tokens:10,output_tokens:1},'gpt-5.4','default').usd,null);
 assert.equal(usageCost({input_tokens:10,output_tokens:1,input_tokens_details:{cached_tokens:0}},'gpt-5.4','priority').usd,null);
});
test('local schema validation rejects unknown references and maps valid handles to original sources',()=>{
 const {requests,view}=pair();
 const sourcePair={first:'s0',second:'s1'};
 const data={stories:[{id:'candidate',headline:'Fixture',category:'society',importance:80,changedSinceYesterday:'Fixture',whyItMatters:'Fixture',uncertainty:'',sourcePair,facts:[{text:'Fixture',sourceIds:['s0','s1']}]}]};
 const inspection=inspectSelection(data,requests.current,view,ledger,at);
 assert.equal(inspection.structuredValid,true);assert.equal(inspection.candidates[0].referenceIssues.length,0);
 assert.equal(inspection.candidates[0].sourceReferences[0].originalId,ledger[0].id);
 assert.equal(inspection.candidates[0].contentSupportVerified,false);
 data.stories[0].sourcePair.first='bad';assert.equal(inspectSelection(data,requests.current,view,ledger,at).structuredValid,false);
});
test('single transport attempt has no automatic retry for quota or timeout',async()=>{
 let calls=0;
 const quota=await singleCall(pair().requests.current,'synthetic-test-only',async()=>{calls++;return Response.json({error:{code:'insufficient_quota'}},{status:429});});
 assert.equal(quota.response.status,429);assert.equal(calls,1);
 await assert.rejects(singleCall(pair().requests.current,'synthetic-test-only',async()=>{calls++;throw new DOMException('Fixture','TimeoutError');}),{name:'TimeoutError'});
 assert.equal(calls,2);
});
test('archived flagship comparison refuses repricing under the new mini profile',{skip:JSON.parse(readFileSync('config/tg/daily-agent.json','utf8')).editorialModel!=='gpt-5.4'},async()=>{
 const base=path.join(process.cwd(),'.tg-artifacts/selector-codec-comparison');
 const {mkdir}=await import('node:fs/promises');await mkdir(base,{recursive:true});
 const directory=await mkdtemp(path.join(base,'fixture-'));
 try{
  const trace=path.join(directory,'trace.json'),jobFile=path.join(directory,'job.json'),out=path.join(directory,'experiment');
  await writeFile(trace,JSON.stringify({ledger}));
  await writeFile(jobFile,JSON.stringify({...job,coverageRecovery:{rounds:[{round:1,status:'started',at:at.toISOString()}],retained:{stories:[]}}}));
  const args=['--conditions=react-server','--import','tsx','scripts/tg/compare-selector-codec.ts'];
  const env={...process.env,OPENAI_API_KEY:''};
  const prepared=JSON.parse(execFileSync(process.execPath,[...args,'prepare',`--trace=${trace}`,`--job=${jobFile}`,`--out=${out}`],{encoding:'utf8',env}));
  assert.equal(prepared.paidCalls,0);
  const protocol=JSON.parse(await readFile(path.join(out,'protocol.json'),'utf8'));
  assert.equal(digest(protocol),prepared.authorizeSha256);
  const result=spawnSync(process.execPath,[...args,'run',`--out=${out}`],{encoding:'utf8',env});
  assert.equal(result.status,1);assert.match(result.stderr,/Explicit authorization/u);
  const repeat=spawnSync(process.execPath,[...args,'prepare',`--trace=${trace}`,`--job=${jobFile}`,`--out=${out}`],{encoding:'utf8',env});
  assert.equal(repeat.status,1);assert.match(repeat.stderr,/EEXIST/u);
  // Exercise the real CLI with a transport preload that cannot reach a provider.
  const mock=path.join(directory,'mock.mjs'),callsFile=path.join(directory,'mock-calls.jsonl');
  await writeFile(mock,`import {appendFileSync} from 'node:fs';
globalThis.fetch=async(url,options)=>{
 if(url!=='https://api.openai.com/v1/responses'||options.headers.Authorization!=='Bearer synthetic-test-only')throw Error('Unexpected fixture request');
 appendFileSync(${JSON.stringify(callsFile)},JSON.stringify({model:JSON.parse(options.body).model})+'\\n');
 if(process.env.FIXTURE_QUOTA==='true')return Response.json({error:{code:'insufficient_quota'}},{status:429});
 return Response.json({id:'fixture',model:'gpt-5.4-2026-03-05',status:'completed',service_tier:'default',usage:{input_tokens:100,output_tokens:20,input_tokens_details:{cached_tokens:0}},output:[{content:[{type:'output_text',text:'{"stories":[]}'}]}]});
};`);
  const runArgs=['--import',mock,...args,'run',`--out=${out}`,`--authorize-sha256=${prepared.authorizeSha256}`];
  const fakeEnv={...env,OPENAI_API_KEY:'synthetic-test-only'};
  const run=spawnSync(process.execPath,runArgs,{encoding:'utf8',env:fakeEnv});
  assert.equal(run.status,0,run.stderr);assert.equal((await readFile(callsFile,'utf8')).trim().split('\n').length,2);
  const observations=(await readFile(path.join(out,'provider-calls.jsonl'),'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  assert.ok(observations.every(o=>o.usage.input_tokens===100&&o.cost.usd>0));
  assert.equal(JSON.parse(await readFile(path.join(out,'comparison.json'),'utf8')).sameResolvedModel,true);
  const rerun=spawnSync(process.execPath,runArgs,{encoding:'utf8',env:fakeEnv});
  assert.equal(rerun.status,1);assert.equal((await readFile(callsFile,'utf8')).trim().split('\n').length,2);
  const quotaOut=path.join(directory,'quota');
  const quotaPreparation=JSON.parse(execFileSync(process.execPath,[...args,'prepare',`--trace=${trace}`,`--job=${jobFile}`,`--out=${quotaOut}`],{encoding:'utf8',env}));
  const quota=spawnSync(process.execPath,['--import',mock,...args,'run',`--out=${quotaOut}`,`--authorize-sha256=${quotaPreparation.authorizeSha256}`],{encoding:'utf8',env:{...fakeEnv,FIXTURE_QUOTA:'true'}});
  assert.equal(quota.status,1);assert.equal((await readFile(callsFile,'utf8')).trim().split('\n').length,3);
  assert.equal(JSON.parse(await readFile(path.join(quotaOut,'current-error.json'),'utf8')).failure.kind,'credits_exhausted');
 }finally{await rm(directory,{recursive:true,force:true});}
});
