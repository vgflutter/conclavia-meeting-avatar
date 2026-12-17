import {SPOKEN_DATE_PROOF_MISSING} from './spoken-dates';
import {CENTRAL_EVIDENCE_WINDOW_MS,broadItalia,eventItalia} from './editorial-profile';
import {requireDailyCoverage,requireSourcePair,validateScript,scriptDigest,dailySummaryIssues,TgEditorialError} from './editorial';
import {sourceEvidenceStatus} from './selection-report';
import {patchTargets,omissionRepairFacts,writerOmissionReason,sameRepairClaim,type EditorialPatch} from './editorial-patch';
import {dailySiteProduct,dailyScopedReviewEnabled,editionSlot} from './schedule';
import {independentOrigins} from './sources';
import {freshnessIsCurrent} from './freshness';
import type {TgAudit,TgJob,TgResearch,TgScript,TgSentence,TgProduct} from './types';

export const MAX_INVALID_PATCHES=2;
export interface RecoveryFinding {kind:'local-text'|'structure'|'unusable-story'|'global';reason:string;storyIds:string[];targets:string[]}
export interface EditorialRecoveryState {
 version:1;patchRequests:number;invalidPatches:number;reserveRequests:number;triedReserves:string[];excludedStoryIds:string[];
 decisions:{at:string;action:string;reason:string;storyId?:string;replacementId?:string;beforeSha256?:string;afterSha256?:string;sourceUrls?:string[]}[];
 notice?:{at:string;reason:string;uncontestedStoryIds:string[];recoverable:boolean;secondsRemaining:number|null;attemptsRemaining:number|null;repairsRemaining?:number;invalidPatchesRemaining:number;assessment:'not-final-approved'};
}
export type StoryReplacement={sentences:TgSentence[];headline:string;context:string;change:string};
export function recoveryState(job:TgJob):EditorialRecoveryState {
 const s:EditorialRecoveryState=structuredClone(job.editorialRecovery??{version:1,patchRequests:0,invalidPatches:0,reserveRequests:0,triedReserves:[],excludedStoryIds:[],decisions:[]});
 // Legacy unbound findings are diagnostic history, never instructions for a new hash.
 delete (s as EditorialRecoveryState&{pendingIssues?:unknown}).pendingIssues;
 if(s.version!==1||[s.patchRequests,s.invalidPatches,s.reserveRequests].some(n=>!Number.isSafeInteger(n)||n<0)
  ||(job.privateEditorial||!dailyScopedReviewEnabled(job.product,job.date))&&s.invalidPatches>MAX_INVALID_PATCHES)throw new TgEditorialError('Stato del recupero editoriale non valido');
 return s;
}
export function invalidPatchesOnCurrentCopy(job:Pick<TgJob,'product'|'date'|'script'|'privateEditorial'>,state:EditorialRecoveryState){
 if(job.privateEditorial||!dailyScopedReviewEnabled(job.product,job.date))return state.invalidPatches;
 if(!job.script)return 0;
 const hash=scriptDigest(job.script);
 return state.decisions.filter(decision=>decision.action==='invalid-patch'&&decision.beforeSha256===hash).length;
}
function targetStory(script:TgScript,key:string){
 const match=key.match(/^(sentence|headline|context|change)_(\d+)$/u);if(!match)return undefined;
 const i=Number(match[2]);return match[1]==='sentence'?script.sentences[i]?.storyId:match[1]==='headline'?script.headlines?.[i]?.storyId:script.cards?.[i]?.storyId;
}

