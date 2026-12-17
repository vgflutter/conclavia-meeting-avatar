import {createHash} from 'node:crypto';
import {formatPerformanceMarkup,parsePerformanceMarkup} from '@conclavia/avatar-kit/performance';
import {scriptDigest,TgEditorialError} from './editorial';
import type {TgJob,TgProduct,TgResearch,TgScript,TgScriptReview,TgSentence} from './types';
import {tgSpeechPassages} from './speech-plan';
import {DAILY_CONTEXT_POLICY,DAILY_NARRATIVE_REVIEW,DAILY_REVIEW_SCOPE,NUMERICAL_EVIDENCE_POLICY,disputedNumbersPolicy,editorialContent,DAILY_SCRIPT_REVIEW_GENERATION} from './narrative-policy';
import {DAILY_TIMELINE_POLICY} from './freshness';
import {SCRIPT_QUALITY_CHECKS,SCRIPT_QUALITY_PROTOCOL,QUALITY_PARENT} from './script-quality';
import {narrativePreservationPolicy,narrativeEvidence,narrativeOriginal} from './narrative-revision';
import {editorialEconomySelected,EDITORIAL_ECONOMY_VERSION,MATERIAL_OMISSION_CRITERION,SUBSTANTIVE_DOSSIER_POLICY,type EditorialEconomyOptions} from './editorial-economy';
import {eventItalia} from './editorial-profile';
export interface ScriptReviewOptions extends EditorialEconomyOptions {dossierReview?:boolean}

