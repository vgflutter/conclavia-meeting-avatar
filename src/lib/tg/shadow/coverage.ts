import {balancedSourceLedger} from '../sources';
import type {TgSource} from '../types';
import type {SelectionReport} from '../selection-report';
import {digest} from './compact';
import {buildShadowIndex} from './index';
export function compareShadowCoverage(articles:readonly TgSource[],at:Date,options:{previous?:readonly TgSource[];observedSelection?:{catalogSha256:string;report:SelectionReport;provenance?:{kind:'archived-provider-response'|'existing-report';sha256:string}}}={}){
 if(!Number.isFinite(at.getTime()))throw Error('Explicit valid snapshot time required');
 const index=buildShadowIndex(articles,options.previous),selected=balancedSourceLedger([...articles],at,240,24),selectedIds=new Set(selected.map(s=>s.id));
 if(options.observedSelection&&options.observedSelection.catalogSha256!==index.catalogSha256)throw Error('Selection report belongs to another catalog');
 const byRef=new Map(index.articles.map(a=>[a.ref,a]));
 const presented=(refs:string[])=>refs.filter(ref=>byRef.get(ref)!.current&&selectedIds.has(byRef.get(ref)!.sourceId));
 const current=(refs:string[])=>refs.filter(ref=>byRef.get(ref)!.current);
 const origins=(refs:string[])=>[...new Set(refs.map(ref=>byRef.get(ref)!.source.independentGroup))].sort();
 const observed=options.observedSelection?.report;
 if(observed){const ids=new Set(articles.map(a=>a.id));for(const candidate of [...observed.proposed,...observed.candidates])if(candidate.sourceIds.some(id=>!ids.has(id)))throw Error('Observed decision cites an article outside the bound catalog');}
 const events=index.events.filter(e=>current(e.articleRefs).length).map(event=>{
  const all=current(event.articleRefs),visible=presented(all),status=visible.length===all.length?'fully-presented':visible.length?'partly-presented':'not-presented-budget';
  const candidateIds=observed?.proposed.filter(c=>c.sourceIds.some(id=>all.some(ref=>byRef.get(ref)!.sourceId===id))).map(c=>c.id)??[];
  const decisions=observed?.candidates.filter(c=>c.sourceIds.some(id=>all.some(ref=>byRef.get(ref)!.sourceId===id)))??[];
  return {eventId:event.id,identityKey:event.identityKey,articleRefs:all,presentedArticleRefs:visible,declaredOriginsFull:origins(all),declaredOrigins240:origins(visible),independenceVerified:false,developments:event.developments.filter(d=>current(d.articleRefs).length).map(d=>({...d,presentedArticleRefs:presented(d.articleRefs),visibility:presented(d.articleRefs).length?'visible':'not-presented-budget'})),budgetDecision:{status,rule:'existing-balanced-ledger-240-per-publisher-24',reason:status==='fully-presented'?'All current member articles admitted by the existing ledger function.':'Member articles outside the existing ledger budget; no editorial rejection inferred.'},selector:{status:!observed?'not-run':candidateIds.length?'proposal-observed':'not-proposed-no-individual-reason',candidateIds,decisions,mapping:'source-membership-only-not-an-event-verdict'},importance:null};
 });
 const journal=articles.map(source=>({sourceId:source.id,sourceSha256:digest(source),stage:'current-budget-comparison',decision:selectedIds.has(source.id)?'presented':'not-presented-budget',rule:'existing-balanced-ledger-240-per-publisher-24',editorialReason:null}));
 const developments=events.flatMap(e=>e.developments);
 return {version:1,mode:'shadow-only-no-publication',at:at.toISOString(),index,events,journal,observedSelection:observed?{catalogSha256:index.catalogSha256,proposed:observed.proposed,verdicts:observed.candidates,provenance:options.observedSelection!.provenance??null}:null,summary:{catalogArticles:articles.length,presentedArticles:selected.length,declaredOriginsFull:[...new Set(articles.map(a=>a.independentGroup))].sort(),declaredOrigins240:[...new Set(selected.map(a=>a.independentGroup))].sort(),articlesRetainedInShadow:index.articles.filter(a=>a.current).length,currentEventGroups:events.length,eventsVisible240:events.filter(e=>e.presentedArticleRefs.length).length,eventsInvisible240:events.filter(e=>!e.presentedArticleRefs.length).length,currentDevelopmentGroups:developments.length,developmentsVisible240:developments.filter(d=>d.presentedArticleRefs.length).length,developmentsInvisible240:developments.filter(d=>!d.presentedArticleRefs.length).length,eventsWithTwoDeclaredOrigins:events.filter(e=>e.declaredOriginsFull.length>=2).length,eventsLosingTwoOriginVisibility:events.filter(e=>e.declaredOriginsFull.length>=2&&e.declaredOrigins240.length<2).length,newDevelopmentRelations:index.relations.filter(r=>r.kind==='new-development').length,uncertainRelations:index.relations.filter(r=>r.kind==='uncertain').length,actualSelectorExecuted:false}};
}
/** Evaluation labels only. These must never enter buildShadowIndex or the real selector. */
export function referenceCoverage(articles:readonly TgSource[],at:Date,reference:{catalogSha256:string;groups:{label:string;sourceIds:string[]}[]}){
 if(reference.catalogSha256!==digest(articles))throw Error('Reference catalog mismatch');
 const presented=new Set(balancedSourceLedger([...articles],at,240,24).map(s=>s.id)),byId=new Map(articles.map(a=>[a.id,a]));
 const assigned=new Set<string>();
 const groups=reference.groups.map(g=>{for(const id of g.sourceIds){if(!byId.has(id)||assigned.has(id))throw Error('Reference membership invalid');assigned.add(id);}return g;});
 for(const article of articles)if(!assigned.has(article.id))groups.push({label:article.title,sourceIds:[article.id]});
 const entries=groups.map(g=>({...g,presentedIds:g.sourceIds.filter(id=>presented.has(id)),originsFull:[...new Set(g.sourceIds.map(id=>byId.get(id)!.independentGroup))],origins240:[...new Set(g.sourceIds.filter(id=>presented.has(id)).map(id=>byId.get(id)!.independentGroup))]}));
 return {status:'analyst-families-not-algorithm-or-factual-verdict',groups:entries.length,visible240:entries.filter(g=>g.presentedIds.length).length,invisible240:entries.filter(g=>!g.presentedIds.length).length,twoDeclaredOriginsFull:entries.filter(g=>g.originsFull.length>=2).length,loseTwoOriginVisibility:entries.filter(g=>g.originsFull.length>=2&&g.origins240.length<2).length,entries};
}
