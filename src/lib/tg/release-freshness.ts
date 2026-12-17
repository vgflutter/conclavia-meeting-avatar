import {createHash} from 'node:crypto';
import {auditTargets,requireDailyCoverage,scriptDigest,TgCoverageError} from './editorial';
import {finalReviewInputDigest,finalReviewIsBound,releaseVideoIsBound} from './final-review-policy';
import type {TgAudit,TgFinalReview,TgJob,TgManifest,TgAsset} from './types';
import {dailySiteProduct,localEditionDate} from './schedule';
import {releaseCopyCorrectionTargets,scopedReleaseFindings} from './editorial-recovery';
import {targetStoryId} from './audit-context';
import {documentaryReleaseEnabled,researchDigest,verificationEvidenceMaxAge} from './freshness';
import {auditIsBound} from './review';
import {patchTargets,type EditorialPatch} from './editorial-patch';

export interface TgReleaseFreshness {
 version:1;attempts:number;scriptSha256:string;inputSha256:string;startedAt:string;
 status:'checking'|'passed'|'changed'|'unavailable';completedAt?:string;audit?:TgAudit;issue?:string;
 failure?:import('../podcast/provider-failure').ProviderFailure;
 copyCorrection?:{targets:string[];scriptSha256:string;claimedAt?:string;followUpAt?:string};
 storyRecovery?:{storyIds:string[]}|{storyId:string};
 continuedBudgetCheck?:true;
 /** A negative update enters ordinary recovery without losing prior proofs. */
 previous?:{audit:TgAudit;finalReview:TgFinalReview;manifest:TgManifest;assets:TgAsset[]};
}
export const MAX_RELEASE_FRESHNESS_ATTEMPTS=2;
export function releaseFreshnessInputDigest(job:TgJob){
 return createHash('sha256').update(JSON.stringify({version:1,mediaInput:finalReviewInputDigest(job),finalReview:job.finalReview})).digest('hex');
}

/** An interruption after the final verdict can resume at the release gate. */
export function canResumeDailyRelease(job:TgJob,now:Date){
 if(!['queued','reviewing'].includes(job.state)||!dailySiteProduct(job.product)||job.edition!=='it'||!job.product.automatic
  ||job.product.textReviewMode==='manual'||job.textApproval||job.product.productionMode==='editorial'||job.privateEditorial
  ||job.manifest?.historicalRehearsal
  ||job.sitePublication||job.publishedAt||job.deliveries.length||job.date!==localEditionDate(now,job.product.timezone)
  ||!auditIsBound({...job,issues:[]},now)||!releaseVideoIsBound(job,now))return false;
 const receipt=job.releaseFreshness;
 if(!receipt)return true;
 if(receipt.scriptSha256!==scriptDigest(job.script!))return documentaryReleaseEnabled(job.product,job.date);
 return ['checking','passed'].includes(receipt.status)&&receipt.inputSha256===releaseFreshnessInputDigest(job);
}
/** Resume an unfinished round, never a completed negative or failed attempt. */
export function canResumeInterruptedRelease(job:TgJob,now:Date){
 const failure=job.technicalFailure;
 const temporary=!!failure&&failure.retryable&&['timeout','transport','rate_limit','transient'].includes(failure.kind);
 return job.releaseFreshness?.status==='checking'&&!job.releaseFreshness.failure
  &&(!failure||temporary)&&(!job.issues.length||temporary)&&canResumeDailyRelease(job,now);
}
export function releaseContentChanged(job:TgJob,report:TgAudit){
 if(report.passed||!job.script)return false;
 const script=job.script;
 return report.freshness?.checks.some(check=>{
  const latest=check.latest;
  if(check.status!=='stale'||latest?.status!=='superseded'||!latest.webUrls.length||!latest.supersededText.trim()||!latest.replacementText.trim())return false;
  const fields=[script.description,...script.sentences.filter(s=>s.storyId===check.storyId).map(s=>s.text),
   ...(script.headlines??[]).filter(h=>h.storyId===check.storyId).map(h=>h.title),
   ...(script.cards??[]).filter(c=>c.storyId===check.storyId).flatMap(c=>[c.context,c.change])];
  return fields.some(text=>text.includes(latest.supersededText));
 })??false;
}