/** Use only the exact reviewed script and its bound findings. */
export function boundLocalCopyChanges(job:Pick<TgJob,'product'|'date'|'script'|'audit'|'privateEditorial'>,evidenceRequested?:ReadonlySet<string>):EditorialPatch['changes']{
 const {script,audit}=job;
 if(!eventItalia(job.product)||!script||!audit?.checks||audit.passed||audit.scriptSha256!==scriptDigest(script))return [];
 const complete=new Intl.Segmenter(job.product.language,{granularity:'sentence'});
 const supported=new Set(audit.checks.filter(check=>check.status==='supported'&&check.sourceUrls.length).map(check=>check.key));
 const targets=new Map(patchTargets(script).map(target=>[target.target,target.before]));
 return audit.checks.flatMap(check=>{
  const target=check.key,before=targets.get(target),storyId=targetStory(script,target);
  if(!before||!storyId||check.status==='supported'
   ||audit.freshness?.issues.some(issue=>issue.startsWith(`${storyId}: `))
   ||audit.freshness?.checks.some(c=>c.storyId===storyId&&(['stale','duplicate','unverifiable'].includes(c.status)||c.latest?.status==='superseded')))return [];
  const awaitingEvidence=audit.researchRequired?.includes(storyId)&&!evidenceRequested?.has(storyId);
  if(!awaitingEvidence&&target.startsWith('sentence_')&&check.status==='unverifiable'&&check.sourceUrls.length&&check.evidence.startsWith(SPOKEN_DATE_PROOF_MISSING)
   &&check.removeUnprovenDate&&check.removeUnprovenDate!==before)return [{target,before,after:check.removeUnprovenDate}];
  const card=/^(context|change|headline)_(\d+)$/u.exec(target);
  if(!card)return [];
  const speech=script.sentences.flatMap((sentence,i)=>sentence.storyId===storyId?[{sentence,key:`sentence_${i}`}]:[]);
  const verifiedSpeech=!job.privateEditorial&&dailyScopedReviewEnabled(job.product,job.date)&&(card[1]!=='headline'||!awaitingEvidence)
    &&speech.length>0&&speech.every(({key})=>supported.has(key));
  if(!verifiedSpeech&&(audit.researchRequired?.includes(storyId)
    ||!/tronc|interrott|(?:frase|testo|campo|titolo|scheda) incomplet|\bcut off\b|\btruncat/iu.test(check.evidence)))return [];
  if(card[1]==='change')return [{target,before,after:''}];
  const limit=card[1]==='headline'?82:150;
  const other=script.cards?.find(item=>item.storyId===storyId)?.change;
  const after=speech.flatMap(({sentence,key})=>supported.has(key)?[...complete.segment(sentence.text)].map(part=>part.segment.trim()):[])
   .find(text=>text!==before&&text!==other&&text.length<=limit&&/[.!?]$/u.test(text));
  return after?[{target,before,after}]:[];
 });
}

/** Recover only findings that can be isolated from the rest of the edition. */
export function scopedReleaseFindings(job:Pick<TgJob,'script'|'research'|'audit'>):RecoveryFinding[]{
 const {script,research,audit}=job;
 if(!script||!research||!audit||audit.passed||audit.scriptSha256!==scriptDigest(script))return [];
 const findings=classifyEditorialFindings({script,research,audit});
 if(findings.every(f=>f.kind==='local-text'&&f.targets.length===1&&f.targets[0]==='description'))return findings;
 const stories=new Set(research.stories.map(story=>story.id));
 const affected=new Set(findings.flatMap(f=>f.storyIds));
 if(!affected.size||[...affected].some(id=>!stories.has(id)))return [];
 if(findings.some(f=>f.kind==='global'||(!f.storyIds.length&&!(f.targets.length===1&&f.targets[0]==='description'))))return [];
 return findings.map(f=>f.storyIds.length?f:{...f,storyIds:[...affected]});
}

/** A completed, cited rejection of a field can go back to the editor. Missing
 * proof and an unverified central development still await a factual decision. */
export function releaseCopyCorrectionTargets(job:Pick<TgJob,'script'|'research'|'audit'>,baseline?:TgAudit):string[]{
 const audit=job.audit,negative=audit?.checks?.filter(check=>check.status!=='supported')??[];
 if(!audit||audit.researchRequired?.length||!negative.length
  ||negative.some(check=>check.status!=='unsupported'||!check.sourceUrls.length)
  ||!freshnessIsCurrent(job,new Date(audit.checkedAt),undefined,baseline))return [];
 const findings=scopedReleaseFindings(job);
 const targets=new Set(negative.map(check=>check.key));
 if(!findings.length||findings.some(f=>f.kind!=='local-text'||!f.targets.length
  ||f.targets.some(target=>!targets.has(target)||target!=='description'&&f.storyIds.length!==1)))return [];
 return [...targets];
}

