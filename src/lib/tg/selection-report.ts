import {CENTRAL_EVIDENCE_WINDOW_MS} from './editorial-profile';
import type {TgResearch,TgStory} from './types';
import {independentOrigins} from './sources';
import type {SourceEditorCheck} from './selection-review';
export interface SelectionCandidate {id:string;headline:string;importance:number;category:string;sourceIds:string[];evidenceStatus?:ReturnType<typeof sourceEvidenceStatus>;decision:'selected'|'reserve'|'excluded';kind:'factual'|'temporal'|'editorial'|'composition';rules:string[];reason:string;check?:SourceEditorCheck}
export interface SelectionReport {
 version:1;acquisition?:import('./sources').FeedCollectionHealth;articlesCollected?:number;articlesConsidered?:number;articlesNotConsidered?:number;
  /** Conservative buckets, not a count of all true semantic events. */
 availableEventGroups:number|null;eventCatalog?:import('./selection-snapshot').SelectionSnapshot['eventCatalog'];proposed:Pick<TgStory,'id'|'headline'|'importance'|'category'|'sourceIds'|'coverageSeconds'|'selectionReason'>[];
 selectorAlternatives?:{sourceIds:string[];importance:number;reason:string}[];
 validationRejections?:{candidateId:string;reason:string}[];candidates:SelectionCandidate[];unassessedReason:string;
}
export function sourceEvidenceStatus(sources:TgResearch['sources'],now:Date):'pair-present'|'primary-awaiting-corroboration'|'insufficient-corroboration'{
 const recent=sources.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(s.publishedAt)<=now.getTime()+300000);
 const primary=recent.some(s=>{const h=new URL(s.url).hostname;return ['istat.it','governo.it','bancaditalia.it','europa.eu'].some(d=>h===d||h.endsWith('.'+d));});
 return recent.some(a=>recent.some(b=>independentOrigins(a,b)))?'pair-present':primary?'primary-awaiting-corroboration':'insufficient-corroboration';
}
export function selectionDecisions(pool:TgResearch,checks:Record<string,SourceEditorCheck>,selected:readonly TgStory[],reserves:string[]):SelectionCandidate[]{
 const kept=new Set(selected.map(s=>s.id));
 return pool.stories.map(s=>{
  const c=checks[s.id],base={id:s.id,headline:s.headline,importance:s.importance,category:s.category,sourceIds:s.sourceIds,evidenceStatus:sourceEvidenceStatus(pool.sources.filter(source=>s.sourceIds.includes(source.id)),new Date(pool.collectedAt)),check:c};
  if(!c||!c.coreSupported||!c.coherentSources||(c.decisionReason!=='admitted'&&c.reason.trim().length<30)||new Set(c.sourceUrls).size<2)return {...base,decision:'excluded',kind:'factual',rules:['corroboration'],reason:c?.reason??'Verifica fonti mancante'};
  if(!c.fresh||c.decisionReason==='duplicate')return {...base,decision:'excluded',kind:'temporal',rules:[c.decisionReason==='duplicate'?'duplicate':'freshness'],reason:c.reason};
  if(kept.has(s.id))return {...base,decision:'selected',kind:'editorial',rules:['qualified','importance-ranking'],reason:s.selectionReason??c.reason};
  const reserve=reserves.find(r=>r.startsWith(s.id+':'));
  if(reserve)return {...base,decision:'reserve',kind:'composition',rules:['composition-limit'],reason:reserve};
  return {...base,decision:'excluded',kind:'editorial',rules:['scope'],reason:c.reason};
 });
}
