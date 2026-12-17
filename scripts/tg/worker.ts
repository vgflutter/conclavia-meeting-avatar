import {runProductionJob,recordProductionFailure,saveProductionDiagnostics} from '../../src/lib/tg/production-runner';
import { randomUUID } from 'node:crypto';
import { TgWorkerModel } from '../../src/models/tg/TgWorker';
import { connectToDatabase } from '../../src/lib/mongodb';
import { TgRunModel } from '../../src/models/tg/TgRun';
import { claimJob, checkpoint, products, queueEdition, renewLeaseUntil, serializeJob, ACTIVE_STATES, AUTOMATIC_DAILY_SITE_RUN } from '../../src/lib/tg/store';
import { watchWorkerLease } from '../../src/lib/tg/worker-lease';
import { localEditionDate } from '../../src/lib/tg/config';
import { dueSlot, editionHasStarted, editionSlot,slotHasClosed,sourceBasedDailyProduct } from '../../src/lib/tg/schedule';
import { reviewFinalVideo } from '../../src/lib/tg/final-review';
import { reconcileRenderedCaptions } from '../../src/lib/tg/final-review-media';
import { synthesize, renderMedia } from '../../src/lib/tg/media';
import { publicPodcastSpeechConfig } from '../../src/lib/podcast/speech';
import { loadPublishedHistory, loadWorkerHistory } from '../../src/lib/tg/history';
import { TgEditorialError } from '../../src/lib/tg/editorial';
import {DAILY_WORKER_INTERRUPTED,technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import { publishReadyTg } from '../../src/lib/tg/publishing';
import { saveEditionTexts } from '../../src/lib/tg/edition-text-files';
import { tgSpeechPlan } from '../../src/lib/tg/speech-plan';
import { alex2Config, alex2ConfigDigest } from '../../src/lib/tg/alex2-config';
import {recordCoverInputs} from '../../src/lib/tg/daily-cover-artifacts';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {inspectArtifact} from '../../src/lib/tg/artifacts';
import type {EditorialPatch} from '../../src/lib/tg/editorial-patch';
import {finalizeCurrentDailyRelease} from '../../src/lib/tg/release-completion';
import {renderBundleCacheAllowed} from '../../src/lib/tg/render-bundle-cache';
const workerName = randomUUID();
const once = process.argv.includes('--once');
const jobId=process.argv.find(arg=>arg.startsWith('--job='))?.slice(6);
const approvedDaily=process.argv.includes('--approved-daily');
const finalizeRelease=process.argv.includes('--finalize-release');
const noSchedule=process.argv.includes('--no-schedule');
const noPublish=process.argv.includes('--no-publish');
const retryOpenAi=process.argv.includes('--retry-openai');
const resumeInterrupted=process.argv.includes('--resume-interrupted');
const recoverRelease=process.argv.includes('--recover-release');
const followUpPatchFile=process.argv.find(arg=>arg.startsWith('--editorial-patch='))?.slice('--editorial-patch='.length);
const recovery=resumeInterrupted?'interrupted':retryOpenAi?'openai':undefined;
if(jobId&&!/^[a-f\d]{24}$/u.test(jobId))throw new Error('Id TG non valido');
if(approvedDaily&&(!jobId||!noSchedule||!noPublish||!once))throw new Error('Il runner Daily deve essere isolato per edizione e senza publisher');
if(finalizeRelease&&(!approvedDaily||!once||!noSchedule||!noPublish||process.env.TG_MEDIA_REVIEW_MODE!=='ai'||recovery||recoverRelease||followUpPatchFile))throw Error('Completamento riservato al Daily AI isolato');
if((recovery||recoverRelease)&&(!approvedDaily||retryOpenAi&&resumeInterrupted||recovery&&recoverRelease))throw Error('Ripresa straordinaria riservata al produttore Mac per un singolo job');
if(followUpPatchFile&&!recoverRelease)throw Error('Patch assistita riservata alla ripresa esplicita del rilascio');
let phase:'idle'|'producing'|'degraded'='idle',activeJob:string|undefined,lastErrorAt:Date|undefined;
const shutdown = new AbortController(); process.on('SIGTERM', () => shutdown.abort()); process.on('SIGINT', () => shutdown.abort());
if (process.env.TG_WORKER_ENABLED !== 'true') throw new Error('TG_WORKER_ENABLED non abilitato');
async function tick() {
  await connectToDatabase(); const now = new Date();
  for (const { product } of noSchedule?[]:await products()) { const slot=dueSlot(product,now);if(slot)await queueEdition(product,now,slot.date); }
  // Claim an explicitly approved editorial→media handoff first. Its lease then
  // protects it from the exhausted-retry sweep, without resetting attempts.
  const claim = await claimJob(now,jobId,{recovery,
    recoverReleaseCopy:approvedDaily&&process.env.TG_MEDIA_REVIEW_MODE==='ai'?(recoverRelease?'manual':'automatic'):undefined,
    releaseFollowUpPatch:followUpPatchFile?JSON.parse(await readFile(followUpPatchFile,'utf8')) as EditorialPatch:undefined,
    siteMediaRecovery:approvedDaily&&process.env.TG_MEDIA_REVIEW_MODE==='ai'&&process.env.TG_PUBLISH_ENABLED==='false',
    manualMediaRecovery:approvedDaily&&noSchedule&&noPublish&&once&&process.env.TG_MEDIA_REVIEW_MODE==='manual'&&process.env.TG_PUBLISH_ENABLED==='false'});
  if((recovery||recoverRelease)&&!claim)throw Error('Job non disponibile per la ripresa richiesta');
  // The automatic Daily can reclaim its checkpoint when a worker lease expires.
  await TgRunModel.updateMany({ ...(jobId?{_id:jobId}:{}), state: { $in: ['queued',...ACTIVE_STATES] }, $or:[{leaseUntil:{$lt:now}},{leaseUntil:{$exists:false}}], $nor:[AUTOMATIC_DAILY_SITE_RUN,{state:'queued','releaseFreshness.copyCorrection.targets.0':{$exists:true},'releaseFreshness.copyCorrection.claimedAt':{$exists:false}}], attempts: { $gte: 3 } }, { $set: { state: 'failed', issues: ['Tre tentativi esauriti; controllare il worker'] }, $inc:{revision:1},$push:{events:{$each:[{at:now.toISOString(),stage:'failed',detail:DAILY_WORKER_INTERRUPTED}],$slice:-50}} });
  if (claim) {
    const { run, owner } = claim, id = run._id.toString();
    const requiresApprovedDaily=approvedDaily||run.product.productionStandard==='cdaily-v1';
    const macDaily=approvedDaily&&run.product.productionStandard==='cdaily-v1';
    const recoveringSiteMedia=run.mediaRecovery?.websiteOnly&&run.attempts===run.mediaRecovery.maximumAttempts&&run.state==='voicing';
    phase='producing';activeJob=id;
    const lease=watchWorkerLease(run.leaseUntil,()=>renewLeaseUntil(id,owner));
    const signal=AbortSignal.any([lease.signal,shutdown.signal]);
    try {
      signal.throwIfAborted();
      const slot=editionSlot(run.product,run.date);
      if (run.date !== localEditionDate(now, run.product.timezone) && !(slot.closesAt&&now.getTime()>=Date.parse(slot.prepareAt)&&!slotHasClosed(slot,now))) {
        await checkpoint(id,owner,'blocked',{issues:['Edizione scaduta: generare quella di oggi']},'Edizione fuori data: nessuna produzione tardiva');return;
      }
      // claimJob has just incremented attempts; do not treat that new claim as
      // proof that an unstarted queued reservation was already in production.
      if(run.product.automatic&&slotHasClosed(slot,now)&&!editionHasStarted({...run.toObject(),attempts:run.attempts-1})){
        await checkpoint(id,owner,'blocked',{issues:['Finestra di uscita superata: nessuna produzione automatica tardiva']},'Scheduler: finestra giornaliera chiusa');return;
      }
      const sourceBased=sourceBasedDailyProduct(run.product);
      if(run.product.automatic&&!sourceBased&&process.env.TG_AUTOMATIC_REVIEW_ENABLED!=='true'){
        await checkpoint(id,owner,'blocked',{issues:['Revisore finale AI non abilitato: nessuna approvazione sostitutiva umana']},'Edizione autonoma fermata prima di consumare chiamate AI');return;
      }
      if(finalizeRelease){
        const previous=await loadPublishedHistory(run.edition,run.date,new Date());
        await finalizeCurrentDailyRelease(serializeJob(run.toObject()),previous,{signal,
          checkpoint:(state,data,detail)=>checkpoint(id,owner,state,data,detail),
          readJob:async()=>serializeJob(await TgRunModel.findById(id).lean().orFail())});
        return;
      }
      const voice = requiresApprovedDaily?undefined:await publicPodcastSpeechConfig();
      if (!requiresApprovedDaily&&!voice?.providers.inworld) throw new Error('Voci Inworld dell’edizione non disponibili: controllare il servizio configurato');
      if (process.env.TG_AI_ENABLED !== 'true' || process.env.PODCAST_AI_ENABLED !== 'true') throw new Error('TG AI non abilitata');
      const previous = await loadWorkerHistory(run);
      const requireApprovedVoice=()=>{if(requiresApprovedDaily){if(tgSpeechPlan(run.product).provider!=='elevenlabs')throw new TgEditorialError('Identità Alex 2 richiesta: nessuna sostituzione della voce approvata');alex2Config();}};
      await runProductionJob(serializeJob(run.toObject()),previous,{
        signal,editorialOnly:process.env.TG_EDITORIAL_ONLY==='true',manualMediaReview:process.env.TG_MEDIA_REVIEW_MODE==='manual',
        enforceTokenLimits:run.product.productionStandard!=='cdaily-v1',
        allowSiteReleaseChecksBeyondRequestLimit:macDaily,
        retryTemporaryOpenAi:macDaily&&run.product.automatic&&run.product.siteFirst,
        ...(recoveringSiteMedia?{allowedProviderOperations:['tg_web_evidence','tg_freshness_audit','tg_final_video_review']}:{}),
        checkpoint:(state,data,detail)=>checkpoint(id,owner,state,data,detail),
        readJob:async()=>serializeJob(await TgRunModel.findById(id).lean().orFail()),
        media:{
          voiceConfigurationSha256:()=>alex2ConfigDigest(alex2Config()),
          voice:async(r,s)=>{const current=await TgRunModel.findById(id).lean().orFail();await saveEditionTexts({...serializeJob(current),research:r,script:s});requireApprovedVoice();return synthesize(id,run.product,run.date,r,s,signal,{textApproval:current.textApproval,retryRefusedVoice:macDaily&&run.product.automatic&&run.product.siteFirst});},
          render:async manifest=>{
           const current=serializeJob(await TgRunModel.findById(id).lean().orFail());
           await saveEditionTexts(current);
           if(!sourceBased)requireApprovedVoice();
           const manifestSha256=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
           if(['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'].every(name=>current.assets.some(asset=>asset.name===name))
              &&current.assets.some(asset=>asset.name==='manifest.json'&&asset.sha256===manifestSha256)){
            const repairCaptions=!sourceBased&&macDaily&&current.edition==='it'&&current.product.automatic&&current.product.siteFirst
             &&current.product.textReviewMode!=='manual'&&process.env.TG_MEDIA_REVIEW_MODE==='ai'&&!manifest.demo&&!manifest.historicalRehearsal;
            const intact=await Promise.all(current.assets.filter(asset=>!repairCaptions||asset.name!=='captions.vtt').map(async asset=>{
             const actual=await inspectArtifact(id,asset.name).catch(()=>undefined);
             return actual?.sha256===asset.sha256&&actual.bytes===asset.bytes;
            }));
            if(intact.every(Boolean)){
             if(!repairCaptions)return current.assets;
             const caption=await reconcileRenderedCaptions({...current,manifest},signal);
             return current.assets.map(asset=>asset.name==='captions.vtt'?caption:asset);
            }
           }
           const covers=approvedDaily&&current.edition==='it'&&manifest.product.siteFirst
            &&manifest.product.productionStandard==='cdaily-v1'&&!manifest.demo&&!manifest.historicalRehearsal;
           // Persist only the durable queue marker here. Auxiliary JPGs are
           // prepared by the separate cover worker after public confirmation.
           return renderMedia(id,manifest,signal,undefined,covers?videos=>recordCoverInputs(id,videos):undefined,
            {reuseCompletedBundle:renderBundleCacheAllowed(current,manifest,{macDaily,mediaReviewMode:process.env.TG_MEDIA_REVIEW_MODE,now:new Date()})});
          },
          ...(sourceBased?{}:{finalReview:job=>reviewFinalVideo(job,signal)}),
        },
      });
      const completed=await TgRunModel.findById(id).select('state').lean();
      console.log(JSON.stringify({ event: 'tg_finished', job: id, edition: run.edition, state:completed?.state }));
    } catch (error) {
      const detail = error instanceof Error ? error.message.slice(0, 300) : 'Produzione TG non riuscita';
      const editorialStop=error instanceof TgEditorialError;
      if(!editorialStop)lastErrorAt=new Date();
      phase=editorialStop?'idle':'degraded';
      const recorded=signal.aborted?undefined:await recordProductionFailure(serializeJob(run.toObject()),error,{signal,editorialOnly:process.env.TG_EDITORIAL_ONLY==='true',checkpoint:(state,data,detail)=>checkpoint(id,owner,state,data,detail),readJob:async()=>serializeJob(await TgRunModel.findById(id).lean().orFail())}).catch(()=>undefined);
      if(recorded?.completionRecovered){
        phase='idle';
        console.log(JSON.stringify({event:'tg_finished',job:id,edition:run.edition,state:'ready'}));
        return;
      }
      console.error(JSON.stringify({event:editorialStop?'tg_editorial_blocked':recorded?.retry?'tg_retry_queued':'tg_failed',job:id,issue:recorded?.detail??detail,...(editorialStop?{}:{failure:recorded?.failure??technicalRetryDecision(error,run.attempts).failure})}));
    } finally {
      try{
        await saveProductionDiagnostics(id,{signal,editorialOnly:true,checkpoint:(state,data,detail)=>checkpoint(id,owner,state,data,detail),readJob:async()=>serializeJob(await TgRunModel.findById(id).lean().orFail())});
      }catch{/* Do not replace the original error if a lost lease prevents the notice receipt. */}
      activeJob=undefined;if(phase!=='degraded')phase='idle';lease.stop();await TgRunModel.updateOne({ _id: id, leaseOwner: owner }, { $unset: { leaseOwner: 1, leaseUntil: 1 } });
    }
  }
}
async function main() {
await connectToDatabase();
let beating = false;
async function beat() { if (beating) return; beating = true; try { await TgWorkerModel.updateOne({name:workerName},{$set:{heartbeatAt:new Date(),phase,...(activeJob?{jobId:activeJob}:{}),...(lastErrorAt?{lastErrorAt}:{})},...(!activeJob?{$unset:{jobId:1}}:{})},{upsert:true}); } finally { beating=false; } }
await beat();const workerHeartbeat=setInterval(()=>void beat().catch(()=>undefined),30000);
let publication:Promise<void>|undefined;
function dispatch(){if(!noPublish&&!publication&&!shutdown.signal.aborted)publication=publishReadyTg(shutdown.signal).catch(()=>{console.error(JSON.stringify({event:'tg_distribution_unavailable'}));}).finally(()=>{publication=undefined;});}
const publisher=once?undefined:setInterval(dispatch,15000);
try {
dispatch();
do { try { await tick();dispatch(); } catch { phase='degraded';lastErrorAt=new Date();console.error(JSON.stringify({ event: 'tg_worker_unavailable' })); if (once) process.exitCode = 1; } if (!once && !shutdown.signal.aborted) await new Promise<void>(resolve => { const finish=()=>{clearTimeout(timer);shutdown.signal.removeEventListener('abort',finish);resolve();};const timer = setTimeout(finish, 30000); shutdown.signal.addEventListener('abort', finish, { once: true }); }); } while (!once && !shutdown.signal.aborted);
} finally { if(publisher)clearInterval(publisher); await publication; clearInterval(workerHeartbeat); await TgWorkerModel.deleteOne({name:workerName}).catch(()=>undefined); const { default: mongoose } = await import('mongoose'); await mongoose.disconnect(); }

}
void main().catch(async () => {
  console.error('TG worker non disponibile');
  try { const { default: mongoose } = await import('mongoose'); await mongoose.disconnect(); }
  catch { /* Preserve the original fatal startup failure. */ }
  finally { process.exitCode = 1; }
});
