import {COVERAGE_WINDOW_CLOSED,dailySiteProduct,localEditionDate} from './schedule';
import {scriptDigest,validateScript,dailyFormIssues,TgEditorialError} from './editorial';
import {finalEvidenceCanBeRechecked} from './final-review-policy';
import {dailyScriptDepthIssues} from './script-depth';
import {scoredNarration,scriptReviewEvidenceDigest,dossierReviewDigest,dossierReviewReferences} from './script-review';
import {createHash} from 'node:crypto';
import {ALEX2_PASSAGE_CHARACTERS} from './speech-plan';
import type {TgProduct,TgResearch,TgScript,TgScriptReview} from './types';
export interface EditorialRepairFact {id:string;storyId:string;missingInformation:string;reason:string;rationales?:string[];sourceUrls:string[];targets:string[]}
export interface EditorialPatch {baseSha256:string;changes:{target:string;before:string;after:string;sourceIds?:string[];resolves?:string[]}[]}
export class TgPatchValidationError extends TgEditorialError {}
export const writerOmissionReason=(o:Pick<EditorialRepairFact,'missingInformation'|'reason'>)=>`Completezza della bozza writer: ${o.missingInformation}. ${o.reason}`;
export const omissionRepairIssue=(o:EditorialRepairFact)=>`${o.targets.join(', ')}: ${writerOmissionReason(o)}`;
/** An exact source-bound claim is the identity; a different explanation of the
 * same loss is not another fact. Shared words, amounts or URLs alone never merge. */
export function sameRepairClaim(a:Pick<EditorialRepairFact,'storyId'|'missingInformation'|'sourceUrls'>,b:Pick<EditorialRepairFact,'storyId'|'missingInformation'|'sourceUrls'>){
 return a.storyId===b.storyId&&a.missingInformation===b.missingInformation&&b.sourceUrls.every(url=>a.sourceUrls.includes(url));
}
/** Identity comes from one validated source-bound omission, never amounts,
 * names, shared URLs alone or fuzzy similarity. Repeated compatibility
 * projections of that omission must not become additional insertion tasks. */
