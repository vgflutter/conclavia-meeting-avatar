/** Explicit private invocation of the production runner; no DB write or media ports. */
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';
import {parseAgentSchedule} from '../../src/lib/tg/agent-schedule';
import {parseProduct} from '../../src/lib/tg/config';
import {createPrivateEditorialJob} from '../../src/lib/tg/private-editorial';
import {runProductionJob,recordProductionFailure,saveProductionDiagnostics,type ProductionRuntime} from '../../src/lib/tg/production-runner';
import {loadPublishedHistory} from '../../src/lib/tg/history';
import {TgEditionModel} from '../../src/models/tg/TgEdition';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {ACTIVE_STATES} from '../../src/lib/tg/store';

const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
async function main(){
 if(/^--(?:selection|writing)-only=/u.test(process.argv[2]??'')){
  delete process.env.TG_RESEARCH_TRACE_DIR;
  const {runDailyTrial}=await import('./private-daily-trial');
  const {product}=parseAgentSchedule(JSON.parse(await readFile('config/tg/daily-agent.json','utf8')));
  console.log(JSON.stringify(await runDailyTrial(process.cwd(),product,process.argv.slice(2))));
  return;
 }
 const option=process.argv[2],resumeFallback=option?.startsWith('--resume-review='),resumeCorrected=option?.startsWith('--resume-corrected=');
 const resumeId=option?.match(/^--resume(?:-review|-corrected)?=([a-f0-9]{24})$/u)?.[1];
 const replayId=option?.match(/^--replay-published=([a-f0-9]{24})$/u)?.[1];
 if(process.argv.length>3||option&&!resumeId&&!replayId)throw Error('Usare il comando senza opzioni oppure indicare una ripresa supportata');
 if(process.env.TG_PUBLISH_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='false'||process.env.TG_EDITORIAL_ONLY!=='true')throw Error('Isolamento privato non abilitato');
 const planText=await readFile('config/tg/daily-agent.json','utf8'),plan=parseAgentSchedule(JSON.parse(planText));
 // Disable automatic DDL as well as application writes. Reuse the SAME history query.
 if(!process.env.MONGODB_URI)throw Error('Database esistente non configurato');
 await mongoose.connect(process.env.MONGODB_URI,{...(process.env.MONGODB_DB_NAME?{dbName:process.env.MONGODB_DB_NAME}:{}),autoCreate:false,autoIndex:false,bufferCommands:false,serverSelectionTimeoutMS:10000,monitorCommands:true});
 let databaseWriteCommands=0;
 mongoose.connection.getClient().on('commandStarted',event=>{if(['insert','update','delete','findAndModify','create','createIndexes','drop','dropDatabase','renameCollection'].includes(event.commandName))databaseWriteCommands++;});
 const active=await TgRunModel.findOne({$or:[{state:{$in:ACTIVE_STATES}},{leaseUntil:{$gt:new Date()}},{publicationLeaseUntil:{$gt:new Date()}}]}).select('_id state').lean();
 if(active)throw Error('Produzione o pubblicazione operativa attiva: nessuna prova concorrente');
 const config=await TgEditionModel.findOne({edition:plan.product.edition}).lean().orFail();
 // The private runner always stops before media, independently of the live text gate.
 const product={...parseProduct(config.product),editorialMode:undefined,textReviewMode:'manual' as const};
 if(plan.editorialModel){process.env.PODCAST_OPENAI_MODEL=plan.editorialModel;process.env.TG_RESEARCH_MODEL=plan.editorialModel;}
 const session=await createPrivateEditorialJob(process.cwd(),product,new Date(),resumeId,resumeFallback,resumeCorrected),date=session.job.date;
 const isolationSuffix=resumeId?`-resume-${session.job.revision}`:'';
 // No public artifact ID/DB registration; the receiver/publisher cannot discover this job.
 process.env.TG_ARTIFACT_DIR=path.dirname(session.directory);
 process.env.TG_RESEARCH_TRACE_DIR=path.join(session.directory,'provider-trace');
 const interrupt=new AbortController(),signal=AbortSignal.any([interrupt.signal,AbortSignal.timeout(Date.parse(session.job.privateEditorial!.deadline)-Date.now())]);
 const cancel=()=>interrupt.abort();process.once('SIGTERM',cancel);process.once('SIGINT',cancel);
 let checking=false;
 const priority=setInterval(()=>{if(checking)return;checking=true;void TgRunModel.exists({$or:[{state:{$in:ACTIVE_STATES}},{leaseUntil:{$gt:new Date()}},{publicationLeaseUntil:{$gt:new Date()}}]}).then(active=>{if(active)interrupt.abort();}).catch(()=>interrupt.abort()).finally(()=>{checking=false;});},30000);
 const runtime:ProductionRuntime={signal,editorialOnly:true,supplementSparseRundown:true,
  ...(resumeId&&!resumeCorrected?{allowedProviderOperations:['tg_web_evidence','tg_freshness_audit',...(resumeFallback?['tg_script_review_b','tg_editorial_patch','tg_replacement_slot']:[])]}:{}),
  checkpoint:session.checkpoint,readJob:session.readJob};
 const baseline=async()=>sha(JSON.stringify({config:await TgEditionModel.findById(config._id).lean(),jobs:await TgRunModel.find({date:{$gte:date}}).sort({_id:1}).lean()}));
 try{
  const before=await baseline(),history=await loadPublishedHistory(product.edition,date,new Date());
  if(replayId){
   const {serializeJob}=await import('../../src/lib/tg/store');
   const {scriptDigest}=await import('../../src/lib/tg/editorial');
   const original=serializeJob(await TgRunModel.findById(replayId).lean().orFail());
   const research=original.coverageRecovery?.retained,revision=original.narrativeRevision,originalHash=revision?.originalSha256;
   if(original.edition!==product.edition||original.date!==date||!original.sitePublication||!research?.stories.length||!originalHash||!/^[a-f0-9]{64}$/u.test(originalHash))
    throw Error('Bozza originale odierna e ricevuta pubblica richieste');
   const script=JSON.parse(await readFile(path.join('.tg-artifacts',replayId,'drafts',originalHash+'.json'),'utf8'));
   if(scriptDigest(script)!==originalHash)throw Error('La bozza originale è cambiata');
   await session.checkpoint('queued',{script,research,narrativeRevision:revision},'Ripresa privata della bozza originale, fonti conservate e nuovi giudizi A/B obbligatori');
  }
  await writeFile(path.join(session.directory,`isolation${isolationSuffix}.json`),JSON.stringify({kind:'private-editorial',publicationEligible:false,databaseWrites:false,ordinaryStateSha256:before,scheduleSha256:sha(planText),startedAt:session.job.createdAt,deadline:session.job.privateEditorial!.deadline,model:plan.editorialModel,product,history},null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({event:'private_editorial_started',jobId:session.job.id,directory:session.directory,date,model:plan.editorialModel,deadline:session.job.privateEditorial!.deadline}));
  for(;;){
   const job=await session.beginAttempt();
   try{await runProductionJob(job,history,runtime);}catch(error){await recordProductionFailure(job,error,runtime);}
   await saveProductionDiagnostics(job.id,runtime);
   const current=await session.readJob();
   if((resumeId&&!resumeCorrected)||current.state!=='queued')break;
   const next=Date.parse(current.nextProductionAttemptAt??''),remaining=Date.parse(current.privateEditorial!.deadline)-Date.now();
   if(!Number.isFinite(next)||remaining<=0)break;
   // Retry transient failures on the same job during its private session.
   while(Date.now()<next&&!signal.aborted)await new Promise<void>(resolve=>setTimeout(resolve,Math.min(1000,next-Date.now())));
   signal.throwIfAborted();
  }
  const current=await session.readJob(),after=await baseline(),scheduleAfter=sha(await readFile('config/tg/daily-agent.json','utf8'));
  await writeFile(path.join(session.directory,`isolation-result${isolationSuffix}.json`),JSON.stringify({ordinaryStateUnchanged:before===after,scheduleUnchanged:sha(planText)===scheduleAfter,privateJobAbsentFromDatabase:!(await TgRunModel.exists({_id:session.job.id})),databaseWriteCommands,state:current.state},null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({event:'private_editorial_finished',jobId:current.id,state:current.state,directory:session.directory,issues:current.issues}));
  if(current.state!=='editorial_ready')process.exitCode=1;
 }finally{clearInterval(priority);process.removeListener('SIGTERM',cancel);process.removeListener('SIGINT',cancel);await session.release();}
}
main().catch(error=>{console.error(JSON.stringify({event:'private_editorial_stopped',issue:error instanceof Error?error.message:'Errore privato'}));process.exitCode=1;}).finally(()=>mongoose.disconnect());