export function canCorrectReleaseCopy(job:TgJob,now:Date){
 return dailySiteProduct(job.product)&&job.product.automatic&&job.edition==='it'
  &&job.product.textReviewMode!=='manual'&&job.product.productionMode!=='editorial'&&!job.privateEditorial&&!job.textApproval
  &&job.date===localEditionDate(now,job.product.timezone)&&!job.approvedAt&&!job.publishedAt&&!job.sitePublication&&!job.deliveries.length
  &&!!job.manifest&&!job.manifest.demo&&!job.manifest.historicalRehearsal&&job.assets.length>0
  &&job.finalReview?.passed===true&&job.audit?.passed===true&&job.scriptReview?.passed===true;
}

export function releaseChangedTargets(job:TgJob,report:TgAudit){
 if(report.researchRequired?.length||!releaseContentChanged(job,report)
  ||report.checks?.some(c=>c.status!=='supported'&&(!['unsupported','unverifiable'].includes(c.status)||!c.sourceUrls.length)))return [];
 const findings=scopedReleaseFindings({...job,audit:report});
 if(findings.some(f=>f.kind!=='local-text'||f.storyIds.length!==1||!f.targets.length))return [];
 return [...new Set(findings.flatMap(f=>f.targets))];
}

/** Give scoped findings one editorial repair before removing any service. */
export function releaseRepairTargets(job:TgJob,report:TgAudit,afterTargeted=false){
 const baseline=documentaryReleaseEnabled(job.product,job.date)?job.audit:undefined;
 const changed=releaseContentChanged(job,report);
 const direct=changed?releaseChangedTargets(job,report):releaseCopyCorrectionTargets({...job,audit:report},baseline);
 const {script,research}=job,freshness=report.freshness;
 if(direct.length||!baseline||(!afterTargeted&&!changed)||!script||!research||!freshness
  ||freshness.scriptSha256!==scriptDigest(script)||freshness.researchSha256!==researchDigest(research))return direct;
 const unresolved=new Set(freshness.checks.filter(c=>c.latest?.status==='unverifiable'
  &&['new','update','unverifiable'].includes(c.status)).map(c=>c.storyId));
 if(!unresolved.size||report.researchRequired?.some(id=>!unresolved.has(id)))return [];
 const findings=scopedReleaseFindings({...job,audit:report});
 if(!findings.length||findings.some(f=>!f.targets.length&&f.storyIds.some(id=>!unresolved.has(id))
  ||f.kind==='unusable-story'&&f.storyIds.some(id=>!unresolved.has(id))))return [];
 const exact=new Set(findings.flatMap(f=>f.targets));
 return patchTargets(script).filter(({target})=>target==='description'||exact.has(target)||unresolved.has(targetStoryId(script,target)??'')).map(t=>t.target);
}

/** Unresolved services can return to ordinary composition. The other
 * services need complete, current judgements before scheduling the repair. */
