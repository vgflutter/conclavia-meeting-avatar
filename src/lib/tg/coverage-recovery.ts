import {COVERAGE_WINDOW_CLOSED,dailySiteProduct,localEditionDate} from './schedule';
import {classifyProviderFailure} from '../podcast/provider-failure';
import {mergeEvidenceDossier} from './evidence-cache';
import {createHash} from 'node:crypto';
import {EditorialBudgetError} from './consumption';
import {eventItalia} from './editorial-profile';
import {dailyStoryRange} from './format';
import {requireDailyCoverage,TgCoverageError,TgEditorialError} from './editorial';
import {applySourceEditorReview,type SourceEditorCheck} from './selection-review';
import type {TgProduct,TgResearch,TgStory} from './types';
import {SELECTION_SNAPSHOT_TTL_MS,selectionSnapshotIsCurrent,type SelectionSnapshot} from './selection-snapshot';

export const MAX_COVERAGE_ROUNDS=3;
const DAILY_STORY_TARGET_MIN=5;
const OPTIONAL_COVERAGE_TIMEOUT_MS=4*60_000;
interface CoverageVerification{
 checks:Record<string,SourceEditorCheck>;context?:TgResearch['retrievedContext'];dossier?:TgResearch['dossier'];
 consultedUrls?:Record<string,string[]>;
}
export interface CoverageRound {
 round:number;status:'started'|'completed'|'invalid';at:string;candidateCount?:number;acceptedCount?:number;
 reason?:string;selectionReport?:import('./selection-report').SelectionReport;checks?:Record<string,SourceEditorCheck>;
 selection?:SelectionSnapshot;incoming?:TgResearch;incomingAt?:string;restoredAt?:string;
 verification?:CoverageVerification;
 followUp?:{status:'started'|'completed'|'unavailable';issue?:string;retryPending?:boolean;
  candidates:{storyId:string;headline:string;reason:string;sourceUrls:string[];consultedUrls?:string[]}[]};
}
export interface CoverageRecoveryState {
 collection?:import('./sources').FeedCollectionHealth;
 version:1;rounds:CoverageRound[];retained:TgResearch;rejectedKeys:string[];
 corroborationRestart?:{at:string;attempt:number;archive:string;archiveSha256:string};
}
export function emptyCoverageRecovery(now:Date):CoverageRecoveryState{
 return {version:1,rounds:[],retained:{sources:[],stories:[],collectedAt:now.toISOString(),searchCalls:0,warnings:[]},rejectedKeys:[]};
}
export interface CoverageRecoveryContext {
 round:number;missing:number;retained:TgResearch;rejectedKeys:string[];feedback:string;
 signal:AbortSignal;
 selection?:SelectionSnapshot;
}
export interface CoverageRecoveryPorts {
 now():Date;signal:AbortSignal;deadline?:Date;initial?:CoverageRecoveryState;
 supplementSparseRundown?:boolean;
 find(context:CoverageRecoveryContext):Promise<TgResearch>;
 prepare?(context:CoverageRecoveryContext):Promise<SelectionSnapshot>;
 verify(pool:TgResearch,signal:AbortSignal):Promise<CoverageVerification>;
 verifyRejected?(pool:TgResearch,checks:Record<string,SourceEditorCheck>,signal:AbortSignal):Promise<CoverageVerification>;
 readIncoming?(context:CoverageRecoveryContext):Promise<{incoming:TgResearch;incomingAt:string}|undefined>;
 saveIncoming?(context:CoverageRecoveryContext,incoming:TgResearch,incomingAt:string):Promise<void>;
 save(state:CoverageRecoveryState,detail:string):Promise<void>;
}
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// App-owned web proof IDs are derived after selection. They must not rename the
// selected event or detach its existing dossier on the next coverage merge.
export const candidateKey=(s:TgStory)=>hash({headline:s.headline,facts:s.facts,sourceIds:s.sourceIds.filter(id=>!id.startsWith('web_')).sort(),development:s.changedSinceYesterday});
/** Merge evidence, never merge two contradictory snapshots of the same source.
 * Canonical candidate IDs avoid collisions between separate researcher calls. */
