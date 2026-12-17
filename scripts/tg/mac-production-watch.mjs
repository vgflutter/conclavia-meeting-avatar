import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runMacCommand} from './mac-process.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');

export async function recoverySnapshot(signal){
 const env={...process.env,CONCLAVIA_MONGO_COMPRESSORS:'zlib',CONCLAVIA_MONGO_SOCKET_TIMEOUT_MS:'60000',TG_PUBLISH_ENABLED:'false'};
 return JSON.parse(await runMacCommand(process.execPath,['--conditions=react-server','--import','tsx',
  '--env-file-if-exists=.env.local','scripts/tg/daily-agent.ts','recovery-status'],{cwd:root,env,timeout:45_000,signal}));
}

// An active lease can cover a long encode. Only the parent of the exact
// running worker group can abort it, after repeated *successful* observations
// with no ownership. A failed probe, a different date or a live lease resets it.
export function orphanedProduction(snapshot,date){
 return snapshot?.date===date&&snapshot.due===true&&snapshot.automatic===true&&snapshot.leased===false
  &&typeof snapshot.state==='string'&&(snapshot.state==='missing'||Number.isSafeInteger(snapshot.revision));
}
export function watchProduction(date,probe=recoverySnapshot,interval=180_000){
 const stop=new AbortController(),abandoned=new AbortController();
 let busy=false,previous;
 const timer=setInterval(async()=>{
  if(busy)return;
  busy=true;
  try{
   const snapshot=await probe(stop.signal);
   if(stop.signal.aborted)return;
   if(!orphanedProduction(snapshot,date))previous=undefined;
   else if(previous?.state===snapshot.state&&previous?.revision===snapshot.revision)abandoned.abort();
   else previous=snapshot;
  }catch{previous=undefined;}
  finally{busy=false;}
 },interval);
 timer.unref();
 return {signal:abandoned.signal,stop(){clearInterval(timer);stop.abort();}};
}
