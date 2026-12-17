import {createHash} from 'node:crypto';
import {completeCheckedMediaRelease} from './pipeline';
import {canResumeDailyRelease,releaseFreshnessInputDigest} from './release-freshness';
import {publicationAuditIsCurrent} from './review';
import type {TgJob,TgPublishedEdition} from './types';
import type {TgProductionPorts} from './pipeline';

function failureAllowsCompletion(job:TgJob){
 const failure=job.technicalFailure;
 return !job.releaseFreshness?.failure&&(!failure||failure.retryable&&['timeout','transport','rate_limit','transient'].includes(failure.kind));
}
/** An actual current verdict can finish approval without opening any provider. */
export function canFinalizeDailyRelease(job:TgJob,now:Date,history?:TgPublishedEdition[]){
 return job.product.programme!=='ma-quindi'&&failureAllowsCompletion(job)&&canResumeDailyRelease(job,now)&&publicationAuditIsCurrent(job,now,history);
}
const completionDigest=(job:TgJob)=>createHash('sha256').update(JSON.stringify({id:job.id,edition:job.edition,
 input:releaseFreshnessInputDigest(job),receipt:job.releaseFreshness})).digest('hex');

/** This port grants approval only; expiry cannot silently grant research/media. */
export async function finalizeCurrentDailyRelease(input:TgJob,history:TgPublishedEdition[],ports:{
 signal:AbortSignal;readJob():Promise<TgJob>;checkpoint:TgProductionPorts['checkpoint'];now?:()=>Date;
}){
 const clock=()=>ports.now?.()??new Date(),expected=completionDigest(input);
 const defer=async(job:TgJob,identityMatches:boolean)=>{
  ports.signal.throwIfAborted();
  if(!['queued','reviewing'].includes(job.state))return;
  const at=clock(),retry=identityMatches&&job.product.programme!=='ma-quindi'&&failureAllowsCompletion(job)&&canResumeDailyRelease(job,at);
  const issue=retry?'Attualità scaduta prima del completamento: stessi media conservati, verifica AI al prossimo tick'
   :'Pacchetto o controlli cambiati prima del completamento: nessuna approvazione automatica';
  await ports.checkpoint(retry?'queued':'blocked',{issues:[issue],...(retry?{nextProductionAttemptAt:new Date(at.getTime()+60_000).toISOString()}:{})},issue);
 };
 ports.signal.throwIfAborted();
 const job=await ports.readJob();
 ports.signal.throwIfAborted();
 if(!['queued','reviewing'].includes(job.state))return;
 const identityMatches=completionDigest(job)===expected,decisionAt=clock();
 if(!identityMatches||!canFinalizeDailyRelease(job,decisionAt,history))return defer(job,identityMatches);
 await completeCheckedMediaRelease(job,history,{
  // No asynchronous work occurs before the ready checkpoint. Recheck the
  // current clock and persisted identity there before committing this decision.
  now:()=>decisionAt,
  audit:async()=>{throw Error('Il completamento non dispone di porte AI');},
  checkpoint:async(state,data,detail)=>{
   ports.signal.throwIfAborted();
   const latest=await ports.readJob();
   ports.signal.throwIfAborted();
   if(!['queued','reviewing'].includes(latest.state))return;
   const same=completionDigest(latest)===expected;
   if(!same||!canFinalizeDailyRelease(latest,clock(),history))return defer(latest,same);
   await ports.checkpoint(state,data,detail);
  },
 });
}
