import timers from 'node:timers/promises';
import {classifyProviderFailure,ProviderResponseError,ProviderRetryWindowError,type ProviderFailure,type ProviderResponseUsage} from '../podcast/provider-failure';
import type {OpenAiRetry} from '../podcast/provider-telemetry';
import {dailySiteProduct,localEditionDate} from './schedule';
import type {TgJob} from './types';
import {CORROBORATION_INPUT_ANOMALY,CORROBORATION_MAX_ATTEMPTS,EDITORIAL_PATCH_INPUT_ANOMALY} from './corroboration-anomaly';
import {DAILY_EDITORIAL_MODEL,DAILY_TECHNICAL_FALLBACK} from './model-policy';
export interface TechnicalFailure extends ProviderFailure {at:string;attempt:number}
/** Does not mutate counters, claim a lease or schedule a job itself. */
export function technicalRetryDecision(error:unknown,attempt:number,now=new Date(),persistent=false){
 const failure:TechnicalFailure={...classifyProviderFailure(error),at:now.toISOString(),attempt};
 const retry=failure.retryable&&(persistent||attempt<3);
 const nextProductionAttemptAt=retry?new Date(now.getTime()+Math.max(persistent?Math.min(60_000*2**Math.min(attempt,3),300_000):60_000*2**attempt,failure.retryAfterMs??0)).toISOString():undefined;
 return {failure,retry,nextProductionAttemptAt};
}

const OPENAI_RETRY_WINDOW_MS=30*60_000;
const OPENAI_RETRY_TIMEOUT_MS=240_000;
const OPENAI_RETRY_INITIAL_DELAY_MS=30_000;
const OPENAI_RETRY_MAX_DELAY_MS=300_000;
const temporaryOpenAiFailures=new Set(['rate_limit','timeout','transport','transient']);

/** Only the structured web-evidence adapter can request a compact retry. The
 * ordinary/manual failure policy remains permanent unless the Daily wrapper
 * explicitly grants its single continuation. */
export class WebEvidenceOutputLimitError extends ProviderResponseError{
 constructor(usage:ProviderResponseUsage){super('La ricerca web è stata troncata al limite di 10.000 token',usage,'max_output_tokens');}
}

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

