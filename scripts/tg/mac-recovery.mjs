/** Independent launchd timer. The fallback can run the same guarded entry
 * point without a successful start, heartbeat or wake of the primary timer. */
import {execFileSync} from 'node:child_process';
import {readFile,readlink,rename,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runMacCommand} from './mac-process.mjs';
import {readMorningPlan} from './mac-publication.mjs';
import {verifyPublicDaily} from './mac-site-handoff.mjs';
import {recoverySnapshot} from './mac-production-watch.mjs';
export {watchProduction,orphanedProduction,recoverySnapshot} from './mac-production-watch.mjs';

const entry=fileURLToPath(import.meta.url),root=resolve(dirname(entry),'../..');
const state=join(root,'.daily-agent'),receipt=join(state,'mac-last-recovery.json');
const recoverable=new Set(['missing','queued','researching','writing','verifying','voicing','rendering','reviewing','ready','publishing']);
const currentDay=now=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
const readJson=file=>readFile(file,'utf8').then(JSON.parse).catch(()=>undefined);

export function recoveryWindow(now){
 const date=currentDay(now);
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
 return {date,mode:date<'2026-12-13'||clock<'05:55'?'idle':clock<'07:00'?'preflight':'recovery'};
}

const launchctl=(...args)=>execFileSync('/bin/launchctl',args,{encoding:'utf8',timeout:8000,stdio:['ignore','pipe','pipe']});
function isDisabled(label,domain,execute){
 return execute('print-disabled',domain).split('\n').some(line=>line.includes('"'+label+'"')&&/=>\s*(disabled|true)/u.test(line));
}
export async function runBackup(date,run=runMacCommand,execute=launchctl){
 // An explicit pause is binding. The other timer itself need not be loaded.
 if(isDisabled('me.conclavia.daily-production','gui/'+process.getuid(),execute))return 'disabled';
 const output=await run(process.execPath,['--conditions=react-server','--import','tsx','--env-file-if-exists=.env.local',
  'scripts/tg/mac-agent.mjs','tick','--recovery-date='+date],{cwd:root,env:process.env});
 // A live producer already holds the common lock. A successful exit alone
 // is never proof of publication; the next probe checks the actual release.
 try{if(JSON.parse(output).state==='already-running')return 'running';}catch{/* Worker output may precede the receipt. */}
 return 'checked';
}
/** Accept only this installation's managed, still registered login agents.
 * An explicit disable or a removed/foreign registration is never undone. */
export async function serviceAction(kind,{wake=false}={},execute=launchctl,paths={home:homedir(),state}){
 if(!['mongo','production'].includes(kind))throw Error('Unknown Daily service');
 const label='me.conclavia.daily-'+kind,domain='gui/'+process.getuid(),target=domain+'/'+label;
 const file=join(paths.state,label+'.plist'),login=join(paths.home,'Library/LaunchAgents',label+'.plist');
 if(await readlink(login)!==file)throw Error('Unmanaged agent');
 const xml=await readFile(file,'utf8');
 if(!xml.includes('Managed by Conclavia Daily Mac')||!xml.includes('<string>'+label+'</string>')
   ||!xml.includes(kind==='production'?'<string>scripts/tg/mac-agent.mjs</string><string>tick</string>':'<string>mongo-tunnel</string>'))throw Error('Foreign agent');
 if(isDisabled(label,domain,execute))return 'disabled';
 let service;
 try{service=execute('print',target);}
 catch(error){
  if(error.status!==113&&error.status!==3)throw error;
  // RunAtLoad ensures one normal tick. Never run a second copy directly.
  execute('bootstrap',domain,file);
  execute('print',target);
  return 'restored';
 }
 if(!service.split('\n').some(line=>line.trim()==='path = '+file||line.trim()==='path = '+login))throw Error('Unexpected agent path');
 if(/^\s*pid = \d+\s*$/mu.test(service))return 'running';
 if(!wake)return 'loaded';
 execute('kickstart',target);
 return 'requested';
}

