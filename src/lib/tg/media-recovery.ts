import {auditIsBound} from './review';
import {scriptDigest} from './editorial';
import {dailySiteProduct,localEditionDate} from './schedule';
import type {TgJob} from './types';

export const ASR_PREFIX_RECOVERY_DEFECT='native-prefix-asr-suffix-v1' as const;
export interface MediaRecoveryAuthorization {
 version:1;defect:typeof ASR_PREFIX_RECOVERY_DEFECT;status:'authorized'|'claimed';
 authorizedAt:string;reason:string;evidenceSha256:string;fixSha256:string;scriptSha256:string;
 previousAttempts:3;maximumAttempts:4;previousIssues:string[];claimedAt?:string;
 websiteOnly?:true;
}
export type MediaRecoveryConfirmation={confirmed:true;publicationDisabled:true;reason:string;evidenceSha256:string;fixSha256:string}
 &({manualMediaReview:true;websiteOnly?:never}|{manualMediaReview:false;websiteOnly:true});
const digest=(s:string)=>/^[a-f0-9]{64}$/u.test(s);
function frozenMedia(job:TgJob,now:Date){
 return !job.privateEditorial&&job.product.productionMode==='full'&&job.product.textReviewMode==='ai'
  &&localEditionDate(now,job.product.timezone)===job.date&&!!job.script&&!!job.research
  &&!job.manifest&&!job.assets.length&&!job.finalReview&&!job.review&&!job.approvedAt&&!job.publishedAt
  &&!job.textApproval&&!job.deliveries.length&&!job.sitePublication&&!job.publicationPlan
  &&auditIsBound({...job,issues:[]},now);
}
/** One explicitly commissioned recovery for a diagnosed defect, never a new
 * general retry allowance. Ordinary claims and provider budgets stay intact. */
export function canAuthorizeMediaRecovery(job:TgJob,confirmation:MediaRecoveryConfirmation,now=new Date()){
 const legacy=confirmation.manualMediaReview===true&&!confirmation.websiteOnly&&job.issues[0]==='Riallineamento Alex 2 non completato: HTTP 200, fase timing, adapter 502; risposta conservata, nessuna nuova sintesi';
 const website=confirmation.manualMediaReview===false&&confirmation.websiteOnly===true&&job.edition==='it'&&dailySiteProduct(job.product)&&job.product.automatic
  &&job.issues[0]==='Il tratto da riallineare non ha un riscontro ASR completo e univoco: nessuna riscrittura automatica';
 return confirmation.confirmed===true&&(legacy||website)&&confirmation.publicationDisabled===true
  &&confirmation.reason.trim().length>=20&&confirmation.reason.length<=1500&&digest(confirmation.evidenceSha256)&&digest(confirmation.fixSha256)
  &&job.state==='blocked'&&job.attempts===3&&!job.mediaRecovery&&frozenMedia(job,now)
  &&job.events.findLast(e=>['researching','writing','verifying','voicing','rendering','reviewing'].includes(e.stage))?.stage==='voicing'
  &&job.issues.length===1;
}
export function canClaimMediaRecovery(job:TgJob,now=new Date()){
 const r=job.mediaRecovery;
 return !!r&&r.version===1&&r.defect===ASR_PREFIX_RECOVERY_DEFECT&&r.status==='authorized'
  &&r.previousAttempts===3&&r.maximumAttempts===4&&job.attempts===3&&job.state==='queued'
  &&digest(r.evidenceSha256)&&digest(r.fixSha256)&&Number.isFinite(Date.parse(r.authorizedAt))&&Date.parse(r.authorizedAt)<=now.getTime()
  &&localEditionDate(new Date(r.authorizedAt),job.product.timezone)===job.date
  &&frozenMedia(job,now)&&r.scriptSha256===scriptDigest(job.script!);
}
