import {randomUUID} from 'node:crypto';
import {link,mkdir,readFile,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import type {TgRunRecord} from '../../models/tg/TgRun';
import {ProviderResponseError} from '../podcast/provider-failure';
import type {ProviderObservation} from '../podcast/provider-telemetry';
import {jobDirectory} from './artifacts';
import type {consumptionJournal} from './consumption';
import {localEditionDate,sourceBasedDailyProduct} from './schedule';

/** The first claim increments attempts before reading history or collecting
 * feeds. Leave a complete zero-use record before that claim, never on resume. */
export async function prepareSourceBasedJournal(id:string,run:TgRunRecord,now:Date){
 if(!sourceBasedDailyProduct(run.product)||!run.product.enabled||run.edition!=='it'||run.date!==localEditionDate(now,run.product.timezone)
   ||run.state!=='queued'||run.attempts!==0||run.revision!==0||run.privateEditorial||run.commissioning
   ||run.leaseOwner||run.leaseUntil||run.publicationOwner||run.publicationLeaseUntil
   ||run.research||run.script||run.manifest||run.audit||run.scriptReview||run.review||run.finalReview||run.textApproval
   ||run.publicationPlan||run.approvedAt||run.publishedAt||run.sitePublication||run.technicalFailure||run.releaseFreshness
   ||run.editorialRecovery||run.mediaRecovery||run.coverageRecovery||run.coverageRecoveryHistory?.length||run.narrativeRevision
   ||run.editorialRepairs||run.durationRepairs||run.assets.length||run.issues.length||run.deliveries.length
   ||run.events.length>1||run.events.some(event=>event.stage!=='queued'))return;
 const directory=jobDirectory(id),file=join(directory,'provider-calls.jsonl'),temporary=file+'.'+randomUUID()+'.partial';
 const first=JSON.stringify({kind:'source-queued',jobId:id,date:run.date,workerAttempt:0})+'\n';
 await mkdir(directory,{recursive:true,mode:0o700});
 await writeFile(temporary,first,{flag:'wx',mode:0o600,flush:true});
 try{
  // A second tick can see the same pristine queue entry. Never rename over
  // another controller's journal or silently accept a different existing one.
  try{await link(temporary,file);}
  catch(error){
   if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
   if(await readFile(file,'utf8')!==first)throw Error('Diario Daily preesistente diverso: nessun ripristino automatico');
  }
 }finally{await unlink(temporary);}
}

type Attempt=Pick<ProviderObservation,'operation'|'callId'|'model'>;
/** Selection and writing are serial. A start is a reservation marker, never
 * an extra billed observation. Only a persisted, matching outcome closes it. */
export function sourceBasedProviderGuard(jobId:string,records:ReturnType<typeof consumptionJournal>){
 const unresolved=()=>{
  const code='daily_source_charge_unknown';
  return new ProviderResponseError('Richiesta Daily senza esito registrato: possibile addebito, nessun nuovo invio automatico',{},code,
   {kind:'unknown',retryable:false,code});
 };
 let pending:Attempt&{workerAttempt:number}|undefined;
 for(const row of records){
  if(row.kind==='source-queued'&&(row!==records[0]||row.jobId!==jobId||row.workerAttempt!==0))
   throw new ProviderResponseError('Diario iniziale Daily non coerente con questo lavoro',{},'daily_source_journal_mismatch');
  if(row.kind==='provider-start'){
   if(pending||row.jobId!==jobId||!row.callId||!row.operation||!row.model||!row.workerAttempt)throw unresolved();
   pending={callId:row.callId,operation:row.operation,model:row.model,workerAttempt:row.workerAttempt};
  }else if(row.kind==='provider'&&pending&&row.jobId===jobId&&row.workerAttempt===pending.workerAttempt
    &&row.callId===pending.callId&&row.operation===pending.operation&&row.model===pending.model&&typeof row.ok==='boolean')pending=undefined;
 }
 if(pending)throw unresolved();
 return {
  start({callId,operation,model}:Attempt,workerAttempt:number){
   if(pending||!callId)throw unresolved();
   pending={callId,operation,model,workerAttempt};
   return {kind:'provider-start',callId,operation,model,startedAt:new Date().toISOString()};
  },
  finish(event:ProviderObservation){
   if(!pending||event.callId!==pending.callId||event.operation!==pending.operation||event.model!==pending.model)throw unresolved();
   pending=undefined;
  },
 };
}