export async function supervise({now=new Date(),previous,probe=recoverySnapshot,service=serviceAction,verify=verifyPublicDaily,backup=runBackup,signal,wait}={}){
 const {date,mode}=recoveryWindow(now);
 if(mode==='idle')return {date,state:'standby'};
 if(previous?.date===date&&previous.state==='delivery-ready')return previous;
 let snapshot,tunnel,probeFailure;
 const read=async()=>{
  try{return await probe(signal);}
  catch(error){
   signal?.throwIfAborted();
   if(error?.kind==='aborted'||error?.name==='AbortError'||error?.kind==='spawn'||error instanceof SyntaxError)throw error;
   // Wake a managed tunnel at most once, before the first backoff. Never
   // restart a healthy one or use another read to override a deliberate pause.
   tunnel??=await service('mongo',{wake:true});
   if(tunnel==='disabled')return;
   probeFailure=error;
   throw error;
  }
 };
 try{snapshot=await readMorningPlan(read,signal,wait);}
 catch(error){if(error!==probeFailure)throw error;}
 signal?.throwIfAborted();
 if(!snapshot)return {date,state:'database-unavailable',tunnel};
 if(snapshot.date!==date||snapshot.automatic!==true)return {date,state:'out-of-scope'};
 if(mode==='preflight'){
  const producer=await service('production');
  return {date,state:'preflight',producer};
 }
 if(!snapshot.due)return {date,state:'not-due'};
 if(snapshot.receipt&&!/^[a-f0-9]{64}$/u.test(snapshot.publicationKey??''))return {date,state:'receipt-mismatch'};
 if(snapshot.leased||snapshot.deferred)return {date,state:snapshot.leased?'active-lease':'retry-scheduled'};
 if(!recoverable.has(snapshot.state)&&!snapshot.receipt)return {date,state:'protected',jobState:snapshot.state};
 let status='pending';
 if(snapshot.receipt||snapshot.state==='missing'){
  const live=await verify(date,fetch,{expectedKey:snapshot.publicationKey,checkDelivery:true});
  if(snapshot.receipt){
   if(live.state!=='website-published'||live.publicationKey!==snapshot.publicationKey)return {date,state:'verification-pending'};
   if(live.deliveryReady)return {date,state:'delivery-ready',publicationKey:live.publicationKey};
   status='website-published';
  }else if(live.state==='website-published')return {date,state:'receipt-mismatch'};
 }
 signal?.throwIfAborted();
 const producer=await backup(date);
 return {date,state:status,jobState:snapshot.state,producer};
}

async function main(){
 const now=new Date(),previous=await readJson(receipt);
 const result=await supervise({now,previous}).catch(()=>({date:currentDay(now),state:'service-unavailable'}));
 if(result===previous)return;
 const record={...result,at:now.toISOString()};
 const issue=['service-unavailable','database-unavailable','receipt-mismatch','verification-pending','protected'].includes(result.state)
  ||result.producer==='disabled'||result.tunnel==='disabled';
 if(issue){
  const key=[result.date,result.state,result.jobState,result.producer,result.tunnel].join('/');
  if(previous?.notified===key)record.notified=key;
  else try{
   execFileSync('/usr/bin/osascript',['-e','on run argv\ndisplay notification (item 1 of argv) with title "Conclavia Daily · recupero"\nend run',
    'Daily '+result.date+' — '+(result.jobState??result.state)+'. Controllare daily:mac status.'],{stdio:'ignore',timeout:5000});
   record.notified=key;
  }catch{record.notificationUnavailable=true;}
 }
 const temp=receipt+'.'+process.pid+'.partial';
 await writeFile(temp,JSON.stringify(record,null,2)+'\n',{mode:0o600});
 await rename(temp,receipt);
 console.log(JSON.stringify(record));
 if(issue)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===entry)await main().catch(()=>{console.error('Controllo di recupero Daily non completato');process.exitCode=1;});