export function omissionRepairFacts(script:TgScript,research:TgResearch,review?:TgScriptReview):EditorialRepairFact[]{
 if(review?.scriptSha256!==scriptDigest(script)||!review.dossierPreservation||![dossierReviewDigest(),dossierReviewDigest(true)].includes(review.dossierPreservation.protocolSha256)||review.dossierPreservation.documentedContextSha256!==scriptReviewEvidenceDigest(research))return [];
 const facts=new Map<string,EditorialRepairFact>(),references=Object.values(dossierReviewReferences(research));
 for(const o of review.dossierPreservation.writerOmissions){
  const sourceUrls=[...new Set(o.sourceUrls)].sort(),targets=script.sentences.flatMap((s,i)=>s.storyId===o.storyId?[`sentence_${i}`]:[]);
  if(typeof o.missingInformation!=='string'||!o.missingInformation.trim()||typeof o.reason!=='string'||!o.reason.trim()||!sourceUrls.length||!targets.length||sourceUrls.some(url=>!references.some(ref=>ref.url===url&&ref.storyIds.includes(o.storyId))))throw new TgPatchValidationError('Omissione obbligatoria senza evidenze o servizio di destinazione validi');
  const id='om_'+createHash('sha256').update(JSON.stringify(['source-bound-claim-v2',review.scriptSha256,review.dossierPreservation.documentedContextSha256,o.storyId,o.missingInformation])).digest('hex'),existing=facts.get(id);
  if(!existing)facts.set(id,{id,storyId:o.storyId,missingInformation:o.missingInformation,reason:o.reason,sourceUrls,targets});
  else{
   existing.sourceUrls=[...new Set([...existing.sourceUrls,...sourceUrls])].sort();
   const rationales=[...new Set([...(existing.rationales??[existing.reason]),o.reason])];
   if(rationales.length>1)existing.rationales=rationales;
  }
 }
 return [...facts.values()];
}
function validateRepairBindings(script:TgScript,patch:EditorialPatch,facts:readonly EditorialRepairFact[]){
 if(!facts.length)return;
 const known=new Map(facts.map(f=>[f.id,f])),seen=new Set<string>();
 for(const c of patch.changes){
  if(!Array.isArray(c.resolves))throw new TgPatchValidationError('Identità delle omissioni della patch assenti');
  for(const id of c.resolves){
   const fact=known.get(id),index=/^sentence_(\d+)$/u.exec(c.target)?.[1];
   if(!fact||seen.has(id)||index===undefined||script.sentences[Number(index)]?.storyId!==fact.storyId||!fact.targets.includes(c.target)||c.before===c.after)throw new TgPatchValidationError('Omissione sconosciuta, ripetuta o assegnata a un altro servizio');
   seen.add(id);
  }
 }
 if(seen.size!==known.size)throw new TgPatchValidationError('Patch priva di una delle omissioni sostanziali richieste');
}
function targetMaximum(target:string){return target==='title'?110:target==='description'?3500:target.startsWith('sentence_')?ALEX2_PASSAGE_CHARACTERS:target.startsWith('headline_')?82:target.startsWith('context_')?150:110;}
export function patchTargets(script:TgScript){
 return [
  {target:'title',before:script.title},{target:'description',before:script.description},
  ...script.sentences.map((s,i)=>({target:`sentence_${i}`,before:s.text})),
  ...(script.headlines??[]).map((h,i)=>({target:`headline_${i}`,before:h.title})),
  ...(script.cards??[]).flatMap((c,i)=>[{target:`context_${i}`,before:c.context},{target:`change_${i}`,before:c.change}]),
 ];
}
/** Metadata stays locked unless a finding names the field/value, or it is structurally invalid already. */
export function patchRequestTargets(script:TgScript,issues:readonly string[],restrictedTargets?:readonly string[]){
 const explicit=new Set(issues.flatMap(s=>[...s.matchAll(/\b(?:sentence|headline|context|change)_\d+\b|\b(?:description|title)\b/giu)].map(m=>m[0].toLowerCase())));
 if(issues.some(s=>/\b(summary|sintesi|riassunto)\b/iu.test(s)))explicit.add('description');
 const depth=issues.some(s=>/troppo breve|troppo compress|profondità|sbilanciat/iu.test(s));
 return patchTargets(script).filter(t=>{
  const spoken=t.target.startsWith('sentence_');
  if(spoken&&['intro','outro'].includes(script.sentences[Number(t.target.slice(9))].storyId))return false;
  if(restrictedTargets)return restrictedTargets.includes(t.target);
  if(spoken)return depth||explicit.has(t.target);
  return !t.before.trim()&&!t.target.startsWith('change_')||t.before.length>targetMaximum(t.target)||explicit.has(t.target)||
   t.before.length>=12&&issues.some(issue=>issue.includes(t.before));
 });
}
/** The wire contract must enforce the same story/target scope as the local
 * validator. An unrelated field has no repair identities, even in a mixed patch. */
export function repairIdsForTarget(script:TgScript,target:string,facts:readonly EditorialRepairFact[]){
 const index=/^sentence_(\d+)$/u.exec(target)?.[1],storyId=index===undefined?undefined:script.sentences[Number(index)]?.storyId;
 return facts.filter(f=>storyId===f.storyId&&f.targets.includes(target)).map(f=>f.id);
}
export interface EditorialRepairProposal {baseSha256:string;replacements:Record<string,string|null>;resolutions:Record<string,string>}
/** Each required fact is one object key, not a repeatable array label. Each
 * replacement target is also one key. The local validator still checks the
 * cross-field dependency (assigned target must really change), exact copy and
 * semantics via subsequent independent A/B. Legacy assisted patches stay intact. */
