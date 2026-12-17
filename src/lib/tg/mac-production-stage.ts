import {manualTextApprovalIsCurrent} from './text-approval';
import {canResumeDailyRelease} from './release-freshness';
import {canFinalizeDailyRelease} from './release-completion';
import {sourceBasedDailyProduct} from './schedule';
import type {TgJob,TgProduct} from './types';

/** Local controller routing only. It cannot approve text, call AI or start media. */
export function macProductionStage(product:TgProduct,job:TgJob|undefined,now=new Date()){
 if(job?.state==='published')return 'published';
 if(job&&['blocked','failed','cancelled','needs_review'].includes(job.state))return 'stopped';
 if(job?.state==='editorial_ready')return 'waiting';
 if(job&&['ready','publishing'].includes(job.state)){
  // The website commits a receipt without changing the social delivery state.
  // The Mac still verifies the exact key against the public index and release.
  const key=job.sitePublication?.bundleSha256;
  if(sourceBasedDailyProduct(job.product)&&key&&/^[a-f0-9]{64}$/u.test(key)&&key===job.review?.bundleSha256)return 'published';
  return 'upload';
 }
 if(job&&canResumeDailyRelease(job,now))return canFinalizeDailyRelease(job,now)?'finalize':'release';
 const frozen=job?.product??product;
 if(frozen.productionMode==='editorial'||frozen.textReviewMode==='manual'&&(!job||!manualTextApprovalIsCurrent(job,now)))return 'editorial';
 return 'media';
}
