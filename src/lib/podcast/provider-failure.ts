/** Technical failures only. None of these is an editorial verdict. */
import type {ProviderObservation} from './provider-telemetry';
/** A provider returned usage, but its generated response is unusable. Never
 * carry generated text or an error body into the metadata journal. */
export type ProviderResponseUsage=Partial<Pick<ProviderObservation,'responseModel'|'inputTokens'|'outputTokens'|'cachedInputTokens'|'cacheWriteTokens'|'reasoningTokens'|'webSearchCalls'>>;
/** Extract only reliable metadata before parsing or validating generated content. */
export function providerResponseUsage(payload:unknown):ProviderResponseUsage {
 const p=payload as {model?:unknown;usage?:{input_tokens?:unknown;output_tokens?:unknown;input_tokens_details?:{cached_tokens?:unknown;cache_write_tokens?:unknown};output_tokens_details?:{reasoning_tokens?:unknown}};output?:unknown[]}|null;
 const token=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:undefined;
 return {responseModel:typeof p?.model==='string'?p.model:undefined,inputTokens:token(p?.usage?.input_tokens),outputTokens:token(p?.usage?.output_tokens),
  cachedInputTokens:token(p?.usage?.input_tokens_details?.cached_tokens),cacheWriteTokens:token(p?.usage?.input_tokens_details?.cache_write_tokens),reasoningTokens:token(p?.usage?.output_tokens_details?.reasoning_tokens),
  ...(Array.isArray(p?.output)?{webSearchCalls:p.output.filter(v=>v&&typeof v==='object'&&(v as {type?:unknown}).type==='web_search_call').length}:{})};
}
export class ProviderResponseError extends Error {
 constructor(message:string,readonly providerUsage:ProviderResponseUsage={},readonly code?:string,readonly failure?:ProviderFailure){super(message);this.name='ProviderError';}
}
export type ProviderFailureKind='credits_exhausted'|'rate_limit'|'timeout'|'transport'|'transient'|'permanent'|'cancelled'|'unknown';
export interface ProviderFailure {kind:ProviderFailureKind;retryable:boolean;statusCode?:number;code?:string;retryAfterMs?:number}
export class ProviderRetryWindowError extends Error {
 readonly failure:ProviderFailure;
 constructor(message:string,failure:ProviderFailure,cause:unknown){
  super(message,{cause});
  this.name='ProviderRetryWindowError';
  this.failure={...failure,retryable:false,code:'openai_retry_window_exhausted'};
 }
}
export class ProviderHttpError extends Error {
 readonly failure:ProviderFailure;
 readonly providerUsage:ProviderResponseUsage;
 constructor(provider:string,status:number,payload:unknown,retryAfter?:string|null){
  const nested=(payload as {error?:{message?:unknown;code?:unknown;type?:unknown}}|null)?.error;
  const message=typeof nested?.message==='string'?nested.message.slice(0,300):'';
  super(`${provider} API ${status}${message?`: ${message}`:''}`);this.name='ProviderHttpError';
  this.providerUsage=providerResponseUsage(payload);
  const code=typeof nested?.code==='string'?nested.code:typeof nested?.type==='string'?nested.type:undefined;
  const quota=/insufficient_quota|billing_hard_limit_reached|billing_not_active|credit_balance_too_low/u.test(code??'')||/no credits remaining|insufficient (?:quota|credits)|exceeded your current quota|credit balance is too low|credits? (?:are )?exhausted/iu.test(message);
  const kind:ProviderFailureKind=quota?'credits_exhausted':status===429?'rate_limit':status===408||status===504?'timeout':status>=500?'transient':'permanent';
  const delay=retryAfter?(Number.isFinite(Number(retryAfter))?Number(retryAfter)*1000:Date.parse(retryAfter)-Date.now()):NaN;
  this.failure={kind,retryable:['rate_limit','timeout','transient'].includes(kind),statusCode:status,...(code?{code:code.slice(0,80)}:{}),...(Number.isFinite(delay)&&delay>=0?{retryAfterMs:delay}:{})};
 }
}
export function classifyProviderFailure(error:unknown):ProviderFailure {
 if(error instanceof ProviderResponseError)return error.failure??{kind:'permanent',retryable:false,code:error.code};
 if(error instanceof ProviderHttpError||error instanceof ProviderRetryWindowError)return error.failure;
 if(error instanceof Error){
  if(error.name==='TimeoutError'||(error as NodeJS.ErrnoException).code==='ETIMEDOUT')return {kind:'timeout',retryable:true};
  if(error.name==='AbortError')return {kind:'cancelled',retryable:false};
  const code=(error.cause as NodeJS.ErrnoException|undefined)?.code??(error as NodeJS.ErrnoException).code;
  if(['ETIMEDOUT','ECONNABORTED','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'].includes(code??''))return {kind:'timeout',retryable:true};
  if(['ECONNRESET','ECONNREFUSED','EAI_AGAIN','ENOTFOUND','UND_ERR_SOCKET'].includes(code??'')||error instanceof TypeError&&/fetch failed/iu.test(error.message))return {kind:'transport',retryable:true};
  if(error.name==='EditorialBudgetError')return {kind:'permanent',retryable:false,code:(error as Error&{code:string}).code};
  if(error.name==='ProviderError')return {kind:'permanent',retryable:false};
 }
 // Unknown failures keep the pre-existing bounded worker retry policy.
 return {kind:'unknown',retryable:true};
}
/** Concurrent failures must never hide a definitive billing stop. */
export function dominantProviderError(errors:readonly unknown[]):unknown{
 return errors.find(error=>classifyProviderFailure(error).kind==='credits_exhausted')??errors.find(error=>!classifyProviderFailure(error).retryable)??errors[0];
}
export async function settleProviderCalls<T>(calls:readonly Promise<T>[]):Promise<T[]>{
 const results=await Promise.allSettled(calls),errors=results.filter((r):r is PromiseRejectedResult=>r.status==='rejected').map(r=>r.reason);
 if(errors.length)throw dominantProviderError(errors);
 return results.map(r=>(r as PromiseFulfilledResult<T>).value);
}
