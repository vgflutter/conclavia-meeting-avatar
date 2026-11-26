/** The SAME production adapters for scheduled and file-only editorial jobs.
 * Persistence and media capabilities are supplied by the existing worker/entry. */
import {appendFile,mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {archiveRejectedRelease,jobDirectory,writePrivateSelectionArtifact} from './artifacts';
import {withProviderTelemetry} from '../podcast/provider-telemetry';
import {verifyEditorialPair} from './verification-pair';
import {researchAndCorroborateEdition,writeEdition,writeReplacementStory,retrieveAuditEvidence,corroborateResearch,judgeEdition,reviewEditionScript,patchEdition} from './agents';
import {evidenceMemo,mergeEvidenceDossier,completeAuditEvidence,retainReleaseCitations,type TgEvidenceStory} from './evidence-cache';
import {consumptionJournal,editorialConsumption,consumptionMarkdown,editorialConsumptionGuard,editorialConsumptionLimits} from './consumption';
import {produceTg,type TgProductionPorts} from './pipeline';
import {saveEditionTexts,saveEditionDraft} from './edition-text-files';
import {dailySiteProduct,editionRecoveryDeadline} from './schedule';
import {eventItalia} from './editorial-profile';
import {recoveryState,editorialBlockNotice,classifyEditorialFindings} from './editorial-recovery';
import {dailyOpenAiRetry,technicalRetryDecision} from './technical-retry';
import {TgEditorialError,scriptDigest} from './editorial';
import {patchRequestTargets} from './editorial-patch';
import {targetStoryId} from './audit-context';
import {retrieveKnownArticles} from './article-retrieval';
import {scriptReviewIsCurrent,scriptReviewCacheDigest} from './script-review';
import {DAILY_SCRIPT_REVIEW_GENERATION} from './narrative-policy';
import {narrativeRevisionEnabled,reviseEditionNarrative,prepareNarrativeRevision,narrativeOriginal} from './narrative-revision';
import type {TgJob,TgPublishedEdition} from './types';
export interface ProductionRuntime {
 signal:AbortSignal;editorialOnly:boolean;manualMediaReview?:boolean;
 /** The ordinary Daily worker tracks token usage without applying local token ceilings. */
 enforceTokenLimits?:boolean;
 allowSiteReleaseChecksBeyondRequestLimit?:boolean;
 retryTemporaryOpenAi?:boolean;
 verifySpokenDates?:boolean;
 /** Restricted maintenance may renew checks without granting writer/patch ports. */
 allowedProviderOperations?:readonly string[];
 /** A tracked revalidation keeps old completed receipts in their original files. */
 verificationCacheScope?:string;
 checkedMediaReleaseOnly?:boolean;
 recheckFinalVideo?:boolean;
 retryCorrectedReleaseCheck?:boolean;
 resumeBudgetReleaseCheck?:boolean;
 checkpoint:TgProductionPorts['checkpoint'];
 readJob():Promise<TgJob>;
 media?:Partial<Pick<TgProductionPorts,'voice'|'render'|'voiceConfigurationSha256'|'finalReview'>>;
}
const forbiddenMedia=async():Promise<never>=>{throw Error('Prova editoriale: nessuna porta multimediale');};
export async function runProductionJob(job:TgJob,previous:TgPublishedEdition[],runtime:ProductionRuntime){
 if(job.privateEditorial&&(!runtime.editorialOnly||runtime.media))throw Error('La prova privata non può avere porte multimediali');
 const id=job.id,signal=runtime.signal,now=new Date();
 const correctingReleaseCopy=Boolean(job.releaseFreshness?.copyCorrection?.claimedAt
  &&job.releaseFreshness.copyCorrection.scriptSha256===job.releaseFreshness.scriptSha256);
 const releaseCorrectionOperations=['tg_editorial_patch','tg_web_evidence','tg_freshness_audit','tg_script_review_b','tg_final_video_review',
  ...(job.releaseFreshness?.status==='changed'?['tg_research_corroboration']:[])];
  if(runtime.media&&job.releaseFreshness?.status==='changed')await archiveRejectedRelease(id,job.releaseFreshness);
  const metricsDir=jobDirectory(id);await mkdir(metricsDir,{recursive:true,mode:0o700});
  const log=async(event:object)=>{await appendFile(metricsDir+'/provider-calls.jsonl',JSON.stringify({jobId:id,workerAttempt:job.attempts,...event})+'\n',{mode:0o600});};
  const timed=async<T>(operation:string,work:()=>Promise<T>):Promise<T>=>{const start=Date.now();let ok=false;try{const value=await work();ok=true;return value;}finally{await log({kind:'phase',operation,startedAt:new Date(start).toISOString(),finishedAt:new Date().toISOString(),durationMs:Date.now()-start,ok});}};
  // Use the existing A request-cache port. Completed requests survive a failed
  // sibling/global operation; keys bind exact copy, sources, evidence and config.
  const completed=async<T>(key:string,generate:()=>Promise<T>):Promise<T>=>{
    const digest=createHash('sha256').update(runtime.verificationCacheScope?runtime.verificationCacheScope+'\n'+key:key).digest('hex'),dir=metricsDir+'/verification-results',file=dir+'/'+digest+'.json';
    const saved=await readFile(file,'utf8').catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
    if(saved){const v=JSON.parse(saved);if(v.key!==key||createHash('sha256').update(JSON.stringify(v.value)).digest('hex')!==v.sha256)throw Error('Risultato verifica conservato non integro');await log({kind:'verification-reuse',key:digest});return v.value as T;}
    const value=await generate();await mkdir(dir,{recursive:true,mode:0o700});
    await writeFile(file+'.partial',JSON.stringify({key,sha256:createHash('sha256').update(JSON.stringify(value)).digest('hex'),value}),{mode:0o600});await rename(file+'.partial',file);return value;
  };
  const checkpoint:ProductionRuntime['checkpoint']=async(...args)=>{
    await runtime.checkpoint(...args);
    const latest=await runtime.readJob();if(latest.script)await saveEditionDraft(latest).catch(()=>console.error(JSON.stringify({event:'tg_draft_export_unavailable',job:id})));
  };
  const storyEvidence=evidenceMemo(job.coverageRecovery?.corroborationRestart?metricsDir+'/corroboration-restart':metricsDir);
  let dossier=mergeEvidenceDossier(job.research?.dossier,await readFile(metricsDir+'/evidence-dossier.json','utf8').then(s=>JSON.parse(s) as TgEvidenceStory[]).catch(error=>{if(error.code==='ENOENT')return [];throw error;}));
  let researchRequired=job.audit?.researchRequired??[];
  let evidence:Awaited<ReturnType<typeof retrieveAuditEvidence>>|undefined;
  const getEvidence=async(r:Parameters<typeof judgeEdition>[1],s:Parameters<typeof judgeEdition>[2])=>{
    const prior=evidence,available=mergeEvidenceDossier(dossier,r.dossier,prior?.data);
    const pending=classifyEditorialFindings(await runtime.readJob()).filter(f=>f.kind==='local-text'&&!f.targets.length).flatMap(f=>f.storyIds);
    evidence=await timed('verification-evidence',()=>retrieveAuditEvidence(r,s,signal,undefined,'verification',prior,[...new Set([...researchRequired,...pending])],available,undefined,runtime.verifySpokenDates));
    dossier=mergeEvidenceDossier(dossier,r.dossier,evidence.data);researchRequired=[];
    await writeFile(metricsDir+'/evidence-dossier.json.partial',JSON.stringify(dossier),{mode:0o600});await rename(metricsDir+'/evidence-dossier.json.partial',metricsDir+'/evidence-dossier.json');
    const reused=evidence.data.filter(d=>available.some(old=>old===d||Boolean(d.retrieval?.id&&old.retrieval?.id===d.retrieval.id))).length;
    if(reused)await log({kind:'evidence-reuse',operation:'fresh-source-dossier',stories:reused,retrievedAt:evidence.verification!.checkedAt});
    return completeAuditEvidence({...r,dossier},evidence);
  };
  const audit=async(r:Parameters<typeof judgeEdition>[1],s:Parameters<typeof judgeEdition>[2],e:Awaited<ReturnType<typeof retrieveAuditEvidence>>)=>timed('A',async()=>{const report=await judgeEdition(job.product,r,s,e,signal,previous,new Date(),completed,undefined,runtime.verifySpokenDates);researchRequired=report.researchRequired??[];return report;});
  let releaseEvidence:Awaited<ReturnType<typeof retrieveAuditEvidence>>|undefined;
  const review=async(r:Parameters<typeof judgeEdition>[1],s:Parameters<typeof judgeEdition>[2],e:Awaited<ReturnType<typeof retrieveAuditEvidence>>)=>{
    const latest=await runtime.readJob(),saved=latest.scriptReview,original=narrativeOriginal(latest.narrativeRevision),model=DAILY_SCRIPT_REVIEW_GENERATION.model;
    // B does not consume live web results. Renewing A's evidence alone must
    // not repeat a positive B still bound to the same copy, sources and policy.
    if(saved&&(saved.model===model||saved.model.startsWith(model+'-')&&/^\d{4}-\d{2}-\d{2}$/u.test(saved.model.slice(model.length+1)))&&scriptReviewIsCurrent({product:job.product,date:job.date,research:r,script:s,scriptReview:saved,narrativeRevision:latest.narrativeRevision})){
      await log({kind:'verification-reuse',operation:'B',scriptSha256:saved.scriptSha256});return saved;
    }
    return timed('B',()=>completed(`review-b-${eventItalia(job.product)?"v5-context":"v4"}-${model}-${scriptReviewCacheDigest(job.product,job.date,r,s,original)}`,()=>reviewEditionScript(job.product,job.date,r,s,e,signal,new Date(),original)));
  };
  const journal=await readFile(metricsDir+'/provider-calls.jsonl','utf8').catch(error=>{if(error.code==='ENOENT')return '';throw error;});
  const additionalUsd=process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT===undefined?undefined:Number(process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT);
  const records=consumptionJournal(journal,job.attempts>1);
  const budget=editorialConsumptionGuard(records,editorialConsumptionLimits(),{enforceTokenLimits:runtime.enforceTokenLimits,additionalUsd,onAttention:usage=>{void log({kind:'budget-attention',...usage}).catch(()=>undefined);}});
  const allowReleaseChecks=runtime.allowSiteReleaseChecksBeyondRequestLimit&&job.edition==='it'&&job.product.automatic
   &&dailySiteProduct(job.product)&&!job.privateEditorial&&!runtime.editorialOnly&&!runtime.manualMediaReview;
  let checkingSiteRelease=false;
  const openAiRetry=runtime.retryTemporaryOpenAi&&!job.privateEditorial
   ?dailyOpenAiRetry(records.find(record=>record.kind==='openai-retry'&&record.retryUntil)?.retryUntil,log)
   :undefined;
  if(additionalUsd!==undefined&&!records.some(r=>r.kind==='budget-authorization'))await log({kind:'budget-authorization',maximumAdditionalUsd:additionalUsd,baseline:editorialConsumption(records)});
  try{await withProviderTelemetry(async event=>{budget.record(event);await log({kind:'provider',...event});},()=>timed('production',()=>produceTg(job, JSON.stringify(previous), {
    editorialOnly:runtime.editorialOnly,manualMediaReview:runtime.manualMediaReview,privateEditorial:job.privateEditorial,checkedMediaReleaseOnly:runtime.checkedMediaReleaseOnly,recheckFinalVideo:runtime.recheckFinalVideo,
    retryCorrectedReleaseCheck:runtime.retryCorrectedReleaseCheck,
    resumeBudgetReleaseCheck:runtime.resumeBudgetReleaseCheck,
    releaseAudit:async(r,s,baseline,unresolved)=>{
     checkingSiteRelease=true;
     try{
      const findings=unresolved??(runtime.retryCorrectedReleaseCheck?job.releaseFreshness?.audit:undefined);
      const affected=new Set([...(findings?.researchRequired??[]),
        ...(findings?.freshness?.checks.filter(c=>c.status==='unverifiable'||c.latest?.status==='unverifiable').map(c=>c.storyId)??[]),
        ...(findings?.checks?.flatMap(c=>{const id=targetStoryId(s,c.key);return id&&c.status!=='supported'?[id]:[];})??[])]);
      const stories=r.stories.filter(story=>affected.has(story.id));
      if(unresolved&&!stories.length)return unresolved;
      if(stories.length){
        const preferred=new Set([...(findings?.checks?.filter(c=>c.status!=='supported')??[]),...(baseline.checks??[]).filter(c=>affected.has(targetStoryId(s,c.key)??''))].flatMap(c=>c.sourceUrls));
        const sources=[...r.sources].sort((a,b)=>Number(preferred.has(b.url))-Number(preferred.has(a.url)));
        const acquired=await timed('release-article-acquisition',()=>retrieveKnownArticles({...r,stories,sources},signal));
        dossier=mergeEvidenceDossier(dossier,acquired.dossier);
        await log({kind:'release-article-acquisition',attempts:acquired.attempts});
      }
      releaseEvidence=await timed('release-evidence',()=>retrieveAuditEvidence(r,s,signal,undefined,'verification',releaseEvidence,[...affected],dossier,{baseline,findings}));
      dossier=mergeEvidenceDossier(dossier,r.dossier,releaseEvidence.data);
      await writeFile(metricsDir+'/evidence-dossier.json.partial',JSON.stringify(dossier),{mode:0o600});
      await rename(metricsDir+'/evidence-dossier.json.partial',metricsDir+'/evidence-dossier.json');
      const citations=new Map(r.stories.map(story=>[story.id,new Set((baseline.checks??[]).filter(c=>c.status==='supported'&&targetStoryId(s,c.key)===story.id).flatMap(c=>c.sourceUrls))]));
      const combined=retainReleaseCitations(completeAuditEvidence({...r,dossier},releaseEvidence),dossier,citations,Date.parse(baseline.checkedAt));
      return await timed('release-A',()=>judgeEdition(job.product,r,s,combined,signal,previous,new Date(),completed,baseline));
     }finally{checkingSiteRelease=false;}
    },
    editorialRecovery:job.product.productionStandard==='cdaily-v1',
    writeReplacement:(r,id)=>timed('replacement-slot',()=>writeReplacementStory(job.product,r,id,signal)),
    patch:(r,s,issues,repairFacts,restrictedTargets)=>timed('patch',async()=>{
      const saved=await runtime.readJob(),bound=saved.audit?.scriptSha256===scriptDigest(s),targets=new Set(patchRequestTargets(s,issues,restrictedTargets).map(t=>t.target));
      const updates=bound?saved.audit?.freshness?.checks.filter(c=>c.status==='stale'&&c.latest?.status==='superseded'&&classifyEditorialFindings(saved).some(f=>f.kind==='local-text'&&f.targets.some(t=>targets.has(t))&&f.storyIds.includes(c.storyId)))??[]:[];
      const prepared={...r,dossier:mergeEvidenceDossier(r.dossier,dossier,evidence?.data)};
      const admitted=new Map<string,string[]>();
      for(const update of updates){
        const old=r.stories.find(v=>v.id===update.storyId)!;
        // A's replacement is a proposal, not corroboration. Reuse the ordinary
        // source editor on this event alone before attaching any new references.
        const story={...old,changedSinceYesterday:update.latest!.replacementText,uncertainty:[old.uncertainty,`Earlier account superseded: ${update.latest!.supersededText}. Proposed update to verify: ${update.latest!.replacementText}. Consulted leads, not independent proof: ${update.latest!.webUrls.join(' ')}`].filter(Boolean).join('\n')};
        const scoped={...prepared,stories:[story],sources:prepared.sources.filter(v=>old.sourceIds.includes(v.id)),reservePool:[]};
        const proposed={...s,sentences:s.sentences.filter(v=>v.storyId===old.id).map(v=>({...v,text:v.text.replace(update.latest!.supersededText,update.latest!.replacementText)}))};
        const fresh=await retrieveAuditEvidence(scoped,proposed,signal,storyEvidence);
        dossier=mergeEvidenceDossier(dossier,fresh.data);
        const checked=await corroborateResearch(scoped,fresh,signal,new Date(),job.product);
        const current=checked.research.stories.find(v=>v.id===old.id),decision=checked.review.checks[old.id];
        if(!current||!decision?.sources?.length)throw new TgEditorialError(`Aggiornamento ${old.id} non corroborato: ${decision?.reason||'prove insufficienti'}`);
        prepared.stories=prepared.stories.map(v=>v.id===old.id?current:v);
        prepared.sources=[...new Map([...prepared.sources,...checked.research.sources].map(v=>[v.id,v])).values()];
        prepared.dossier=mergeEvidenceDossier(prepared.dossier,checked.research.dossier);
        prepared.retrievedContext=[...(prepared.retrievedContext??[]).filter(v=>v.storyId!==old.id),{storyId:old.id,brief:typeof fresh.data[0].brief==='string'?fresh.data[0].brief:JSON.stringify(fresh.data[0].brief),sourceUrls:fresh.data.flatMap(v=>v.sources.map(s=>s.url))}];
        if(prepared.selectionReport)prepared.selectionReport={...prepared.selectionReport,candidates:prepared.selectionReport.candidates.map(v=>v.id===old.id?{...v,sourceIds:current.sourceIds,check:decision}:v)};
        admitted.set(old.id,decision.sources.map(v=>v.id));
      }
      const patched=await patchEdition(job.product,prepared,s,issues,signal,job.date,repairFacts,restrictedTargets);
      for(const [i,sentence]of patched.sentences.entries())if(sentence.text!==s.sentences[i].text&&admitted.has(sentence.storyId))sentence.sourceIds=[...new Set([...sentence.sourceIds,...admitted.get(sentence.storyId)!])];
      // The pipeline supplies a private clone and promotes this evidence only
      // after the complete text/reference patch passes its existing validation.
      Object.assign(r,prepared);
      return patched;
    }),
    verifyPair:(r,s)=>verifyEditorialPair(r,s,{evidence:getEvidence,audit,review,preservePartial:reports=>checkpoint('verifying',reports,'Rapporto indipendente completato conservato; verifica A/B incompleta, nessuna approvazione')}),
    ...(!correctingReleaseCopy&&narrativeRevisionEnabled(job.product,job.date)?{reviseNarrative:(r:Parameters<typeof reviseEditionNarrative>[1],s:Parameters<typeof reviseEditionNarrative>[2])=>timed('narrative-revision',()=>reviseEditionNarrative(job.product,r,s,signal))}:{}),
    editorialReady:async job=>{await timed('export',()=>saveEditionTexts(job));},
    research: prior => timed('selection',()=>researchAndCorroborateEdition(job.product, now, prior, signal,storyEvidence,{initial:job.coverageRecovery,deadline:editionRecoveryDeadline(job,now),detectInputAnomaly:Boolean(openAiRetry),save:async(coverageRecovery,detail)=>{await runtime.checkpoint('researching',{coverageRecovery},detail);await log({kind:'selection',rounds:coverageRecovery.rounds.map(r=>({round:r.round,status:r.status,report:r.selectionReport})),collection:coverageRecovery.collection});}})),
    write: (r, correction) => timed('writing',()=>writeEdition(job.product, r, signal, correction,job.date,async script=>{const latest=await runtime.readJob();return checkpoint('writing',{script,...(narrativeRevisionEnabled(job.product,job.date)&&!latest.narrativeRevision?{narrativeRevision:prepareNarrativeRevision(script)}:{}),audit:undefined,scriptReview:undefined,textApproval:undefined,manifest:undefined,assets:[],finalReview:undefined,review:undefined,approvedAt:undefined,publicationPlan:undefined},'Bozza completa salvata prima della validazione locale e dei controlli A/B');})),
    audit: async (r,s)=>audit(r,s,await getEvidence(r,s)),
    reviewScript:async(r,s)=>review(r,s,await getEvidence(r,s)),
    voiceConfigurationSha256:runtime.media?.voiceConfigurationSha256,
    voice:runtime.media?.voice??forbiddenMedia,
    render:runtime.media?.render??forbiddenMedia,
    finalReview:runtime.media?.finalReview,
    checkpoint,
  })),async meta=>{
   if(runtime.allowedProviderOperations&&!runtime.allowedProviderOperations.includes(meta.operation))throw new TgEditorialError(`Operazione ${meta.operation} non consentita in questa verifica limitata`);
   if(correctingReleaseCopy&&!releaseCorrectionOperations.includes(meta.operation))throw new TgEditorialError(`Operazione ${meta.operation} fuori dalla correzione circoscritta al rilascio`);
   await budget.before(meta,Boolean(allowReleaseChecks&&(correctingReleaseCopy||checkingSiteRelease||meta.operation==='tg_final_video_review')));
  },async(kind,value)=>{const artifact=await writePrivateSelectionArtifact(id,kind,value);await log({kind:'selection-artifact',artifactKind:kind,...artifact});},openAiRetry);}finally{await log({kind:'budget-accounting',...budget.snapshot()}).catch(()=>console.error(JSON.stringify({event:'tg_budget_accounting_unavailable',job:id})));}
}

/** Same persistent failure policy, no extra correction or retry budget. */
export async function recordProductionFailure(job:TgJob,error:unknown,runtime:ProductionRuntime){
 const detail=error instanceof Error?error.message.slice(0,300):'Produzione TG non riuscita';
 const now=new Date(),editorialStop=error instanceof TgEditorialError,decision=technicalRetryDecision(error,job.attempts,now),retry=!editorialStop&&decision.retry;
 const current=await runtime.readJob(),recovery=recoveryState(current);
 if(!retry)recovery.notice=editorialBlockNotice({...current,issues:[detail],technicalFailure:editorialStop?undefined:decision.failure},classifyEditorialFindings(current),new Date());
 await runtime.checkpoint(editorialStop?'blocked':retry?'queued':'failed',{issues:[detail],editorialRecovery:recovery,technicalFailure:editorialStop?undefined:decision.failure,nextProductionAttemptAt:retry?decision.nextProductionAttemptAt:undefined,...(editorialStop?{manifest:undefined,assets:[],finalReview:undefined,review:undefined,approvedAt:undefined,publicationPlan:undefined}:{})},retry?`Errore tecnico; nuovo tentativo ${job.attempts+1}/3 alle ${decision.nextProductionAttemptAt}`:detail);
 return {editorialStop,detail,retry,failure:decision.failure};
}
export async function saveProductionDiagnostics(id:string,runtime:ProductionRuntime){
 const latest=await runtime.readJob();
    if(latest.script)await saveEditionDraft(latest).catch(()=>console.error(JSON.stringify({event:'tg_draft_export_unavailable',job:id})));
    try{
    const metricsDir=jobDirectory(id),journal=await readFile(metricsDir+'/provider-calls.jsonl','utf8').catch(error=>{if(error.code==='ENOENT')return '';throw error;});
    const consumption={...editorialConsumption(consumptionJournal(journal,latest.attempts>1)),state:latest.state,editorialRepairs:latest.editorialRepairs??0,attempts:latest.attempts,blockReason:['blocked','failed'].includes(latest.state)?latest.issues:[],manualApprovalPending:latest.state==='editorial_ready'&&!latest.textApproval,limits:editorialConsumptionLimits(),budgetAccounting:consumptionJournal(journal).filter(r=>r.kind==='budget-accounting').at(-1)};
    await mkdir(metricsDir,{recursive:true,mode:0o700});
    await writeFile(metricsDir+'/editorial-consumption.json.partial',JSON.stringify(consumption,null,2)+'\n',{mode:0o600});await rename(metricsDir+'/editorial-consumption.json.partial',metricsDir+'/editorial-consumption.json');
    await writeFile(metricsDir+'/editorial-consumption.md.partial',consumptionMarkdown(consumption,consumption),{mode:0o600});await rename(metricsDir+'/editorial-consumption.md.partial',metricsDir+'/editorial-consumption.md');
    }catch{console.error(JSON.stringify({event:'tg_consumption_report_unavailable',job:id}));}
    if(['blocked','failed'].includes(latest.state)){
      const state=recoveryState(latest);
      if(!state.notice){state.notice=editorialBlockNotice(latest,classifyEditorialFindings(latest),new Date());await runtime.checkpoint(latest.state,{editorialRecovery:state},'Diagnostica del blocco e possibilità residue disponibili in redazione');}
      const dir=jobDirectory(id);await mkdir(dir,{recursive:true,mode:0o700});
      const notice={jobId:id,date:latest.date,state:latest.state,...state.notice,uncontestedStories:latest.research?.stories.filter(s=>state.notice!.uncontestedStoryIds.includes(s.id)).map(s=>({id:s.id,headline:s.headline})),recovery:state};
      await writeFile(dir+'/editorial-block.json.partial',JSON.stringify(notice,null,2)+'\n',{mode:0o600});await rename(dir+'/editorial-block.json.partial',dir+'/editorial-block.json');
    }
}
