import {auditIsCurrent,approvalIsBound,publicationAuditIsCurrent} from './review';
import {finalReviewIsBound,releaseVideoIsBound} from './final-review-policy';
import {editionSlot,sourceBasedDailyProduct} from './schedule';
import type {TgJob} from './types';

/** Read-only projection. Release evidence and the age of original reports are
 * different facts; neither this projection nor its approval flag publishes. */
export function siteUploadDiagnostics(job:TgJob,now=new Date()){
 const checks=(at:Date)=>({
  audit:publicationAuditIsCurrent(job,at),
  final:releaseVideoIsBound(job,at),
  approval:approvalIsBound(job,{},at),
 });
 const originalReport=(checkedAt:string|undefined,validWithAgeLimit:boolean)=>{
  const checked=Date.parse(checkedAt??'');
  return {checkedAt:checkedAt??null,ageMilliseconds:Number.isFinite(checked)?now.getTime()-checked:null,validWithAgeLimit};
 };
 const approved=new Date(job.approvedAt??'');
 return {
  jobExists:true,state:job.state,hasCutoff:'closesAt' in editionSlot(job.product,job.date),
  ...(sourceBasedDailyProduct(job.product)?{editorialMode:'source-based',independentReviewsRequired:false}:{}),
  current:checks(now),
  originalReports:{
   audit:originalReport(job.audit?.checkedAt,auditIsCurrent(job,now)),
   final:originalReport(job.finalReview?.checkedAt,finalReviewIsBound(job,now)),
  },
  // Evaluate the stored snapshot at that clock; do not reconstruct or renew it.
  atApproval:Number.isFinite(approved.getTime())?checks(approved):undefined,
 };
}
