import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import {classifyProviderFailure,ProviderResponseError,ProviderHttpError,type ProviderFailureKind} from './provider-failure';
import type {SelectionPayloadMetrics} from './request-metrics';
export interface ProviderObservation {callId?:string;maxOutputTokens?:number;maxWebSearchCalls?:number;toolInputTokenReserve?:number;operation:string;model:string;effort?:string;requestPayload?:SelectionPayloadMetrics;requestBytes?:{instructions:number;input:number;schema:number};webSearchCalls?:number;responseModel?:string;statusCode?:number;errorClass?:string;failureKind?:ProviderFailureKind;retryable?:boolean;providerCode?:string;retryOf?:string;startedAt:string;finishedAt:string;durationMs:number;ok:boolean;attempt:number;inputTokens?:number;outputTokens?:number;cachedInputTokens?:number;cacheWriteTokens?:number;reasoningTokens?:number}
type ProviderMeta=Pick<ProviderObservation,'callId'|'maxOutputTokens'|'maxWebSearchCalls'|'toolInputTokenReserve'|'operation'|'model'|'effort'|'requestPayload'|'requestBytes'|'retryOf'>;
export type SelectionArtifactKind='rss-feed'|'rss-collection'|'selection-input'|'selection-proposals'|'selection-decisions'|'selector-request'|'selector-response'|'enrichment-request'|'enrichment-response'|'selection-enrichment'|'article-acquisition'|'corroboration-restart'|'openai-run-retry'|'interrupted-run-resume'|'release-copy-follow-up'|'web-response-metadata';
type ArtifactSink=(kind:SelectionArtifactKind,value:unknown)=>Promise<void>;
type OpenAiAttempt={signal?:AbortSignal;timeoutMs:number;retryOf?:string;model?:string};
export type OpenAiRetry=<T>(operation:string,attempt:OpenAiAttempt,send:(attempt:OpenAiAttempt)=>Promise<T>)=>Promise<T>;
const scope=new AsyncLocalStorage<{sink:(event:ProviderObservation)=>Promise<void>;before?:(meta:ProviderMeta)=>Promise<void>|void;artifact?:ArtifactSink;openAiRetry?:OpenAiRetry}>();
export function withProviderTelemetry<T>(sink:(event:ProviderObservation)=>Promise<void>,run:()=>Promise<T>,before?:(meta:ProviderMeta)=>Promise<void>|void,artifact?:ArtifactSink,openAiRetry?:OpenAiRetry){return scope.run({sink,before,artifact,openAiRetry},run);}
export const selectionArtifactsEnabled=()=>Boolean(scope.getStore()?.artifact);
/** Private provenance uses the existing job scope, never a process-global path.
 * Diagnostic I/O must neither lose a paid result nor trigger a provider retry. */
export async function recordSelectionArtifact(kind:SelectionArtifactKind,value:unknown){
 try{await scope.getStore()?.artifact?.(kind,value);}catch{console.error(JSON.stringify({event:'tg_selection_artifact_unavailable',kind}));}
}
/** Metadata only: no credentials, prompts, generated copy or provider error bodies. */
export async function observeProvider<T>(meta:ProviderMeta,run:()=>Promise<T>,usage:(value:T)=>Partial<ProviderObservation>=()=>({})){
 meta={...meta,callId:randomUUID()};
 const context=scope.getStore(),sink=context?.sink;
 await context?.before?.(meta); // A denied request was not sent: do not invent a provider call.
 const start=Date.now();let value:T;
 try{value=await run();}catch(error){
  const failure=classifyProviderFailure(error);
  // A journal write failure must not hide a definitive billing/auth stop.
  if(sink)try{await sink({...meta,...(error instanceof ProviderResponseError||error instanceof ProviderHttpError?error.providerUsage:{}),startedAt:new Date(start).toISOString(),finishedAt:new Date().toISOString(),durationMs:Date.now()-start,ok:false,attempt:1,errorClass:error instanceof Error?error.name:'Unknown',statusCode:failure.statusCode,failureKind:failure.kind,retryable:failure.retryable,providerCode:failure.code});}catch{/* The worker still persists the original typed failure under its lease. */}
  throw error;
 }
 if(sink)await sink({...meta,...usage(value),startedAt:new Date(start).toISOString(),finishedAt:new Date().toISOString(),durationMs:Date.now()-start,ok:true,attempt:1});
 return value;
}

/** Run the budget guard and journal once per actual OpenAI attempt. */
export function observeOpenAi<T>(meta:ProviderMeta,options:OpenAiAttempt,run:(signal:AbortSignal,model:string)=>Promise<T>,usage?:(value:T)=>Partial<ProviderObservation>){
 const send=async({signal,timeoutMs,retryOf,model=meta.model}:OpenAiAttempt)=>{
  signal?.throwIfAborted();
  if(!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>300_000)throw Error('Provider timeout outside bounded range');
  return observeProvider({...meta,model,...(retryOf?{retryOf}:{})},()=>{
   signal?.throwIfAborted();
   const timeout=AbortSignal.timeout(timeoutMs);
   return run(signal?AbortSignal.any([signal,timeout]):timeout,model);
  },usage);
 };
 const retry=scope.getStore()?.openAiRetry;
 return retry?retry(meta.operation,{...options,model:meta.model},send):send(options);
}
