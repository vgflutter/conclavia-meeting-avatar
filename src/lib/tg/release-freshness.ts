import {createHash} from 'node:crypto';
import {scriptDigest} from './editorial';
import {finalReviewInputDigest} from './final-review-policy';
import type {TgAudit,TgFinalReview,TgJob,TgManifest,TgAsset} from './types';
import {dailySiteProduct,localEditionDate} from './schedule';
import {releaseCopyCorrectionTargets,scopedReleaseFindings} from './editorial-recovery';
import type {EditorialPatch} from './editorial-patch';

export interface TgReleaseFreshness {
 version:1;attempts:number;scriptSha256:string;inputSha256:string;startedAt:string;
 status:'checking'|'passed'|'changed'|'unavailable';completedAt?:string;audit?:TgAudit;issue?:string;
 failure?:import('../podcast/provider-failure').ProviderFailure;
 copyCorrection?:{targets:string[];scriptSha256:string;claimedAt?:string;followUpAt?:string};
 continuedBudgetCheck?:true;
 /** A negative update enters ordinary recovery without losing prior proofs. */
 previous?:{audit:TgAudit;finalReview:TgFinalReview;manifest:TgManifest;assets:TgAsset[]};
}
export const MAX_RELEASE_FRESHNESS_ATTEMPTS=2;
export function releaseFreshnessInputDigest(job:TgJob){
 return createHash('sha256').update(JSON.stringify({version:1,mediaInput:finalReviewInputDigest(job),finalReview:job.finalReview})).digest('hex');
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
  ||report.checks?.some(c=>c.status!=='supported'&&(c.status!=='unsupported'||!c.sourceUrls.length)))return [];
 const findings=scopedReleaseFindings({...job,audit:report});
 if(findings.some(f=>f.kind!=='local-text'||f.storyIds.length!==1||!f.targets.length))return [];
 return [...new Set(findings.flatMap(f=>f.targets))];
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
 if(job.state!=='queued'&&!(explicit&&job.state==='blocked'))return undefined;
 if(!receipt.copyCorrection&&!explicit)return undefined;
 const targets=changed?releaseChangedTargets(job,receipt.audit):releaseCopyCorrectionTargets({...job,audit:receipt.audit});
 if(!targets.length||receipt.copyCorrection&&(receipt.copyCorrection.scriptSha256!==receipt.scriptSha256
  ||JSON.stringify(receipt.copyCorrection.targets)!==JSON.stringify(targets)))return undefined;
 return {...receipt,copyCorrection:{targets,scriptSha256:receipt.scriptSha256,claimedAt:now.toISOString()}};
}

export function beginReleaseFreshness(job:TgJob,now:Date,retryCorrectedCheck=false,resumeBudgetCheck=false):TgReleaseFreshness {
 const previous=job.releaseFreshness,hash=scriptDigest(job.script!);
 const correctedRetry=retryCorrectedCheck&&previous?.attempts===1&&previous.status==='changed'&&previous.scriptSha256===hash&&
  previous.inputSha256===releaseFreshnessInputDigest(job)&&previous.audit?.scriptSha256===hash&&!!previous.audit.researchRequired?.length&&!releaseContentChanged(job,previous.audit);
 const budgetRetry=resumeBudgetCheck&&previous?.attempts===1&&previous.status==='unavailable'&&previous.failure?.code==='editorial_budget_limit'
  &&previous.scriptSha256===hash&&previous.inputSha256===releaseFreshnessInputDigest(job)
  &&(!previous.audit||previous.audit.scriptSha256===hash&&!releaseContentChanged(job,previous.audit));
 if(resumeBudgetCheck&&!budgetRetry)throw Error('Il checkpoint non corrisponde a un controllo di rilascio interrotto dal budget tecnico');
 // The initial budget stop did not finish an editorial check. Preserve its
 // journal and use the remaining editorial renewal only on corrected copy.
 const correctedAfterBudget=previous?.attempts===MAX_RELEASE_FRESHNESS_ATTEMPTS&&previous.continuedBudgetCheck
  &&previous.copyCorrection?.claimedAt&&previous.copyCorrection.scriptSha256===previous.scriptSha256
  &&previous.scriptSha256!==hash&&previous.status==='unavailable';
 if(previous&&(previous.scriptSha256===hash&&!correctedRetry&&!budgetRetry||previous.attempts>=MAX_RELEASE_FRESHNESS_ATTEMPTS&&!correctedAfterBudget))throw Error('Rinnovo di attualità già tentato per questo copione o limite dei due rinnovi raggiunto; nessun nuovo invio automatico');
 return {version:1,attempts:correctedAfterBudget?previous!.attempts:(previous?.attempts??0)+1,scriptSha256:hash,inputSha256:releaseFreshnessInputDigest(job),startedAt:now.toISOString(),status:'checking',
  ...(budgetRetry||previous?.continuedBudgetCheck?{continuedBudgetCheck:true}:{}),...(previous?.copyCorrection?{copyCorrection:previous.copyCorrection}:{})};
}
/** Select an actual new receipt; never retimestamp the original A/B or media. */
export function releaseAuditCandidate(job:TgJob):TgJob|undefined {
 const r=job.releaseFreshness,start=Date.parse(r?.startedAt??''),end=Date.parse(r?.completedAt??''),checked=Date.parse(r?.audit?.checkedAt??'');
 if(!r||r.version!==1||r.status!=='passed'||r.attempts<1||r.attempts>MAX_RELEASE_FRESHNESS_ATTEMPTS
  ||!job.script||r.scriptSha256!==scriptDigest(job.script)||r.inputSha256!==releaseFreshnessInputDigest(job)
  ||![start,end,checked].every(Number.isFinite)||checked<start-60000||checked>end||end<start||!r.audit)return undefined;
 return {...job,audit:r.audit};
}