export const SCRIPT_REVIEW_CHECKS=['coherence','impartiality','opening','closing','coverage'] as const;
export const STANDALONE_DESCRIPTION_POLICY='Each item in script.description must be understandable without the video or other items. Name the essential actor, event and place when otherwise ambiguous. Preserve material attribution, conditional or provisional status, and cover every narrated story. Assess material omissions only. Length, wording and style alone cannot fail this check.';
export function standaloneDescriptionReview(product:TgProduct,date:string){
 return eventItalia(product)&&product.productionStandard==='cdaily-v1'&&date>='2026-12-02';
}
export {SCRIPT_QUALITY_CHECKS,SCRIPT_QUALITY_PROTOCOL} from './script-quality';
export function compileEditorialPassage(markup:string,context:Pick<TgSentence,'speaker'|'storyId'|'sourceIds'>):TgSentence[]{
 return parsePerformanceMarkup(markup).map(s=>({...context,...s,sourceIds:[...context.sourceIds]}));
}
/** One immutable representation for review, plain speech and timed acting. */
export function scoredNarration(script:TgScript){
 if(script.sentences.some(s=>/<\/?[a-z][^>]*>|\[(?:mood|gesture|intent|transition)\s*[:=]/iu.test(s.text)))throw new TgEditorialError('Marcatori di regia presenti nel testo da leggere');
 const scoreMarkup=formatPerformanceMarkup(script.sentences);
 const parsed=parsePerformanceMarkup(scoreMarkup);
 const sentences=script.sentences.map((s,i)=>({...s,...parsed[i]}));
 if(sentences.some((s,i)=>s.text!==script.sentences[i].text))throw new TgEditorialError('Lo score altera il testo da leggere');
 return {scoreMarkup,narrationText:tgSpeechPassages(sentences).map(p=>p.map(s=>s.text).join(' ')).join('\n\n'),sentences};
}
export function scriptReviewInputDigest(product:TgProduct,date:string,research:TgResearch,script:TgScript,original?:TgScript,options:ScriptReviewOptions={}){
 const editorialEconomy=editorialEconomySelected(product,date,options.editorialEconomy),dossierReview=editorialEconomy||(options.dossierReview??dossierReviewEnabled(product,date));
 const score=scoredNarration(script),material={...research};
 if(material.retrievedContext==null)delete material.retrievedContext;
 const description=standaloneDescriptionReview(product,date);
 return createHash('sha256').update(JSON.stringify({version:2,references:"exact-text-v1",qualityProtocol:SCRIPT_QUALITY_PROTOCOL,contextPolicy:DAILY_CONTEXT_POLICY,narrativeReview:DAILY_NARRATIVE_REVIEW,reviewScope:DAILY_REVIEW_SCOPE,timelinePolicy:DAILY_TIMELINE_POLICY,reviewGeneration:editorialEconomy?DAILY_SCRIPT_REVIEW_GENERATION:{reasoningEffort:'none',verbosity:'low',timeoutMs:240000},schema:scriptReviewSchema(script,original,editorialEconomy?research:undefined,editorialEconomy&&dossierReview,description),...(description?{descriptionPolicy:STANDALONE_DESCRIPTION_POLICY}:{}),...(editorialEconomy?{editorialEconomy:{version:EDITORIAL_ECONOMY_VERSION,dossierPolicy:dossierReviewDigest(true)}}:{}),product,date,research:material,script:scriptDigest(script),narrationText:score.narrationText,scoreMarkup:score.scoreMarkup,...(original?{preservation:{version:1,policy:narrativePreservationPolicy(editorialEconomy),originalScriptSha256:scriptDigest(original)}}:{})})).digest('hex');
}
/** Bind the actual evidence view without changing the report identity understood
 * by already deployed newsroom readers. Older partial-context results are not
 * reusable by the producer; the model output schema remains unchanged. */
export function scriptReviewEvidenceDigest(research:TgResearch){
 return createHash('sha256').update(JSON.stringify(narrativeEvidence(research))).digest('hex');
}
export function scriptReviewCacheDigest(product:TgProduct,date:string,research:TgResearch,script:TgScript,original?:TgScript,options:ScriptReviewOptions={}){
 const input=scriptReviewInputDigest(product,date,research,script,original,options),editorialEconomy=editorialEconomySelected(product,date,options.editorialEconomy),dossierReview=editorialEconomy||(options.dossierReview??dossierReviewEnabled(product,date));
 const content=requiredContent(research).length,numbers=disputedNumbersPolicy(product,date);
 return original||content||dossierReview||numbers?createHash('sha256').update(JSON.stringify([input,scriptReviewEvidenceDigest(research),...(content?[scriptReviewContentDigest(research)]:[]),...(dossierReview?[dossierReviewDigest(editorialEconomy)]:[]),...(numbers?[numbers]:[])])).digest('hex'):input;
}
// Independent of the disabled writer content plan; activated only after validation.
export const DOSSIER_REVIEW_FROM:string|undefined='2026-11-14';
export function dossierReviewEnabled(product:TgProduct,date:string){return !!DOSSIER_REVIEW_FROM&&product.productionStandard==='cdaily-v1'&&date>=DOSSIER_REVIEW_FROM;}
export const DOSSIER_REVIEW_POLICY=`Review the documented source passages for EVERY selected story, independently of contentPlan. Separate two cases. A supported essential fact present in originalNarration but lost in the current text is a revision regression: report it in substantialOmissions. In dossierChecks report ONLY material information already absent from the writer's originalNarration and still missing in the current account; without originalNarration assess the current draft. These are writer completeness findings for ordinary editorial recovery, not evidence that the revision caused the loss. Do not repeat the same omission in findings or substantialOmissions. Cite the supporting sourceRefs and explain the concrete misunderstanding caused by the omission. Protect decisive numerical relationships, legal/economic status, conditions, negations, scope and uncertainty. Check whether a quantified comparison has become vague and whether an offer, decision or proposal has lost its binding, conditional or provisional status. A faithful equivalent comparison is valid. Do not inventory every source number: accessory statistics, reporting intermediaries and details whose removal does not materially impair understanding may be omitted. Do not restore unsupported original claims or silently settle conflicting evidence. Empty omissions means no material writer omission found for that story, not that every dossier detail was spoken. B assesses preservation/comprehension; independent A retains factual authority. ${NUMERICAL_EVIDENCE_POLICY}`;
export function dossierReviewReferences(research:TgResearch){
 const context=narrativeEvidence(research),urls=[...new Set([...context.sources.map(s=>s.url),...(context.retrievedContext??[]).flatMap(c=>'sources' in c?c.sources.map(s=>s.url):c.sourceUrls)])];
 return Object.fromEntries(urls.map((url,i)=>[`d${i}`,{url,storyIds:research.stories.filter(s=>research.sources.some(r=>r.url===url&&s.sourceIds.includes(r.id))||(context.retrievedContext??[]).some(c=>c.storyId===s.id&&('sources' in c?c.sources.some(v=>v.url===url):c.sourceUrls.includes(url)))).map(s=>s.id)}]));
}
export function dossierReviewPolicy(editorialEconomy=false){return editorialEconomy?MATERIAL_OMISSION_CRITERION+'\n'+SUBSTANTIVE_DOSSIER_POLICY+' '+NUMERICAL_EVIDENCE_POLICY:DOSSIER_REVIEW_POLICY;}
export function dossierReviewDigest(editorialEconomy=false){return createHash('sha256').update(dossierReviewPolicy(editorialEconomy)).digest('hex');}
/** Missing writer content must go to normal recovery, not undo a safe edit. */
export function onlyWriterCompletenessFailure(report:TgScriptReview|undefined){return report?.passed===false&&report.dossierPreservation?.onlyWriterOmissions===true&&report.dossierPreservation.writerOmissions.length>0&&!report.preservation?.substantialOmissions.length;}
export function requiredContent(research:TgResearch){
 return editorialContent(research).flatMap(({storyId,claims})=>claims.filter(c=>c.essential).map(c=>({...c,storyId})));
}
export const CONTENT_REVIEW_POLICY=`contentPlan was established from source passages BEFORE the writer. Return contentChecks for every essential claim ID, even if originalNarration also omits it or no original is supplied. Claim text identifies the topic; check its associated reference titles/passages, not just the abbreviated summary. A generic source-editor summary does not authorize dropping a decisive figure or qualifier present in those passages. Check meaning, necessary attribution and certainty, numerical relationships/units/periods, legal/economic status, conditions, negations and decision/proposal distinctions. Exact words or identical numerical phrasing are not required; equivalent faithful synthesis is valid. A vague substitute for an essential magnitude, or omitting a binding/conditional/provisional status that changes understanding, is not preservation. Optional source details and dispensable reporting intermediaries are not mandatory. Do not demand every number or publisher name. preserved=false must explain the concrete loss, not a stylistic preference; preserved=true may have an empty reason. The content plan is a source-editor assessment, not evidence overriding the original passages or A's independent factual role.`;
export function scriptReviewContentDigest(research:TgResearch){
 return createHash('sha256').update(JSON.stringify({version:1,policy:CONTENT_REVIEW_POLICY,contentPlan:editorialContent(research)})).digest('hex');
}
const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
export function scriptReviewSchema(script:TgScript,original?:TgScript,research?:TgResearch,dossierReview=false,descriptionReview=false){
 const required=research?requiredContent(research):[];
 const sourceRefs=research?Object.keys(dossierReviewReferences(research)):[];
 return object({...(dossierReview&&research?{dossierChecks:object(Object.fromEntries(research.stories.map(s=>[s.id,object({omissions:{type:'array',maxItems:8,items:object({missingInformation:{type:'string',minLength:1,maxLength:350},reason:{type:'string',minLength:20,maxLength:400},sourceRefs:{type:'array',minItems:1,maxItems:4,items:{type:'string',enum:sourceRefs}}})}})])))}:{}),...(required.length?{contentChecks:object(Object.fromEntries(required.map(c=>[c.id,object({preserved:{type:'boolean'},reason:{type:'string',maxLength:400}})])))}:{}),...(original?{originalScriptSha256:{type:'string',enum:[scriptDigest(original)]},substantialOmissions:{type:'array',maxItems:32,items:object({storyId:{type:'string',enum:[...new Set(original.sentences.map(s=>s.storyId))]},missingInformation:{type:'string',minLength:1,maxLength:700},reason:{type:'string',minLength:20,maxLength:700}})}}:{}),reviewedSentenceCount:{type:'integer',enum:[script.sentences.length]},summary:{type:'string',minLength:20,maxLength:900},
  ...(descriptionReview?{descriptionIssue:{type:'string',maxLength:500,description:'Empty when script.description stands alone. Otherwise explain the material omission in that summary, identifying the affected stories.'}}:{}),
  findings:{type:'array',maxItems:12,items:object({severity:{type:'string',enum:['blocking','advisory'],description:'Blocking only for substantive comprehension or impartiality; other criteria are advisory.'},criterion:{type:'string',enum:['comprehension','impartiality','naturalness','rhythm','repetition','informationValue']},reason:{type:'string',minLength:20,maxLength:700,description:'Explain the material misunderstanding or unfairness, not just a preference. Quotations must be verbatim current text; do not invent a premise.'},passages:{type:'array',maxItems:script.sentences.length,items:{type:'string',minLength:1,maxLength:450},description:'Copy the exact contested sentence or a unique verbatim excerpt. For a contradiction include all conflicting premises. No indices or paraphrases. Empty only for a genuinely global finding.'}})}});
}
/** Ordinals are hints only. Bind actual text, never the nearest sentence. */
export function bindReviewPassages(script:TgScript,passages:readonly string[]){
 const normalize=(s:string)=>s.normalize('NFC').replace(/\s+/gu,' ').trim(),indices:number[]=[];
 for(const passage of passages){
  const text=normalize(passage),matches=script.sentences.flatMap((s,i)=>normalize(s.text)===text||text.length>=8&&normalize(s.text).includes(text)?[i]:[]);
  if(matches.length!==1)return undefined;
  indices.push(matches[0]);
 }
 return [...new Set(indices)];
}
export function validateScriptReview(raw:unknown,product:TgProduct,date:string,research:TgResearch,script:TgScript,model:string,now=new Date(),original?:TgScript,options:ScriptReviewOptions={}):TgScriptReview{
 const editorialEconomy=editorialEconomySelected(product,date,options.editorialEconomy);
 const preservationRaw=raw as {originalScriptSha256?:string;substantialOmissions?:NonNullable<TgScriptReview['preservation']>['substantialOmissions']}|null;
 let preservation:TgScriptReview['preservation'];
 if(original){
  const omissions=preservationRaw?.substantialOmissions;
  if(preservationRaw?.originalScriptSha256!==scriptDigest(original)||!Array.isArray(omissions)||omissions.length>32||omissions.some(o=>!o||!research.stories.some(s=>s.id===o.storyId)||typeof o.missingInformation!=='string'||!o.missingInformation.trim()||o.missingInformation.length>700||typeof o.reason!=='string'||o.reason.length<20||o.reason.length>700))throw new TgEditorialError('B: confronto con la bozza originale non attestato');
  preservation={originalScriptSha256:scriptDigest(original),substantialOmissions:omissions,documentedContextSha256:scriptReviewEvidenceDigest(research)};
 }
 const required=requiredContent(research),coverage=(raw as {contentChecks?:Record<string,{preserved:boolean;reason:string}>}|null)?.contentChecks;
 let contentPreservation:TgScriptReview['contentPreservation'];
 if(required.length){
  if(!coverage||Object.keys(coverage).length!==required.length||Object.keys(coverage).some(id=>!required.some(c=>c.id===id)))throw new TgEditorialError('B: contenuti essenziali non verificati integralmente');
  contentPreservation={planSha256:scriptReviewContentDigest(research),checks:required.map(c=>{
   const checked=coverage[c.id];
   if(!checked||typeof checked.preserved!=='boolean'||typeof checked.reason!=='string'||checked.reason.length>400||!checked.preserved&&checked.reason.trim().length<20)throw new TgEditorialError('B: giudizio sul contenuto essenziale non valido');
   return {claimId:c.id,storyId:c.storyId,preserved:checked.preserved,reason:checked.reason};
  })};
 }
 const reviewDossier=editorialEconomy||(options.dossierReview??dossierReviewEnabled(product,date));
 let dossierPreservation:TgScriptReview['dossierPreservation'];
 if(reviewDossier){
  const checks=(raw as {dossierChecks?:Record<string,{omissions:{missingInformation:string;reason:string;sourceRefs:string[]}[]}>}|null)?.dossierChecks,refs=dossierReviewReferences(research);
  if(!checks||Object.keys(checks).length!==research.stories.length||research.stories.some(s=>!checks[s.id])||Object.keys(checks).some(id=>!research.stories.some(s=>s.id===id)))throw new TgEditorialError('B: confronto dossier/bozza incompleto');
  const writerOmissions=research.stories.flatMap(s=>{
   const omissions=checks[s.id].omissions;
   if(!Array.isArray(omissions)||omissions.length>8)throw new TgEditorialError('B: omissioni del writer non valide');
   return omissions.map(o=>{
    if(typeof o.missingInformation!=='string'||!o.missingInformation.trim()||o.missingInformation.length>350||typeof o.reason!=='string'||o.reason.length<20||o.reason.length>400||!Array.isArray(o.sourceRefs)||!o.sourceRefs.length||o.sourceRefs.length>4||o.sourceRefs.some(id=>!refs[id]?.storyIds.includes(s.id)))throw new TgEditorialError('B: omissione del writer senza prove pertinenti');
    return {storyId:s.id,missingInformation:o.missingInformation,reason:o.reason,sourceUrls:[...new Set(o.sourceRefs.map(id=>refs[id].url))]};
   });
  });
  dossierPreservation={protocolSha256:dossierReviewDigest(editorialEconomy),documentedContextSha256:scriptReviewEvidenceDigest(research),reviewedStoryIds:research.stories.map(s=>s.id),writerOmissions,onlyWriterOmissions:false};
 }
 const compact=raw as {reviewedSentenceCount?:unknown;summary?:unknown;descriptionIssue?:unknown;findings?:{severity:string;criterion:string;reason:string;passages?:string[];clauseIndices?:number[]}[]}|null;
 const descriptionReview=standaloneDescriptionReview(product,date),descriptionIssue=compact?.descriptionIssue;
 if(descriptionReview&&(!compact||!('reviewedSentenceCount' in compact)||typeof descriptionIssue!=='string'||descriptionIssue.length>500))
  throw new TgEditorialError('B: verifica del riepilogo autonomo mancante');
 const descriptionFinding=descriptionReview&&typeof descriptionIssue==='string'?descriptionIssue.trim():'';
 if(compact&&'reviewedSentenceCount' in compact){
  if(compact.reviewedSentenceCount!==script.sentences.length||typeof compact.summary!=='string'||compact.summary.length<20||compact.summary.length>900||!Array.isArray(compact.findings)||compact.findings.length>12)throw new TgEditorialError('Revisione narrativa completa non attestata');
  for(const f of compact.findings)if(!['blocking','advisory'].includes(f.severity)||!['comprehension','impartiality','naturalness','rhythm','repetition','informationValue'].includes(f.criterion)||typeof f.reason!=='string'||f.reason.length<20||f.reason.length>700||f.passages!==undefined&&(!Array.isArray(f.passages)||f.passages.some(s=>typeof s!=='string'||!s.trim()||s.length>450)))throw new TgEditorialError('Rilievo narrativo non valido');
  const findings=compact.findings.map(f=>{
   const reasonQuotes=[...f.reason.matchAll(/«([^»]+)»|“([^”]+)”|"([^"\n]+)"/gu)].map(m=>m[1]??m[2]??m[3]).filter(s=>s.length>=8&&script.sentences.some(sentence=>sentence.text.includes(s)));
   const quoted=f.passages??reasonQuotes;
   let bound=bindReviewPassages(script,quoted);
   if(f.passages?.length&&bound&&reasonQuotes.some(q=>!bound!.some(i=>script.sentences[i].text.includes(q))))bound=undefined;
   const severity=f.severity==='blocking'&&!['comprehension','impartiality'].includes(f.criterion)?'advisory':f.severity;
   return {...f,severity,clauseIndices:bound??[],reason:bound===undefined||f.passages===undefined&&!quoted.length&&f.clauseIndices?.length?`Riferimento B non univoco: nessuna frase autorizzata alla modifica. ${f.reason}`:f.reason};
  });
  for(const c of contentPreservation?.checks.filter(c=>!c.preserved)??[]){
   const claim=required.find(r=>r.id===c.claimId)!;
   findings.push({severity:'blocking',criterion:'comprehension',clauseIndices:script.sentences.flatMap((s,i)=>s.storyId===c.storyId?[i]:[]),reason:`Contenuto essenziale non preservato: ${claim.text}. ${c.reason}`});
  }
  if(dossierPreservation){
   dossierPreservation.onlyWriterOmissions=dossierPreservation.writerOmissions.length>0&&!findings.some(f=>f.severity==='blocking')&&!preservation?.substantialOmissions.length&&!descriptionFinding;
   for(const o of dossierPreservation.writerOmissions)findings.push({severity:'blocking',criterion:'comprehension',clauseIndices:script.sentences.flatMap((s,i)=>s.storyId===o.storyId?[i]:[]),reason:`Completezza della bozza writer: ${o.missingInformation}. ${o.reason}`});
  }
  const blocking=findings.filter(f=>f.severity==='blocking'),issues=[...blocking.map(f=>`${f.clauseIndices.map(i=>`sentence_${i}`).join(', ')||'Intero copione'}: ${f.reason}`),...(preservation?.substantialOmissions.map(o=>`Omissione sostanziale ${o.storyId}: ${o.missingInformation}. ${o.reason}`)??[])];
  if(descriptionFinding)issues.push('description: '+descriptionFinding);
  const {scoreMarkup,narrationText}=scoredNarration(script);
  // Compatibility expansion of the explicitly reviewed whole text; not more
  // provider judgements. Only actual negative findings carry clause reasons.
  const clauses=script.sentences.map((_,index)=>{const problems=blocking.filter(f=>f.clauseIndices.includes(index));return {index,content:problems.length===0,form:true,delivery:true,reason:problems.map(f=>f.reason).join('; ')||'Inclusa nella lettura narrativa integrale, senza rilievi sostanziali.'};});
  const checks={coherence:!blocking.length,impartiality:!blocking.some(f=>f.criterion==='impartiality'&&!f.clauseIndices.length),opening:true,closing:true,coverage:!blocking.some(f=>f.criterion==='comprehension')&&!preservation?.substantialOmissions.length};
  const comprehension=blocking.filter(f=>f.criterion==='comprehension');
  const quality=Object.fromEntries(SCRIPT_QUALITY_CHECKS.map(k=>[k,{passed:k!=='contextRelevance'||!comprehension.length,reason:compact.summary as string,clauseIndices:k==='contextRelevance'?[...new Set(comprehension.flatMap(f=>f.clauseIndices))]:[]}])) as NonNullable<TgScriptReview['quality']>;
  return {version:1,inputSha256:scriptReviewInputDigest(product,date,research,script,original,options),scriptSha256:scriptDigest(script),checkedAt:now.toISOString(),model,passed:!issues.length,issues,scoreMarkup,narrationText,checks,clauses,quality,summary:compact.summary,advisories:findings.filter(f=>f.severity==='advisory').map(f=>f.reason),...(preservation?{preservation}:{}),...(contentPreservation?{contentPreservation}:{}),...(dossierPreservation?{dossierPreservation}:{})};
 }
 if(original||required.length||reviewDossier)throw new TgEditorialError('B: confronto narrativo o dei contenuti essenziali mancante');
 const value=raw as {issues?:unknown;checks?:Record<string,unknown>;quality?:TgScriptReview['quality'];clauses?:Record<string,{content?:unknown;form?:unknown;delivery?:unknown;reason?:unknown}>}|null;
 if(!value||!Array.isArray(value.issues)||value.issues.length>16||value.issues.some(s=>typeof s!=='string'||s.length>700)||!value.checks||SCRIPT_REVIEW_CHECKS.some(k=>typeof value.checks![k]!=='boolean')||!value.clauses||Object.keys(value.clauses).length!==script.sentences.length)throw new TgEditorialError('Seconda revisione del copione incompleta');
 const issues=[...value.issues] as string[];
 const clauses=script.sentences.map((_,index)=>{
  const c=value.clauses![`sentence_${index}`];
  if(!c||['content','form','delivery'].some(k=>typeof c[k as keyof typeof c]!=='boolean')||typeof c.reason!=='string'||c.reason.trim().length<10||c.reason.length>500)throw new TgEditorialError(`Seconda revisione incompleta: frase ${index+1}`);
  if(!c.content||!c.form||!c.delivery)issues.push(`Frase ${index+1}: ${c.reason}`);
  return {index,content:c.content as boolean,form:c.form as boolean,delivery:c.delivery as boolean,reason:c.reason};
 });
 const checks=Object.fromEntries(SCRIPT_REVIEW_CHECKS.map(k=>[k,value.checks![k]])) as TgScriptReview['checks'];
 if(!value.quality||Object.keys(value.quality).length!==SCRIPT_QUALITY_CHECKS.length)throw new TgEditorialError('Seconda revisione: valutazioni qualitative incomplete');
 const quality=Object.fromEntries(SCRIPT_QUALITY_CHECKS.map(k=>{
  const q=value.quality![k];
  if(!q||typeof q.passed!=='boolean'||typeof q.reason!=='string'||q.reason.trim().length<20||q.reason.length>700||!Array.isArray(q.clauseIndices)||q.clauseIndices.length>script.sentences.length||new Set(q.clauseIndices).size!==q.clauseIndices.length||q.clauseIndices.some(i=>!Number.isInteger(i)||i<0||i>=script.sentences.length)||!q.passed&&q.clauseIndices.length<1)throw new TgEditorialError(`Seconda revisione: valutazione ${k} incompleta`);
  if(!q.passed){checks[QUALITY_PARENT[k]]=false;issues.push(`B ${k} · frasi ${q.clauseIndices.map(i=>i+1).join(', ')}: ${q.reason}`);}
  return [k,{passed:q.passed,reason:q.reason,clauseIndices:[...q.clauseIndices]}];
 })) as NonNullable<TgScriptReview['quality']>;
 for(const k of SCRIPT_REVIEW_CHECKS)if(!checks[k])issues.push(`Seconda revisione: controllo ${k} non superato`);
 const {scoreMarkup,narrationText}=scoredNarration(script);
 return {version:1,inputSha256:scriptReviewInputDigest(product,date,research,script,undefined,options),scriptSha256:scriptDigest(script),checkedAt:now.toISOString(),model,passed:issues.length===0,issues,scoreMarkup,narrationText,checks,clauses,quality};
}
export function scriptReviewIsCurrent(job:Pick<TgJob,'product'|'date'|'research'|'script'|'scriptReview'|'narrativeRevision'>,now=new Date()){
 const r=job.scriptReview,t=Date.parse(r?.checkedAt??''),editorialEconomy=editorialEconomySelected(job.product,job.date);
 if(!r?.quality||SCRIPT_QUALITY_CHECKS.some(k=>!r.quality![k]?.passed||typeof r.quality![k].reason!=='string'||r.quality![k].reason.trim().length<20||!Array.isArray(r.quality![k].clauseIndices)||r.quality![k].clauseIndices.some(i=>!Number.isInteger(i)||i<0||i>=(job.script?.sentences.length??0))))return false;
 if(!job.research||!job.script||!r||r.version!==1||!r.passed||!Array.isArray(r.issues)||r.issues.length||!r.checks||SCRIPT_REVIEW_CHECKS.some(k=>r.checks[k]!==true)||!Array.isArray(r.clauses)||r.clauses.length!==job.script.sentences.length||r.clauses.some((c,i)=>c.index!==i||c.content!==true||c.form!==true||c.delivery!==true)||!Number.isFinite(t)||t>now.getTime()+60000||now.getTime()-t>=6*3600000)return false;
 const dossier=r.dossierPreservation;
 if((editorialEconomy||dossierReviewEnabled(job.product,job.date))&&(!dossier||dossier.protocolSha256!==dossierReviewDigest(editorialEconomy)||dossier.documentedContextSha256!==scriptReviewEvidenceDigest(job.research)||dossier.writerOmissions.length||JSON.stringify(dossier.reviewedStoryIds)!==JSON.stringify(job.research.stories.map(s=>s.id))))return false;
 const required=requiredContent(job.research),content=r.contentPreservation;
 if(required.length&&(!content||content.planSha256!==scriptReviewContentDigest(job.research)||content.checks.length!==required.length||required.some(c=>!content.checks.some(k=>k.claimId===c.id&&k.storyId===c.storyId&&k.preserved===true))))return false;
 try {const score=scoredNarration(job.script),original=narrativeOriginal(job.narrativeRevision);return (!original||r.preservation?.originalScriptSha256===scriptDigest(original)&&r.preservation.documentedContextSha256===scriptReviewEvidenceDigest(job.research)&&r.preservation.substantialOmissions.length===0)&&r.scriptSha256===scriptDigest(job.script)&&r.inputSha256===scriptReviewInputDigest(job.product,job.date,job.research,job.script,original)&&r.narrationText===score.narrationText&&r.scoreMarkup===score.scoreMarkup;}catch{return false;}
}