export function unresolvedReleaseStories(job:Pick<TgJob,'script'|'research'|'product'>,report:TgAudit){
 const {script,research}=job,freshness=report.freshness;
 if(!script||!research||report.passed||!freshness||!report.researchRequired?.length
  ||report.scriptSha256!==scriptDigest(script)||freshness.scriptSha256!==report.scriptSha256
  ||freshness.researchSha256!==researchDigest(research))return undefined;
 const affected=new Set(report.researchRequired),at=Date.parse(report.checkedAt);
 const reports=new Map(freshness.checks.map(check=>[check.storyId,check]));
 const unresolved=research.stories.filter(story=>affected.has(story.id)).map(story=>story.id);
 const retained=research.stories.filter(story=>!affected.has(story.id));
 const issueFor=(issue:string,id:string)=>issue.startsWith(id+': ');
 if(!Number.isFinite(at)||reports.size!==research.stories.length||freshness.checks.length!==reports.size
  ||!retained.length||unresolved.length!==affected.size||affected.size!==report.researchRequired.length
  ||unresolved.some(id=>{
   const check=reports.get(id);
   return check?.latest?.status!=='unverifiable'||!['new','update','unverifiable'].includes(check.status)
    ||!freshness.issues.some(issue=>issueFor(issue,id));
  })||freshness.issues.some(issue=>!unresolved.some(id=>issueFor(issue,id))))return undefined;
 if(retained.some(story=>{
  const check=reports.get(story.id),retrieved=Date.parse(freshness.evidenceRetrievedAt?.[story.id]??'');
  return !check||!['new','update'].includes(check.status)||!['current','documented'].includes(check.latest?.status??'')
   ||!Number.isFinite(retrieved)||retrieved>at+60_000||at-retrieved>verificationEvidenceMaxAge(research,story.id);
 }))return undefined;
 const checks=new Map(report.checks?.map(check=>[check.key,check]));
 const targets=auditTargets(script),local=new Set<string>(),localSources=new Set<string>();
 if(checks.size!==targets.length||report.checks?.length!==checks.size)return undefined;
 for(const {key,factual} of targets){
  const check=checks.get(key);
  if(check?.status==='supported'&&(!factual||check.sourceUrls.length))continue;
  if(key==='description'&&check?.status==='unverifiable')continue;
  if(check?.status!=='unverifiable'||!affected.has(targetStoryId(script,key)??''))return undefined;
  local.add(key);
  for(const url of check.sourceUrls)localSources.add(url);
 }
 // The edition summary is rebuilt from the surviving services. Admit its
 // finding only when it cites the same evidence as independently scoped fields.
 const description=checks.get('description');
 if(description?.status==='unverifiable'){
  if(!description.sourceUrls.length||!description.sourceUrls.every(url=>localSources.has(url)))return undefined;
  local.add('description');
 }
 if(report.issues.some(issue=>!unresolved.some(id=>issueFor(issue,id))&&![...local].some(key=>issueFor(issue,key))))return undefined;
 try{requireDailyCoverage(job.product,{stories:retained});}catch(error){if(error instanceof TgCoverageError)return undefined;throw error;}
 return unresolved;
}

/** Reclaim a same-day private package whose completed follow-up can now be scoped. */
export function blockedReleaseStoryPlan(job:TgJob,now:Date){
 const receipt=job.releaseFreshness;
 if(job.state!=='blocked'||receipt?.status!=='unavailable'||receipt.failure||receipt.storyRecovery||receipt.copyCorrection
  ||receipt.attempts<1||!documentaryReleaseEnabled(job.product,job.date)&&receipt.attempts>=MAX_RELEASE_FRESHNESS_ATTEMPTS
  ||!receipt.audit||!receipt.previous||!receipt.issue
  ||job.issues.length!==1||job.issues[0]!=='Attualità al rilascio: '+receipt.issue
  ||!job.script||receipt.scriptSha256!==scriptDigest(job.script)
  ||job.approvedAt&&(job.review?.mode!=='ai'||job.review.scope!=='website')
  ||!canCorrectReleaseCopy({...job,approvedAt:undefined},now)
  ||!auditIsBound({...job,issues:[]},now)
  ||!finalReviewIsBound(job,now,Infinity)
  ||receipt.inputSha256!==releaseFreshnessInputDigest(job)
  ||receipt.inputSha256!==releaseFreshnessInputDigest({...job,...receipt.previous})
  ||!auditIsBound({...job,...receipt.previous,issues:[]},now))return undefined;
 const started=Date.parse(receipt.startedAt),completed=Date.parse(receipt.completedAt??''),checked=Date.parse(receipt.audit.checkedAt);
 if(![started,completed,checked].every(Number.isFinite)||checked<started-60_000||checked>completed||completed<started||completed>now.getTime()
  ||releaseContentChanged(job,receipt.audit))return undefined;
 const storyIds=unresolvedReleaseStories(job,receipt.audit);
 return storyIds?{...receipt,storyRecovery:{storyIds}}:undefined;
}

