/** Renew checks on existing media. No writer, patch, TTS or render capability. */
import {mkdir,readFile,writeFile,readdir,copyFile,appendFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob,checkpoint,renewLease} from '../../src/lib/tg/store';
import {runProductionJob,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import {scriptDigest,TgEditorialError} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {auditIsBound,approvalIsBound} from '../../src/lib/tg/review';
import {scriptReviewIsCurrent} from '../../src/lib/tg/script-review';
import {finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {localEditionDate} from '../../src/lib/tg/schedule';
import {jobDirectory,inspectArtifact} from '../../src/lib/tg/artifacts';
import {loadPublishedHistory} from '../../src/lib/tg/history';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {inspectFinalMedia} from '../../src/lib/tg/final-review-media';
import {alex2Config,alex2ConfigDigest} from '../../src/lib/tg/alex2-config';
import {observeProvider} from '../../src/lib/podcast/provider-telemetry';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {consumptionJournal,editorialConsumption} from '../../src/lib/tg/consumption';
import type {TgJob} from '../../src/lib/tg/types';

const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function main(){
 const id=process.argv.find(a=>a.startsWith('--job='))?.slice(6);
 const resume=process.argv.includes('--resume');
 if(!/^[a-f0-9]{24}$/u.test(id??'')||process.env.TG_PUBLISH_ENABLED!=='false'||process.env.TG_MEDIA_REVIEW_MODE!=='ai')throw Error('Explicit website-only AI revalidation required');
 await connectToDatabase();
 const raw=await TgRunModel.findById(id).select('+publicationLeaseUntil').lean().orFail(),original=serializeJob(raw),now=new Date();
 // Delivery may outlive a valid factual receipt. A ready, bound, completed
 // package can renew publication checks without reopening the generator or
 // consuming/resetting its exhausted production-attempt counter.
 const finalizing=resume&&original.state==='ready'&&approvalIsBound(original,{},now);
 if(!(original.state==='needs_review'||resume&&original.state==='blocked'||finalizing)||!original.product.siteFirst||!original.product.automatic||original.date!==localEditionDate(now,original.product.timezone)||!finalizing&&original.approvedAt||original.sitePublication||original.attempts>=3&&!finalizing
  ||[raw.leaseUntil,raw.publicationLeaseUntil].some(t=>t&&new Date(t)>now)||!auditIsBound({...original,issues:[]},now)||!finalReviewIsBound(original,now,Infinity))throw Error('Checked current package without active work required');
 const directory=path.resolve('.daily-agent','release-validation-'+id),artifacts=jobDirectory(id!),hash=scriptDigest(original.script!),context=researchDigest(original.research!),manifestHash=sha(original.manifest),assetsHash=sha(original.assets);
 const snapshot=path.join(directory,finalizing?'publication-'+original.revision+'/before':resume?'attempt-'+(original.attempts+1)+'/before':'before');
 await mkdir(snapshot,{recursive:true,mode:0o700});
 await writeFile(path.join(snapshot,'job.json'),JSON.stringify(original,null,2)+'\n',{flag:'wx',mode:0o600});
 if(resume)await copyFile(path.join(directory,'result.json'),path.join(snapshot,'previous-result.json'));
 for(const entry of await readdir(artifacts,{withFileTypes:true}))if(entry.isFile()&&/\.(?:json|jsonl|txt|md)$/u.test(entry.name))await copyFile(path.join(artifacts,entry.name),path.join(snapshot,entry.name));
 const before=editorialConsumption(consumptionJournal(await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),true));
 const inspect=async()=>{for(const asset of original.assets){const actual=await inspectArtifact(id!,asset.name);if(actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('Existing media changed');}};
 await inspect();
 if(alex2ConfigDigest(alex2Config())!==original.manifest!.voiceConfigSha256)throw Error('Voice identity changed; no synthesis permitted');
 const owner=randomUUID(),claim=await TgRunModel.findOneAndUpdate({_id:id,state:original.state,revision:original.revision,...(finalizing?{attempts:original.attempts,approvedAt:original.approvedAt,'review.bundleSha256':original.review!.bundleSha256}:{attempts:{$lt:3},approvedAt:{$exists:false}}),sitePublication:{$exists:false},$and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},{$set:{state:'verifying',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000),issues:[]},$unset:{audit:1,finalReview:1,review:1,approvedAt:1,publicationPlan:1,...(!scriptReviewIsCurrent(original,now)?{scriptReview:1}:{})},$inc:{revision:1,...(!finalizing?{attempts:1}:{})},$push:{events:{$each:[{at:now.toISOString(),stage:'verifying',detail:finalizing?'Finalizzazione del rilascio richiesto: rinnovo delle sole ricevute scadute, B valido riutilizzato, generatore chiuso e contatore di produzione conservato.':'Rilascio sul sito richiesto dall’utente: rinnovo dei controlli scaduti, ricevute precedenti archiviate e copione/media conservati; nessun reset dei consumi.'}],$slice:-50}}},{returnDocument:'after'}).lean();
 if(!claim)throw Error('Package changed before revalidation');
 await appendFile(path.join(artifacts,'provider-calls.jsonl'),JSON.stringify({kind:'release-validation',at:now.toISOString(),workerAttempt:claim.attempts,scope:finalizing?'publication-completion':'checked-media-release',generationForbidden:true,budgetReset:false})+'\n',{mode:0o600});
 const controller=new AbortController(),signal=controller.signal;
 for(const event of ['SIGINT','SIGTERM'] as const)process.once(event,()=>controller.abort());
 let renewing=false;
 const heartbeat=setInterval(()=>{if(renewing)return;renewing=true;void renewLease(id!,owner).then(ok=>{if(!ok)controller.abort()}).catch(()=>controller.abort()).finally(()=>{renewing=false})},30000);
 const readJob=async()=>serializeJob(await TgRunModel.findById(id).lean().orFail());
 const runtime={signal,editorialOnly:false,manualMediaReview:false,allowedProviderOperations:['tg_web_evidence','tg_freshness_audit','tg_script_review_b','tg_final_video_review'],verificationCacheScope:'website-release-refresh-v1-'+original.revision,readJob,
  checkpoint:async(state:TgJob['state'],data:Partial<TgJob>,detail:string)=>{
   if(data.script&&scriptDigest(data.script)!==hash||data.research&&researchDigest(data.research)!==context)throw new TgEditorialError('Il rinnovo richiede modifiche al testo o al dossier: media originali conservati, nessun rilascio');
   if(data.manifest&&sha(data.manifest)!==manifestHash||data.assets?.length&&sha(data.assets)!==assetsHash)throw new TgEditorialError('Il rinnovo non può sostituire i media');
   await checkpoint(id!,owner,state,{...data,...(state==='blocked'?{manifest:original.manifest,assets:original.assets}:{})},detail);
   console.log(JSON.stringify({event:'website_revalidation',state,scriptSha256:hash}));
  },
  media:{voiceConfigurationSha256:()=>alex2ConfigDigest(alex2Config()),voice:async():Promise<never>=>{throw new TgEditorialError('Sintesi vietata durante il rinnovo del rilascio')},render:async()=>{await inspect();return original.assets},
   finalReview:(candidate:TgJob)=>reviewFinalVideo(candidate,signal,{inspect:inspectFinalMedia,fetch:async(url:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{
    const body=JSON.parse(String(init?.body));let usage:{input_tokens?:number;output_tokens?:number;input_tokens_details?:{cached_tokens?:number}}={};
    const text=JSON.stringify(body.input,(_key,value)=>typeof value==='string'&&value.startsWith('data:image/')?'[measured image]':value);
    return observeProvider({operation:'tg_final_video_review',model:body.model,maxOutputTokens:3000,toolInputTokenReserve:200000,requestBytes:{instructions:String(body.instructions??'').length,input:text.length,schema:JSON.stringify(body.text??{}).length}},async()=>{
     const response=await fetch(url,init),payload=await response.clone().json();usage=payload.usage??{};
     if(!response.ok)throw new ProviderHttpError('openai',response.status,payload);
     return response;
    },()=>({statusCode:200,inputTokens:usage.input_tokens,outputTokens:usage.output_tokens,cachedInputTokens:usage.input_tokens_details?.cached_tokens}));
   }})}
 };
 try{await runProductionJob(serializeJob(claim),await loadPublishedHistory(original.edition,original.date,now),runtime)}
 catch(error){const latest=await readJob(),reason=error instanceof TgEditorialError?error.message:'Rinnovo dei controlli interrotto; media conservati';await checkpoint(id!,owner,'blocked',{issues:[reason,...latest.audit?.issues??[],...latest.scriptReview?.issues??[]].slice(0,12),manifest:original.manifest,assets:original.assets,review:undefined,approvedAt:undefined,publicationPlan:undefined},'Rilascio fermato senza riscrittura o rigenerazione');}
 finally{try{await saveProductionDiagnostics(id!,runtime)}finally{clearInterval(heartbeat);await TgRunModel.updateOne({_id:id,leaseOwner:owner},{$unset:{leaseOwner:1,leaseUntil:1}});}}
 const result=await readJob();
 const after=editorialConsumption(consumptionJournal(await readFile(path.join(artifacts,'provider-calls.jsonl'),'utf8'),true));
 await writeFile(path.join(directory,'result.json'),JSON.stringify({at:new Date().toISOString(),jobId:id,state:result.state,issues:result.issues,scriptSha256:scriptDigest(result.script!),scriptUnchanged:scriptDigest(result.script!)===hash,mediaUnchanged:sha(result.assets)===assetsHash,A:result.audit?.passed,B:result.scriptReview?.passed,final:result.finalReview?.passed,before,after,providerCallsAdded:after.requests-before.requests},null,2)+'\n',{mode:0o600});
}
main().catch(()=>{console.error('Rinnovo del rilascio non completato; nessun successo presunto');process.exitCode=1}).finally(()=>mongoose.disconnect());