export function mergeCoverageCandidates(retained:TgResearch,incoming:TgResearch,rejectedKeys:readonly string[],now:Date):TgResearch{
 const sources=new Map(retained.sources.map(s=>[s.id,s]));
 for(const s of incoming.sources){
  const previous=sources.get(s.id);
  if(previous&&hash(previous)!==hash(s)){
   const reviewed=retained.selectionReport?.candidates.some(c=>c.check?.coreSupported&&c.check.coherentSources&&c.check.fresh&&c.check.sources?.some(v=>hash(v)===hash(previous)));
   if(!reviewed||hash({...previous,independentGroup:s.independentGroup})!==hash(s))throw new TgCoverageError('Fonte modificata fra i giri: aggiornare le prove esplicitamente prima di riusarla');
   continue; // Preserve the explicitly reviewed original agency, not its feed label.
  }
  sources.set(s.id,s);
 }
 const stories=new Map<string,TgStory>(),banned=new Set(rejectedKeys);
 for(const s of [...retained.stories,...incoming.stories]){
  const key=candidateKey(s);if(!banned.has(key))stories.set(key,{...s,id:`c_${key.slice(0,24)}`});
 }
 if(stories.size>26)throw new TgCoverageError('Bacino combinato oltre il budget: nessun recupero illimitato');
 const values=[...stories.values()].sort((a,b)=>b.importance-a.importance),used=new Set(values.flatMap(s=>s.sourceIds));
 return {dossier:mergeEvidenceDossier(retained.dossier,incoming.dossier),...(incoming.selectionReport?{selectionReport:incoming.selectionReport}:{}),reservePool:[...new Map([...(retained.reservePool??[]),...(incoming.reservePool??[])].map(r=>[r.story.id,r])).values()],sources:[...sources.values()].filter(s=>used.has(s.id)),stories:values,collectedAt:now.toISOString(),searchCalls:retained.searchCalls+incoming.searchCalls,warnings:[...new Set([...retained.warnings,...incoming.warnings])]};
}
/** Finish source checks before looking for other events to fill the rundown. */
export async function recoverDailyCoverage(product:TgProduct,ports:CoverageRecoveryPorts):Promise<TgResearch>{
 const range=dailyStoryRange(product);
 const state=ports.initial?structuredClone(ports.initial):emptyCoverageRecovery(ports.now());
 if(state.version!==1||state.rounds.length>MAX_COVERAGE_ROUNDS||state.rounds.some((r,i)=>r.round!==i+1))throw new TgCoverageError('Stato del recupero non valido: non azzerare i tentativi');
 const checkWindow=()=>{ports.signal.throwIfAborted();if(ports.deadline&&ports.now().getTime()>=ports.deadline.getTime())throw new TgCoverageError(COVERAGE_WINDOW_CLOSED);};
 const needsSupplement=()=>ports.supplementSparseRundown&&eventItalia(product)&&dailySiteProduct(product)&&product.automatic
  &&state.rounds[0]?.status==='completed'&&state.retained.stories.length>=range.min&&state.retained.stories.length<DAILY_STORY_TARGET_MIN
  &&!state.retained.reservePool?.length&&state.retained.stories.every(story=>state.rounds[0].checks?.[story.id]);
 const hasCoverage=()=>state.retained.stories.length>=range.min;
 checkWindow();
 if(state.rounds.at(-1)?.status!=='started'&&state.rounds.length&&hasCoverage()&&(state.rounds.length>1||!needsSupplement())){requireDailyCoverage(product,state.retained);return state.retained;}
 const resume=state.rounds.at(-1)?.status==='started';
 for(let round=state.rounds.length+(resume?0:1);round<=MAX_COVERAGE_ROUNDS;round++){
  checkWindow();
  const supplement=round===2&&needsSupplement();
  const roundSignal=supplement?AbortSignal.any([ports.signal,AbortSignal.timeout(OPTIONAL_COVERAGE_TIMEOUT_MS)]):ports.signal;
  const missing=Math.max(0,(supplement?DAILY_STORY_TARGET_MIN:range.min)-state.retained.stories.length);
  const report:CoverageRound=state.rounds[round-1]??{round,status:'started',at:ports.now().toISOString()};
  if(!state.rounds[round-1])state.rounds.push(report);
  const keepAfterSupplement=async(error:unknown)=>{
   ports.signal.throwIfAborted();
   report.status='invalid';report.reason=error instanceof Error?error.message:'Ricerca integrativa non disponibile';
   await ports.save(structuredClone(state),`Ricerca integrativa non riuscita; conservate le ${state.retained.stories.length} notizie già verificate`);
   requireDailyCoverage(product,state.retained);return state.retained;
  };
  const supplementalBudgetRefusal=(error:unknown)=>error instanceof EditorialBudgetError
   &&['editorial_budget_limit','editorial_cost_limit'].includes(error.code);
  await ports.save(structuredClone(state),supplement?`Ricerca integrativa: ${state.retained.stories.length} notizie già verificate, cercati altri servizi o riserve`:`Ricerca ${round}/${MAX_COVERAGE_ROUNDS}: ${state.retained.stories.length} notizie valide conservate, ne mancano ${missing}`);
  let incoming:TgResearch;
  try{
   const previousRounds=state.rounds.slice(0,-1).map(previous=>({
    round:previous.round,status:previous.status,reason:previous.reason,acceptedCount:previous.acceptedCount,
    candidates:previous.selectionReport?.candidates.map(({headline,decision,reason,sourceIds})=>({headline,decision,reason,sourceIds})),
    validationRejections:previous.selectionReport?.validationRejections,
   }));
   const context:CoverageRecoveryContext={round,missing,signal:roundSignal,retained:structuredClone(state.retained),rejectedKeys:[...state.rejectedKeys],feedback:JSON.stringify({instruction:`${eventItalia(product)?'Return additional candidates distinct from the retained stories. Preserve original dates and uncertainty; a recurring event is not a duplicate merely because it began earlier. Do not return retained stories or unchanged rejected candidates without new supporting evidence. ': 'Return ONLY new, distinct developments. The controller retains valid stories; do not return those again. do not repeat unchanged rejected candidates or relabel yesterday news. '}${eventItalia(product)?'Compare consequential eligible events for the Italian audience with no category or national quotas.':'Broaden Italian economy, work, services, society, science, culture and sport before using global exceptions.'}`,missing,previousRounds,retained:state.retained.stories})};
   context.selection=structuredClone(report.selection);
   if(ports.readIncoming&&report.selection&&!report.incoming&&!report.verification&&!report.checks&&!report.reason){
    const completed=await ports.readIncoming(context);
    if(completed){report.incoming=completed.incoming;report.incomingAt=completed.incomingAt;report.restoredAt=ports.now().toISOString();}
   }
   const now=ports.now(),restored=Date.parse(report.restoredAt??'');
   // Restoring same-day candidates renews only the chance to corroborate
   // them. Their original dates are kept and verify still refreshes evidence.
   const replay=report.incoming&&(!report.selection||selectionSnapshotIsCurrent(report.selection,product,round,new Date(report.selection.at)))
    &&restored<=now.getTime()&&now.getTime()-restored<SELECTION_SNAPSHOT_TTL_MS
    &&localEditionDate(new Date(report.incoming.collectedAt),product.timezone)===localEditionDate(now,product.timezone);
   const current=report.selection?selectionSnapshotIsCurrent(report.selection,product,round,now):now.getTime()-Date.parse(report.incomingAt??report.at)<SELECTION_SNAPSHOT_TTL_MS;
   if(!current&&!replay&&!report.verification){
    delete report.selection;delete report.incoming;delete report.incomingAt;delete report.restoredAt;
    await ports.save(structuredClone(state),`Ricerca ${round}: snapshot tecnico scaduto o incompatibile; aggiornare le prove nello stesso giro, contatori e primo avvio conservati`);
   }
   if(ports.prepare&&!report.selection&&!replay){
    report.selection=await ports.prepare(context);
    if(!selectionSnapshotIsCurrent(report.selection,product,round,ports.now()))throw Error('Snapshot selezione non valido');
    state.collection=report.selection.collection;
    await ports.save(structuredClone(state),`Ricerca ${round}: catalogo e parametri congelati prima della chiamata; ripresa tecnica sullo stesso giro`);
   }
   context.selection=structuredClone(report.selection);
   if(report.incoming)incoming=report.incoming;
   else{
    incoming=await ports.find(context);
    const incomingAt=ports.now().toISOString();
    await ports.saveIncoming?.(context,incoming,incomingAt);
    report.incomingAt??=incomingAt;
   }
   report.incoming=incoming;report.incomingAt??=ports.now().toISOString();
   await ports.save(structuredClone(state),`Ricerca ${round}: candidate salvate prima della corroborazione`);
  }catch(error){
   if(supplement&&(roundSignal.aborted||error instanceof TgEditorialError||supplementalBudgetRefusal(error)||classifyProviderFailure(error).retryable))return keepAfterSupplement(error);
   if(!(error instanceof TgEditorialError))throw error;
   report.status='invalid';report.reason=error.message;await ports.save(structuredClone(state),`Ricerca ${round}: selezione da correggere (${error.message.slice(0,160)}); recupero successivo automatico`);continue;
  }
  checkWindow();
  let pool:TgResearch;
  try{pool=mergeCoverageCandidates(state.retained,incoming,state.rejectedKeys,ports.now());}
  catch(error){if(supplement&&error instanceof TgCoverageError)return keepAfterSupplement(error);throw error;}
  const retainedIds=new Set(state.retained.stories.map(story=>story.id));
  const toVerify=supplement?{...pool,stories:pool.stories.filter(story=>!retainedIds.has(story.id))}:pool;
  let checked:CoverageVerification;
  try{
   if(report.verification)checked=report.verification;
   else{roundSignal.throwIfAborted();checked=toVerify.stories.length?await ports.verify(toVerify,roundSignal):{checks:{}};roundSignal.throwIfAborted();}
  }
  catch(error){if(supplement&&(roundSignal.aborted||supplementalBudgetRefusal(error)||classifyProviderFailure(error).retryable))return keepAfterSupplement(error);throw error;}
  const pendingFollowUp=report.followUp?.status==='started'&&report.followUp.retryPending?report.followUp:undefined;
  if(report.followUp?.status==='started'&&!pendingFollowUp){
   report.followUp.status='unavailable';report.followUp.issue='Riscontro interrotto prima del verdetto';
  }else if((!report.followUp||pendingFollowUp)&&ports.verifyRejected){
   const alreadyChecked=new Set(state.rounds.flatMap(r=>r.followUp?.candidates.map(c=>c.storyId)??[]));
   const pendingIds=new Set(pendingFollowUp?.candidates.map(c=>c.storyId));
   const stories=toVerify.stories.filter(story=>pendingFollowUp?pendingIds.has(story.id):
    !alreadyChecked.has(story.id)&&checked.checks[story.id]?.decisionReason==='corroboration');
   if(stories.length){
    const followUp:NonNullable<CoverageRound['followUp']>=pendingFollowUp??{status:'started',candidates:stories.map(({id,headline})=>{
     const check=checked.checks[id];return {storyId:id,headline,reason:check.reason,sourceUrls:check.sourceUrls};
    })};
    report.followUp=followUp;report.verification=structuredClone(checked);
    delete followUp.retryPending;
    await ports.save(structuredClone(state),`Riscontro mirato sulle fonti di ${stories.length} candidate prima degli scarti`);
    try{
     roundSignal.throwIfAborted();
     const ids=new Set(stories.map(s=>s.id));
     const reviewed=await ports.verifyRejected({...toVerify,stories,dossier:mergeEvidenceDossier(toVerify.dossier,checked.dossier)},checked.checks,roundSignal);
     roundSignal.throwIfAborted();
     if(stories.some(s=>!reviewed.checks[s.id]))throw new TgEditorialError('Riscontro mirato senza verdetto per tutte le candidate');
     checked={checks:{...checked.checks,...Object.fromEntries(stories.map(s=>[s.id,reviewed.checks[s.id]]))},
      context:[...(checked.context??[]).filter(c=>!ids.has(c.storyId)),...(reviewed.context??[])],
      dossier:mergeEvidenceDossier(checked.dossier,reviewed.dossier)};
     for(const candidate of followUp.candidates)candidate.consultedUrls=reviewed.consultedUrls?.[candidate.storyId]??[];
     followUp.status='completed';
     delete followUp.issue;
    }catch(error){
     const failure=classifyProviderFailure(error);
     if(!supplement&&!ports.signal.aborted&&product.automatic&&dailySiteProduct(product)
       &&failure.retryable&&['timeout','transport','rate_limit','transient'].includes(failure.kind)){
      followUp.retryPending=true;
      followUp.issue='Riscontro da riprendere dopo un errore temporaneo del provider';
      await ports.save(structuredClone(state),followUp.issue);
      throw error;
     }
     followUp.status='unavailable';followUp.issue=error instanceof Error?error.message:'Riscontro non disponibile';
     await ports.save(structuredClone(state),'Riscontro mirato non completato; decisioni originali conservate');
     ports.signal.throwIfAborted();
    }
   }
  }
  if(supplement){
   checked.checks={...state.rounds[0].checks,...checked.checks};
   checked.context=[...(state.retained.retrievedContext??[]),...(checked.context??[])];
  }
  const accepted=applySourceEditorReview(pool,checked.checks,product,undefined,ports.now());
  accepted.dossier=mergeEvidenceDossier(pool.dossier,checked.dossier);
  const kept=new Set(accepted.stories.map(s=>s.id));accepted.retrievedContext=checked.context?.filter(c=>kept.has(c.storyId));
  accepted.reservePool=accepted.reservePool?.map(r=>({...r,context:checked.context?.find(c=>c.storyId===r.story.id)??r.context,
   ...(supplement&&retainedIds.has(r.story.id)?{checkedAt:state.retained.collectedAt}:{})}));
  accepted.warnings.push(...pool.stories.filter(s=>!kept.has(s.id)&&!accepted.warnings.some(w=>w.startsWith(s.id+':'))).map(s=>`${s.id}: ${checked.checks[s.id]?.reason??'Verifica fonti mancante'}`));
  for(const s of pool.stories){
   const c=checked.checks[s.id];
   if(!c||!c.coreSupported||!c.coherentSources||!c.fresh||c.scope==='exclude'&&c.decisionReason!=='relevance')state.rejectedKeys.push(candidateKey(s));
  }
  state.rejectedKeys=[...new Set(state.rejectedKeys)];state.retained=accepted;
  report.selectionReport=accepted.selectionReport;report.status='completed';report.checks=checked.checks;report.candidateCount=pool.stories.length;report.acceptedCount=accepted.stories.length;
  delete report.selection;delete report.incoming;delete report.incomingAt;delete report.restoredAt;delete report.verification;
  const seekSupplement=round===1&&needsSupplement();
  const count=accepted.stories.length;
  await ports.save(structuredClone(state),count<range.min?`Ricerca ${round}: ${count}/${range.min} valide, ricerca integrativa immediata`
   :seekSupplement?`Conservate ${count} notizie verificate; ricerca integrativa prima del copione`
   :supplement&&count<DAILY_STORY_TARGET_MIN?`Ricerca integrativa conclusa con ${count} notizie verificate rispetto all’obiettivo di ${DAILY_STORY_TARGET_MIN}; scarti nel rapporto di selezione`
   :`Copertura raggiunta: ${count} notizie; proseguono scrittura e controlli A/B`);
  checkWindow();
  if(accepted.stories.length>=range.min&&!seekSupplement){requireDailyCoverage(product,accepted);return accepted;}
 }
 throw new TgCoverageError(`Anomalia di raccolta/selezione dopo ${state.rounds.length} giri: ${state.retained.stories.length}/${range.min} notizie verificate. Controllare disponibilità fonti, date, indipendenza e filtri; nessuna pubblicazione incompleta`);
}