export function editorialRepairSchema(script:TgScript,targets:ReturnType<typeof patchTargets>,facts:readonly EditorialRepairFact[],onlyOmissions=false){
 if(!facts.length||new Set(facts.map(f=>f.id)).size!==facts.length||new Set(targets.map(t=>t.target)).size!==targets.length)throw new TgPatchValidationError('Contratto delle omissioni assente o con identità duplicate');
 const scoped=targets.filter(t=>!onlyOmissions||repairIdsForTarget(script,t.target,facts).length);
 const resolutions=Object.fromEntries(facts.map(f=>{
  const allowed=scoped.filter(t=>repairIdsForTarget(script,t.target,[f]).length).map(t=>t.target);
  if(!f.id||!f.sourceUrls.length||!allowed.length)throw new TgPatchValidationError('Omissione senza evidenze o destinazione autorizzata');
  return [f.id,{type:'string',enum:allowed}];
 }));
 const replacements=Object.fromEntries(scoped.map(t=>[t.target,{type:['string','null'],minLength:t.target.startsWith('change_')?0:1,maxLength:targetMaximum(t.target),...(/^(context|change)_/u.test(t.target)?{pattern:t.target.startsWith('change_')?'^$|[.!?]$':'[.!?]$'}:{})}]));
 const object=(properties:Record<string,unknown>)=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
 return object({baseSha256:{type:'string',enum:[scriptDigest(script)]},replacements:object(replacements),resolutions:object(resolutions)});
}
/** Decode, never repair a malformed provider assignment or infer a missing one.
 * Build the legacy patch only after the complete exact key sets are checked;
 * the unchanged global validator then enforces once-only, story scope and change. */
