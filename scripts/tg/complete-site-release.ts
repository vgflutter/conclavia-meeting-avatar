/** Existing checked media only. Same journal, no writer/B/TTS/render. */
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob,checkpoint,renewLease,renewLeaseUntil} from '../../src/lib/tg/store';
import {watchWorkerLease} from '../../src/lib/tg/worker-lease';
import {approvalIsBound,auditIsBound} from '../../src/lib/tg/review';
import {finalEvidenceCanBeRechecked,finalReviewIsBound,releaseVideoIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {inspectFinalMedia} from '../../src/lib/tg/final-review-media';
import {captionsVtt,inspectCaptionText} from '../../src/lib/tg/timeline';
import {runProductionJob,recordProductionFailure,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {jobDirectory,inspectArtifact,preserveReleaseSnapshot,writeArtifact} from '../../src/lib/tg/artifacts';
import {loadPublishedHistory} from '../../src/lib/tg/history';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {dailySiteProduct,localEditionDate} from '../../src/lib/tg/schedule';
import {consumptionJournal,editorialConsumption} from '../../src/lib/tg/consumption';
import {beginReleaseFreshness,canResumeInterruptedRelease,releaseFreshnessInputDigest} from '../../src/lib/tg/release-freshness';
import {canRenewAfterUpload} from '../../src/lib/tg/site-upload-staging';
import {classifyProviderFailure,ProviderResponseError} from '../../src/lib/podcast/provider-failure';
import type {EditorialPatch} from '../../src/lib/tg/editorial-patch';
import type {TgAsset,TgJob} from '../../src/lib/tg/types';

async function main(){
 const id=process.argv.find(s=>s.startsWith('--job='))?.slice(6);
 if(!/^[a-f0-9]{24}$/u.test(id??'')||process.env.TG_PUBLISH_ENABLED!=='false'||!['ai','manual'].includes(process.env.TG_MEDIA_REVIEW_MODE??''))throw Error('Explicit website-only runtime required');
 await connectToDatabase();
 const raw=await TgRunModel.findById(id).select('+publicationLeaseUntil').lean().orFail(),original=serializeJob(raw),now=new Date();
 const retryCorrectedReleaseCheck=process.argv.includes('--retry-corrected-check');
 const resumeBudgetReleaseCheck=process.argv.includes('--resume-budget-check');
 const recheckFinalVideo=process.argv.includes('--recheck-final-video');
 const repairCaptions=process.argv.includes('--repair-captions');
 const descriptionFile=process.argv.find(arg=>arg.startsWith('--publication-description-patch='))?.slice('--publication-description-patch='.length);
 if((descriptionFile||repairCaptions)&&!recheckFinalVideo)throw Error('La correzione richiede il controllo finale');
 const publicationDescriptionPatch=descriptionFile?JSON.parse(await readFile(descriptionFile,'utf8')) as EditorialPatch:undefined;
 const resumeTransportRelease=process.argv.includes('--after-upload');
 const expectedBundle=process.argv.find(a=>a.startsWith('--expected-bundle-sha256='))?.slice('--expected-bundle-sha256='.length);
 if(expectedBundle!==undefined&&(!resumeTransportRelease||!/^[a-f0-9]{64}$/u.test(expectedBundle)))throw Error('Expected upload bundle requires transport renewal');
 const resumeInterruptedRelease=process.env.TG_MEDIA_REVIEW_MODE==='ai'&&canResumeInterruptedRelease(original,now);
 if([retryCorrectedReleaseCheck,resumeBudgetReleaseCheck,recheckFinalVideo,resumeTransportRelease].filter(Boolean).length>1)throw Error('Choose one release recovery');
 if(resumeTransportRelease&&(original.state!=='ready'||original.edition!=='it'||!dailySiteProduct(original.product)||process.env.TG_MEDIA_REVIEW_MODE!=='ai'))throw Error('Approved website package required for transport renewal');
 const root=path.resolve('.daily-agent','release-completion-'+id);await mkdir(root,{recursive:true,mode:0o700});
 if(original.sitePublication){const result={state:'website-published',url:original.sitePublication.url,alreadyPublished:true};await writeFile(path.join(root,'result.json'),JSON.stringify(result)+'\n',{mode:0o600});return console.log(JSON.stringify(result));}
 const recoveryHistory=expectedBundle===undefined?undefined:await loadPublishedHistory(original.edition,original.date,now);
 if(expectedBundle!==undefined&&(original.review?.bundleSha256!==expectedBundle||!canRenewAfterUpload(original,recoveryHistory!,now)))
  throw Error('The same approved upload must have an expired positive release check');
 const archived=original.releaseFreshness?.previous;
 if(retryCorrectedReleaseCheck&&(original.state!=='blocked'||!archived||original.manifest||original.assets.length||original.approvedAt||original.deliveries.length||original.issues.some(issue=>!issue.startsWith('Attualità al rilascio: '))))throw Error('No qualifying archived false-block checkpoint');
 const candidate=retryCorrectedReleaseCheck?{...original,...archived!}:original;
 if(retryCorrectedReleaseCheck)beginReleaseFreshness(candidate,now,true);
 if(resumeBudgetReleaseCheck){
  if(original.state!=='blocked'||original.approvedAt||original.deliveries.length||process.env.TG_MEDIA_REVIEW_MODE!=='ai'
   ||original.edition!=='it'||original.product.productionStandard!=='cdaily-v1'||original.product.publicationDriver!=='chatgpt-work')throw Error('No eligible release budget checkpoint');
  beginReleaseFreshness(candidate,now,false,true);
 }
 if(recheckFinalVideo&&(original.state!=='blocked'||original.approvedAt||original.deliveries.length||process.env.TG_MEDIA_REVIEW_MODE!=='ai'
  ||original.edition!=='it'||!dailySiteProduct(original.product)||!finalEvidenceCanBeRechecked(original,now,repairCaptions)
  ||(!publicationDescriptionPatch||repairCaptions)&&(original.issues.length!==1||original.issues[0]!==original.finalReview!.issues.join('; '))))throw Error('No eligible final review checkpoint');
 if(!['blocked','ready','needs_review','reviewing'].includes(original.state)&&!resumeInterruptedRelease||!original.product.siteFirst||!original.product.automatic||original.privateEditorial
  ||original.date!==localEditionDate(now,original.product.timezone)||!auditIsBound({...candidate,issues:[]},now)||!recheckFinalVideo&&!(process.env.TG_MEDIA_REVIEW_MODE==='ai'?releaseVideoIsBound:finalReviewIsBound)(candidate,now)
  ||(!retryCorrectedReleaseCheck&&!recheckFinalVideo&&!resumeInterruptedRelease&&original.issues.some(issue=>!/^Revisione AI finale assente, scaduta o non corrispondente ai media$|^Verifica di attualità al rilascio/u.test(issue)))
  ||[raw.leaseUntil,raw.publicationLeaseUntil].some(t=>t&&new Date(t)>now))throw Error('Independent gate failed or work active: no release recovery');
 const dir=path.join(root,recheckFinalVideo?'final-'+original.finalReview!.inputSha256+(publicationDescriptionPatch||repairCaptions?'-revision-'+original.revision:''):'revision-'+original.revision),artifacts=jobDirectory(id!);
 const journal=await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),before=editorialConsumption(consumptionJournal(journal,true));
 await mkdir(dir,{recursive:true,mode:0o700});
 await preserveReleaseSnapshot(path.join(dir,'before.json'),JSON.stringify(original,null,2)+'\n');
 if(publicationDescriptionPatch)await preserveReleaseSnapshot(path.join(dir,'description-patch.json'),JSON.stringify(publicationDescriptionPatch,null,2)+'\n');
 await preserveReleaseSnapshot(path.join(dir,'provider-calls-before.jsonl'),journal);
 for(const asset of candidate.assets){const actual=await inspectArtifact(id!,asset.name);if(actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('Saved artifact changed');}
 const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
 let originalVtt:string|undefined,candidateVtt:string|undefined,repairedCaption:TgAsset|undefined;
 if(repairCaptions){
  const timing=await readFile(path.join(artifacts,'word-timings.json'),'utf8');
  if(sha(timing)!==original.finalReview!.captions!.timingSha256)throw Error('Tempi dei sottotitoli diversi dal pacchetto congelato');
  originalVtt=await readFile(path.join(artifacts,'captions.vtt'),'utf8');
  const words=JSON.parse(timing).words;
  inspectCaptionText(original.manifest!,words,originalVtt);
  candidateVtt=captionsVtt(original.manifest!,words);
  if(candidateVtt===originalVtt)throw Error('Nessuna correzione misurata dei sottotitoli');
  repairedCaption={name:'captions.vtt',bytes:Buffer.byteLength(candidateVtt),sha256:sha(candidateVtt)};
  await preserveReleaseSnapshot(path.join(dir,'captions-before.vtt'),originalVtt);
  await preserveReleaseSnapshot(path.join(dir,'captions-candidate.vtt'),candidateVtt);
 }
 const owner=randomUUID(),claimed=await TgRunModel.findOneAndUpdate({_id:id,state:original.state,revision:original.revision,sitePublication:{$exists:false},$and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},{$set:{state:'reviewing',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000),issues:[],...(retryCorrectedReleaseCheck?archived:{})},$unset:{'editorialRecovery.notice':1},$inc:{revision:1},$push:{events:{$each:[{at:now.toISOString(),stage:'reviewing',detail:'Ripresa del solo rilascio: verifica attualità distinta, media originali e contatori produttivi conservati.'}],$slice:-50}}},{returnDocument:'after'}).lean();
 if(!claimed)throw Error('Job changed before claim');
 const controller=new AbortController();let processShutdownSignal:'SIGINT'|'SIGTERM'|undefined;
 for(const event of ['SIGINT','SIGTERM'] as const)process.once(event,()=>{processShutdownSignal??=event;controller.abort();});
 const readJob=async()=>serializeJob(await TgRunModel.findById(id).lean().orFail());
 const lease=watchWorkerLease(claimed.leaseUntil,()=>renewLeaseUntil(id!,owner));
 const signal=AbortSignal.any([controller.signal,lease.signal]);
 const runtime={signal,editorialOnly:false,manualMediaReview:process.env.TG_MEDIA_REVIEW_MODE==='manual',checkedMediaReleaseOnly:true,
  retryCorrectedReleaseCheck,resumeBudgetReleaseCheck,recheckFinalVideo,repairedCaption,publicationDescriptionPatch,resumeTransportRelease,allowSiteReleaseChecksBeyondRequestLimit:true,retryTemporaryOpenAi:resumeTransportRelease||Boolean(publicationDescriptionPatch),
  enforceTokenLimits:resumeBudgetReleaseCheck||recheckFinalVideo||resumeTransportRelease?false:undefined,
  allowedProviderOperations:['tg_web_evidence','tg_freshness_audit',...(recheckFinalVideo?['tg_final_video_review']:[]),...(publicationDescriptionPatch?['tg_script_review_b']:[])],readJob,
  media:recheckFinalVideo?{finalReview:async(job:TgJob)=>{
   const report=await reviewFinalVideo(job,signal,{fetch,inspect:(job,signal)=>inspectFinalMedia(job,signal,{bundle:true,candidateCaptions:candidateVtt})});
   if(repairCaptions)await writeFile(path.join(dir,'final-review-candidate.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
   return report;
  }}:undefined,
  checkpoint:async(state:Parameters<typeof checkpoint>[2],data:Parameters<typeof checkpoint>[3],detail:string)=>{
   const committingCaptions=candidateVtt!==undefined&&data?.assets?.some(a=>a.name==='captions.vtt'&&a.sha256===repairedCaption?.sha256);
   if(committingCaptions){
    if(!await renewLease(id!,owner))throw Error('Lease TG persa prima del salvataggio dei sottotitoli');
    await writeArtifact(id!,'captions.vtt',candidateVtt!);
   }
   try{await checkpoint(id!,owner,state,data,detail);}
   catch(error){
    if(committingCaptions){
     const saved=await readJob();
     if(saved.assets.find(a=>a.name==='captions.vtt')?.sha256!==repairedCaption!.sha256)await writeArtifact(id!,'captions.vtt',originalVtt!);
    }
    throw error;
   }
   console.log(JSON.stringify({event:'release-completion',state,detail}));
  }};
 try{await runProductionJob(serializeJob(claimed),recoveryHistory??await loadPublishedHistory(original.edition,original.date,now),runtime)}
 catch(error){
  const failure=classifyProviderFailure(error);
  const temporaryTransport=resumeTransportRelease&&failure.retryable&&['timeout','transport','rate_limit','transient'].includes(failure.kind);
  const shutdownTransport=resumeTransportRelease&&processShutdownSignal&&controller.signal.aborted&&failure.kind==='cancelled';
  if(temporaryTransport||shutdownTransport){
   const latest=await readJob(),approvedAt=Date.parse(original.approvedAt??'');
   const unchanged=(['edition','date','product','research','script','audit','scriptReview','finalReview','manifest','assets','review','approvedAt','publicationPlan','attempts','deliveries','sitePublication','publishedAt'] as const)
    .every(key=>JSON.stringify(latest[key])===JSON.stringify(original[key]));
   if(latest.state==='reviewing'&&!latest.issues.length&&unchanged&&!lease.signal.aborted
    &&Number.isFinite(approvedAt)&&original.review?.mode==='ai'&&approvalIsBound(original,{},new Date(approvedAt))
    &&original.date===localEditionDate(new Date(),original.product.timezone)&&await renewLeaseUntil(id!,owner)){
    const receipt=latest.releaseFreshness,sameReceipt=JSON.stringify(receipt)===JSON.stringify(original.releaseFreshness);
    const positiveReceipt=!receipt?.audit||receipt.audit.passed&&!receipt.audit.issues.length&&receipt.audit.freshness?.passed!==false;
    const resumableReceipt=receipt&&['checking','passed'].includes(receipt.status)&&!receipt.failure&&positiveReceipt
     &&receipt.scriptSha256===scriptDigest(original.script!)&&receipt.inputSha256===releaseFreshnessInputDigest(original);
    if(sameReceipt||resumableReceipt){
     await preserveReleaseSnapshot(path.join(dir,'interrupted-after-upload-'+latest.revision+'.json'),JSON.stringify({job:latest,failure,processShutdownSignal},null,2)+'\n');
     // A lease alone cannot overwrite a cancellation or newer verdict written
     // between inspection and commit. Keep the original round and paid ledger.
     const ownedCheckpoint:typeof runtime.checkpoint=async(state,data,detail)=>{
      const changed=await TgRunModel.updateOne({_id:id,leaseOwner:owner,leaseUntil:{$gt:new Date()},state:'reviewing',revision:latest.revision},
       {$set:{...Object.fromEntries(Object.entries(data??{}).filter(([,value])=>value!==undefined)),state},
        ...(Object.values(data??{}).some(value=>value===undefined)?{$unset:Object.fromEntries(Object.entries(data??{}).filter(([,value])=>value===undefined).map(([key])=>[key,1]))}:{}),
        $inc:{revision:1},$push:{events:{$each:[{at:new Date().toISOString(),stage:state,detail}],$slice:-50}}});
      if(changed.matchedCount!==1)throw Error('Checkpoint di rilascio cambiato prima della ripresa');
      console.log(JSON.stringify({event:'release-completion',state,detail}));
     };
     if(sameReceipt)await ownedCheckpoint('ready',{issues:[]},'Trasferimento interrotto: approvazione originale e caricamento privato conservati per il prossimo tick');
     else{
      const interrupted=shutdownTransport?new ProviderResponseError('Processo del trasferimento interrotto; stesso controllo di rilascio da riprendere',{},'site_upload_process_interrupted',
       {kind:'transport',retryable:true,code:'site_upload_process_interrupted'}):error;
      await recordProductionFailure(latest,interrupted,{...runtime,checkpoint:ownedCheckpoint});
     }
    }
   }
  }else if(resumeInterruptedRelease&&failure.retryable&&['timeout','transport','rate_limit','transient'].includes(failure.kind)){
   await recordProductionFailure(await readJob(),error,runtime);
  }else await checkpoint(id!,owner,'blocked',{issues:['Ripresa del rilascio interrotta: verificare diario, budget e ricevuta di attualità; media conservati']},'Nessuna rigenerazione o approvazione sostitutiva');
 }
 finally{try{await saveProductionDiagnostics(id!,runtime)}finally{lease.stop();await TgRunModel.updateOne({_id:id,leaseOwner:owner},{$unset:{leaseOwner:1,leaseUntil:1}});}}
 const result=await readJob(),after=editorialConsumption(consumptionJournal(await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),true));
 const equal=(key:'script'|'audit'|'scriptReview'|'finalReview'|'manifest'|'assets'|'research'|'attempts')=>JSON.stringify(result[key])===JSON.stringify(candidate[key]);
 const proof={at:new Date().toISOString(),jobId:id,state:result.state,issues:result.issues,scriptSha256:scriptDigest(result.script!),preserved:Object.fromEntries(['script','audit','scriptReview','finalReview','manifest','assets','research','attempts'].map(k=>[k,equal(k as Parameters<typeof equal>[0])])),releaseFreshness:result.releaseFreshness,before,after,requestsAdded:after.requests-before.requests};
 await writeFile(path.join(dir,'after.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});await writeFile(path.join(dir,'result.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});await writeFile(path.join(root,'result.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({state:result.state,jobId:id,requestsAdded:proof.requestsAdded,preserved:proof.preserved}));
}
main().catch(()=>{console.error('Rilascio non completato: prerequisiti, lease o artefatti non validi; nessuna riuscita presunta');process.exitCode=1}).finally(()=>mongoose.disconnect());
