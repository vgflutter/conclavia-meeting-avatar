import {setTimeout as delay} from 'node:timers/promises';
import {macCommandFailure} from './mac-process.mjs';
import {handoffReviewedEdition,verifyPublicDaily} from './mac-site-handoff.mjs';

const pause=(ms,signal)=>delay(ms,undefined,{signal});
const sha=value=>/^[a-f0-9]{64}$/u.test(value??'');

// A single launchd job has a punctual wakeup as well as the polling interval.
// The producer lock and the Europe/Rome plan are authoritative on both paths.
export function primaryLaunchSchedule(time){
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time))throw Error('Orario di produzione non valido');
 const [hour,minute]=time.split(':').map(Number);
 return '<key>StartInterval</key><integer>60</integer>'
  +'<key>StartCalendarInterval</key><dict><key>Hour</key><integer>'+hour+'</integer><key>Minute</key><integer>'+minute+'</integer></dict>';
}

// Only the read-only preflight may be repeated on an ordinary subprocess
// failure. The worker and uploader have separate, stricter retry contracts.
export async function readMorningPlan(read,signal,wait=pause){
 for(const backoff of [2000,5000,0]){
  signal?.throwIfAborted();
  try{return await read();}
  catch(error){
   if(!backoff||!['timeout','exit'].includes(macCommandFailure(error)?.kind))throw error;
   await wait(backoff,signal);
  }
 }
}

/** One lock covers production, the transfer and the public check. Only a
 * persisted retryable queue entry can send us back into production. */
export async function publishMorningEdition({first,read,produce,upload,verify=verifyPublicDaily,signal,wait=pause,now=Date.now}){
 const date=first.decision.date;
 let plan=first,id=first.currentEdition?.id,workerState;
 const reload=async()=>{
  const fresh=await read();
  const job=fresh.currentEdition;
  if(!fresh.automaticSite||!fresh.sourceBased||!fresh.decision?.due||fresh.decision.date!==date||job?.date!==date||
    !/^[a-f0-9]{24}$/u.test(job.id??'')||id&&job.id!==id)throw Error('Edizione automatica cambiata durante la ripresa');
  id=job.id;
  return fresh;
 };
 const pending=job=>({state:job.state,date,job:id,issues:job.issues??[],videoUploaded:false,
  ...(job.nextProductionAttemptAt?{nextProductionAttemptAt:job.nextProductionAttemptAt}:{})});
 for(let attempts=0;plan.stage==='media';attempts++){
  signal?.throwIfAborted();
  const job=plan.currentEdition;
  if(job?.leased||job?.receipt)return pending(job);
  if(attempts>0&&(attempts>=3||job.state!=='queued'||!job.retryable||!job.nextProductionAttemptAt))return pending(job);
  if(job?.nextProductionAttemptAt){
   const remaining=Date.parse(job.nextProductionAttemptAt)-now();
   if(!Number.isFinite(remaining)||remaining>300_000)return pending(job);
   if(remaining>0){
    if(!attempts)return pending(job);
    await wait(remaining,signal);
    plan=await reload();
    if(plan.stage!=='media')break;
    const fresh=plan.currentEdition;
    if(fresh.leased||fresh.receipt||fresh.state!=='queued'||!fresh.retryable||
      !(Date.parse(fresh.nextProductionAttemptAt)<=now()))return pending(fresh);
   }
  }
  signal?.throwIfAborted();
  let interrupted;
  try{await produce(plan);}
  catch(error){
   // The child may have committed its work before failing to write its
   // local report. Never infer authorization to retry from its exit code.
   if(!['timeout','exit'].includes(macCommandFailure(error)?.kind))throw error;
   interrupted=error;
  }
  signal?.throwIfAborted();
  plan=await reload();
  workerState=plan.currentEdition.state;
  if(interrupted&&plan.stage==='media'&&!(workerState==='queued'&&plan.currentEdition.retryable&&plan.currentEdition.nextProductionAttemptAt))
   throw interrupted;
 }

 // From here on there is no path back to voice, render or the editorial APIs.
 const key=plan.currentEdition?.approvalKey;
 let transfer;
 for(const backoff of [5000,15000,0]){
  signal?.throwIfAborted();
  const job=plan.currentEdition;
  if(!['published','upload'].includes(plan.stage))return pending(job);
  if(!sha(key)||job?.approvalKey!==key||job.date!==date)throw Error('Identità del pacchetto sito cambiata');
  if(job.receipt||plan.stage==='published'){
   if(job.websiteKey!==key)throw Error('Ricevuta del sito non coerente con il pacchetto');
   transfer={date,job:id,videoUploaded:true,alreadyPublished:true};
   break;
  }
  if(job.leased)return pending(job);
  try{
   transfer=await handoffReviewedEdition({current:job,date,upload});
   if(transfer.state!=='website-published')return transfer;
   break;
  }catch(error){
   const failure=macCommandFailure(error);
   if(!backoff||!(failure?.kind==='timeout'||failure?.kind==='exit'&&failure.exitCode===75))throw error;
   await wait(backoff,signal);
   plan=await reload();
  }
 }

 // A successful transfer may precede the public index. Only repeat GETs.
 for(const backoff of [2000,6000,0]){
  signal?.throwIfAborted();
  const confirmed=await verify(date,fetch,{expectedKey:key,checkDelivery:true});
  if(confirmed.state!=='website-verification-pending'||!backoff||confirmed.distributionEligible===false)
   return {...transfer,...confirmed,workerState};
  await wait(backoff,signal);
 }
}
