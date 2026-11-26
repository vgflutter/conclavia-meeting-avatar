import {COVERAGE_WINDOW_CLOSED} from './schedule';
import {mergeEvidenceDossier} from './evidence-cache';
import {createHash} from 'node:crypto';
import {eventItalia} from './editorial-profile';
import {dailyStoryRange} from './format';
import {requireDailyCoverage,TgCoverageError,TgEditorialError} from './editorial';
import {applySourceEditorReview,type SourceEditorCheck} from './selection-review';
import type {TgProduct,TgResearch,TgStory} from './types';
import {SELECTION_SNAPSHOT_TTL_MS,selectionSnapshotIsCurrent,type SelectionSnapshot} from './selection-snapshot';

export const MAX_COVERAGE_ROUNDS=3;
export interface CoverageRound {
 round:number;status:'started'|'completed'|'invalid';at:string;candidateCount?:number;acceptedCount?:number;
 reason?:string;selectionReport?:import('./selection-report').SelectionReport;checks?:Record<string,SourceEditorCheck>;
 selection?:SelectionSnapshot;incoming?:TgResearch;incomingAt?:string;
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
 selection?:SelectionSnapshot;
}
export interface CoverageRecoveryPorts {
 now():Date;signal:AbortSignal;deadline?:Date;initial?:CoverageRecoveryState;
 find(context:CoverageRecoveryContext):Promise<TgResearch>;
 prepare?(context:CoverageRecoveryContext):Promise<SelectionSnapshot>;
 verify(pool:TgResearch):Promise<{checks:Record<string,SourceEditorCheck>;context?:TgResearch['retrievedContext'];dossier?:TgResearch['dossier']}>;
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
/** A short selection is an intermediate result, not a failed edition. Retry
 * coverage with NEW candidates; never turn a negative source verdict positive.
 * Provider/auth/quota errors propagate immediately, without a recovery loop. */
export async function recoverDailyCoverage(product:TgProduct,ports:CoverageRecoveryPorts):Promise<TgResearch>{
 const range=dailyStoryRange(product);
 const state=ports.initial?structuredClone(ports.initial):emptyCoverageRecovery(ports.now());
 if(state.version!==1||state.rounds.length>MAX_COVERAGE_ROUNDS||state.rounds.some((r,i)=>r.round!==i+1))throw new TgCoverageError('Stato del recupero non valido: non azzerare i tentativi');
 const checkWindow=()=>{ports.signal.throwIfAborted();if(ports.deadline&&ports.now().getTime()>=ports.deadline.getTime())throw new TgCoverageError(COVERAGE_WINDOW_CLOSED);};
 checkWindow();
 if(state.rounds.at(-1)?.status==='completed'&&state.retained.stories.length>=range.min){requireDailyCoverage(product,state.retained);return state.retained;}
 const resume=state.rounds.at(-1)?.status==='started';
 for(let round=state.rounds.length+(resume?0:1);round<=MAX_COVERAGE_ROUNDS;round++){
  checkWindow();
  const missing=Math.max(0,range.min-state.retained.stories.length);
  const report:CoverageRound=state.rounds[round-1]??{round,status:'started',at:ports.now().toISOString()};
  if(!state.rounds[round-1])state.rounds.push(report);
  await ports.save(structuredClone(state),`Ricerca ${round}/${MAX_COVERAGE_ROUNDS}: ${state.retained.stories.length} notizie valide conservate, ne mancano ${missing}`);
  let incoming:TgResearch;
  try{
   const context:CoverageRecoveryContext={round,missing,retained:structuredClone(state.retained),rejectedKeys:[...state.rejectedKeys],feedback:JSON.stringify({instruction:`${eventItalia(product)?'Return additional candidates distinct from the retained stories. Preserve original dates and uncertainty; a recurring event is not a duplicate merely because it began earlier. Do not return retained stories or unchanged rejected candidates without new supporting evidence. ': 'Return ONLY new, distinct developments. The controller retains valid stories; do not return those again. do not repeat unchanged rejected candidates or relabel yesterday news. '}${eventItalia(product)?'Compare consequential eligible events for the Italian audience with no category or national quotas.':'Broaden Italian economy, work, services, society, science, culture and sport before using global exceptions.'}`,missing,previousRounds:state.rounds.slice(0,-1).map(previous=>{const verdict={...previous};delete verdict.selection;delete verdict.incoming;return verdict;}),retained:state.retained.stories})};
   const current=report.selection?selectionSnapshotIsCurrent(report.selection,product,round,ports.now()):ports.now().getTime()-Date.parse(report.incomingAt??report.at)<SELECTION_SNAPSHOT_TTL_MS;
   if(!current){
    delete report.selection;delete report.incoming;delete report.incomingAt;
    await ports.save(structuredClone(state),`Ricerca ${round}: snapshot tecnico scaduto o incompatibile; aggiornare le prove nello stesso giro, contatori e primo avvio conservati`);
   }
   if(ports.prepare&&!report.selection){
    report.selection=await ports.prepare(context);
    if(!selectionSnapshotIsCurrent(report.selection,product,round,ports.now()))throw Error('Snapshot selezione non valido');
    state.collection=report.selection.collection;
    await ports.save(structuredClone(state),`Ricerca ${round}: catalogo e parametri congelati prima della chiamata; ripresa tecnica sullo stesso giro`);
   }
   context.selection=structuredClone(report.selection);
   incoming=report.incoming??await ports.find(context);
   report.incoming=incoming;report.incomingAt??=ports.now().toISOString();
   await ports.save(structuredClone(state),`Ricerca ${round}: candidate salvate prima della corroborazione`);
  }catch(error){
   if(!(error instanceof TgEditorialError))throw error;
   report.status='invalid';report.reason=error.message;await ports.save(structuredClone(state),`Ricerca ${round}: selezione da correggere (${error.message.slice(0,160)}); recupero successivo automatico`);continue;
  }
  checkWindow();
  const pool=mergeCoverageCandidates(state.retained,incoming,state.rejectedKeys,ports.now());
  const checked:{checks:Record<string,SourceEditorCheck>;context?:TgResearch['retrievedContext'];dossier?:TgResearch['dossier']}=pool.stories.length?await ports.verify(pool):{checks:{}};
  const accepted=applySourceEditorReview(pool,checked.checks,product,undefined,ports.now());
  accepted.dossier=mergeEvidenceDossier(pool.dossier,checked.dossier);
  const kept=new Set(accepted.stories.map(s=>s.id));accepted.retrievedContext=checked.context?.filter(c=>kept.has(c.storyId));
  accepted.reservePool=accepted.reservePool?.map(r=>({...r,context:checked.context?.find(c=>c.storyId===r.story.id)??r.context}));
  accepted.warnings.push(...pool.stories.filter(s=>!kept.has(s.id)&&!accepted.warnings.some(w=>w.startsWith(s.id+':'))).map(s=>`${s.id}: ${checked.checks[s.id]?.reason??'Verifica fonti mancante'}`));
  for(const s of pool.stories){
   const c=checked.checks[s.id];
   if(!c||!c.coreSupported||!c.coherentSources||!c.fresh||c.scope==='exclude'&&c.decisionReason!=='relevance')state.rejectedKeys.push(candidateKey(s));
  }
  state.rejectedKeys=[...new Set(state.rejectedKeys)];state.retained=accepted;
  report.selectionReport=accepted.selectionReport;report.status='completed';report.checks=checked.checks;report.candidateCount=pool.stories.length;report.acceptedCount=accepted.stories.length;
  delete report.selection;delete report.incoming;delete report.incomingAt;
  await ports.save(structuredClone(state),accepted.stories.length<range.min?`Ricerca ${round}: ${accepted.stories.length}/${range.min} valide, ricerca integrativa immediata`:`Copertura raggiunta: ${accepted.stories.length} notizie; proseguono scrittura e controlli A/B`);
  checkWindow();
  if(accepted.stories.length>=range.min){requireDailyCoverage(product,accepted);return accepted;}
 }
 throw new TgCoverageError(`Anomalia di raccolta/selezione dopo ${state.rounds.length} giri: ${state.retained.stories.length}/${range.min} notizie verificate. Controllare disponibilità fonti, date, indipendenza e filtri; nessuna pubblicazione incompleta`);
}
