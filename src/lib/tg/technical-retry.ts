import timers from 'node:timers/promises';
import {classifyProviderFailure,ProviderResponseError,ProviderRetryWindowError,type ProviderFailure} from '../podcast/provider-failure';
import type {OpenAiRetry} from '../podcast/provider-telemetry';
import {dailySiteProduct,localEditionDate} from './schedule';
import type {TgJob} from './types';
import {CORROBORATION_INPUT_ANOMALY,CORROBORATION_MAX_ATTEMPTS} from './corroboration-anomaly';
export interface TechnicalFailure extends ProviderFailure {at:string;attempt:number}
/** Does not mutate counters, claim a lease or schedule a job itself. */
export function technicalRetryDecision(error:unknown,attempt:number,now=new Date()){
 const failure:TechnicalFailure={...classifyProviderFailure(error),at:now.toISOString(),attempt};
 const retry=failure.retryable&&attempt<3;
 const nextProductionAttemptAt=retry?new Date(now.getTime()+Math.max(60000*2**attempt,failure.retryAfterMs??0)).toISOString():undefined;
 return {failure,retry,nextProductionAttemptAt};
}

const OPENAI_RETRY_WINDOW_MS=30*60_000;
const OPENAI_RETRY_TIMEOUT_MS=240_000;
const OPENAI_RETRY_INITIAL_DELAY_MS=30_000;
const OPENAI_RETRY_MAX_DELAY_MS=300_000;
const temporaryOpenAiFailures=new Set(['rate_limit','timeout','transport','transient']);

export const DAILY_WORKER_INTERRUPTED='Tentativi esauriti dopo un’interruzione del worker';
export type DailyRecoveryRequest='openai'|'interrupted';

/** Explicit recovery is limited to a diagnosed stop before writing today's Daily. */
export function exhaustedDailyRecovery(job:TgJob,now:Date,request:DailyRecoveryRequest){
 const failure=job.technicalFailure;
 const coverage=job.coverageRecovery;
 const lastRound=coverage?.rounds.at(-1);
 const eligible=job.edition==='it'&&job.product.automatic&&dailySiteProduct(job.product)
  &&job.date===localEditionDate(now,job.product.timezone)&&job.state==='failed'&&lastRound?.status==='started'
  &&!job.research&&!job.script&&!job.audit&&!job.scriptReview&&!job.textApproval&&!job.manifest
  &&!job.approvedAt&&!job.publishedAt&&!job.sitePublication&&!job.assets.length&&!job.deliveries.length;
 if(!eligible)return undefined;
 if(request==='interrupted'){
  if(job.attempts===5&&!failure&&coverage?.corroborationRestart?.attempt===4&&lastRound?.incoming
    &&job.events.at(-1)?.detail===DAILY_WORKER_INTERRUPTED)return 'interrupted';
  return undefined;
 }
 if(failure?.attempt!==job.attempts)return undefined;
 if(job.attempts===2&&failure.code===CORROBORATION_INPUT_ANOMALY&&coverage?.corroborationRestart?.attempt===1
   &&lastRound?.incoming?.stories.length)return 'corroboration-resume';
 if(job.attempts===3&&failure.retryable&&temporaryOpenAiFailures.has(failure.kind))return 'enrichment';
 if(job.attempts===4&&failure.code===CORROBORATION_INPUT_ANOMALY&&!coverage?.corroborationRestart
   &&job.events.some(event=>event.detail.startsWith('Tentativo 4 richiesto dall’utente dopo l’interruzione OpenAI')))return 'corroboration';
}

/** A retry repeats one provider operation. The corroboration anomaly has its own attempt limit. */
export function dailyOpenAiRetry(
 priorDeadline:string|undefined,
 log:(event:{kind:'openai-retry';operation:string;failure:ProviderFailure;retryAt:string;retryUntil?:string})=>Promise<void>,
 clock:{now:()=>number;wait:(ms:number,signal:AbortSignal)=>Promise<void>}={now:Date.now,wait:(ms,signal)=>timers.setTimeout(ms,undefined,{signal})},
):OpenAiRetry{
 const trackedDeadline=Date.parse(priorDeadline??'');
 let deadline=Number.isFinite(trackedDeadline)?trackedDeadline:undefined;
 const stop=new AbortController();
 return async(operation,options,send)=>{
  const waitSignal=options.signal?AbortSignal.any([options.signal,stop.signal]):stop.signal;
  // An interrupted worker can make a single new enrichment request with the
  // known useful timeout while keeping the previous retry deadline.
  const timeoutMs=operation==='tg_editorial_enrichment'&&deadline!==undefined&&deadline<=clock.now()
   ?Math.max(options.timeoutMs,OPENAI_RETRY_TIMEOUT_MS):options.timeoutMs;
  let delay=OPENAI_RETRY_INITIAL_DELAY_MS,attempt={...options,timeoutMs},corroborationRetry=false;
  for(let count=1;;count++){
   waitSignal.throwIfAborted();
   try{return await send(attempt);}
   catch(error){
    options.signal?.throwIfAborted();
    const failure=classifyProviderFailure(error);
    if(failure.kind==='credits_exhausted'||failure.statusCode===401||failure.statusCode===403){
     stop.abort(error);
     throw error;
    }
    waitSignal.throwIfAborted();
    if(!failure.retryable||!temporaryOpenAiFailures.has(failure.kind))throw error;
    corroborationRetry||=operation==='tg_research_corroboration'&&failure.code===CORROBORATION_INPUT_ANOMALY;
    if(corroborationRetry&&count>=CORROBORATION_MAX_ATTEMPTS){
     const detail=error instanceof Error?error.message:failure.kind;
     throw new ProviderResponseError(`Corroborazione OpenAI: ${count} tentativi esauriti. ${detail}`,{},'daily_corroboration_attempts_exhausted');
    }
    const exhausted=()=>new ProviderRetryWindowError(`OpenAI ${operation}: retry terminati entro la finestra di 30 minuti (${failure.kind}${failure.statusCode?`, HTTP ${failure.statusCode}`:''})`,failure,error);
    const now=clock.now();
    const retryUntil=corroborationRetry?undefined:(deadline??=now+OPENAI_RETRY_WINDOW_MS);
    const retryAt=now+Math.max(delay,failure.retryAfterMs??0);
    if(retryUntil!==undefined&&retryAt+1000>retryUntil)throw exhausted();
    await log({kind:'openai-retry',operation,failure,retryAt:new Date(retryAt).toISOString(),...(retryUntil===undefined?{}:{retryUntil:new Date(retryUntil).toISOString()})}).catch(()=>{
     throw new ProviderResponseError('Diario dei retry OpenAI non disponibile',{},'openai_retry_journal_io');
    });
    await clock.wait(Math.max(0,retryAt-clock.now()),waitSignal).catch(error=>{waitSignal.throwIfAborted();throw error;});
    waitSignal.throwIfAborted();
    if(retryUntil===undefined){
     attempt={...options,timeoutMs:Math.max(options.timeoutMs,OPENAI_RETRY_TIMEOUT_MS),retryOf:CORROBORATION_INPUT_ANOMALY};
     continue;
    }
    const remaining=retryUntil-clock.now();
    if(remaining<1000)throw exhausted();
    const deadlineSignal=AbortSignal.timeout(remaining);
    attempt={signal:options.signal?AbortSignal.any([options.signal,deadlineSignal]):deadlineSignal,timeoutMs:Math.max(options.timeoutMs,OPENAI_RETRY_TIMEOUT_MS)};
    delay=Math.min(delay*2,OPENAI_RETRY_MAX_DELAY_MS);
   }
  }
 };
}
