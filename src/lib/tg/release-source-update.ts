import {auditIsBound} from './review';
import {scriptDigest} from './editorial';
import {researchDigest} from './freshness';
import {releaseChangedTargets} from './release-freshness';
import {dailySiteProduct,localEditionDate} from './schedule';
import {targetStoryId} from './audit-context';
import {publicSourceUrl} from './sources';
import type {TgFreshnessCheck,TgJob,TgResearch,TgScript} from './types';

/** Reuse only the frozen admission of the SAME central event. This is not an
 * approval of the proposed update: fresh retrieval, patch and new A/B remain
 * mandatory. No source IDs or favourable source-editor decision are invented. */
export function canRetainReleaseCentralAdmission(job:TgJob,research:TgResearch,script:TgScript,
 update:TgFreshnessCheck,targets:ReadonlySet<string>,now=new Date()){
 const receipt=job.releaseFreshness,report=job.audit,previous=receipt?.previous;
 if(!job.script||!job.research||!dailySiteProduct(job.product)||!job.product.automatic||job.edition!=='it'||job.privateEditorial
  ||job.product.textReviewMode==='manual'||job.textApproval||job.product.productionMode!=='full'
  ||job.manifest?.demo||job.manifest?.historicalRehearsal
  ||job.date!==localEditionDate(now,job.product.timezone)||job.sitePublication||job.approvedAt||job.deliveries.length
  ||!previous?.manifest||!receipt?.copyCorrection?.claimedAt||!report||report.passed||report.researchRequired?.length
  ||!report.checks?.length||report.checks.some(check=>check.status!=='supported'&&(check.status!=='unsupported'||!check.sourceUrls.length))
  ||receipt.failure||receipt.status!=='changed'||receipt.scriptSha256!==scriptDigest(script)
  ||report.scriptSha256!==scriptDigest(script)||scriptDigest(job.script!)!==scriptDigest(script)
  ||researchDigest(job.research!)!==researchDigest(research)||!report.freshness
  ||report.freshness.researchSha256!==researchDigest(research)
  ||report.freshness.scriptSha256!==scriptDigest(script))return false;
 const frozen={...job,...previous,issues:[]};
 if(frozen.manifest.demo||frozen.manifest.historicalRehearsal||!auditIsBound(frozen,now)||!research.stories.some(story=>story.id===update.storyId)
  ||update.status!=='stale'||update.latest?.status!=='superseded'||!update.latest.supersededText.trim()
  ||!update.latest.replacementText.trim()||!update.latest.webUrls.length
  ||update.latest.webUrls.some(url=>!publicSourceUrl(url))
  ||!report.freshness.checks.some(check=>JSON.stringify(check)===JSON.stringify(update)))return false;
 // A central/unverifiable finding, a different event or an unrestricted patch
 // still goes through the original independent source-admission path.
 const local=releaseChangedTargets({...job,research,script},report);
 if(!local.length||local.some(target=>!targets.has(target)||target!=='description'&&targetStoryId(script,target)!==update.storyId)
  ||[...targets].some(target=>!local.includes(target))
  ||report.freshness.checks.some(check=>check.storyId!==update.storyId
   &&(!['new','update'].includes(check.status)||!['current','documented'].includes(check.latest?.status??'')))
  ||!script.sentences.some(sentence=>sentence.storyId===update.storyId&&sentence.text.includes(update.latest!.supersededText)))return false;
 return true;
}