/** Repeat the same provider operation while the worker retains the lease. */
export function dailyOpenAiRetry(
 priorDeadline:string|undefined,
 log:(event:{kind:'openai-retry';operation:string;failure:ProviderFailure;retryAt:string;retryUntil?:string})=>Promise<void>,
 clock:{now:()=>number;wait:(ms:number,signal:AbortSignal)=>Promise<void>}={now:Date.now,wait:(ms,signal)=>timers.setTimeout(ms,undefined,{signal})},
 persistent=false,
):OpenAiRetry{
 const trackedDeadline=Date.parse(priorDeadline??'');
 let deadline=Number.isFinite(trackedDeadline)&&(!persistent||trackedDeadline>clock.now())?trackedDeadline:undefined;
 const stop=new AbortController();
 return async(operation,options,send)=>{
  const waitSignal=options.signal?AbortSignal.any([options.signal,stop.signal]):stop.signal;
  // The full enrichment dossier repeatedly needed the longer timeout.
  const timeoutMs=operation==='tg_editorial_enrichment'&&(persistent||deadline!==undefined&&deadline<=clock.now())
   ?Math.max(options.timeoutMs,OPENAI_RETRY_TIMEOUT_MS):options.timeoutMs;
  let delay=OPENAI_RETRY_INITIAL_DELAY_MS,attempt={...options,timeoutMs};
  const fallback=options.model===DAILY_EDITORIAL_MODEL?DAILY_TECHNICAL_FALLBACK:
   /^gpt-5\.4-mini(?:-\d{4}-\d{2}-\d{2})?$/u.test(options.model??'')?'gpt-6.1-sol':undefined;
  let inputAnomaly:typeof CORROBORATION_INPUT_ANOMALY|typeof EDITORIAL_PATCH_INPUT_ANOMALY|undefined;
  let compactWebRetry=false;
  for(let count=1;;count++){
   waitSignal.throwIfAborted();
   try{return await send(attempt);}
   catch(error){
    options.signal?.throwIfAborted();
    let failure=classifyProviderFailure(error);
    if(failure.kind==='credits_exhausted'||failure.statusCode===401||failure.statusCode===403){
     stop.abort(error);
     throw error;
    }
    waitSignal.throwIfAborted();
    if(persistent&&operation==='tg_web_evidence'&&error instanceof WebEvidenceOutputLimitError){
     if(compactWebRetry)throw new ProviderResponseError('La ricerca web è stata troncata anche nell’unica ripresa compatta; nessun ulteriore invio automatico',error.providerUsage,'daily_web_output_retry_exhausted');
     compactWebRetry=true;
     failure={kind:'transient',retryable:true,code:'max_output_tokens'};
    }else if(compactWebRetry&&failure.retryable){
     // The compact continuation is one actual send, not another retry loop.
     throw new ProviderResponseError('L’unica ripresa compatta della ricerca web non è stata completata; nessun ulteriore invio automatico',
      error instanceof ProviderResponseError?error.providerUsage:{},'daily_web_output_retry_failed',
      {...failure,retryable:false,code:'daily_web_output_retry_failed'});
    }
    if(!failure.retryable||!temporaryOpenAiFailures.has(failure.kind))throw error;
    if(operation==='tg_research_corroboration'&&failure.code===CORROBORATION_INPUT_ANOMALY)inputAnomaly=failure.code;
    if(operation==='tg_editorial_patch'&&failure.code===EDITORIAL_PATCH_INPUT_ANOMALY)inputAnomaly=failure.code;
    const corroborationRetry=inputAnomaly===CORROBORATION_INPUT_ANOMALY;
    if(!persistent&&corroborationRetry&&count>=CORROBORATION_MAX_ATTEMPTS){
     const detail=error instanceof Error?error.message:failure.kind;
     throw new ProviderResponseError(`Corroborazione OpenAI: ${count} tentativi esauriti. ${detail}`,{},'daily_corroboration_attempts_exhausted');
    }
    const exhausted=()=>persistent?error:new ProviderRetryWindowError(`OpenAI ${operation}: retry terminati entro la finestra di 30 minuti (${failure.kind}${failure.statusCode?`, HTTP ${failure.statusCode}`:''})`,failure,error);
    const now=clock.now();
    const retryUntil=corroborationRetry&&!persistent?undefined:(deadline??=now+OPENAI_RETRY_WINDOW_MS);
    const retryAt=now+Math.max(delay,failure.retryAfterMs??0);
    if(retryUntil!==undefined&&retryAt+1000>retryUntil)throw exhausted();
    await log({kind:'openai-retry',operation,failure,retryAt:new Date(retryAt).toISOString(),...(retryUntil===undefined?{}:{retryUntil:new Date(retryUntil).toISOString()})}).catch(()=>{
     throw new ProviderResponseError('Diario dei retry OpenAI non disponibile',{},'openai_retry_journal_io');
    });
    await clock.wait(Math.max(0,retryAt-clock.now()),waitSignal).catch(error=>{waitSignal.throwIfAborted();throw error;});
    waitSignal.throwIfAborted();
    const retryOptions={...options,timeoutMs:Math.max(options.timeoutMs,OPENAI_RETRY_TIMEOUT_MS),
     ...(inputAnomaly?{retryOf:inputAnomaly}:{}),...(inputAnomaly&&fallback?{model:fallback}:{})};
    if(retryUntil===undefined){
     attempt=retryOptions;
     continue;
    }
    const remaining=retryUntil-clock.now();
    if(remaining<1000)throw exhausted();
    const deadlineSignal=AbortSignal.timeout(remaining);
    attempt={...retryOptions,signal:options.signal?AbortSignal.any([options.signal,deadlineSignal]):deadlineSignal};
    delay=Math.min(delay*2,OPENAI_RETRY_MAX_DELAY_MS);
   }
  }
 };
}
