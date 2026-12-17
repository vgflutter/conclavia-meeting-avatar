import {scriptDigest} from './editorial';
import {researchDigest} from './freshness';
import {factualAuditIsCurrent} from './review';
import {dailySiteProduct,localEditionDate} from './schedule';
import {publicSourceUrl} from './sources';
import type {TgJob,TgResearch,TgScript} from './types';

/** Dated source context, never reuse of A, B or a publication approval. */
export interface PriorSpokenCitations {
 citationUrls:Map<string,Set<string>>;checkedAt:number;targets:string[];baselineScriptSha256:string;
}
export function priorSpokenCitations(job:TgJob,research:TgResearch,current:TgScript,
 original:TgScript|undefined,now=new Date()):PriorSpokenCitations|undefined {
 try{return boundPriorSpokenCitations(job,research,current,original,now);}catch{return;}
}
function boundPriorSpokenCitations(job:TgJob,research:TgResearch,current:TgScript,
 original:TgScript|undefined,now:Date):PriorSpokenCitations|undefined {
 const previous=job.releaseFreshness?.previous,audit=previous?.audit,manifest=previous?.manifest;
 if(!original||!job.script||!job.research||!audit||!manifest||!dailySiteProduct(job.product)||!job.product.automatic
  ||job.edition!=='it'||job.privateEditorial||job.product.textReviewMode==='manual'||job.textApproval
  ||job.product.productionMode!=='full'||manifest.demo||manifest.historicalRehearsal
  ||job.date!==localEditionDate(now,job.product.timezone)||manifest.date!==job.date
  ||JSON.stringify(manifest.product)!==JSON.stringify(job.product)||job.sitePublication||job.deliveries.length
  ||audit.scriptSha256!==scriptDigest(original)||audit.freshness?.researchSha256!==researchDigest(research)
  ||researchDigest(job.research)!==researchDigest(research)||manifest.cues.length!==original.sentences.length)return;
 const checkedAt=Date.parse(audit.checkedAt);
 if(!Number.isFinite(checkedAt)||checkedAt>now.getTime()+60_000
  ||!factualAuditIsCurrent({...job,research,script:original,audit,issues:[]},new Date(checkedAt)))return;
 const stories=new Set(research.stories.map(story=>story.id)),checks=new Map(audit.checks?.map(check=>[check.key,check]));
 const same=(a:{text:string;storyId:string;sourceIds:string[]}|undefined,b:{text:string;storyId:string;sourceIds:string[]}|undefined)=>
  !!a&&!!b&&a.text===b.text&&a.storyId===b.storyId&&JSON.stringify(a.sourceIds)===JSON.stringify(b.sourceIds);
 const excluded=new Set<string>(),matching:{storyId:string;target:string;urls:string[]}[]=[];
 for(const [index,sentence]of original.sentences.entries()){
  if(!stories.has(sentence.storyId))continue;
  const target='sentence_'+index,check=checks.get(target);
  if(!same(sentence,manifest.cues[index])||!same(sentence,current.sentences[index])||check?.status!=='supported'||!check.sourceUrls.length){excluded.add(sentence.storyId);continue;}
  const urls=check.sourceUrls.filter(url=>publicSourceUrl(url));
  if(!urls.length){excluded.add(sentence.storyId);continue;}
  matching.push({storyId:sentence.storyId,target,urls});
 }
 for(const[index,sentence]of current.sentences.entries())if(stories.has(sentence.storyId)&&!same(sentence,original.sentences[index]))excluded.add(sentence.storyId);
 // Existing retention works at story/brief granularity. Be conservative: a
 // changed sibling sentence excludes that story, so an old brief cannot be
 // presented as context for its newly changed claims. Cards/summary excluded.
 const citationUrls=new Map<string,Set<string>>(),targets:string[]=[];
 for(const item of matching){if(excluded.has(item.storyId))continue;const urls=citationUrls.get(item.storyId)??new Set<string>();for(const url of item.urls)urls.add(url);citationUrls.set(item.storyId,urls);targets.push(item.target);}
 return targets.length?{citationUrls,checkedAt,targets,baselineScriptSha256:audit.scriptSha256}:undefined;
}
