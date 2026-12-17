import {resumeEditorialJob} from '../../src/lib/tg/store';
/** Daily production controller. No secrets in this file or its status output.
 * The existing application runtime loads its own .env.local normally. */
import { readFile, mkdir, writeFile, rename, symlink, readlink, unlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseAgentSchedule, agentCalendar, agentDecision, type DailyAgentSchedule } from '../../src/lib/tg/agent-schedule';
import { parseProduct } from '../../src/lib/tg/config';
import { localEditionDate, sourceBasedDailyProduct } from '../../src/lib/tg/schedule';
import {prepareSourceBasedJournal} from '../../src/lib/tg/source-based-journal';
import {SOURCE_BASED_GENERATION} from '../../src/lib/tg/narrative-policy';
import { alex2ConfigStatus } from '../../src/lib/tg/alex2-config';
import { alex2SynthesisVerified } from '../../src/lib/tg/alex2-proof';
import {macProductionStage} from '../../src/lib/tg/mac-production-stage';
import {exhaustedDailyRecovery} from '../../src/lib/tg/technical-retry';
import {blockedReleaseStoryPlan,releaseCopyCorrectionPlan} from '../../src/lib/tg/release-freshness';
import {canFinalizeDailyRelease} from '../../src/lib/tg/release-completion';