export function bindEditorialRepair(script:TgScript,raw:unknown,allowed:ReturnType<typeof patchTargets>,facts:readonly EditorialRepairFact[],onlyOmissions=false):EditorialPatch{
 const schema=editorialRepairSchema(script,allowed,facts,onlyOmissions),value=raw as EditorialRepairProposal|null;
 const exact=(v:unknown,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const targets=Object.keys((schema.properties.replacements as {properties:Record<string,unknown>}).properties);
 if(!exact(value,['baseSha256','replacements','resolutions'])||value!.baseSha256!==scriptDigest(script)||!exact(value!.replacements,targets)||!exact(value!.resolutions,facts.map(f=>f.id)))throw new TgPatchValidationError('Patch omissioni incompleta o riferita a una versione diversa');
 const idsByTarget=new Map<string,string[]>();
 for(const fact of facts){
  const target=value!.resolutions[fact.id];
  if(typeof target!=='string'||!targets.includes(target)||!repairIdsForTarget(script,target,[fact]).length)throw new TgPatchValidationError('Omissione assegnata a un servizio o campo non autorizzato');
  idsByTarget.set(target,[...(idsByTarget.get(target)??[]),fact.id]);
 }
 const changes=targets.flatMap(target=>{
  const after=value!.replacements[target],resolves=idsByTarget.get(target)??[];
  if(after===null){if(resolves.length)throw new TgPatchValidationError('Omissione assegnata a un campo senza sostituzione');return [];}
  if(typeof after!=='string'||onlyOmissions&&!resolves.length)throw new TgPatchValidationError('Sostituzione estranea alle omissioni obbligatorie');
  return [{target,after,resolves}];
 });
 return bindEditorialPatch(script,{baseSha256:value!.baseSha256,changes},allowed,facts);
}
/** Legacy target-array wire contract, retained for existing assisted callers.
 * Provider omission recovery uses editorialRepairSchema, whose required keys
 * express complete unique assignment across the entire response. */
export function editorialPatchSchema(script:TgScript,targets:ReturnType<typeof patchTargets>,facts:readonly EditorialRepairFact[]=[],onlyOmissions=false){
 if(!targets.length)throw new TgEditorialError('Nessun campo autorizzato per la patch');
 const omissionOnly=onlyOmissions&&facts.length>0;
 const scoped=targets.filter(t=>!omissionOnly||repairIdsForTarget(script,t.target,facts).length);
 if(!scoped.length)throw new TgEditorialError('Nessun campo pertinente alle omissioni richieste');
 return {type:'object',additionalProperties:false,required:['baseSha256','changes'],properties:{baseSha256:{type:'string',enum:[scriptDigest(script)]},changes:{type:'array',minItems:1,maxItems:omissionOnly?Math.min(16,facts.length):16,items:{anyOf:scoped.map(t=>{
  const ids=repairIdsForTarget(script,t.target,facts);
  return {type:'object',additionalProperties:false,required:['target','after',...(facts.length?['resolves']:[])],properties:{target:{type:'string',enum:[t.target]},after:{type:'string',minLength:t.target.startsWith('change_')?0:1,maxLength:targetMaximum(t.target),...(/^(context|change)_/u.test(t.target)?{pattern:t.target.startsWith('change_')?'^$|[.!?]$':'[.!?]$'}:{})},...(facts.length?{resolves:{type:'array',minItems:omissionOnly?1:0,maxItems:ids.length,items:ids.length?{type:'string',enum:ids}:{type:'string'}}}:{})}};
 })}}}};
}
/** The provider never copies the locked original. Legacy before/after input
 * remains accepted only when before is exact; public assisted patches are unchanged. */
export function bindEditorialPatch(script:TgScript,raw:{baseSha256:string;changes:{target:string;after:string;before?:string;resolves?:string[]}[]},allowed:ReturnType<typeof patchTargets>,facts:readonly EditorialRepairFact[]=[]):EditorialPatch{
 if(raw?.baseSha256!==scriptDigest(script)||!Array.isArray(raw.changes))throw new TgPatchValidationError('Patch riferita a una versione diversa');
 const targets=new Map(allowed.map(t=>[t.target,t.before]));
 const bound={baseSha256:raw.baseSha256,changes:raw.changes.map(c=>{
  const before=targets.get(c.target);
  if(before===undefined)throw new TgPatchValidationError(`Campo non autorizzato nella patch: ${c.target}`);
  if(c.before!==undefined&&c.before!==before)throw new TgPatchValidationError('Patch non applicabile al testo esatto');
  return {target:c.target,before,after:c.after,...(facts.length?{resolves:c.resolves}:{})};
 })};
 validateRepairBindings(script,bound,facts);return bound;
}
function validateEditorialPatch(script:TgScript,patch:EditorialPatch,product:TgProduct,research:TgResearch,allowedTargets?:readonly string[]){
 if(patch.baseSha256!==scriptDigest(script)||!Array.isArray(patch.changes)||!patch.changes.length||patch.changes.length>16)throw new TgEditorialError('Patch vuota, eccessiva o riferita a una versione diversa');
 const result=structuredClone(script),targets=new Map(patchTargets(script).map(t=>[t.target,t.before])),seen=new Set<string>();
 for(const c of patch.changes){
  if(seen.has(c.target)||!targets.has(c.target)||targets.get(c.target)!==c.before||typeof c.after!=='string'||!c.after.trim()&&!(c.target.startsWith('change_')&&c.after===''))throw new TgEditorialError('Patch non applicabile al testo esatto');
  if(allowedTargets&&!allowedTargets.includes(c.target))throw new TgEditorialError(`Campo non autorizzato nella patch: ${c.target}`);
  if(c.after.length>targetMaximum(c.target))throw new TgEditorialError(`Patch ${c.target}: oltre il limite di ${targetMaximum(c.target)} caratteri`);
  seen.add(c.target);
  if(c.target==='title'||c.target==='description')result[c.target]=c.after;
  else {const match=c.target.match(/^(sentence|headline|context|change)_(\d+)$/u)!;const i=Number(match[2]);
   if(match[1]==='sentence'){
    const sentence=result.sentences[i];if(['intro','outro'].includes(sentence.storyId))throw new TgEditorialError('La patch non può cambiare le formule registrate');sentence.text=c.after;
    // Only the application can attach newly corroborated references. The LLM
    // patch schema remains text-only; old bindings cannot silently disappear.
    if(c.sourceIds){
     const story=research.stories.find(s=>s.id===sentence.storyId),check=research.selectionReport?.candidates.find(s=>s.id===sentence.storyId)?.check;
     const admitted=check?.coreSupported&&check.coherentSources&&check.fresh?check.sources??[]:[];
     if(!Array.isArray(c.sourceIds)||new Set(c.sourceIds).size!==c.sourceIds.length||sentence.sourceIds.some(id=>!c.sourceIds!.includes(id))||c.sourceIds.some(id=>!sentence.sourceIds.includes(id)&&(!story?.sourceIds.includes(id)||!admitted.some(s=>s.id===id&&research.sources.some(v=>v.id===id&&v.url===s.url)))))throw new TgEditorialError('Riferimenti della patch non corroborati per questa notizia');
     sentence.sourceIds=[...c.sourceIds];
    }
   }
   else if(match[1]==='headline')result.headlines![i].title=c.after;
   else result.cards![i][match[1] as 'context'|'change']=c.after;
  }
  if(c.sourceIds&&!c.target.startsWith('sentence_'))throw new TgEditorialError('Riferimenti ammessi soltanto sui segmenti aggiornati');
 }
 if(!patch.changes.some(c=>c.after!==c.before))throw new TgEditorialError('Patch senza modifiche effettive');
 // Preserve score, order, provenance and identity. Unsupported additions still fail A/B.
 const validated=validateScript(result,product,research);scoredNarration(validated);
 // Card replacements are complete fields, not edits to a broken prefix. Other
 // legacy fields may still be deferred to the normal A/B recovery.
 const cardTargets=new Set(patch.changes.filter(c=>/^(context|change)_/u.test(c.target)).map(c=>c.target));
 const cardIssues=dailyFormIssues(validated).filter(issue=>cardTargets.has(issue.split(':')[0]));
 if(cardIssues.length)throw new TgEditorialError(cardIssues.join('; '));
 const issues=dailyScriptDepthIssues(product,validated);if(issues.length)throw new TgEditorialError(issues.join('; '));
 return validated;
}
export function applyEditorialPatch(script:TgScript,patch:EditorialPatch,product:TgProduct,research:TgResearch,allowedTargets?:readonly string[],facts:readonly EditorialRepairFact[]=[]){
 try{validateRepairBindings(script,patch,facts);return validateEditorialPatch(script,patch,product,research,allowedTargets);}catch(error){
  if(error instanceof TgEditorialError||error instanceof TypeError)throw new TgPatchValidationError(error.message);
  throw error;
 }
}
export function canResumeEditorial(job:import('./types').TgJob,options:{creditTopUpConfirmed?:boolean;schemaFixConfirmed?:boolean;budgetChangeConfirmed?:boolean;patch?:EditorialPatch}={},now=new Date()){
 const last=job.editorialRecovery?.decisions.at(-1);
 const budgetFailure=job.technicalFailure?.kind==='permanent'&&job.technicalFailure.retryable===false&&(job.technicalFailure.code==='editorial_budget_limit'||!job.technicalFailure.code&&job.issues.some(i=>i.startsWith('Budget tecnico editoriale raggiunto o insufficiente:')));
 // A top-up resume can encounter the old pre-writing cutoff before making
 // any provider request. Reopen only that precise same-day interrupted round,
 // never a substantive coverage failure or an unstarted late reservation.
 const interruptedWindow=options.creditTopUpConfirmed===true&&job.state==='blocked'&&!job.script&&!job.research&&job.attempts>=1&&job.issues.length===1&&job.issues[0]===COVERAGE_WINDOW_CLOSED&&job.coverageRecovery?.rounds.at(-1)?.status==='started'&&localEditionDate(now,job.product.timezone)===job.date;
 const eligibleState=interruptedWindow||job.state==='blocked'&&!!job.script&&!!job.research||
  options.creditTopUpConfirmed===true&&job.state==='failed'&&job.technicalFailure?.kind==='credits_exhausted'&&job.technicalFailure.retryable===false&&job.attempts>=1||
  options.schemaFixConfirmed===true&&job.state==='failed'&&!!job.script&&!!job.research&&job.technicalFailure?.kind==='permanent'&&job.technicalFailure.retryable===false&&job.technicalFailure.statusCode===400&&job.technicalFailure.code==='invalid_json_schema'&&job.issues.some(issue=>issue.includes('tg_editorial_patch'))&&job.attempts>=1||
  options.budgetChangeConfirmed===true&&job.state==='failed'&&!!job.script&&!!job.research&&budgetFailure&&job.attempts>=1;
 const currentDaily=job.edition==='it'&&job.product.automatic&&dailySiteProduct(job.product)&&!job.privateEditorial&&localEditionDate(now,job.product.timezone)===job.date;
 const finalCopyCorrection=options.patch&&currentDaily&&job.state==='blocked'&&job.manifest&&job.assets.length
  &&job.finalReview?.checks.captions===true&&job.finalReview.assessments?.publication.status==='failed'
  &&job.issues.length===1&&job.issues[0]===job.finalReview.issues.join('; ')&&finalEvidenceCanBeRechecked(job,now);
 return eligibleState&&!job.approvedAt&&!job.publishedAt&&(finalCopyCorrection||!job.manifest&&!job.assets.length)&&!job.textApproval&&!job.deliveries.length&&!job.sitePublication&&(currentDaily||job.attempts<3)
  &&(!!options.patch&&currentDaily||!(job.script&&last?.action==='no-progress'&&last.beforeSha256===scriptDigest(job.script)));
}