export function releaseCopyCorrectionPlan(job:TgJob,now:Date,explicit=false,patch?:EditorialPatch):
 (TgReleaseFreshness&{copyCorrection:NonNullable<TgReleaseFreshness['copyCorrection']>})|undefined{
 const receipt=job.releaseFreshness;
 if(patch){
  const correction=receipt?.copyCorrection,original=receipt?.previous,script=job.script;
  if(!receipt||!explicit||job.state!=='blocked'||!original||!correction?.claimedAt||correction.followUpAt||!script||job.assets.length||job.manifest
   ||!canCorrectReleaseCopy({...job,...original},now)||receipt.attempts>=MAX_RELEASE_FRESHNESS_ATTEMPTS||!job.audit||!job.scriptReview?.passed)return undefined;
  const hash=scriptDigest(script),negative=job.audit.checks?.filter(check=>check.status!=='supported')??[],change=patch.changes?.[0];
  if(hash===receipt.scriptSha256||job.audit.scriptSha256!==hash||job.scriptReview.scriptSha256!==hash||patch.baseSha256!==hash
   ||job.audit.freshness?.passed!==true||job.audit.issues.length!==1||job.audit.researchRequired?.length||negative.length!==1||negative[0].status!=='unverifiable'||patch.changes?.length!==1||!change)return undefined;
  const reported=/^sentence_(\d+)$/u.exec(negative[0].key),target=/^sentence_(\d+)$/u.exec(change.target),quote=/^["“«]([^"”»]+)["”»]/u.exec(negative[0].evidence)?.[1];
  if(!reported||!target||!quote||script.sentences[Number(reported[1])]?.text.includes(quote))return undefined;
  const sentence=script.sentences[Number(target[1])],suffix=quote.endsWith('.')?quote:quote+'.';
  if(!sentence||!job.research?.stories.some(story=>story.id===sentence.storyId)||!sentence.text.endsWith(' '+suffix)
   ||script.sentences.filter(s=>s.text.includes(quote)).length!==1||change.before!==sentence.text
   ||change.after!==sentence.text.slice(0,-(suffix.length+1))||change.sourceIds)return undefined;
  return {...receipt,copyCorrection:{...correction,followUpAt:now.toISOString()}};
 }
 if(!receipt?.previous||!receipt.audit||!['unavailable','changed'].includes(receipt.status)||receipt.failure||receipt.copyCorrection?.claimedAt
  ||!job.script||receipt.scriptSha256!==scriptDigest(job.script))return undefined;
 const changed=receipt.status==='changed',frozen={...job,...receipt.previous};
 if(receipt.inputSha256!==releaseFreshnessInputDigest(frozen)||!canCorrectReleaseCopy(frozen,now)
  ||(changed?(job.manifest||job.assets.length||job.finalReview||JSON.stringify(job.audit)!==JSON.stringify(receipt.audit))
    :receipt.inputSha256!==releaseFreshnessInputDigest(job)))return undefined;
 // A completed, scoped update in the automatic AI Daily uses the same editor
 // as a queued correction. Its original media receipt remains mandatory;
 // manual products, archives and already claimed repairs keep their gates.
 const automatic=changed&&job.state==='blocked'&&documentaryReleaseEnabled(job.product,job.date);
 if(job.state!=='queued'&&!(job.state==='blocked'&&(explicit||automatic)))return undefined;
 if(!receipt.copyCorrection&&!explicit&&!automatic)return undefined;
 const targets=releaseRepairTargets(frozen,receipt.audit,!!receipt.copyCorrection);
 if(!targets.length||receipt.copyCorrection&&(receipt.copyCorrection.scriptSha256!==receipt.scriptSha256
  ||JSON.stringify(receipt.copyCorrection.targets)!==JSON.stringify(targets)))return undefined;
 return {...receipt,copyCorrection:{targets,scriptSha256:receipt.scriptSha256,claimedAt:now.toISOString()}};
}