class DailyAgentStop extends Error {}
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
const stateDir=path.join(root,'.daily-agent');
const args=process.argv.slice(2),command=args[0]??'status';
const dryRun=args.includes('--dry-run');
const recoveryArgs=args.filter(arg=>arg.startsWith('--retry-openai=')||arg.startsWith('--resume-interrupted=')||arg.startsWith('--recover-release='));
const [recoveryFlag,recoveryJob]=recoveryArgs[0]?.split('=')??[];
const creditTopUpConfirmed=args.includes('--resume-after-credit-topup');
const schemaFixConfirmed=args.includes('--resume-after-schema-fix');
const budgetChangeConfirmed=args.includes('--resume-after-budget-change');
const editorialPatchFile=args.find(a=>a.startsWith('--editorial-patch='))?.slice('--editorial-patch='.length);
const output=(value:unknown)=>console.log(JSON.stringify(value,null,2));
const env={...process.env};
const now=new Date();
async function writeState(name:string,value:unknown){
  await mkdir(stateDir,{recursive:true,mode:0o700});
  const file=path.join(stateDir,name),temporary=file+`.${process.pid}.partial`;
  await writeFile(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(temporary,file);
}
async function localState(name:string){try{return JSON.parse(await readFile(path.join(stateDir,name),'utf8'));}catch{return undefined;}}
async function spawnCommand(file:string,argv:string[],options:{inherit?:boolean;environment?:NodeJS.ProcessEnv}={}){
  return new Promise<{code:number;stdout:string}>(resolve=>{
    const child=spawn(file,argv,{cwd:root,env:options.environment??env,stdio:['ignore',options.inherit?'inherit':'pipe',options.inherit?'inherit':'ignore']});
    let stdout='';child.stdout?.on('data',chunk=>{stdout=(stdout+String(chunk)).slice(-30000);});
    child.once('error',()=>resolve({code:1,stdout:''}));child.once('close',code=>resolve({code:code??1,stdout}));
  });
}
async function database(){const {connectToDatabase}=await import('../../src/lib/mongodb');await connectToDatabase();}
async function effectivePlan(plan:DailyAgentSchedule){
  const {TgEditionModel}=await import('../../src/models/tg/TgEdition');
  await database();
  const saved=await TgEditionModel.findOne({edition:plan.product.edition}).lean();
  if(!saved)throw new DailyAgentStop('Configurazione Daily esistente non trovata: non creare un database sostitutivo');
  return {...plan,product:parseProduct(saved.product)};
}
async function commissionedPlan(plan:DailyAgentSchedule,id:string){
  if(!/^[a-f0-9]{24}$/u.test(id))throw new DailyAgentStop('Commissione non valida');
  const {TgRunModel}=await import('../../src/models/tg/TgRun');
  await database();const saved=await TgRunModel.findById(id).select('+commissioning').lean().orFail();
  if(saved.commissioning?.kind!=='first-mac-cycle'||saved.edition!==plan.product.edition||saved.date!==localEditionDate(now,plan.product.timezone))throw new DailyAgentStop('Commissione odierna esplicita non trovata');
  return {...plan,product:parseProduct(saved.product)};
}
function runtimeReadiness(){return {
  researchAIConfigured:Boolean(process.env.OPENAI_API_KEY),databaseConfigured:Boolean(process.env.MONGODB_URI),
  approvedVoiceConnected:alex2SynthesisVerified(),
  voiceConfiguration:alex2ConfigStatus(),
  voiceReason:'Percorso Alex 2 implementato; prova reale API e master completo da verificare con daily:voice. Nessun cambio di voce automatico.',
  workTaskVerified:false,
  workReason:'Task ChatGPT Work da creare nella UI desktop con il prompt docs/tg/cdaily-work-publication-task.md. Il tool non crea né verifica task Work nella UI.',
};}
function validDate(value:string){return /^\d{4}-\d{2}-\d{2}$/u.test(value)&&Number.isFinite(Date.parse(value+'T12:00:00Z'))&&new Date(value+'T12:00:00Z').toISOString().slice(0,10)===value;}
async function main(){
  if(recoveryFlag&&(recoveryArgs.length!==1||!/^[a-f0-9]{24}$/u.test(recoveryJob??'')||recoveryArgs[0]!==`${recoveryFlag}=${recoveryJob}`||!['preflight','tick'].includes(command)||args.includes('--resume-editorial')||args.some(arg=>arg.startsWith('--commission='))))throw new DailyAgentStop('La ripresa straordinaria richiede il job esplicito e il produttore Mac');
  if(budgetChangeConfirmed&&(command!=='run'||!args.includes('--resume-editorial')))throw new DailyAgentStop('La modifica del budget richiede run --resume-editorial --resume-after-budget-change');
  if(schemaFixConfirmed&&(command!=='run'||!args.includes('--resume-editorial')))throw new DailyAgentStop('La correzione dello schema richiede run --resume-editorial --resume-after-schema-fix');
  if(creditTopUpConfirmed&&(command!=='run'||!args.includes('--resume-editorial')))throw new DailyAgentStop('La ricarica confermata richiede run --resume-editorial --resume-after-credit-topup');
  if(editorialPatchFile&&recoveryFlag!=='--recover-release'&&(command!=='run'||!args.includes('--resume-editorial')))throw new DailyAgentStop('La patch richiede una ripresa editoriale esplicita');
  const configured=parseAgentSchedule(JSON.parse(await readFile(path.join(root,'config/tg/daily-agent.json'),'utf8')));
  if(command==='plan')return output({source:'config/tg/daily-agent.json (preview)',plan:configured,calendar:agentCalendar(configured,now),runtime:runtimeReadiness()});
  if(command==='configure'){
    if(dryRun)return output({action:'configure',plan:configured});
    await database();const {TgEditionModel}=await import('../../src/models/tg/TgEdition');
    const current=await TgEditionModel.findOne({edition:configured.product.edition}).lean().orFail();
    const fields=['productionTime','productionMode','productionStandard','editorialProfile','editorialMode','publicationDriver','siteFirst','enabled','automatic','textReviewMode'] as const;
    // Older newsroom and publisher builds still need the stored field to read
    // the product. The open Daily slot never uses it as a release time.
    const product=parseProduct({...current.product,...Object.fromEntries(fields.map(k=>[k,configured.product[k]])),publishTime:configured.product.publishTime??current.product.publishTime});
    const result=await TgEditionModel.updateOne({_id:current._id,revision:current.revision},{$set:{product,updatedAt:now},$inc:{revision:1}});
    if(result.modifiedCount!==1)throw new DailyAgentStop('Configurazione cambiata durante il salvataggio');
    return output({configured:true,edition:product.edition,productionTime:product.productionTime,publishTime:configured.product.publishTime,timezone:product.timezone,publicationDriver:configured.publicationDriver,productionMode:product.productionMode??'full',editorialMode:product.editorialMode??'agent-reviewed'});
  }
  if(command==='install'||command==='uninstall'||command==='persist'){
    if(command!=='uninstall'&&configured.productionDriver==='launchd'&&configured.product.productionMode==='full')throw new DailyAgentStop('Per il produttore completo usare npm run daily:mac -- install');
    if(process.platform!=='darwin'||process.getuid===undefined)throw new DailyAgentStop('Questo installer è per macOS launchd; usare il contratto Work o un timer sul render host negli altri ambienti');
    const label='me.conclavia.daily-production',service=`gui/${process.getuid()}/${label}`,plist=path.join(stateDir,label+'.plist');
    const loginPath=path.join(os.homedir(),'Library','LaunchAgents',label+'.plist');
    if(dryRun)return output({action:command,service,plist,loginPath,productionTime:configured.product.productionTime,timezone:configured.product.timezone});
    if(command==='persist'){
      const loaded=await spawnCommand('/bin/launchctl',['print',service]);
      if(loaded.code!==0)throw new DailyAgentStop('Caricare e verificare install prima di abilitarlo al login');
      await mkdir(path.dirname(loginPath),{recursive:true,mode:0o700});
      try{await symlink(plist,loginPath);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
      if(await readlink(loginPath)!==plist)throw new DailyAgentStop('Registrazione login esistente diversa: non verrà sostituita');
      await writeState('installation.json',{installed:true,at:now.toISOString(),service,plist,loginPath,persistentAcrossLogin:true,workTaskVerified:false});
      return output({installed:true,persistentAcrossLogin:true,service,loginPath});
    }
    if(command==='uninstall'){
      const result=await spawnCommand('/bin/launchctl',['bootout',service]);
      if(result.code!==0)throw new DailyAgentStop('Timer non scaricato: verificare launchctl prima di dichiararlo disattivato');
      try{if(await readlink(loginPath)===plist)await unlink(loginPath);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
      await writeState('installation.json',{installed:false,at:now.toISOString(),service});return output({installed:false,service});
    }
    const x=(s:string)=>s.replace(/&/gu,'&amp;').replace(/</gu,'&lt;').replace(/>/gu,'&gt;').replace(/"/gu,'&quot;');
    await mkdir(stateDir,{recursive:true,mode:0o700});
    const argv=[process.execPath,'--conditions=react-server','--import','tsx','--env-file-if-exists=.env.local',path.join(root,'scripts/tg/daily-agent.ts'),'tick'];
    // Calendar checks every minute, including waking from sleep. The actual
    // Europe/Rome window is decided in code, independently of the Mac's zone.
    const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>${label}</string><key>ProgramArguments</key><array>${argv.map(v=>`<string>${x(v)}</string>`).join('')}</array><key>WorkingDirectory</key><string>${x(root)}</string><key>EnvironmentVariables</key><dict><key>PATH</key><string>${x(process.env.PATH??'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin')}</string></dict><key>RunAtLoad</key><true/><key>StartCalendarInterval</key><dict/><key>StandardOutPath</key><string>${x(path.join(stateDir,'scheduler.log'))}</string><key>StandardErrorPath</key><string>${x(path.join(stateDir,'scheduler-error.log'))}</string></dict></plist>\n`;
    const existing=await spawnCommand('/bin/launchctl',['print',service]);
    if(existing.code===0)return output({installed:true,alreadyLoaded:true,service,installation:await localState('installation.json')});
    await writeFile(plist,xml,{mode:0o600});
    const loaded=await spawnCommand('/bin/launchctl',['bootstrap',`gui/${process.getuid()}`,plist]);
    const checked=await spawnCommand('/bin/launchctl',['print',service]);
    if(loaded.code!==0||checked.code!==0)throw new DailyAgentStop('launchd non ha confermato il timer; nessuna schedulazione dichiarata attiva');
    const receipt={installed:true,at:now.toISOString(),service,plist,persistentAcrossLogin:false,workTaskVerified:false};
    await writeState('installation.json',receipt);return output(receipt);
  }
  if(command==='recovery-status'){
    // A small, read-only projection for the independent LaunchAgent. Never
    // report a configured fallback as proof that Mongo or a lease is healthy.
    const plan=await effectivePlan(configured),decision=agentDecision(plan,now);
    const {TgRunModel}=await import('../../src/models/tg/TgRun');
    const job=await TgRunModel.findOne({edition:plan.product.edition,date:decision.date})
      .select('state product revision leaseUntil publicationLeaseUntil nextProductionAttemptAt review.bundleSha256 sitePublication.bundleSha256').lean();
    const product=job?.product??plan.product;
    const current=plan.product.enabled&&sourceBasedDailyProduct(plan.product)&&sourceBasedDailyProduct(product)&&product.enabled
      &&plan.product.timezone==='Europe/Rome'&&product.timezone===plan.product.timezone;
    return output({date:decision.date,due:decision.due,automatic:current,state:job?.state??'missing',revision:job?.revision,
      leased:[job?.leaseUntil,job?.publicationLeaseUntil].some(until=>until!=null&&!(until<now)),
      deferred:job?.nextProductionAttemptAt!=null&&!(Date.parse(job.nextProductionAttemptAt)<=now.getTime()),
      receipt:!!job?.sitePublication,publicationKey:job?.sitePublication?.bundleSha256===job?.review?.bundleSha256?job?.sitePublication?.bundleSha256:undefined});
  }
  if(command==='status'){
    let plan=configured,databaseStatus='unavailable';
    try{plan=await effectivePlan(configured);databaseStatus='connected';}catch{}
    const service=process.platform==='darwin'&&process.getuid?`gui/${process.getuid()}/me.conclavia.daily-production`:undefined;
    const loaded=service?(await spawnCommand('/bin/launchctl',['print',service])).code===0:false;
    const controller=databaseStatus==='connected'?(await (await import('../../src/lib/tg/runtime-readiness')).productionRuntime()).controller:undefined;
    const {TgRunModel}=await import('../../src/models/tg/TgRun');
    const current=databaseStatus==='connected'?await TgRunModel.findOne({edition:plan.product.edition,date:localEditionDate(now,plan.product.timezone)}).select('date state issues editorialRecovery product.productionMode product.editorialMode product.textReviewMode sitePublication.bundleSha256 review.bundleSha256').lean():undefined;
    const decision=agentDecision(plan,now);
    const {publishTime,...product}=plan.product;
    const visiblePlan=decision.slot.scheduledAt?{...plan,product:{...product,publishTime}}:{...plan,product};
    const editorialModels=sourceBasedDailyProduct(plan.product)
      ?{selection:SOURCE_BASED_GENERATION.selection.model,writer:SOURCE_BASED_GENERATION.writer.model}:undefined;
    return output({at:now.toISOString(),database:databaseStatus,plan:visiblePlan,editorialModels,calendar:agentCalendar(plan,now),decision,
      currentEdition:current?{id:current._id.toString(),date:current.date,state:current.state,issues:current.issues,mode:current.product.productionMode,editorialMode:current.product.editorialMode,textReviewMode:current.product.textReviewMode,editorialRecovery:current.editorialRecovery,
        approvalKey:current.product.editorialMode==='source-based'?current.review?.bundleSha256:undefined,
        websiteKey:current.sitePublication?.bundleSha256===current.review?.bundleSha256?current.sitePublication?.bundleSha256:undefined}:undefined,
      timer:{scope:'local',loaded,installation:await localState('installation.json'),lastTick:await localState('last-tick.json'),lastProduction:await localState('last-production.json'),lastError:await localState('last-error.json')},runtime:{...runtimeReadiness(),productionController:controller}});
  }
  if(!['tick','run','publish','package','channels','preflight'].includes(command))throw new DailyAgentStop('Comandi: plan, status, configure, install, persist, uninstall, tick, run, package, channels, preflight, publish. Aggiungere --dry-run per anteprima senza effetti.');
  let plan=configured;
  if(!dryRun)plan=await effectivePlan(configured);
  if(command==='tick'&&!dryRun&&args.includes('--heartbeat-only')){
    // A terminal preflight can race a new revision. An idle heartbeat must
    // never fall through to a live production command without its render host.
    const {TgControllerModel}=await import('../../src/models/tg/TgController');
    await TgControllerModel.updateOne({key:'daily-production'},{$set:{heartbeatAt:now,mode:plan.product.productionMode??'full',driver:'launchd'}},{upsert:true});
    return output({action:'heartbeat'});
  }
  const commissioned=args.find(a=>a.startsWith('--commission='))?.slice(13);
  if(commissioned&&!dryRun){if(!['preflight','tick','run'].includes(command))throw new DailyAgentStop('Comando non previsto per la commissione');plan=await commissionedPlan(plan,commissioned);}
  const {TgRunModel}=await import('../../src/models/tg/TgRun');
  const {serializeJob}=await import('../../src/lib/tg/store');
  const query=dryRun?undefined:TgRunModel.findOne({edition:plan.product.edition,date:localEditionDate(now,plan.product.timezone)});
  if(command==='preflight')query?.select('+publicationLeaseUntil');
  const existing=await query?.lean();
  const jobForPreflight=existing?serializeJob(existing):undefined;
  const decision=agentDecision(plan,now,jobForPreflight),requested=args.find(a=>a.startsWith('--date='))?.slice(7)??'today';
  const date=requested==='today'?localEditionDate(now,plan.product.timezone):requested;
  if(!validDate(date)||date!==decision.date)throw new DailyAgentStop('Il runner opera solo sull’edizione di oggi nel fuso configurato; nessuna notizia riciclata o produzione retrodatata');
  if(dryRun)return output({action:command,date,decision,mutation:false,runtime:runtimeReadiness()});
  const followUpPatch=recoveryFlag==='--recover-release'&&editorialPatchFile?JSON.parse(await readFile(path.resolve(root,editorialPatchFile),'utf8')):undefined;
  if(recoveryJob&&(jobForPreflight?.id!==recoveryJob||!(recoveryFlag==='--recover-release'?(releaseCopyCorrectionPlan(jobForPreflight,now,true,followUpPatch)
    ??(!followUpPatch&&blockedReleaseStoryPlan(jobForPreflight,now)))
    :exhaustedDailyRecovery(jobForPreflight,now,recoveryFlag==='--resume-interrupted'?'interrupted':'openai'))))throw new DailyAgentStop('Job odierno non idoneo alla ripresa richiesta');
  const automaticReleaseRecovery=!recoveryJob&&!commissioned&&process.env.TG_MEDIA_REVIEW_MODE==='ai'
    &&(command==='preflight'||command==='tick')&&jobForPreflight
    &&(blockedReleaseStoryPlan(jobForPreflight,now)||releaseCopyCorrectionPlan(jobForPreflight,now));
  if(command==='preflight'){
    const {productionRuntime,readinessWithRuntime}=await import('../../src/lib/tg/runtime-readiness');
    const {publicationControl}=await import('../../src/lib/tg/newsroom');
    const runtime=await productionRuntime();
    const job=jobForPreflight;
    const pending=(recoveryJob||automaticReleaseRecovery)&&job?{...job,state:'researching' as const}:job;
    return output({at:now.toISOString(),edition:plan.product.edition,mode:job?.product.productionMode??plan.product.productionMode??'full',decision,
      sourceBased:sourceBasedDailyProduct(job?.product??plan.product),
      automaticSite:sourceBasedDailyProduct(plan.product)&&plan.product.enabled&&plan.product.timezone==='Europe/Rome'
        &&(!job||job.product.enabled&&sourceBasedDailyProduct(job.product)&&job.product.timezone===plan.product.timezone),
      stage:macProductionStage(plan.product,pending,now),currentEdition:job?{
        id:job.id,date:job.date,state:job.state,textReviewMode:job.product.textReviewMode,issues:job.issues,
        leased:[existing?.leaseUntil,existing?.publicationLeaseUntil].some(until=>until!=null&&!(until<now)),
        nextProductionAttemptAt:job.nextProductionAttemptAt,retryable:job.technicalFailure?.retryable===true,
        receipt:!!job.sitePublication,approvalKey:job.review?.bundleSha256,websiteKey:job.sitePublication?.bundleSha256,
      }:undefined,
      runtime,readiness:readinessWithRuntime(plan.product,runtime),distribution:await publicationControl(),mutations:false,providerGeneration:false});
  }
  if(command==='channels'){
    const {checkChannels}=await import('../../src/lib/tg/channel-checks');
    return output({edition:plan.product.edition,checks:await checkChannels(plan.product),generation:false,publication:false});
  }
  await writeState('last-tick.json',{at:now.toISOString(),command,date,reason:decision.reason});
  if(command==='tick'||command==='run'){
    const {TgControllerModel}=await import('../../src/models/tg/TgController');
    await TgControllerModel.updateOne({key:'daily-production'},{$set:{heartbeatAt:now,mode:plan.product.productionMode??'full',driver:'launchd'}},{upsert:true});
    if(!decision.due)return output({action:'skipped',date,reason:decision.reason});
    if(!plan.product.automatic||plan.product.publicationDriver!=='chatgpt-work'||plan.product.productionStandard!=='cdaily-v1')throw new DailyAgentStop('Configurazione non autonoma CDaily/Work: applicare il piano deliberato prima di avviare la produzione');
    // A terminal/waiting edition needs only the controller heartbeat. Keep
    // provider prerequisites on paths that actually create or resume work.
    if(existing&&!recoveryJob&&!automaticReleaseRecovery&&!args.includes('--resume-editorial')
      &&!['queued','researching','writing','verifying','voicing','rendering','reviewing'].includes(existing.state)){
      if(existing.product.productionStandard!=='cdaily-v1'||existing.product.publicationDriver!=='chatgpt-work')throw new DailyAgentStop('Edizione esistente con un altro contratto: non sovrascrivere o pubblicare automaticamente');
      return output({action:'existing',job:existing._id.toString(),date,state:existing.state,issues:existing.issues});
    }
    const finalizeRelease=process.env.TG_MEDIA_REVIEW_MODE==='ai'&&!recoveryJob&&!automaticReleaseRecovery
      &&!args.includes('--resume-editorial')&&jobForPreflight&&canFinalizeDailyRelease(jobForPreflight,new Date());
    if(!process.env.OPENAI_API_KEY&&!finalizeRelease)throw new DailyAgentStop('Ricerca AI non configurata; nessuna sintesi o pubblicazione avviata');
    const {queueEdition}=await import('../../src/lib/tg/store');
    const run=existing??await queueEdition(plan.product,now,date);
    const id=run._id.toString();
    // Frozen edition settings are never overwritten by a later GUI change.
    if(run.product.productionStandard!=='cdaily-v1'||run.product.publicationDriver!=='chatgpt-work')throw new DailyAgentStop('Edizione esistente con un altro contratto: non sovrascrivere o pubblicare automaticamente');
    if(args.includes('--resume-editorial')){
      if(command!=='run')throw new DailyAgentStop('La ripresa editoriale richiede run');
      const patch=editorialPatchFile?JSON.parse(await readFile(path.resolve(root,editorialPatchFile),'utf8')):undefined;
      await resumeEditorialJob(id,now,{creditTopUpConfirmed,schemaFixConfirmed,budgetChangeConfirmed,patch});
      run.state='queued';
    }
    // queueEdition may reconcile a concurrently completed edition.
    if(!recoveryJob&&!automaticReleaseRecovery&&!['queued','researching','writing','verifying','voicing','rendering','reviewing'].includes(run.state))return output({action:'existing',job:id,date,state:run.state,issues:run.issues});
    if(command==='tick'&&!commissioned&&!recoveryJob&&!automaticReleaseRecovery&&sourceBasedDailyProduct(plan.product)
      &&run.state==='queued'&&run.attempts===0&&process.env.TG_MEDIA_REVIEW_MODE==='ai'){
      // Publication leases and manual commissions are hidden on ordinary reads.
      const fresh=await TgRunModel.findOne({_id:run._id,state:'queued',attempts:0,revision:0,
        publicationOwner:{$exists:false},publicationLeaseUntil:{$exists:false},commissioning:{$exists:false}}).lean();
      if(fresh)await prepareSourceBasedJournal(id,fresh,now);
    }
    const controllerBeat=setInterval(()=>void TgControllerModel.updateOne({key:'daily-production'},{$set:{heartbeatAt:new Date(),driver:'launchd',mode:plan.product.productionMode??'full'}}).catch(()=>undefined),30000);
    let result:{code:number;stdout:string};
    try{result=await spawnCommand(process.execPath,['--conditions=react-server','--import','tsx','scripts/tg/worker.ts','--once',`--job=${id}`,'--no-schedule','--no-publish','--approved-daily',...(finalizeRelease?['--finalize-release']:[]),...(recoveryFlag?[recoveryFlag]:[]),...(followUpPatch?['--editorial-patch='+path.resolve(root,editorialPatchFile!)]:[])],{inherit:true,environment:{...env,...(plan.editorialModel?{PODCAST_OPENAI_MODEL:plan.editorialModel,TG_RESEARCH_MODEL:plan.editorialModel}:{}),TG_WORKER_ENABLED:'true',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',TG_AUTOMATIC_REVIEW_ENABLED:'true',...(args.includes('--resume-editorial')?{TG_EDITORIAL_ONLY:'true',PODCAST_SPEECH_ENABLED:'false',TG_PUBLISH_ENABLED:'false'}:{})}});}
    finally{clearInterval(controllerBeat);}
    const latest=await TgRunModel.findById(id).lean().orFail();
    const job=serializeJob(latest);
    const report={at:new Date().toISOString(),date,job:id,state:job.state,issues:job.issues,attempts:job.attempts,workerExitCode:result.code};
    await TgControllerModel.updateOne({key:'daily-production'},{$set:{lastDate:date,lastState:job.state,lastFinishedAt:new Date()}});
    await writeState('last-production.json',report);return output(report);
  }
  const record=await TgRunModel.findOne({edition:plan.product.edition,date}).lean();
  if(!record)throw new DailyAgentStop('Edizione non ancora creata: non pubblicare altri video al suo posto');
  const job=serializeJob(record);
  if(job.product.publicationDriver!=='chatgpt-work')throw new DailyAgentStop('Questa edizione non appartiene al publisher Work');
  const {auditIsCurrent,approvalIsBound}=await import('../../src/lib/tg/review');
  if(command==='package'){
    if(!auditIsCurrent(job,now))throw new DailyAgentStop('Testo non verificato o controllo scaduto: pacchetto social non esportabile');
    const {loadPublishedHistory}=await import('../../src/lib/tg/history');
    const {freshnessIsCurrent}=await import('../../src/lib/tg/freshness');
    if(!freshnessIsCurrent(job,now,await loadPublishedHistory(job.edition,job.date,now)))throw new DailyAgentStop('Archivio delle uscite cambiato: ricontrollare il testo prima di esportarlo');
    const {saveEditionTexts}=await import('../../src/lib/tg/edition-text-files');
    return output({job:job.id,date,state:job.state,approvedForPublication:approvalIsBound(job),...await saveEditionTexts(job)});
  }
  if(job.state==='published')return output({job:job.id,date:job.date,state:'published',alreadyPublished:true,deliveries:job.deliveries});
  if(process.env.TG_PUBLISH_ENABLED!=='true')throw new DailyAgentStop('Invii reali disabilitati nel runtime: nessuna pubblicazione eseguita');
  if(job.product.siteFirst)throw new DailyAgentStop('Il produttore Mac carica il pacchetto sul sito dopo i controlli');
  if(!decision.due||!decision.slot.scheduledAt||now.getTime()<Date.parse(decision.slot.scheduledAt))throw new DailyAgentStop('Fuori finestra di pubblicazione Work');
  if(!['ready','publishing','published'].includes(job.state)||!auditIsCurrent(job,now)||!approvalIsBound(job))throw new DailyAgentStop('Edizione senza approvazione AI attuale e pacchetto vincolato: nessun invio');
  const {publishReadyTg}=await import('../../src/lib/tg/publishing');
  await publishReadyTg(AbortSignal.timeout(10*60000),undefined,{driver:'chatgpt-work',edition:job.edition,date:job.date,jobId:job.id});
  const updated=serializeJob(await TgRunModel.findById(job.id).lean().orFail());
  return output({job:updated.id,date:updated.date,state:updated.state,deliveries:updated.deliveries,issues:updated.issues});
}
main().catch(async(error:unknown)=>{
  // Do not echo arbitrary provider/DB errors, URLs, credentials or child env.
  const report={at:new Date().toISOString(),command,state:'blocked',issue:error instanceof DailyAgentStop?error.message:'Comando Daily non completato. Controllare status, configurazione e redazione; nessuna riuscita presunta.'};
  if(command!=='recovery-status')await writeState('last-error.json',report).catch(()=>undefined);
  output(report);process.exitCode=1;
}).finally(async()=>{const {default:mongoose}=await import('mongoose');await mongoose.disconnect();});