export function classifyEditorialFindings(job:Pick<TgJob,'script'|'research'|'audit'|'scriptReview'>,extra:readonly string[]=[]):RecoveryFinding[]{
 const s=job.script,r=job.research;if(!s||!r)return [{kind:'global',reason:'Copione o registro fonti assente',targets:[],storyIds:[]}];
 const hash=scriptDigest(s),audit=job.audit?.scriptSha256===hash?job.audit:undefined,b=job.scriptReview?.scriptSha256===hash?job.scriptReview:undefined;
 const pendingDates=new Set(audit?.checks?.filter(c=>c.status==='unverifiable'&&c.evidence.startsWith(SPOKEN_DATE_PROOF_MISSING)
  &&audit.researchRequired?.includes(targetStory(s,c.key)??'')).map(c=>c.key));
 const findings:RecoveryFinding[]=[],add=(kind:RecoveryFinding['kind'],reason:string,targets:string[]=[],storyIds:string[]=[])=>findings.push({kind,reason,targets,storyIds});
 for(const c of audit?.freshness?.checks??[]){
  const scoped=r.stories.some(s=>s.id===c.storyId)?audit!.freshness!.issues.filter(issue=>issue.startsWith(`${c.storyId}: `)):[];
  const missingReceipt=scoped.length&&scoped.every(issue=>issue===`${c.storyId}: aggiornamenti senza riscontri contemporanei: ricerca vuota e acquisizione RSS scaduta`);
  const spoken=s.sentences.flatMap((v,i)=>v.storyId===c.storyId?[`sentence_${i}`]:[]);
  const pendingUpdate=c.status==='unverifiable'&&c.latest?.status==='unverifiable'&&audit?.researchRequired?.includes(c.storyId)&&spoken.length>0&&spoken.every(key=>pendingDates.has(key)||audit.checks?.some(check=>check.key===key&&check.status==='supported'))&&!audit.checks?.some(check=>check.status==='unsupported'&&targetStory(s,check.key)===c.storyId);
  const superseded=c.status==='stale'&&c.latest?.status==='superseded'&&c.latest.webUrls.length>0&&c.latest.replacementText.trim()&&c.latest.supersededText.trim()&&!audit?.researchRequired?.includes(c.storyId)?patchTargets(s).filter(t=>(targetStory(s,t.target)===c.storyId||t.target==='description')&&t.before.includes(c.latest!.supersededText)).map(t=>t.target):[];
  if(superseded.length)add('local-text',`${c.storyId}: ${c.latest!.evidence} — ${c.latest!.replacementText}`,superseded,[c.storyId]);
  else if(pendingUpdate)add('local-text',scoped.length?scoped.join('; '):`${c.storyId}: ${c.latest!.evidence}`,[],[c.storyId]);
  else if(['stale','duplicate','unverifiable'].includes(c.status)||scoped.length&&c.latest?.status==='current'&&!missingReceipt&&!audit?.researchRequired?.includes(c.storyId))add('unusable-story',scoped.length?scoped.join('; '):`${c.storyId}: ${c.status} — ${c.evidence}`,[],[c.storyId]);
  else if(c.latest?.status==='superseded')add('local-text',`${c.storyId}: ${c.latest.evidence}`,[...s.sentences.flatMap((v,i)=>v.storyId===c.storyId?[`sentence_${i}`]:[]),...(s.cards??[]).flatMap((v,i)=>v.storyId===c.storyId?[`context_${i}`,`change_${i}`]:[])],[c.storyId]);
  else if(scoped.length||c.latest?.status==='unverifiable')add('local-text',scoped.length?scoped.join('; '):`${c.storyId}: ${c.latest?.evidence??c.evidence}`,[],[c.storyId]);
 }
 for(const issue of audit?.freshness?.issues??[])if(!audit!.freshness!.checks.some(c=>r.stories.some(s=>s.id===c.storyId)&&issue.startsWith(`${c.storyId}: `)))add('global',issue);
 for(const c of audit?.checks??[])if(c.status!=='supported'){
  const id=targetStory(s,c.key);add('local-text',`${c.key}: ${c.evidence}`,pendingDates.has(c.key)?[]:[c.key],id?[id]:[]);
 }
 // The adapter already supplies story identity. A missing proof is not an
 // unusable event, nor permission to rewrite otherwise supported copy.
 for(const id of audit?.researchRequired??[]){
  if(!r.stories.some(story=>story.id===id))add('global',`Riscontro richiesto per una notizia sconosciuta: ${id}`);
  else if(!findings.some(f=>f.storyIds.includes(id)))add('local-text',`${id}: evidenze insufficienti; richiesto riscontro mirato`,[],[id]);
 }
 for(const issue of audit?.issues??[]){
  if(audit?.freshness?.issues.includes(issue)||audit?.checks?.some(c=>c.status!=='supported'&&(issue.startsWith(`${c.key}:`)||issue.startsWith(`${c.key} `))))continue;
  const story=r.stories.find(story=>issue.startsWith(`${story.id}:`)||issue.startsWith(`Notizia ${story.id}:`));
  if(!story)add('global',issue);
  else if(!findings.some(f=>f.storyIds.includes(story.id)))add('local-text',issue,[],[story.id]);
 }
 if(audit&&!audit.passed&&!findings.length)add('global','Controllo A non superato');
 // Only a demonstrable summary-length defect can explain a coverage-only veto.
 // Any unrelated issue, failed clause/quality dimension or global check stays blocking.
 const summaryLength=(text:string)=>/\b(description|summary|sintesi|riassunto)\b/iu.test(text)&&/length|long|short|word|character|lung|parole|caratter/iu.test(text)&&!/omit|missing|manca|omette|unsupported|unverified|non corroborat|contradic|incoher|partisan/iu.test(text);
 const descriptionIssues=b?.issues.filter(issue=>issue.startsWith('description: '))??[];
 for(const issue of descriptionIssues)add('structure',issue,['description']);
 const onlyDescription=!!b&&!b.passed&&descriptionIssues.length>0&&descriptionIssues.length===b.issues.length&&Object.values(b.checks).every(Boolean);
 const summaryOnly=!!b&&!b.passed&&dailySummaryIssues(s).length>0&&b.issues.some(summaryLength)&&b.issues.every(v=>summaryLength(v)||v==='Seconda revisione: controllo coverage non superato')&&
  ['coherence','impartiality','opening','closing'].every(k=>b.checks[k as keyof typeof b.checks]===true)&&b.clauses.every(c=>c.content&&c.form&&c.delivery)&&Object.values(b.quality??{}).every(q=>q.passed);
 if(summaryOnly)add('structure','description: '+b!.issues.filter(summaryLength).join('; '),['description']);
 const omissions=omissionRepairFacts(s,r,b);
 for(const fact of omissions)add('local-text',writerOmissionReason(fact),fact.targets,[fact.storyId]);
 for(const c of b?.clauses??[])if(!c.content||!c.form||!c.delivery){
  const id=s.sentences[c.index]?.storyId;
  // Compact B appended each story-level omission to every compatibility
  // clause. Remove only those exact generated suffixes, retaining any other
  // finding (including a genuinely independent defect in the same segment).
  let reason=c.reason;
  const projected=(b?.dossierPreservation?.writerOmissions??[]).filter(o=>o.storyId===id&&omissions.some(f=>sameRepairClaim(f,o)));
  for(const o of [...projected].reverse()){
   const known=writerOmissionReason(o);
   if(reason===known)reason='';else if(reason.endsWith('; '+known))reason=reason.slice(0,-known.length-2);
  }
  if(reason)add(id&&!['intro','outro'].includes(id)?'local-text':'global',reason,[`sentence_${c.index}`],id?[id]:[]);
 }
 // Compact B clauses already carry these findings; do not repeat four compatibility summaries.
 for(const q of Object.values(b?.summary?{}:b?.quality??{}))if(!q.passed){
  const ids=q.clauseIndices.flatMap(i=>s.sentences[i]?[s.sentences[i].storyId]:[]);
  add(ids.length&&!ids.some(id=>['intro','outro'].includes(id))?'local-text':'global',q.reason,q.clauseIndices.map(i=>`sentence_${i}`),[...new Set(ids)]);
 }
 for(const key of ['opening','closing','impartiality'] as const)if(b?.checks[key]===false)add('global',`B: ${key} non superato`);
 if(b&&!summaryOnly&&(['coherence','coverage'] as const).some(k=>b.checks[k]===false)&&!b.clauses.some(c=>!c.content||!c.form||!c.delivery)&&!Object.values(b.quality??{}).some(q=>!q.passed&&q.clauseIndices.length))add('global','B: incoerenza o copertura non riconducibile a una clausola');
 // An unscoped failure must never become permission to remove a story or silently pass.
 if(b&&!summaryOnly&&!onlyDescription&&!b.passed&&!b.clauses.some(c=>!c.content||!c.form||!c.delivery)&&!Object.values(b.quality??{}).some(q=>!q.passed&&q.clauseIndices.length))add('global',b.issues.join('; ')||'Controllo B non superato');
 for(const reason of extra){
  const targets=[...reason.matchAll(/\b(?:sentence|headline|context|change)_\d+\b/gu)].map(m=>m[0]);
  add(targets.some(t=>t.startsWith('sentence_'))?'local-text':targets.length||/riassunto|sintesi|titolo|schede/iu.test(reason)?'structure':'global',reason,targets,targets.flatMap(t=>targetStory(s,t)?[targetStory(s,t)!]:[]));
 }
 return findings;
}
export function unavailableSourceFindings(research:TgResearch,now:Date,_history:import('./types').TgPublishedEdition[]):RecoveryFinding[]{
 void _history; // Keep the existing recovery port without historical deduplication.
 return research.stories.flatMap(story=>{
  const sources=research.sources.filter(s=>story.sourceIds.includes(s.id)),recent=sources.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(s.publishedAt)<=now.getTime());
  const reason=!recent.some(a=>recent.some(b=>independentOrigins(a,b)))?'riscontri indipendenti recenti non disponibili':undefined;
  return reason?[{kind:'unusable-story' as const,storyIds:[story.id],targets:[],reason:`${story.id}: ${reason}`}]:[];
 });
}
function domestic(product:TgProduct,research:TgResearch){
 if(!broadItalia(product)||eventItalia(product))return true;
 const checks=research.selectionReport?.candidates;
 if(!checks)return false; // No geography inferred from names, source domains or language.
 const scopes=research.stories.map(s=>checks.find(c=>c.id===s.id)?.check);
 const italian=scopes.filter(c=>c?.italyFocus&&['italy','italy-impact'].includes(c.scope)).length;
 return italian>research.stories.length/2&&scopes.filter(c=>c?.scope==='major-world').length<=2&&scopes.filter(c=>c?.scope==='shared-knowledge').length<=1;
}
export function usableReserves(research:TgResearch,state:EditorialRecoveryState,now:Date){
 return (research.reservePool??[]).filter(r=>{
  const age=now.getTime()-Date.parse(r.checkedAt),c=r.check;
  if(state.triedReserves.includes(r.story.id)||state.excludedStoryIds.includes(r.story.id)||research.stories.some(s=>s.id===r.story.id)||!Number.isFinite(age)||age<0||age>30*60000||!c.coreSupported||!c.coherentSources||!c.fresh||(c.decisionReason!=='admitted'&&c.reason.trim().length<30)||c.decisionReason==='duplicate'||c.scope==='exclude'||!r.story.facts.length)return false;
  const normalized=(s:string)=>s.normalize('NFKC').toLocaleLowerCase().replace(/\W+/gu,' ').trim();
  if(r.story.facts.some(f=>!f.text.trim()||!f.sourceIds.length||f.sourceIds.some(id=>!r.story.sourceIds.includes(id)||!r.sources.some(s=>s.id===id))))return false;
  if(research.stories.some(s=>normalized(s.changedSinceYesterday)===normalized(r.story.changedSinceYesterday)||r.story.facts.every(f=>s.facts.some(old=>normalized(old.text)===normalized(f.text)))))return false;
  try{
   const cited=new Set(r.story.facts.flatMap(f=>f.sourceIds)),sources=r.sources.filter(s=>r.story.sourceIds.includes(s.id)&&cited.has(s.id)&&c.sourceUrls.includes(s.url)&&Date.parse(s.publishedAt)>=now.getTime()-CENTRAL_EVIDENCE_WINDOW_MS&&Date.parse(s.publishedAt)<=now.getTime());
   const first=sources.find(a=>sources.some(b=>independentOrigins(a,b))),second=first&&sources.find(s=>independentOrigins(first,s));
   requireSourcePair({first:first?.id,second:second?.id},sources,now,r.story.facts);return sourceEvidenceStatus(sources,now)==='pair-present';
  }catch{return false;}
 }).sort((a,b)=>b.story.importance-a.story.importance);
}
export function replacementFitsComposition(product:TgProduct,research:TgResearch,removeId:string,reserve:NonNullable<TgResearch['reservePool']>[number]){
 const next={...research,stories:research.stories.map(s=>s.id===removeId?reserve.story:s)};
 try{requireDailyCoverage(product,next);return domestic(product,next);}catch{return false;}
}
/** Keep untouched speech and rebuild the summary from the surviving content. */
export function composeStoryRecovery(product:TgProduct,research:TgResearch,script:TgScript,removeId:string,reserve?:NonNullable<TgResearch['reservePool']>[number],segment?:StoryReplacement){
 if(!research.stories.some(s=>s.id===removeId))throw new TgEditorialError('Notizia da recuperare non presente');
 if(Boolean(reserve)!==Boolean(segment))throw new TgEditorialError('Riserva senza segmento verificabile');
 const r=structuredClone(research),s=structuredClone(script),position=r.stories.findIndex(v=>v.id===removeId);
 r.stories.splice(position,1,...(reserve?[structuredClone(reserve.story)]:[]));
 if(r.selectionReport){
  const old=r.selectionReport.candidates.find(c=>c.id===removeId);if(old){old.decision='excluded';old.kind='temporal';old.rules=['final-A/B-recovery'];old.reason='Esclusa dal recupero dopo rilievo A/B: vedere registro editoriale';}
  const promoted=reserve&&r.selectionReport.candidates.find(c=>c.id===reserve.story.id);if(promoted){promoted.decision='selected';promoted.rules=['verified-reserve-recovery'];}
 }
 if(!domestic(product,r))throw new TgEditorialError('Recupero incompatibile con la prevalenza italiana o i limiti di composizione');
 const first=s.sentences.findIndex(v=>v.storyId===removeId);s.sentences=s.sentences.filter(v=>v.storyId!==removeId);
 if(segment){if(!Array.isArray(segment.sentences)||!segment.sentences.length||segment.sentences.length>8||segment.sentences.some(v=>v.storyId!==reserve!.story.id||!Array.isArray(v.sourceIds)||v.sourceIds.some(id=>!reserve!.story.sourceIds.includes(id))))throw new TgEditorialError('Segmento della riserva con riferimenti non validi');s.sentences.splice(first,0,...structuredClone(segment.sentences));}
 s.headlines=s.headlines?.filter(v=>v.storyId!==removeId);s.cards=s.cards?.filter(v=>v.storyId!==removeId);
 if(segment){s.headlines??=[];s.cards??=[];s.headlines.splice(position,0,{storyId:reserve!.story.id,title:segment.headline});s.cards.splice(position,0,{storyId:reserve!.story.id,context:segment.context,change:segment.change});}
 for(const source of reserve?.sources??[]){const existing=r.sources.find(s=>s.id===source.id);if(existing&&JSON.stringify(existing)!==JSON.stringify(source))throw new TgEditorialError('Collisione fra ID di fonti differenti');}
 const used=new Set(r.stories.flatMap(v=>v.sourceIds));r.sources=[...new Map([...r.sources,...(reserve?.sources??[])].filter(v=>used.has(v.id)).map(v=>[v.id,v])).values()];
 r.retrievedContext=r.retrievedContext?.filter(v=>v.storyId!==removeId);if(reserve?.context)(r.retrievedContext??=[]).push(reserve.context);
 r.reservePool=r.reservePool?.filter(v=>v.story.id!==reserve?.story.id&&v.story.id!==removeId);
 const current=eventItalia(product);
 const copy=r.stories.map(story=>{
  const speech=s.sentences.filter(v=>v.storyId===story.id);
  if(!current)return s.headlines?.find(h=>h.storyId===story.id)?.title??speech[0]?.text;
  const card=r.stories.length>1&&s.cards?.find(v=>v.storyId===story.id);
  // The two card fields already summarize this story. Keep them together
  // with their headline, which identifies the story independently of the video.
  if(card&&/[.!?]$/u.test(card.context)&&(!card.change||/[.!?]$/u.test(card.change))){
   const headline=s.headlines?.find(h=>h.storyId===story.id)?.title;
   return [headline&&/[.!?]$/u.test(headline)?headline:headline&&headline+'.',card.context,card.change].filter(Boolean).join(' ');
  }
  return speech.map(v=>v.text).join(' ');
 });
 if(copy.some(v=>!v))throw new TgEditorialError('Riassunto incompleto dopo il recupero');
 const summary=copy.map(v=>`• ${v}`).join(current?'\n\n':' ');
 // Long recaps are condensed by the existing description patch before A/B.
 s.description=current&&summary.length>3500?'':summary;
 requireDailyCoverage(product,r,s);validateScript(s,product,r);return {research:r,script:s};
}
export function editorialBlockNotice(job:TgJob,findings:RecoveryFinding[],now:Date):NonNullable<EditorialRecoveryState['notice']>{
 const bad=new Set(findings.flatMap(f=>f.storyIds)),global=findings.some(f=>f.kind==='global'),state=recoveryState(job);
 const deadline=job.privateEditorial?.deadline??editionSlot(job.product,job.date).closesAt;
 const secondsRemaining=deadline?Math.max(0,Math.floor((Date.parse(deadline)-now.getTime())/1000)):null;
 const attemptsRemaining=job.edition==='it'&&job.product.automatic&&dailySiteProduct(job.product)&&!job.privateEditorial?null:Math.max(0,3-job.attempts);
 const invalidPatchesRemaining=Math.max(0,MAX_INVALID_PATCHES-invalidPatchesOnCurrentCopy(job,state));
 return {at:now.toISOString(),reason:job.issues.join('; ').slice(0,1800),uncontestedStoryIds:global?[]:job.research?.stories.filter(s=>!bad.has(s.id)).map(s=>s.id)??[],recoverable:job.technicalFailure?.retryable!==false&&!global&&(secondsRemaining===null||secondsRemaining>0)&&(attemptsRemaining===null||attemptsRemaining>0)&&invalidPatchesRemaining>0&&state.decisions.at(-1)?.action!=='no-progress',secondsRemaining,attemptsRemaining,invalidPatchesRemaining,assessment:'not-final-approved'};
}
export function recoveryDecision(state:EditorialRecoveryState,at:Date,action:string,reason:string,before?:TgScript,after?:TgScript,storyId?:string,replacementId?:string,sourceUrls?:string[]){
 state.decisions.push({at:at.toISOString(),action,reason,storyId,replacementId,...(before?{beforeSha256:scriptDigest(before)}:{}),...(after?{afterSha256:scriptDigest(after)}:{}),...(sourceUrls?.length?{sourceUrls}:{})});
}