export function beginReleaseFreshness(job:TgJob,now:Date,retryCorrectedCheck=false,resumeBudgetCheck=false,resumeInterrupted=false):TgReleaseFreshness {
 const previous=job.releaseFreshness,hash=scriptDigest(job.script!);
 const perCopy=documentaryReleaseEnabled(job.product,job.date);
 if(resumeInterrupted&&previous?.status==='checking'&&previous.scriptSha256===hash&&previous.inputSha256===releaseFreshnessInputDigest(job))return previous;
 if(resumeInterrupted&&previous&&releaseAuditCandidate(job)){
  // A valid, completed verdict expired during delivery. Renew the same
  // editorial round on the unchanged package; provider calls stay cumulative.
  return {version:1,attempts:previous.attempts,scriptSha256:hash,inputSha256:previous.inputSha256,startedAt:now.toISOString(),status:'checking',
   ...(previous.copyCorrection?{copyCorrection:previous.copyCorrection}:{}),...(previous.continuedBudgetCheck?{continuedBudgetCheck:true}:{})};
 }
 const correctedRetry=retryCorrectedCheck&&previous?.attempts===1&&previous.status==='changed'&&previous.scriptSha256===hash&&
  previous.inputSha256===releaseFreshnessInputDigest(job)&&previous.audit?.scriptSha256===hash&&!!previous.audit.researchRequired?.length&&!releaseContentChanged(job,previous.audit);
 const budgetRetry=resumeBudgetCheck&&previous?.attempts===1&&previous.status==='unavailable'&&previous.failure?.code==='editorial_budget_limit'
  &&previous.scriptSha256===hash&&previous.inputSha256===releaseFreshnessInputDigest(job)
  &&(!previous.audit||previous.audit.scriptSha256===hash&&!releaseContentChanged(job,previous.audit));
 if(resumeBudgetCheck&&!budgetRetry)throw Error('Il checkpoint non corrisponde a un controllo di rilascio interrotto dal budget tecnico');
 // The initial budget stop did not finish an editorial check. Preserve its
 // journal and use the remaining editorial renewal only on corrected copy.
 const correctedAfterBudget=!perCopy&&previous?.attempts===MAX_RELEASE_FRESHNESS_ATTEMPTS&&previous.continuedBudgetCheck
  &&previous.copyCorrection?.claimedAt&&previous.copyCorrection.scriptSha256===previous.scriptSha256
  &&previous.scriptSha256!==hash&&previous.status==='unavailable';
 if(previous?.scriptSha256===hash&&!correctedRetry&&!budgetRetry)throw Error('Rinnovo di attualità già tentato per questo copione; nessun nuovo invio automatico');
 if(!perCopy&&previous&&previous.attempts>=MAX_RELEASE_FRESHNESS_ATTEMPTS&&!correctedAfterBudget)throw Error('Raggiunto il limite dei due rinnovi di attualità');
 const copyCorrection=previous?.copyCorrection;
 return {version:1,attempts:correctedAfterBudget?previous!.attempts:(previous?.attempts??0)+1,scriptSha256:hash,inputSha256:releaseFreshnessInputDigest(job),startedAt:now.toISOString(),status:'checking',
  ...(budgetRetry||previous?.continuedBudgetCheck?{continuedBudgetCheck:true}:{}),
  ...(copyCorrection&&(!perCopy||copyCorrection.scriptSha256===hash)?{copyCorrection}:{})};
}
/** Select an actual new receipt; never retimestamp the original A/B or media. */
export function releaseAuditCandidate(job:TgJob):TgJob|undefined {
 const r=job.releaseFreshness,start=Date.parse(r?.startedAt??''),end=Date.parse(r?.completedAt??''),checked=Date.parse(r?.audit?.checkedAt??'');
 if(!r||r.version!==1||r.status!=='passed'||!Number.isSafeInteger(r.attempts)||r.attempts<1
  ||!documentaryReleaseEnabled(job.product,job.date)&&r.attempts>MAX_RELEASE_FRESHNESS_ATTEMPTS
  ||!job.script||r.scriptSha256!==scriptDigest(job.script)||r.inputSha256!==releaseFreshnessInputDigest(job)
  ||![start,end,checked].every(Number.isFinite)||checked<start-60000||checked>end||end<start||!r.audit)return undefined;
 return {...job,audit:r.audit};
}
