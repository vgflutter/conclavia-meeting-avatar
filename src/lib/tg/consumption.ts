import type {ProviderObservation} from '../podcast/provider-telemetry';
import {CORROBORATION_INPUT_ANOMALY,CORROBORATION_MAX_ATTEMPTS} from './corroboration-anomaly';

// 800k is an attention threshold. The configurable hard ceiling is separate.
export const EDITORIAL_INPUT_ATTENTION=800_000;
export const EDITORIAL_CONSUMPTION_LIMITS={requests:80,inputTokens:1_600_000,outputTokens:150_000} as const;
export function editorialConsumptionLimits(env:Record<string,string|undefined>=process.env){
 const inputTokens=env.TG_EDITORIAL_INPUT_HARD_LIMIT===undefined?EDITORIAL_CONSUMPTION_LIMITS.inputTokens:Number(env.TG_EDITORIAL_INPUT_HARD_LIMIT);
 if(!Number.isSafeInteger(inputTokens)||inputTokens<EDITORIAL_INPUT_ATTENTION)throw Error('TG_EDITORIAL_INPUT_HARD_LIMIT deve essere un intero almeno pari alla soglia di attenzione');
 return {...EDITORIAL_CONSUMPTION_LIMITS,inputTokens};
}
export class EditorialBudgetError extends Error {
 constructor(message:string,readonly code='editorial_budget_limit'){super(message);this.name='EditorialBudgetError';}
}
// Standard USD estimates, including 30-minute cache writes.
// https://developers.openai.com/api/docs/models/gpt-5.4
// https://developers.openai.com/api/docs/pricing
function gpt6Rates(model:string){
 if(/^gpt-6\.1-terra(?:-\d{4}-\d{2}-\d{2})?$/u.test(model))return {input:1,cached:.05,write:1.25,output:5};
 if(/^gpt-6\.[12]-sol(?:-\d{4}-\d{2}-\d{2})?$/u.test(model))return {input:2,cached:.10,write:2.5,output:10};
 if(/^gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/u.test(model))return {input:8,cached:.40,write:10,output:40};
}
export function editorialCostEstimate(model:string,input:number,cached:number,output:number,web=0,writes=0){
 const rates=gpt6Rates(model);
 if(rates){
  const long=input>272000,read=Math.min(input,cached),write=Math.min(Math.max(0,input-read),writes);
  return ((input-read-write)*rates.input+read*rates.cached+write*rates.write)*(long?2:1)/1e6+output*rates.output*(long?1.5:1)/1e6+web*.01;
 }
 const mini=/^gpt-5\.4-mini(?:-\d{4}-\d{2}-\d{2})?$/u.test(model),full=/^gpt-5\.4(?:-\d{4}-\d{2}-\d{2})?$/u.test(model);
 if(!mini&&!full)throw new EditorialBudgetError('Stima monetaria non disponibile per il modello configurato','editorial_cost_limit');
 const long=full&&input>272000;
 return (Math.max(0,input-cached)*(mini?0.75:2.5)+Math.min(input,cached)*(mini?0.075:0.25))*(long?2:1)/1e6+output*(mini?4.5:15)*(long?1.5:1)/1e6+web*.01;
}
const operations=new Set(['tg_source_selection','tg_editorial_enrichment','tg_web_evidence','tg_research_corroboration','tg_script','tg_narrative_revision','tg_editorial_patch','tg_replacement_slot','tg_script_review_b','tg_freshness_audit','tg_independent_audit','tg_final_video_review']);
type RecordEntry=Partial<ProviderObservation>&{kind?:string;jobId?:string;workerAttempt?:number;retryUntil?:string;maximumAdditionalUsd?:number;maximumRequests?:number;baseline?:{requests:number}};
export function consumptionJournal(text:string,requireHistory=false):RecordEntry[]{
 try{
  if(requireHistory&&!text.trim())throw Error('Diario assente alla ripresa');
  return text.split('\n').filter(s=>s.trim()).map(line=>{
  const entry=JSON.parse(line);
  if(!entry||typeof entry!=='object'||Array.isArray(entry)||['inputTokens','outputTokens','cachedInputTokens','cacheWriteTokens','durationMs'].some(k=>entry[k]!==undefined&&(!Number.isFinite(entry[k])||entry[k]<0)))throw Error('Record non valido');
  return entry;
 });}catch{
  const error=new Error('Diario provider non valido: budget non ricostruibile, nessun reset consentito');error.name='ProviderError';throw error;
 }
}
/** A separately authorized continuation uses the same cumulative journal. */
export function editorialJobConsumptionLimits(records:RecordEntry[],jobId:string){
 const limits=editorialConsumptionLimits();
 const authorization=records.findLast(r=>r.kind==='request-limit-authorization'&&r.jobId===jobId);
 if(!authorization)return limits;
 const requests=authorization.maximumRequests;
 if(typeof requests!=='number'||!Number.isSafeInteger(requests)||requests<limits.requests)
  throw new EditorialBudgetError('Autorizzazione al limite richieste non valida');
 return {...limits,requests};
}
export function editorialConsumption(records:RecordEntry[]){
 const providers=records.filter(r=>r.kind==='provider'&&operations.has(r.operation??''));
 const phases=records.filter(r=>r.kind==='phase');
 const totals=(rows:RecordEntry[])=>({requests:rows.length,inputTokens:rows.reduce((n,r)=>n+(r.inputTokens??0),0),cachedInputTokens:rows.reduce((n,r)=>n+(r.cachedInputTokens??0),0),cacheWriteTokens:rows.reduce((n,r)=>n+(r.cacheWriteTokens??0),0),outputTokens:rows.reduce((n,r)=>n+(r.outputTokens??0),0),providerDurationMs:rows.reduce((n,r)=>n+(r.durationMs??0),0),failures:rows.filter(r=>r.ok===false).length,usageUnavailable:rows.filter(r=>r.inputTokens===undefined||r.outputTokens===undefined).length});
 const production=phases.filter(r=>r.operation==='production');
 const starts=production.map(r=>Date.parse(r.startedAt??'')).filter(Number.isFinite),ends=production.map(r=>Date.parse(r.finishedAt??'')).filter(Number.isFinite);
 return {version:1,...totals(providers),inputAttentionTokens:EDITORIAL_INPUT_ATTENTION,inputAttentionReached:totals(providers).inputTokens>=EDITORIAL_INPUT_ATTENTION,byOperation:Object.fromEntries([...new Set(providers.map(r=>r.operation!))].map(op=>[op,totals(providers.filter(r=>r.operation===op))])),
  activeProductionMs:production.reduce((n,r)=>n+(r.durationMs??0),0),
  elapsedIncludingPausesMs:starts.length&&ends.length?Math.max(...ends)-Math.min(...starts):null,
  phases:phases.map(r=>({operation:r.operation,durationMs:r.durationMs,startedAt:r.startedAt,finishedAt:r.finishedAt,ok:r.ok})),
  webSearchCalls:providers.some(r=>r.operation==='tg_web_evidence'&&r.webSearchCalls===undefined)?null:providers.reduce((n,r)=>n+(r.webSearchCalls??0),0),
  retryableFailures:providers.filter(r=>r.ok===false&&r.retryable===true).length,
  evidenceReuse:records.filter(r=>r.kind==='evidence-reuse').length,
  monetaryCost:null,monetaryCostReason:'Il provider non riporta addebiti o prezzi contrattuali nel diario; nessuna stima presentata come costo reale.',
 };
}
export function consumptionMarkdown(summary:ReturnType<typeof editorialConsumption>,status:{state:string;editorialRepairs:number;attempts:number;blockReason:string[];manualApprovalPending:boolean}){
 const seconds=(ms:number)=>(ms/1000).toFixed(1)+' s';
 return ['# Consumi editoriali',`Soglia di attenzione input: ${EDITORIAL_INPUT_ATTENTION}; superata con consumi noti: ${summary.inputAttentionReached?'sì':'no'}. Prenotazioni e uso sconosciuto restano separati dai token effettivi nel JSON.`,`Stato: ${status.state}; approvazione manuale in attesa: ${status.manualApprovalPending?'sì':'no'}.`,
  `Produzione attiva: ${seconds(summary.activeProductionMs)}; tempo tra primo avvio e ultimo arresto (incluse attese tra riprese): ${summary.elapsedIncludingPausesMs===null?'non disponibile':seconds(summary.elapsedIncludingPausesMs)}.`,
  `Tentativi worker: ${status.attempts}; revisioni applicate: ${status.editorialRepairs}; errori tecnici ripetibili registrati: ${summary.retryableFailures} (non prova di retry eseguiti).`,
  '', '| Operazione | Richieste | Input | Cached (parte input) | Output | Tempo provider cumulato |', '| --- | ---: | ---: | ---: | ---: | ---: |',
  ...Object.entries(summary.byOperation).map(([op,r])=>`| ${op} | ${r.requests} | ${r.inputTokens} | ${r.cachedInputTokens} | ${r.outputTokens} | ${seconds(r.providerDurationMs)} |`),
  '',`Usage mancante: ${summary.usageUnavailable} richieste. Ricerche web: ${summary.webSearchCalls??'non misurate completamente nei log storici'}. Riusi di prove registrati: ${summary.evidenceReuse}.`,
  'I tempi provider comprendono concorrenza: non sommarli per ricavare la durata della pipeline. Le fasi e i relativi intervalli sono nel JSON.',
  summary.monetaryCostReason,`Blocco: ${status.blockReason.join('; ')||'nessuno registrato'}.`,''].join('\n');
}
/** Reservations are estimates, never actual usage. Reconcile by call identity;
 * retain unknown usage separately, including across resume. */
