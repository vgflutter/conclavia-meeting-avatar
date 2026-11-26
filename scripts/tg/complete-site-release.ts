/** Existing checked media only. Same journal, no writer/B/TTS/render. */
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob,checkpoint,renewLease} from '../../src/lib/tg/store';
import {auditIsBound} from '../../src/lib/tg/review';
import {finalPublicationCanBeRechecked,finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {runProductionJob,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {jobDirectory,inspectArtifact} from '../../src/lib/tg/artifacts';
import {loadPublishedHistory} from '../../src/lib/tg/history';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {dailySiteProduct,localEditionDate} from '../../src/lib/tg/schedule';
import {consumptionJournal,editorialConsumption} from '../../src/lib/tg/consumption';
import {beginReleaseFreshness} from '../../src/lib/tg/release-freshness';
import type {TgJob} from '../../src/lib/tg/types';

async function main(){
 const id=process.argv.find(s=>s.startsWith('--job='))?.slice(6);
 if(!/^[a-f0-9]{24}$/u.test(id??'')||process.env.TG_PUBLISH_ENABLED!=='false'||!['ai','manual'].includes(process.env.TG_MEDIA_REVIEW_MODE??''))throw Error('Explicit website-only runtime required');
 await connectToDatabase();
 const raw=await TgRunModel.findById(id).select('+publicationLeaseUntil').lean().orFail(),original=serializeJob(raw),now=new Date();
 const retryCorrectedReleaseCheck=process.argv.includes('--retry-corrected-check');
 const resumeBudgetReleaseCheck=process.argv.includes('--resume-budget-check');
 const recheckFinalVideo=process.argv.includes('--recheck-final-video');
 if([retryCorrectedReleaseCheck,resumeBudgetReleaseCheck,recheckFinalVideo].filter(Boolean).length>1)throw Error('Choose one release recovery');
 const root=path.resolve('.daily-agent','release-completion-'+id);await mkdir(root,{recursive:true,mode:0o700});
 if(original.sitePublication){const result={state:'website-published',url:original.sitePublication.url,alreadyPublished:true};await writeFile(path.join(root,'result.json'),JSON.stringify(result)+'\n',{mode:0o600});return console.log(JSON.stringify(result));}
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
  ||original.edition!=='it'||!dailySiteProduct(original.product)||!finalPublicationCanBeRechecked(original,now)
  ||original.issues.length!==1||original.issues[0]!==original.finalReview!.issues.join('; ')))throw Error('No final publication-only checkpoint');
 if(!['blocked','ready','needs_review','reviewing'].includes(original.state)||!original.product.siteFirst||!original.product.automatic||original.privateEditorial
  ||original.date!==localEditionDate(now,original.product.timezone)||!auditIsBound({...candidate,issues:[]},now)||!recheckFinalVideo&&!finalReviewIsBound(candidate,now)
  ||(!retryCorrectedReleaseCheck&&!recheckFinalVideo&&original.issues.some(issue=>!/^Revisione AI finale assente, scaduta o non corrispondente ai media$|^Verifica di attualità al rilascio/u.test(issue)))
  ||[raw.leaseUntil,raw.publicationLeaseUntil].some(t=>t&&new Date(t)>now))throw Error('Independent gate failed or work active: no release recovery');
 const dir=path.join(root,recheckFinalVideo?'final-'+original.finalReview!.inputSha256:'revision-'+original.revision),artifacts=jobDirectory(id!);
 await mkdir(dir,{recursive:true,mode:0o700});await writeFile(path.join(dir,'before.json'),JSON.stringify(original,null,2)+'\n',{mode:0o600,flag:'wx'});
 const journal=await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),before=editorialConsumption(consumptionJournal(journal,true));
 await copyFile(path.join(artifacts,'provider-calls.jsonl'),path.join(dir,'provider-calls-before.jsonl'));
 for(const asset of candidate.assets){const actual=await inspectArtifact(id!,asset.name);if(actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('Saved artifact changed');}
 const owner=randomUUID(),claimed=await TgRunModel.findOneAndUpdate({_id:id,state:original.state,revision:original.revision,sitePublication:{$exists:false},$and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},{$set:{state:'reviewing',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000),issues:[],...(retryCorrectedReleaseCheck?archived:{})},$unset:{'editorialRecovery.notice':1},$inc:{revision:1},$push:{events:{$each:[{at:now.toISOString(),stage:'reviewing',detail:'Ripresa del solo rilascio: verifica attualità distinta, media originali e contatori produttivi conservati.'}],$slice:-50}}},{returnDocument:'after'}).lean();
 if(!claimed)throw Error('Job changed before claim');
 const controller=new AbortController();for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>controller.abort());
 const readJob=async()=>serializeJob(await TgRunModel.findById(id).lean().orFail());let renewing=false;
 const heartbeat=setInterval(()=>{if(renewing)return;renewing=true;void renewLease(id!,owner).then(ok=>{if(!ok)controller.abort()}).catch(()=>controller.abort()).finally(()=>{renewing=false})},30000);
 const runtime={signal:controller.signal,editorialOnly:false,manualMediaReview:process.env.TG_MEDIA_REVIEW_MODE==='manual',checkedMediaReleaseOnly:true,
  retryCorrectedReleaseCheck,resumeBudgetReleaseCheck,recheckFinalVideo,allowSiteReleaseChecksBeyondRequestLimit:true,
  enforceTokenLimits:resumeBudgetReleaseCheck||recheckFinalVideo?false:undefined,
  allowedProviderOperations:['tg_web_evidence','tg_freshness_audit',...(recheckFinalVideo?['tg_final_video_review']:[])],readJob,
  media:recheckFinalVideo?{finalReview:(job:TgJob)=>reviewFinalVideo(job,controller.signal)}:undefined,
  checkpoint:async(state:Parameters<typeof checkpoint>[2],data:Parameters<typeof checkpoint>[3],detail:string)=>{await checkpoint(id!,owner,state,data,detail);console.log(JSON.stringify({event:'release-completion',state,detail}));}};
 try{await runProductionJob(serializeJob(claimed),await loadPublishedHistory(original.edition,original.date,now),runtime)}
 catch{await checkpoint(id!,owner,'blocked',{issues:['Ripresa del rilascio interrotta: verificare diario, budget e ricevuta di attualità; media conservati']},'Nessuna rigenerazione o approvazione sostitutiva');}
 finally{try{await saveProductionDiagnostics(id!,runtime)}finally{clearInterval(heartbeat);await TgRunModel.updateOne({_id:id,leaseOwner:owner},{$unset:{leaseOwner:1,leaseUntil:1}});}}
 const result=await readJob(),after=editorialConsumption(consumptionJournal(await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),true));
 const equal=(key:'script'|'audit'|'scriptReview'|'finalReview'|'manifest'|'assets'|'research'|'attempts')=>JSON.stringify(result[key])===JSON.stringify(candidate[key]);
 const proof={at:new Date().toISOString(),jobId:id,state:result.state,issues:result.issues,scriptSha256:scriptDigest(result.script!),preserved:Object.fromEntries(['script','audit','scriptReview','finalReview','manifest','assets','research','attempts'].map(k=>[k,equal(k as Parameters<typeof equal>[0])])),releaseFreshness:result.releaseFreshness,before,after,requestsAdded:after.requests-before.requests};
 await writeFile(path.join(dir,'after.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600});await writeFile(path.join(dir,'result.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});await writeFile(path.join(root,'result.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});console.log(JSON.stringify({state:result.state,jobId:id,requestsAdded:proof.requestsAdded,preserved:proof.preserved}));
}
main().catch(()=>{console.error('Rilascio non completato: prerequisiti, lease o artefatti non validi; nessuna riuscita presunta');process.exitCode=1}).finally(()=>mongoose.disconnect());
