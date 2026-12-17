/** Portable Mac producer. The server stores publications; Work distributes them.
 * No credentials are embedded in plists, command arguments or state receipts. */
import {readFile,writeFile,mkdir,rename,readlink,symlink,unlink,access,link,open,stat,readdir} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir} from 'node:os';
import {macRenderServer} from './mac-render-server.mjs';
import {runMacCommand,macCommandFailure} from './mac-process.mjs';
import {notifyEditorialStop} from './mac-editorial-alert.mjs';
import {handoffReviewedEdition,verifyPublicDaily} from './mac-site-handoff.mjs';
import {afterDaily,queueDailyShorts,queueDailyCovers} from './mac-after-daily.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),state=join(root,'.daily-agent'),deploy=resolve(root,'../conclavia-deploy');
const labels=['me.conclavia.daily-mongo','me.conclavia.daily-awake','me.conclavia.daily-production','me.conclavia.daily-recovery'];
const action=process.argv[2]??'status',runtime={...process.env,TG_ARTIFACT_DIR:join(root,'.tg-artifacts'),TG_RESEARCH_TRACE_DIR:join(state,'research-trace'),TG_PUBLISH_ENABLED:'false',TG_MEDIA_REVIEW_MODE:'ai',TG_EDITORIAL_ONLY:'false',TG_WORKER_ENABLED:'true',TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',PODCAST_SPEECH_ENABLED:'true',TG_AUTOMATIC_REVIEW_ENABLED:'true'};
runtime.CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS='60000';
runtime.CONCLAVIA_MONGO_COMPRESSORS='zlib';
const productionAction=['tick','run','commission','retry-openai','resume-interrupted','recover-release','complete-site-release','revalidate-site'].includes(action)
 &&!process.argv.some(arg=>arg.startsWith('--ma-quindi-proof='));
let phase='initializing',uploadContext,automaticUploadResume=false;
const nodeArgs=['--conditions=react-server','--import','tsx','--env-file-if-exists=.env.local'];
const shutdown=new AbortController();
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>shutdown.abort());
const privateState=async(name,value)=>{await mkdir(state,{recursive:true,mode:0o700});const f=join(state,name);await writeFile(f+'.partial',JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(f+'.partial',f);};
const run=(file,args,options={})=>runMacCommand(file,args,{cwd:root,env:runtime,signal:shutdown.signal,...options});
const daily=(command,...args)=>run(process.execPath,[...nodeArgs,'scripts/tg/daily-agent.ts',command,...args],{
 timeout:command==='status'||command==='preflight'||args.includes('--heartbeat-only')?45_000:0,
});
const uploadDailyWebsite=async(job,date,timeout=45*60_000,automaticResume=false)=>{
 phase='website-upload';automaticUploadResume=automaticResume;uploadContext={job,...(/^\d{4}-\d{2}-\d{2}$/u.test(date??'')?{date}:{})};
 // The deploy transport owns detached SSH workers and has a shorter teardown
 // deadline. Let it reap those descendants before the outer process is killed.
 return JSON.parse(await run(process.execPath,['bin/conclavia.mjs','daily-site','upload',`--job=${job}`],{cwd:deploy,timeout,killGraceMs:3000}));
};
async function queuedCoverJobs(){
 // Same durable markers as registeredCoverJobs(). The cover worker also
 // drains older editions and removes the last completed job from the queue.
 try{return (await readdir(join(runtime.TG_ARTIFACT_DIR,'.daily-covers'))).some(id=>/^[a-f0-9]{24}$/u.test(id));}
 catch(error){return error.code!=='ENOENT';}
}
const finishDaily=async result=>{
 // Only artwork and excerpts follow a verified Daily. A legacy environment
 // flag must never schedule a second programme on production or recovery.
 await privateState('mac-last-run.json',{at:new Date().toISOString(),...result});
 if(!result.coversReady||await queuedCoverJobs())queueDailyCovers(result,launchDailyCovers);
 if(result.coversReady&&!result.deliveryReady)queueDailyShorts(result,launchDailyShorts);
 return result;
};
function launchDailyCovers({date,publicationKey}){
 try{
  const child=spawn(process.execPath,[...nodeArgs,'scripts/tg/mac-agent.mjs','covers','--date='+date,'--publication-key='+publicationKey],
   {cwd:root,env:runtime,detached:true,stdio:'ignore'});
  child.once('error',()=>console.error('Copertine non avviate: ripresa al prossimo tick; Daily già disponibile'));
  child.unref();
 }catch{console.error('Copertine non avviate: ripresa al prossimo tick; Daily già disponibile');}
}
function launchDailyShorts({publicationKey}){
 const failed=()=>console.error('Step Short non avviato: ripresa al prossimo tick; Daily già disponibile');
 try{
  const child=spawn(process.execPath,[...nodeArgs,'scripts/tg/mac-agent.mjs','shorts','--publication-key='+publicationKey,'--delivery-pending'],
   {cwd:root,env:runtime,detached:true,stdio:'ignore'});
  child.once('error',failed);
  child.unref();
 }catch{failed();}
}
const exists=async p=>{try{await access(p);return true;}catch{return false;}};
function loaded(label){try{execFileSync('/bin/launchctl',['print',`gui/${process.getuid()}/${label}`],{stdio:'ignore'});return true;}catch{return false;}}
async function checks(){
 const binaries={};for(const name of ['ffmpeg','ffprobe','ssh'])try{execFileSync('/usr/bin/which',[name],{stdio:'ignore',env:runtime});binaries[name]=true;}catch{binaries[name]=false;}
 const {chromium}=await import('@playwright/test');
 const chrome=await exists('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
 return {mac:process.platform==='darwin',node:Number(process.versions.node.split('.')[0])>=22,...binaries,
  browser:chrome||await exists(chromium.executablePath()),chrome,privateEnvironment:await exists(join(root,'.env.local')),
  ai:Boolean(runtime.OPENAI_API_KEY),voice:Boolean(runtime.ELEVENLABS_API_KEY&&runtime.TG_IT_ELEVENLABS_VOICE_ID),deployment:await exists(join(deploy,'conclavia.config.json'))};
}
async function status(){
 const prerequisites=await checks();let plan;
 try{plan=JSON.parse(await daily('status'));}catch{plan={database:'unavailable'};}
 let latest;try{latest=JSON.parse(await readFile(join(state,'mac-last-run.json'),'utf8'));}catch{}
 let recovery;try{recovery=JSON.parse(await readFile(join(state,'mac-last-recovery.json'),'utf8'));}catch{}
 let shorts;try{shorts=JSON.parse(await readFile(join(state,'mac-last-shorts.json'),'utf8'));}catch{}
 let covers;try{covers=JSON.parse(await readFile(join(state,'mac-last-covers.json'),'utf8'));}catch{}
 // Older receipts can embed the discontinued programme. Do not rewrite the archive.
 if(latest && typeof latest==='object'){delete latest.maQuindi;delete latest.maQuindiEnabled;}
 return {host:'this-mac',prerequisites,services:Object.fromEntries(labels.map(l=>[l,loaded(l)])),database:plan.database,
  schedule:plan.plan?.product,editorialModel:plan.plan?.editorialModel,editorialModels:plan.editorialModels,
  parallelRender:runtime.TG_DAILY_PARALLEL_RENDER==='true',
  decision:plan.decision,nextStartAt:plan.calendar?.find(s=>Date.parse(s.prepareAt)>Date.now())?.prepareAt,approvedVoiceVerified:plan.runtime?.approvedVoiceConnected,currentEdition:plan.currentEdition,lastRun:latest,recovery,shorts,covers,mediaReviewMode:runtime.TG_MEDIA_REVIEW_MODE,websiteAutoPublishing:runtime.TG_MEDIA_REVIEW_MODE!=='manual',websiteUploadAfterApproval:true,socialPublishing:false};
}
async function lock(name='mac-producer.lock'){
 const file=join(state,name);await mkdir(state,{recursive:true,mode:0o700});
 const temporary=file+'.'+process.pid+'.'+randomUUID()+'.tmp';
 try{
  // Publish only a complete PID. A crash during this private write cannot
  // leave an empty canonical lock that blocks every following tick.
  await writeFile(temporary,String(process.pid),{flag:'wx',mode:0o600});
  for(let attempt=0;attempt<2;attempt++)try{
   await link(temporary,file);
   return async()=>{
    if(await readFile(file,'utf8').catch(()=>undefined)===String(process.pid))await unlink(file).catch(()=>{});
   };
  }
  catch(error){
   if(error.code!=='EEXIST')throw error;
   const prior=await open(file,'r').catch(e=>{if(e.code!=='ENOENT')throw e;});
   if(!prior)continue;
   try{
    const pid=Number(await prior.readFile('utf8'));
    if(!Number.isInteger(pid)||pid<2)throw Error('Lock produttore da controllare');
    try{
     process.kill(pid,0);
     const command=execFileSync('/bin/ps',['-p',String(pid),'-o','command='],{encoding:'utf8'});
     if(command.includes('scripts/tg/mac-agent.mjs'))return undefined;
    }catch(e){if(e.code!=='ESRCH')return undefined;}
    // Both timers may have read the same dead PID. Serialize removal on that
    // open inode, then reject a replacement installed while we were paused.
    // The kernel releases the advisory lock on close or process death.
    const mac=process.platform==='darwin';
    try{
     execFileSync(mac?'/usr/bin/lockf':'/usr/bin/flock',mac?['-s','-t','0','3']:['-n','-E','75','3'],
      {stdio:['ignore','ignore','ignore',prior.fd],timeout:3000});
    }catch(e){if(e.status===75)return undefined;throw e;}
    const stale=await prior.stat({bigint:true});
    const current=await stat(file,{bigint:true}).catch(e=>{if(e.code!=='ENOENT')throw e;});
    if(!current)continue;
    if(stale.dev!==current.dev||stale.ino!==current.ino)return undefined;
    await unlink(file);
   }finally{await prior.close();}
  }
  return undefined;
 }finally{await unlink(temporary).catch(()=>{});}
}
async function handoffDailyCovers(job){
 phase='website-covers';
 try{return JSON.parse(await run(process.execPath,['bin/conclavia.mjs','daily-site','covers',...(job?['--job='+job]:[])],{cwd:deploy,timeout:4*60_000}));}
 catch{return {state:'covers-pending',reason:'Handoff copertine da ritentare al prossimo tick'};}
}
async function produceEdition(decision,extra){
 let renderer;
 const editorial=decision.stage==='editorial',releaseCheck=decision.stage==='release',finalizing=decision.stage==='finalize';
 try{
   const prereq=await checks();
   const required=finalizing?['mac','node','privateEnvironment']:editorial||releaseCheck?['mac','node','privateEnvironment','ai']:Object.keys(prereq).filter(k=>k!=='chrome');
   if(required.some(k=>!prereq[k]))throw Error('Prerequisiti Mac incompleti: eseguire daily:mac doctor');
   if(decision.stage==='media'){
    phase='identity';await run(process.execPath,['scripts/tg/check-video-identity.mjs'],{timeout:45_000});
    phase='render-host';renderer=await macRenderServer();
   }
   const env={...runtime,...(editorial?{TG_EDITORIAL_ONLY:'true',PODCAST_SPEECH_ENABLED:'false'}:renderer?{TG_RENDER_ORIGIN:renderer.origin,TG_DAILY_RENDER_SHA256:renderer.sha256,TG_RENDER_PATH:'/__cdaily-render__/',...(prereq.chrome?{TG_CHROME_CHANNEL:'chrome'}:{})}:{})};
   // The runner owns bounded provider calls and budgets. The admission cutoff
   // must not kill a job already running or approved for private media.
   phase=finalizing?'release-finalize':releaseCheck?'release-check':'production';
   const watch=decision.sourceBased&&action==='tick'&&phase==='production'
    ?(await import('./mac-production-watch.mjs')).watchProduction(decision.decision.date):undefined;
   try{
    await run(process.execPath,[...nodeArgs,'scripts/tg/daily-agent.ts','tick',...extra],
     {env,inherit:true,...(watch?{signal:AbortSignal.any([shutdown.signal,watch.signal])}:{})});
   }finally{watch?.stop();}
 }finally{await renderer?.close();}
}
async function tick(commission=false,recoveryArg,patchArg){
 const release=await lock();if(!release)return {state:'already-running'};
 try{
  let extra=recoveryArg?[recoveryArg,...(patchArg?[patchArg]:[])]:[];
  if(commission){phase='commission';const receipt=JSON.parse(await run(process.execPath,[...nodeArgs,'scripts/tg/commission-today.ts','--confirm']));extra=[`--commission=${receipt.jobId}`];}
  const morning=action==='tick'?await import('./mac-publication.mjs'):undefined;
  const read=async()=>{
   phase='preflight';
   const inspect=async()=>JSON.parse(await daily('preflight',...extra));
   return morning?morning.readMorningPlan(inspect,shutdown.signal):inspect();
  };
  const decision=await read();
  if(!decision.decision?.due)return {state:'skipped',reason:decision.decision?.reason};
  const fallback=process.argv.find(arg=>arg.startsWith('--recovery-date='));
  if(fallback&&(fallback!=='--recovery-date='+decision.decision.date||!decision.automaticSite))return {state:'skipped',reason:'recovery-out-of-scope'};
  if(morning&&decision.sourceBased&&!decision.automaticSite)return {state:'skipped',reason:'automatic-site-disabled'};
  if(morning&&decision.sourceBased&&['media','upload','published'].includes(decision.stage)){
   const date=decision.decision.date;
   if(decision.stage==='published')await daily('tick','--heartbeat-only');
   const result=await morning.publishMorningEdition({first:decision,read,signal:shutdown.signal,
    produce:plan=>produceEdition(plan,['--date='+date]),
    upload:job=>uploadDailyWebsite(job,date,45*60_000,true),
   });
   if(result.state==='website-published')return await finishDaily(result);
   return result;
  }
  if(['waiting','stopped','published'].includes(decision.stage)){
   // Keep the controller heartbeat visible while idle. tick sees the existing
   // terminal/paused job and never claims it or creates a second edition.
   await daily('tick','--heartbeat-only');
   if(decision.stage==='published'){
    const confirmed=await verifyPublicDaily(decision.decision.date,fetch,{expectedKey:decision.sourceBased?decision.currentEdition?.websiteKey:undefined,checkDelivery:true});
    if(confirmed.state!=='website-published')return {...confirmed,videoUploaded:true};
    return await finishDaily({...confirmed,videoUploaded:true});
   }
   return {state:decision.currentEdition?.state,date:decision.decision.date,issues:decision.currentEdition?.issues??[],awaitingTextApproval:decision.stage==='waiting'&&decision.currentEdition?.textReviewMode==='manual',videoUploaded:false};
  }
  // An approved package needs only the website transfer. Do not require
  // provider credentials or start production/rendering again for this stage.
  const editorial=decision.stage==='editorial';
  let produced;
  if(decision.stage!=='upload'){
   await produceEdition(decision,extra);
   try{produced=JSON.parse(await readFile(join(state,'last-production.json'),'utf8'));}catch{}
  }
  const current=JSON.parse(await daily('status')).currentEdition;
  if(editorial||current?.state==='editorial_ready'){
   // A tick can find an existing blocked/ready job without writing a receipt.
   // Read today's DB record instead of presenting yesterday's local result.
   return {state:current?.state??'editorial-result-unavailable',date:decision.decision.date,awaitingTextApproval:current?.state==='editorial_ready'&&current.textReviewMode==='manual',videoUploaded:false};
  }
  // The preparer and receiver both validate the ready job's frozen package.
  const transfer=await handoffReviewedEdition({current,date:decision.decision.date,
   upload:jobId=>uploadDailyWebsite(jobId,decision.decision.date,45*60_000,true)
  });
  if(transfer.state==='website-published'){
   const confirmed=await verifyPublicDaily(transfer.date,fetch,{expectedKey:current?.approvalKey,checkDelivery:true});
   if(confirmed.state!=='website-published')return {...transfer,...confirmed,workerState:produced?.state};
   return await finishDaily({...transfer,...confirmed,workerState:produced?.state});
  }
  return {...transfer,workerState:produced?.state};
 }finally{await release();}
}
async function install(recoveryOnly=false){
 if(process.platform!=='darwin'||!process.getuid)throw Error('Installer macOS richiesto');
 const prereq=await checks();if(Object.entries(prereq).some(([k,v])=>k!=='chrome'&&!v))return {installed:false,prerequisites:prereq};
 if(!recoveryOnly)await run(process.execPath,['bin/conclavia.mjs','daily-editorial','pause'],{cwd:deploy});
 const launch=join(homedir(),'Library/LaunchAgents');await mkdir(launch,{recursive:true});await mkdir(state,{recursive:true,mode:0o700});
 const escape=s=>String(s).replace(/[&<>"']/gu,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const programs=[['/usr/bin/ssh','-N','-T','-o','BatchMode=yes','-o','ExitOnForwardFailure=yes','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3','mongo-tunnel'],['/usr/bin/caffeinate','-s'],[process.execPath,...nodeArgs,'scripts/tg/mac-agent.mjs','tick'],[process.execPath,'scripts/tg/mac-recovery.mjs']];
 let schedule;
 if(recoveryOnly&&(!loaded(labels[2])||await readlink(join(launch,labels[2]+'.plist'))!==join(state,labels[2]+'.plist')))throw Error('LaunchAgent Daily principale non verificato');
 for(const [index,label] of labels.entries()){
  if(recoveryOnly&&index!==3)continue;
  const file=join(state,label+'.plist'),link=join(launch,label+'.plist');
  if(index===3){
   const target=await readlink(link).catch(error=>{if(error.code!=='ENOENT')throw error;});
   const existing=await readFile(file,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
   if(target&&target!==file||existing!==undefined&&(!existing.includes('Managed by Conclavia Daily Mac')||!existing.includes('<string>'+label+'</string>'))||loaded(label)&&(!target||!existing))throw Error('LaunchAgent di recupero preesistente non riconosciuto');
  }
  try{const previous=await readlink(link);if(previous!==file){const contents=await readFile(previous,'utf8');if(!contents.includes('Managed by Conclavia Daily Mac')||!contents.includes(`<string>${label}</string>`))throw Error('LaunchAgent preesistente non riconosciuto');if(loaded(label))await run('/bin/launchctl',['bootout',`gui/${process.getuid()}/${label}`]);await unlink(link);}}catch(e){if(e.code!=='ENOENT')throw e;}
  if(loaded(label))await run('/bin/launchctl',['bootout',`gui/${process.getuid()}/${label}`]);
  if(index===2){
   const connected=JSON.parse(await daily('status'));if(connected.database!=='connected')throw Error('Prerequisiti Mongo incompleti: verificare il tunnel configurato');
   schedule=JSON.parse(await daily('configure'));
  }
  // Calendar minute zero includes 07:00. Rome time and late wakeups are
  // checked in the recovery process independently of the host's UTC offset.
  const keep=index<2?'<key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>30</integer>'
   :index===2?(await import('./mac-publication.mjs')).primaryLaunchSchedule(schedule.productionTime)
   :'<key>StartCalendarInterval</key><array>'+Array.from({length:12},(_,i)=>'<dict><key>Minute</key><integer>'+i*5+'</integer></dict>').join('')+'</array>';
  const body=`<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Comment</key><string>Managed by Conclavia Daily Mac</string><key>Label</key><string>${label}</string><key>WorkingDirectory</key><string>${escape(root)}</string><key>ProgramArguments</key><array>${programs[index].map(v=>`<string>${escape(v)}</string>`).join('')}</array><key>EnvironmentVariables</key><dict><key>PATH</key><string>${escape(process.env.PATH??'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin')}</string></dict><key>RunAtLoad</key><true/>${keep}<key>StandardOutPath</key><string>${escape(join(state,label+'.log'))}</string><key>StandardErrorPath</key><string>${escape(join(state,label+'.error.log'))}</string></dict></plist>`;
  await writeFile(file,body,{mode:0o600});for(const suffix of ['.log','.error.log']){const log=join(state,label+suffix);if(!await exists(log))await writeFile(log,'',{mode:0o600});}
  try{await symlink(file,link);}catch(e){if(e.code!=='EEXIST')throw e;}
  await run('/bin/launchctl',['bootstrap',`gui/${process.getuid()}`,file]);if(!loaded(label))throw Error('LaunchAgent non verificato');
 }
 if(recoveryOnly)return {installed:true,service:labels[3],checkAt:'07:00',timezone:'Europe/Rome',producerChanged:false};
 const receipt={installed:true,at:new Date().toISOString(),root,node:process.execPath,productionTime:schedule.productionTime,timezone:schedule.timezone,serverProducerPaused:true,services:labels};
 await privateState('mac-installation.json',receipt);return receipt;
}
async function uninstall(recoveryOnly=false){
 for(const label of [...labels].reverse()){
  if(recoveryOnly&&label!==labels[3])continue;
  const file=join(state,label+'.plist'),link=join(homedir(),'Library/LaunchAgents',label+'.plist');
  try{if(await readlink(link)!==file)throw Error('LaunchAgent estraneo preservato');}catch(e){if(e.code==='ENOENT')continue;throw e;}
  if(loaded(label))await run('/bin/launchctl',['bootout',`gui/${process.getuid()}/${label}`]);await unlink(link);
 }
 if(recoveryOnly)return {installed:false,service:labels[3]};
 await privateState('mac-installation.json',{installed:false,at:new Date().toISOString()});return {installed:false};
}
try{
 let result;
 const replay=process.argv.find(arg=>arg.startsWith('--ma-quindi-proof='))?.slice('--ma-quindi-proof='.length);
 if(replay!==undefined){
  if(action!=='tick'||!replay||process.argv.length!==4)throw Error('Comandi: tick --ma-quindi-proof=ARCHIVIO.json');
  const {replayMaQuindi}=await import('./ma-quindi-proof.ts');
  result=await replayMaQuindi(replay,afterDaily,verifyPublicDaily);
 }
 else if(action==='install-recovery')result=await install(true);
 else if(action==='uninstall-recovery')result=await uninstall(true);
 else if(action==='install')result=await install();
 else if(action==='uninstall')result=await uninstall();
 else if(action==='status'||action==='doctor')result=await status();
 else if(action==='ma-quindi'){
  const publicationKey=process.argv.find(arg=>arg.startsWith('--publication-key='))?.slice(18),date=process.argv.find(arg=>arg.startsWith('--date='))?.slice(7);
  if(runtime.TG_MA_QUINDI_ENABLED!=='true'||!/^[a-f0-9]{64}$/u.test(publicationKey??'')||!/^\d{4}-\d{2}-\d{2}$/u.test(date??''))throw Error('Comandi: ma-quindi --date=DATA --publication-key=CHIAVE; rubrica abilitata richiesta');
  const release=await lock('mac-ma-quindi.lock');
  if(!release)result={state:'already-running'};
  else try{
   let commandFailure;
   try{
    const confirmed=await verifyPublicDaily(date);
    if(confirmed.state!=='website-published'||confirmed.publicationKey!==publicationKey)result={state:'preparing',issue:'Conferma pubblica del Daily da ripetere al prossimo tick'};
    else{
     await privateState('mac-last-ma-quindi.json',{at:new Date().toISOString(),date,dailyPublicationKey:publicationKey,state:'preparing'});
     result=JSON.parse(await run(process.execPath,[...nodeArgs,'scripts/tg/ma-quindi.ts',date,publicationKey],{timeout:35*60_000}));
     if(!['absent','preparing','ready'].includes(result?.state)||result.date&&result.date!==date||result.dailyPublicationKey&&result.dailyPublicationKey!==publicationKey)throw Error('Ricevuta della rubrica diversa dalla release Daily');
    }
   }catch(error){commandFailure=macCommandFailure(error);result={state:'preparing',issue:'Rubrica da riprendere dal checkpoint privato'};}
   await privateState('mac-last-ma-quindi.json',{at:new Date().toISOString(),...result,date,dailyPublicationKey:publicationKey,commandFailure});
  }finally{await release();}
 }
 else if(action==='covers'){
  const publicationKey=process.argv.find(arg=>arg.startsWith('--publication-key='))?.slice(18),date=process.argv.find(arg=>arg.startsWith('--date='))?.slice(7);
  if(!/^[a-f0-9]{64}$/u.test(publicationKey??'')||!/^\d{4}-\d{2}-\d{2}$/u.test(date??''))throw Error('Comandi: covers --date=DATA --publication-key=CHIAVE');
  const release=await lock('mac-covers.lock');
  if(!release)result={state:'already-running'};
  else try{
   const confirmed=await verifyPublicDaily(date,fetch,{expectedKey:publicationKey});
   result=confirmed.state==='website-published'&&confirmed.publicationKey===publicationKey?await handoffDailyCovers():
    {state:'covers-pending',issue:'Conferma pubblica del Daily da ripetere al prossimo tick'};
   // Empty queue sweeps must not replace a completed cover receipt.
   if(result.state!=='waiting')await privateState('mac-last-covers.json',{at:new Date().toISOString(),requestedPublicationKey:publicationKey,...result});
   if(result.state==='prepared'&&result.date===date&&result.publicationKey===publicationKey
     &&result.ready?.length&&result.pending?.length===0){
    const current=await verifyPublicDaily(date,fetch,{expectedKey:publicationKey,checkDelivery:true});
    if(current.publicationKey===publicationKey&&current.coversReady&&!current.deliveryReady)
     queueDailyShorts(current,launchDailyShorts);
   }
  }finally{await release();}
 }
 else if(action==='shorts'){
  const publicationKey=process.argv.find(arg=>arg.startsWith('--publication-key='))?.slice(18);
  if(!/^[a-f0-9]{64}$/u.test(publicationKey??''))throw Error('Comandi: shorts --publication-key=CHIAVE');
  const release=await lock('mac-shorts.lock');
  if(!release)result={state:'already-running'};
  else try{
   try{
    const saved=await readFile(join(state,'mac-last-shorts.json'),'utf8').then(JSON.parse).catch(()=>undefined);
    // A freshly verified pending slot overrides an old local receipt. Deploy
    // rechecks the public slot and reuses completed media before any upload.
    result=!process.argv.includes('--delivery-pending')&&saved?.publicationKey===publicationKey&&saved.state==='shorts-ready'?{...saved,reused:true}
     :JSON.parse(await run(process.execPath,['bin/conclavia.mjs','daily-site','shorts','--publication-key='+publicationKey],{cwd:deploy,timeout:6*60_000}));
   }
   catch{result={state:'shorts-pending',publicationKey,issue:'Short da riprendere dal piano salvato; Daily già disponibile'};}
   await privateState('mac-last-shorts.json',{at:new Date().toISOString(),...result});
  }finally{await release?.();}
 }
 else if(action==='complete-site-release'){
  const jobId=process.argv.find(a=>a.startsWith('--job='))?.slice(6);
  if(!/^[a-f0-9]{24}$/u.test(jobId??''))throw Error('Comandi: complete-site-release --job=ID');
  const release=await lock();if(!release)result={state:'already-running'};
  else try{
   const recoveryFlags=['--retry-corrected-check','--resume-budget-check','--recheck-final-video','--repair-captions'].filter(flag=>process.argv.includes(flag));
   const descriptionPatch=process.argv.find(arg=>arg.startsWith('--publication-description-patch='));
   if(descriptionPatch)recoveryFlags.push(descriptionPatch);
   phase='release-completion';await run(process.execPath,[...nodeArgs,'scripts/tg/complete-site-release.ts',`--job=${jobId}`,...recoveryFlags],{inherit:true});
   const file='release-completion-'+jobId+'/result.json';result=JSON.parse(await readFile(join(state,file),'utf8'));
   if(result.state==='ready'){
    const receipt=await uploadDailyWebsite(jobId,result.date,15*60_000);
    if(receipt.published!==true)throw Error('Ricevuta sito non confermata');
    result={...result,state:'website-published',url:receipt.url};await privateState(file,result);
   }
   result={state:result.state,url:result.url,requestsAdded:result.requestsAdded,preserved:result.preserved,issues:result.issues,consumption:result.after?{requests:result.after.requests,inputTokens:result.after.inputTokens,outputTokens:result.after.outputTokens}:undefined};
  }finally{await release();}
 }
 else if(action==='revalidate-site'){
  const jobId=process.argv.find(a=>a.startsWith('--job='))?.slice(6);
  if(!/^[a-f0-9]{24}$/u.test(jobId??''))throw Error('Comandi: revalidate-site --job=ID');
  const release=await lock();if(!release)result={state:'already-running'};
  else try{
   phase='release-validation';await run(process.execPath,[...nodeArgs,'scripts/tg/revalidate-site.ts',`--job=${jobId}`,...(process.argv.includes('--resume')?['--resume']:[])],{inherit:true});
   result=JSON.parse(await readFile(join(state,'release-validation-'+jobId,'result.json'),'utf8'));
   if(result.state==='ready'){
    const receipt=await uploadDailyWebsite(jobId,result.date,15*60_000);
    if(receipt.published!==true)throw Error('Ricevuta sito non confermata');
    result={...result,state:'website-published',url:receipt.url};await privateState('release-validation-'+jobId+'/result.json',result);
   }
   const {before,after,...summary}=result;
   result={...summary,consumption:after?{requests:after.requests,inputTokens:after.inputTokens,outputTokens:after.outputTokens}:undefined,requestsBefore:before?.requests};
  }finally{await release();}
 }
 else if(productionAction){
  let recoveryArg;
  if(['retry-openai','resume-interrupted','recover-release'].includes(action)){
   const job=process.argv.find(arg=>arg.startsWith('--job='))?.slice(6);
   if(!/^[a-f0-9]{24}$/u.test(job??''))throw Error(`Comandi: ${action} --job=ID`);
   recoveryArg=`--${action}=${job}`;
  }
  const patchArg=action==='recover-release'?process.argv.find(arg=>arg.startsWith('--editorial-patch=')):undefined;
  result=await tick(action==='commission',recoveryArg,patchArg);
  if(['blocked','failed'].includes(result.state)){
   const current=JSON.parse(await daily('status')).currentEdition;
   result={...result,editorialNotice:current?.editorialRecovery?.notice};
   await notifyEditorialStop(result,state);
  }
  await privateState('mac-last-tick.json',{at:new Date().toISOString(),...result});
 }
 else throw Error('Comandi: install, uninstall, install-recovery, uninstall-recovery, doctor, status, tick, run, commission, retry-openai --job=ID, resume-interrupted --job=ID, recover-release --job=ID');
 // One current production receipt for success and failure. Inspection, idle
 // ticks and offline proofs must not overwrite it.
 if(productionAction&&result?.state&&!['skipped','already-running'].includes(result.state))await privateState('mac-last-run.json',{at:new Date().toISOString(),...result});
 console.log(JSON.stringify(result,null,2));
}catch(error){
 const commandFailure=macCommandFailure(error);
 // Only the owned upload deadline or the deployer's explicit EX_TEMPFAIL can
 // defer this validated job to the next existing tick. Gate failures keep the
 // ordinary blocked state; an unknown transfer is never a publication receipt.
 const retryable=phase==='website-upload'&&automaticUploadResume&&uploadContext&&(commandFailure?.kind==='timeout'||commandFailure?.kind==='exit'&&commandFailure.exitCode===75);
 if(productionAction)await privateState('mac-last-run.json',{at:new Date().toISOString(),phase,
  state:retryable?'website-upload-retry-pending':'blocked',...(retryable?{...uploadContext,retry:{mode:'revalidate-existing-job',when:'next-scheduled-tick',generationRestartRequested:false}}:{}),
  issue:retryable?'Trasferimento sito temporaneamente interrotto; ripresa automatica al prossimo tick':'Produttore Mac non completato: verificare doctor e lo stato privato',commandFailure});
 console.error(retryable?'Trasferimento sito da riprendere al prossimo tick; nessuna pubblicazione presunta':error instanceof Error&&/^Prerequisiti|^LaunchAgent|^Installer|^Lock|^Comandi/u.test(error.message)?error.message:'Produttore Mac fermato; consultare lo stato privato, nessuna riuscita presunta');
 process.exitCode=retryable?75:1;
}