export function editorialConsumptionGuard(records:RecordEntry[],limits:{requests:number;inputTokens:number;outputTokens:number}=editorialConsumptionLimits(),options:{enforceRequestLimits?:boolean;enforceTokenLimits?:boolean;additionalUsd?:number;onAttention?:(usage:object)=>void}={}){
 const initial=editorialConsumption(records);let requests=initial.requests,input=initial.inputTokens,output=initial.outputTokens;
 const isCorroborationRetry=(entry:Pick<Partial<ProviderObservation>,'operation'|'retryOf'>)=>
  entry.operation==='tg_research_corroboration'&&entry.retryOf===CORROBORATION_INPUT_ANOMALY;
 let corroborationRetries=records.filter(entry=>entry.kind==='provider'&&isCorroborationRetry(entry)).length;
 const tokenLimitsEnforced=options.enforceTokenLimits!==false;
 const requestLimitsEnforced=options.enforceRequestLimits!==false;
 let uncertainInput=0,uncertainOutput=0,additionalUsd=0,warned=false,releaseRequestsBeyondCeiling=0;
 type Reservation={input:number;output:number;usd:number;settled:Promise<void>;release:()=>void};
 const reservations=new Map<string,Reservation>();
 type Meta=Pick<ProviderObservation,'callId'|'operation'|'requestBytes'|'maxOutputTokens'|'toolInputTokenReserve'|'maxWebSearchCalls'|'retryOf'>&Partial<Pick<ProviderObservation,'model'>>;
 const reserve=(meta:Partial<Meta>)=>({input:meta.requestBytes?Object.values(meta.requestBytes).reduce((n,v)=>n+v,0)+2048+(meta.toolInputTokenReserve??0):0,output:meta.maxOutputTokens??0});
 if(options.additionalUsd!==undefined&&(!Number.isFinite(options.additionalUsd)||options.additionalUsd<=0))throw Error('Limite USD aggiuntivo non valido');
 // A worker retry belongs to the same authorization. Restore its original
 // baseline and all subsequent usage; never grant the allowance again.
 const authorizationIndex=records.findIndex(r=>r.kind==='budget-authorization'),authorization=records[authorizationIndex];
 const additionalUsdLimit=authorization?.maximumAdditionalUsd??options.additionalUsd;
 if(authorization){
  const baseline=editorialConsumption(records.slice(0,authorizationIndex)).requests;
  if(!Number.isFinite(authorization.maximumAdditionalUsd)||authorization.maximumAdditionalUsd!<=0||authorization.baseline?.requests!==baseline||
   options.additionalUsd!==undefined&&options.additionalUsd!==additionalUsdLimit||
   records.slice(authorizationIndex+1).some(r=>r.kind==='budget-authorization'&&(r.maximumAdditionalUsd!==additionalUsdLimit||r.baseline?.requests!==baseline)))
   throw new EditorialBudgetError('Autorizzazione monetaria incoerente nel diario; nessun reset o nuovo invio consentito','editorial_cost_limit');
 }
 const cost=(r:Partial<ProviderObservation>)=>{
  const held=reserve(r);
  if(r.inputTokens===undefined&&!r.requestBytes||r.outputTokens===undefined&&r.maxOutputTokens===undefined)
   throw new EditorialBudgetError('Uso monetario sconosciuto senza metadati di prenotazione; nessun nuovo invio consentito','editorial_cost_limit');
  const model=r.responseModel??r.model??'',input=r.inputTokens??held.input,cached=r.cachedInputTokens??0;
  return editorialCostEstimate(model,input,cached,r.outputTokens??held.output,
   r.webSearchCalls??(r.operation==='tg_web_evidence'?r.maxWebSearchCalls??4:0),r.cacheWriteTokens??(gpt6Rates(model)?Math.max(0,input-cached):0));
 };
 if(authorization)for(const r of records.slice(authorizationIndex+1))if(r.kind==='provider'&&operations.has(r.operation??''))additionalUsd+=cost(r);
 for(const r of records)if(r.kind==='provider'&&operations.has(r.operation??'')&&(r.inputTokens===undefined||r.outputTokens===undefined)){
  const held=reserve(r);uncertainInput+=r.inputTokens===undefined?held.input:0;uncertainOutput+=r.outputTokens===undefined?held.output:0;
 }
 const snapshot=()=>({requests,knownInputTokens:input,knownOutputTokens:output,unknownInputReservation:uncertainInput,unknownOutputReservation:uncertainOutput,
  pendingInputReservation:[...reservations.values()].reduce((n,v)=>n+v.input,0),pendingOutputReservation:[...reservations.values()].reduce((n,v)=>n+v.output,0),
  additionalEstimatedUsd:additionalUsd,pendingEstimatedUsd:[...reservations.values()].reduce((n,v)=>n+v.usd,0),additionalUsdLimit,inputAttentionTokens:EDITORIAL_INPUT_ATTENTION,hardLimits:limits,tokenLimitsEnforced,requestLimitsEnforced,releaseRequestsBeyondCeiling,corroborationRetries});
 const attention=()=>{if(!warned&&input>=EDITORIAL_INPUT_ATTENTION){warned=true;options.onAttention?.(snapshot());}};
 const before=(meta:Meta,siteReleaseCheck=false):void|Promise<void>=>{
  if(!operations.has(meta.operation))return;
  attention();const held=reserve(meta),pending=[...reservations.values()];
  const model=meta.model??'';
  const usd=additionalUsdLimit===undefined?0:editorialCostEstimate(model,held.input,0,held.output,meta.maxWebSearchCalls??(meta.operation==='tg_web_evidence'?4:0),gpt6Rates(model)?held.input:0);
  const inputBound=input+uncertainInput,outputBound=output+uncertainOutput;
  const exceedsTokens=(reservedInput:number,reservedOutput:number)=>tokenLimitsEnforced&&(inputBound>=limits.inputTokens||outputBound>=limits.outputTokens||inputBound+reservedInput>limits.inputTokens||outputBound+reservedOutput>limits.outputTokens);
  const releaseRequest=siteReleaseCheck&&['tg_web_evidence','tg_freshness_audit','tg_final_video_review','tg_editorial_patch','tg_script_review_b','tg_research_corroboration'].includes(meta.operation);
  const corroborationRetry=isCorroborationRetry(meta),ordinaryRequests=requests-corroborationRetries;
  if(requestLimitsEnforced&&corroborationRetry&&corroborationRetries>=CORROBORATION_MAX_ATTEMPTS-1)
   throw new EditorialBudgetError(`Corroborazione OpenAI: esauriti i ${CORROBORATION_MAX_ATTEMPTS-1} reinvii tecnici dell’edizione`,'daily_corroboration_attempts_exhausted');
  if((requestLimitsEnforced&&!releaseRequest&&!corroborationRetry&&ordinaryRequests>=limits.requests)||exceedsTokens(held.input,held.output))
   throw new EditorialBudgetError(`Budget tecnico editoriale: limite di sicurezza interno raggiunto; ${ordinaryRequests}/${limits.requests} richieste ordinarie, ${corroborationRetries} reinvii di corroborazione, ${input}/${limits.inputTokens} input noti, ${output}/${limits.outputTokens} output noti; uso sconosciuto riservato ${uncertainInput}/${uncertainOutput}; nuova riserva ${held.input}/${held.output}. Nessun invio; non è quota provider esaurita`);
  if(additionalUsdLimit!==undefined&&additionalUsd+usd>additionalUsdLimit+1e-9)
   throw new EditorialBudgetError(`Budget tecnico monetario interno: stima aggiuntiva ${additionalUsd.toFixed(4)} USD, nuova riserva ${usd.toFixed(4)} USD, limite autorizzato ${additionalUsdLimit.toFixed(2)} USD; nessun nuovo invio`,'editorial_cost_limit');
  if(pending.length&&(exceedsTokens(held.input+pending.reduce((n,v)=>n+v.input,0),held.output+pending.reduce((n,v)=>n+v.output,0))||additionalUsdLimit!==undefined&&additionalUsd+usd+pending.reduce((n,v)=>n+v.usd,0)>additionalUsdLimit+1e-9))
   return Promise.race(pending.map(v=>v.settled)).then(()=>before(meta,siteReleaseCheck));
  if(releaseRequest&&ordinaryRequests>=limits.requests)releaseRequestsBeyondCeiling++;
  if(corroborationRetry)corroborationRetries++;
  requests++;
  if(meta.callId){let release!:()=>void;const settled=new Promise<void>(resolve=>{release=resolve;});reservations.set(meta.callId,{...held,usd,settled,release});}
 };
 return {before,snapshot,
  record(event:ProviderObservation){if(operations.has(event.operation)){
   const held=event.callId?reservations.get(event.callId):undefined;
   if(event.callId)reservations.delete(event.callId);
   input+=event.inputTokens??0;output+=event.outputTokens??0;
   uncertainInput+=event.inputTokens===undefined?held?.input??reserve(event).input:0;
   uncertainOutput+=event.outputTokens===undefined?held?.output??reserve(event).output:0;
   if(additionalUsdLimit!==undefined)additionalUsd+=cost(event);
   held?.release();attention();
  }},
 };
}
