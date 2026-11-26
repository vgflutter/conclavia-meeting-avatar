/** Isolated selector experiment: prepare is offline; run requires explicit hash authorization. */
import {readFile,mkdir,writeFile,appendFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {preparePair,inspectSelection,singleCall,usageCost,type Arm,type WireRequest} from './experiments/selector-codec';
import {digest} from '../../src/lib/tg/shadow/compact';
import {dailyStoryRange} from '../../src/lib/tg/format';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {classifyProviderFailure,ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import type {TgJob,TgSource} from '../../src/lib/tg/types';

const arg=(key:string)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3);
const base=path.resolve('.tg-artifacts/selector-codec-comparison');
const json=<T,>(file:string)=>readFile(file,'utf8').then(text=>JSON.parse(text) as T);
const save=(file:string,value:unknown)=>writeFile(file,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
async function main(){
 const command=process.argv[2]??'prepare',out=path.resolve(arg('out')??path.join(base,'20261027-frozen480'));
 if(!out.startsWith(base+path.sep))throw Error('Output must stay in private selector-codec-comparison artifacts');
 if(command==='prepare'){
  // No env, DB or network. Do not overwrite a previous experiment.
  globalThis.fetch=async()=>{throw Error('Network forbidden during preparation');};
  const traceFile=arg('trace'),jobFile=arg('job');
  if(!traceFile||!jobFile)throw Error('Required --trace and --job archived inputs');
  const trace=await json<{ledger:TgSource[]}>(traceFile),job=await json<TgJob>(jobFile);
  const state=job.coverageRecovery,last=state?.rounds.at(-1);
  if(!state||!last)throw Error('Archived coverage state required');
  const plan= parseAgentSchedule(await json('config/tg/daily-agent.json'));
  if(!plan.editorialModel)throw Error('Explicit Daily model required for this experiment');
  const missing=Math.max(0,dailyStoryRange(job.product).min-state.retained.stories.length);
  const feedback=JSON.stringify({instruction:'Return ONLY new, distinct developments. The controller retains valid stories; do not return those again. do not repeat unchanged rejected candidates or relabel yesterday news. Broaden Italian economy, work, services, society, science, culture and sport before using global exceptions.',missing,previousRounds:state.rounds.slice(0,-1),retained:state.retained.stories});
  const previous=arg('history')?await readFile(arg('history')!,'utf8'):'[]';
  const pair=preparePair(job.product,trace.ledger,new Date(last.at),previous,feedback,plan.editorialModel,last.round===1?14:Math.max(6,missing+4));
  const inputs={ledger:trace.ledger,view:pair.view};
  const manifest={...pair.manifest,inputsSha256:digest(inputs),planSha256:digest(plan),provenance:{trace:path.resolve(traceFile),job:path.resolve(jobFile),traceSha256:createHash('sha256').update(await readFile(traceFile)).digest('hex'),jobSha256:createHash('sha256').update(await readFile(jobFile)).digest('hex'),historicalRequestExact:false,history:arg('history')?'supplied frozen file':'empty published history, as observed in archived validation',timestamp:'Archived round start; same in both arms'},limitations:['One sample per arm; no statistical significance.','Order/cache effects reported, not assumed absent.','Frozen historical news, not a current Daily or fresh fact check.','Only compact arm adds the decoding legend; editorial policy and schema are identical.']};
  await mkdir(base,{recursive:true,mode:0o700});
  if(await realpath(base)!==base)throw Error('Symlink output base refused');
  await mkdir(out,{mode:0o700});
  await save(path.join(out,'inputs.json'),inputs);
  for(const arm of ['current','compact'] as const)await save(path.join(out,arm+'-request.json'),pair.requests[arm]);
  await save(path.join(out,'protocol.json'),manifest);
  console.log(JSON.stringify({prepared:true,out,authorizeSha256:digest(manifest),model:manifest.model,effort:manifest.effort,requests:manifest.requests,maximumEstimatedUsd:manifest.maximumEstimatedUsd,paidCalls:0}));return;
 }
 if(command!=='run')throw Error('Commands: prepare, run');
 // Fail before reading credentials or making any request unless the exact experiment is authorized.
 if(await realpath(out)!==out)throw Error('Symlink experiment refused');
 const protocol=await json<ReturnType<typeof preparePair>['manifest']&{inputsSha256:string;planSha256:string}>(path.join(out,'protocol.json'));
 if(!arg('authorize-sha256')||arg('authorize-sha256')!==digest(protocol))throw Error('Explicit authorization of the exact prepared protocol required');
 const plan=parseAgentSchedule(await json('config/tg/daily-agent.json'));
 if(digest(plan)!==protocol.planSha256)throw Error('Daily configuration changed; prepare and authorize again');
 const inputs=await json<{ledger:TgSource[];view:TgSource[]}>(path.join(out,'inputs.json'));
 if(digest(inputs)!==protocol.inputsSha256)throw Error('Frozen inputs altered');
 const requests={} as Record<Arm,WireRequest>;
 for(const arm of ['current','compact'] as const){
  requests[arm]=await json<WireRequest>(path.join(out,arm+'-request.json'));
  if(digest(requests[arm])!==protocol.requests[arm].sha256)throw Error('Frozen request altered');
 }
 process.loadEnvFile('.env.local');
 const key=process.env.OPENAI_API_KEY;if(!key)throw Error('Existing private OpenAI credential unavailable');
 await save(path.join(out,'run-started.json'),{at:new Date().toISOString(),protocolSha256:digest(protocol),maximumEstimatedUsd:protocol.maximumEstimatedUsd});
 const reports:Partial<Record<Arm,ReturnType<typeof inspectSelection>>>={};
 const resolvedModels:Partial<Record<Arm,unknown>>={};
 for(const arm of ['current','compact'] as const){
  const started=Date.now();
  let journaled=false;
  await save(path.join(out,arm+'-started.json'),{at:new Date().toISOString()});
  try{
   const call=await singleCall(requests[arm],key,fetch);
   await save(path.join(out,arm+'-response.json'),call.raw);
   const cost=usageCost(call.raw.usage as Record<string,unknown>|undefined,call.raw.model,call.raw.service_tier);
   await appendFile(path.join(out,'provider-calls.jsonl'),JSON.stringify({arm,requestModel:protocol.model,responseModel:call.raw.model??null,effort:protocol.effort,startedAt:call.startedAt,finishedAt:call.finishedAt,durationMs:call.durationMs,httpStatus:call.response.status,requestId:call.response.headers.get('x-request-id'),responseId:call.raw.id??null,serviceTier:call.raw.service_tier??null,usage:call.raw.usage??null,cost})+'\n',{mode:0o600});
   journaled=true;resolvedModels[arm]=call.raw.model;
   if(!call.response.ok)throw new ProviderHttpError('OpenAI',call.response.status,call.raw,call.response.headers.get('retry-after'));
   if(call.raw.model!==protocol.model&&call.raw.model!=='gpt-5.4-2026-03-05')throw Error('Unexpected resolved model; comparison stopped');
   const output=call.raw.output as {content?:{type:string;text?:string}[]}[]|undefined;
   const text=output?.flatMap(o=>o.content??[]).filter(c=>c.type==='output_text').map(c=>c.text??'').join('')??'';
   let data:unknown;
   try{data=JSON.parse(text);}catch{data=null;}
   reports[arm]=inspectSelection(data,requests[arm],inputs.view,inputs.ledger,new Date(protocol.at));
   await save(path.join(out,arm+'-inspection.json'),{providerCompleted:call.raw.status==='completed',...reports[arm]});
  }catch(error){
   if(!journaled)await appendFile(path.join(out,'provider-calls.jsonl'),JSON.stringify({arm,requestModel:protocol.model,effort:protocol.effort,startedAt:new Date(started).toISOString(),finishedAt:new Date().toISOString(),durationMs:Date.now()-started,failure:classifyProviderFailure(error),usage:null,cost:{usd:null},retries:0})+'\n',{mode:0o600});
   await save(path.join(out,arm+'-error.json'),{at:new Date().toISOString(),durationMs:Date.now()-started,failure:classifyProviderFailure(error),usageWhenNotReported:null,retries:0});
   // Never repeat a possibly billed request after a timeout or process restart.
   throw Error('Comparison stopped; private error journal retained; no retry');
  }
 }
 const signature=(candidate:{sourcePair:{first:string;second:string}})=>[candidate.sourcePair.first,candidate.sourcePair.second].sort().join('|');
 const current=reports.current!.candidates,compact=reports.compact!.candidates;
 const matches=current.map(a=>({currentRank:a.rank,currentHeadline:a.headline,compactSamePairRanks:compact.filter(b=>signature(a)===signature(b)).map(b=>b.rank)}));
 await save(path.join(out,'comparison.json'),{protocolSha256:digest(protocol),resolvedModels,sameResolvedModel:resolvedModels.current===resolvedModels.compact,matches,currentCount:current.length,compactCount:compact.length,editorialAssessment:'pending critical review; different pairs may describe an equivalent or better event; no automated grouping applied',sourceSupport:'ID validity is not proof of factual support or genuine independence',publicationEligible:false});
 console.log(JSON.stringify({completed:true,out,paidCalls:2,editorialAssessment:'pending'}));
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Experiment failed');process.exitCode=1;});
