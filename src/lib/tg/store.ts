import {canResumeEditorial,applyEditorialPatch,type EditorialPatch} from './editorial-patch';
import {scriptDigest} from './editorial';
import {manualTextApprovalIsCurrent} from './text-approval';
import {auditIsBound} from './review';
import {ASR_PREFIX_RECOVERY_DEFECT,canAuthorizeMediaRecovery,canClaimMediaRecovery,type MediaRecoveryConfirmation,type MediaRecoveryAuthorization} from './media-recovery';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { connectToDatabase } from '../mongodb';
import { TgDeliveryModel } from '../../models/tg/TgDelivery';
import { TgEditionModel } from '../../models/tg/TgEdition';
import { TgRunModel } from '../../models/tg/TgRun';
import { TG_PRODUCTS, localEditionDate } from './config';
import { editionSlot } from './schedule';
import {exhaustedDailyRecovery,type DailyRecoveryRequest} from './technical-retry';
import {emptyCoverageRecovery} from './coverage-recovery';
import {archiveRejectedRelease,archiveReleaseAssets,jobDirectory,writePrivateSelectionArtifact} from './artifacts';
import {consumptionJournal,editorialConsumption,editorialConsumptionLimits} from './consumption';
import {blockedReleaseStoryPlan,MAX_RELEASE_FRESHNESS_ATTEMPTS,releaseCopyCorrectionPlan} from './release-freshness';
import {documentaryReleaseEnabled} from './freshness';
import type { TgJob, TgProduct, TgState } from './types';
export function serializeJob(record: unknown): TgJob {
  const raw = record as TgJob & { _id: {toString(): string}; createdAt: Date; updatedAt: Date };
  // BSON writes undefined optional values as null. Restore only absence in
  // these optional slots; never change a supplied date, context or source fact.
  const research=raw.research&&structuredClone(raw.research);
  if(research?.retrievedContext==null&&research)delete research.retrievedContext;
  for(const reserve of research?.reservePool??[])if(reserve.context==null)delete reserve.context;
  for(const dossier of research?.dossier??[])for(const source of dossier.sources)if(source.publishedAt==null)delete source.publishedAt;
  // Whitelist: never return leases, publisher sessions, or media capabilities.
  return JSON.parse(JSON.stringify({ id: raw._id.toString(), edition: raw.edition, date: raw.date, state: raw.state, product: raw.product, research, coverageRecovery:raw.coverageRecovery, editorialRecovery:raw.editorialRecovery, script: raw.script, narrativeRevision:raw.narrativeRevision, audit: raw.audit, scriptReview:raw.scriptReview,editorialRepairs:raw.editorialRepairs??0,durationRepairs:raw.durationRepairs??0, manifest: raw.manifest, assets: raw.assets ?? [], issues: raw.issues ?? [], events: (raw.events ?? []).slice(-50), approvedAt: raw.approvedAt, publishedAt: raw.publishedAt, attempts: raw.attempts, deliveries: (raw.deliveries??[]).map(d=>({platform:d.platform,state:d.state,remoteId:d.remoteId,url:d.url,issue:d.issue,attempts:d.attempts,nextAttemptAt:d.nextAttemptAt,resumable:d.resumable})), revision: raw.revision ?? 0, publicationPlan: raw.publicationPlan, review: raw.review, finalReview: raw.finalReview, releaseFreshness:raw.releaseFreshness, sitePublication:raw.sitePublication, textApproval:raw.textApproval, nextProductionAttemptAt: raw.nextProductionAttemptAt, technicalFailure:raw.technicalFailure, mediaRecovery:raw.mediaRecovery, createdAt: raw.createdAt, updatedAt: raw.updatedAt }));
}
export async function products() {
  await connectToDatabase(); const saved = await TgEditionModel.find().lean();
  return TG_PRODUCTS.map(base => { const record = saved.find(x => x.edition === base.edition); return { product: record?.product ?? base, revision: record?.revision ?? 0 }; });
}
export async function queueEdition(product: TgProduct, now = new Date(), date = localEditionDate(now, product.timezone)) {
  await connectToDatabase();
  const prepareAt=editionSlot(product,date).prepareAt;
  const defer=product.automatic&&Date.parse(prepareAt)>now.getTime();
  await TgRunModel.init();
  try { return await TgRunModel.findOneAndUpdate({ edition: product.edition, date }, { $setOnInsert: { edition: product.edition, date, product, state: 'queued', ...(defer?{nextProductionAttemptAt:prepareAt}:{}), mediaCapability: randomBytes(32).toString('hex'), events: [{ at: now.toISOString(), stage: 'queued', detail: defer?'Edizione prenotata; preparazione nella finestra giornaliera, configurazione congelata':'Edizione accodata; configurazione congelata' }] } }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).orFail(); }
  catch (error) { if ((error as {code?: number}).code === 11000) return TgRunModel.findOne({ edition: product.edition, date }).orFail(); throw error; }
}
export const ACTIVE_STATES = ['researching', 'writing', 'verifying', 'voicing', 'rendering', 'reviewing'];
export const AUTOMATIC_DAILY_SITE_RUN={edition:'it','product.automatic':true,'product.productionStandard':'cdaily-v1','product.publicationDriver':'chatgpt-work','product.siteFirst':true} as const;
export async function claimJob(now = new Date(), jobId?: string,options:{manualMediaRecovery?:boolean;siteMediaRecovery?:boolean;recovery?:DailyRecoveryRequest;recoverReleaseCopy?:'automatic'|'manual';releaseFollowUpPatch?:EditorialPatch}={}) {
  await connectToDatabase();
  const owner = randomUUID();
  if(options.recoverReleaseCopy&&jobId){
    const manual=options.recoverReleaseCopy==='manual';
    const patch=manual?options.releaseFollowUpPatch:undefined;
    const available={_id:jobId,state:{$in:['queued','blocked']},
      'releaseFreshness.status':{$in:['unavailable','changed']},'releaseFreshness.copyCorrection.claimedAt':{$exists:!!patch},
      $and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]};
    const record=await TgRunModel.findOne(available).lean();
    const job=record?serializeJob(record):undefined;
    const storyPlan=job&&!patch&&!options.recovery?blockedReleaseStoryPlan(job,now):undefined;
    const receipt=storyPlan??(job&&releaseCopyCorrectionPlan(job,now,manual,patch));
    if(record&&job&&receipt&&(receipt.copyCorrection||storyPlan)){
      if(await TgDeliveryModel.exists({jobId}))throw Error('Esiste un invio della versione precedente');
      const corrected=patch?applyEditorialPatch(job.script!,patch,job.product,job.research!,[patch.changes[0].target]):undefined;
      if(corrected)await writePrivateSelectionArtifact(jobId,'release-copy-follow-up',{before:job,patch});
      if(!job.releaseFreshness?.copyCorrection){
        const journal=consumptionJournal(await readFile(jobDirectory(jobId)+'/provider-calls.jsonl','utf8'),true);
        const checked=journal.filter(row=>row.kind==='phase'&&row.operation==='release-A'&&row.ok===true
          &&row.finishedAt&&row.finishedAt>=receipt.startedAt&&row.finishedAt<=(receipt.completedAt??''));
        if(receipt.status==='changed'?checked.length<1||checked.length>2:checked.length!==2)
          throw Error('Il diario non attesta le verifiche di rilascio su questo pacchetto');
      }
      if(!documentaryReleaseEnabled(job.product,job.date)&&receipt.attempts>=MAX_RELEASE_FRESHNESS_ATTEMPTS&&!receipt.continuedBudgetCheck){
        const directory='.daily-agent/release-completion-'+jobId;
        const revisions=await readdir(directory).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
        for(const revision of revisions.filter(name=>/^revision-\d+$/u.test(name))){
          const saved=JSON.parse(await readFile(directory+'/'+revision+'/before.json','utf8')) as TgJob;
          const prior=saved.releaseFreshness;
          if(saved.id===jobId&&prior?.attempts===1&&prior.failure?.code==='editorial_budget_limit'
            &&prior.scriptSha256===receipt.scriptSha256&&prior.inputSha256===receipt.inputSha256){receipt.continuedBudgetCheck=true;break;}
        }
        if(!receipt.continuedBudgetCheck)throw Error('I rinnovi editoriali per il rilascio sono esauriti');
      }
      await archiveRejectedRelease(jobId,receipt);
      const run=await TgRunModel.findOneAndUpdate({...available,revision:record.revision},{
        $set:{state:'verifying',leaseOwner:owner,leaseUntil:new Date(Date.now()+120000),releaseFreshness:receipt,
          ...(corrected?{script:corrected,issues:[]}:{audit:receipt.audit,issues:receipt.audit!.issues}),assets:[]},
        $unset:{manifest:1,finalReview:1,review:1,approvedAt:1,publicationPlan:1,nextProductionAttemptAt:1,'editorialRecovery.notice':1,
          ...(corrected?{audit:1,scriptReview:1}:{})},
        $inc:{attempts:1,revision:1,...(corrected?{editorialRepairs:1}:{})},
        $push:{events:{$each:[{at:now.toISOString(),stage:'verifying',
          detail:corrected?'Correzione assistita del passaggio '+patch!.changes[0].target+'. Conservato il rilievo originale. A/B obbligatori.':
            storyPlan?'Recupero circoscritto dei servizi dopo il riscontro di rilascio. Media precedenti archiviati.':
            'Correzione circoscritta al rilascio. Passaggi: '+receipt.copyCorrection!.targets.join(', ')+'. Media precedenti archiviati.'}],$slice:-50}},
      },{returnDocument:'after'});
      return run?{run,owner}:undefined;
    }
    if(manual)return undefined;
  }
  if(options.recovery){
    if(!jobId)throw Error('La ripresa straordinaria richiede l’ID esplicito del job');
    const available={_id:jobId,state:'failed',attempts:{$in:options.recovery==='interrupted'?[5]:[2,3,4]},$and:[
      {$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},
      {$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]},
    ]};
    const record=await TgRunModel.findOne(available).lean();
    if(!record)return undefined;
    const previous=serializeJob(record);
    const recovery=exhaustedDailyRecovery(previous,now,options.recovery);
    if(!recovery||await TgDeliveryModel.exists({jobId}))return undefined;
    const journal=await readFile(jobDirectory(jobId)+'/provider-calls.jsonl','utf8');
    const calls=consumptionJournal(journal,true),usage=editorialConsumption(calls);
    const failed=calls.findLast(call=>call.kind==='provider'&&call.workerAttempt===previous.attempts);
    const proven=recovery==='interrupted'
      ?failed?.operation==='tg_web_evidence'&&failed.ok===false&&failed.failureKind==='timeout'
      :recovery==='enrichment'
        ?failed?.operation==='tg_editorial_enrichment'&&failed.ok===false&&failed.retryable===true&&failed.failureKind===previous.technicalFailure?.kind
        :failed?.operation==='tg_research_corroboration'&&failed.ok===true&&failed.inputTokens!==undefined;
    if(!proven||failed?.jobId!==jobId||usage.requests>=editorialConsumptionLimits().requests)
      throw Error('Diario e budget incompatibili con la ripresa richiesta');
    if(recovery==='corroboration-resume'){
      const restart=previous.coverageRecovery!.corroborationRestart!;
      if(!/^selection-trace\/[a-z0-9-]+-corroboration-restart\.json$/u.test(restart.archive))throw Error('Archivio della prima verifica non valido');
      const saved=await readFile(jobDirectory(jobId)+'/'+restart.archive);
      if(createHash('sha256').update(saved).digest('hex')!==restart.archiveSha256)throw Error('Archivio della prima verifica alterato');
    }
    const artifactKinds={enrichment:'openai-run-retry',corroboration:'corroboration-restart','corroboration-resume':'openai-run-retry',interrupted:'interrupted-run-resume'} as const;
    const archive=await writePrivateSelectionArtifact(jobId,artifactKinds[recovery],{
      previous,usage,journalBytes:Buffer.byteLength(journal),journalSha256:createHash('sha256').update(journal).digest('hex'),
    });
    const coverageRecovery=recovery==='corroboration'?{
      ...emptyCoverageRecovery(now),
      corroborationRestart:{at:now.toISOString(),attempt:previous.attempts,archive:archive.name,archiveSha256:archive.sha256},
    }:undefined;
    const detail={
      enrichment:'Tentativo 4 richiesto dall’utente dopo l’interruzione OpenAI',
      corroboration:'Unico rifacimento dalla raccolta dopo l’anomalia di corroborazione OpenAI',
      'corroboration-resume':'Terzo tentativo richiesto dall’utente dopo due anomalie di corroborazione, sul giro conservato con verifica della scadenza delle fonti',
      interrupted:'Ripresa richiesta dall’utente dopo l’interruzione del Mac, dal checkpoint del rifacimento',
    }[recovery];
    const run=await TgRunModel.findOneAndUpdate({...available,attempts:previous.attempts,revision:record.revision},{
      $set:{state:'researching',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000),issues:[],...(coverageRecovery?{coverageRecovery}:{})},
      $unset:{technicalFailure:1,nextProductionAttemptAt:1,'editorialRecovery.notice':1},
      $inc:{attempts:1,revision:1},
      $push:{events:{$each:[{at:now.toISOString(),stage:'researching',detail:`${detail}. Archivio ${archive.name} SHA-256 ${archive.sha256}`}],$slice:-50}},
    },{returnDocument:'after'});
    return run?{run,owner}:undefined;
  }
  // An explicit job ID and a persisted single-use grant are both required.
  // Increment the cumulative counter to FOUR; never reset or discount a claim.
  if(jobId&&(options.manualMediaRecovery===true||options.siteMediaRecovery===true)){
    const record=await TgRunModel.findOne({_id:jobId,state:'queued',attempts:3,'mediaRecovery.status':'authorized'}).lean();
    if(record&&(record.mediaRecovery?.websiteOnly?options.siteMediaRecovery===true:options.manualMediaRecovery===true)&&canClaimMediaRecovery(serializeJob(record),now)){
      const run=await TgRunModel.findOneAndUpdate({_id:jobId,state:'queued',attempts:3,revision:record.revision,'mediaRecovery.status':'authorized',
        $and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},
        {$set:{state:'voicing',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000),'mediaRecovery.status':'claimed','mediaRecovery.claimedAt':now.toISOString()},
         $unset:{nextProductionAttemptAt:1},$inc:{attempts:1,revision:1},$push:{events:{$each:[{at:now.toISOString(),stage:'voicing',detail:'Unico tentativo straordinario esplicitamente autorizzato consumato (4 cumulativi): allineamento verificato, copione e A/B congelati; controlli finali obbligatori'}],$slice:-50}}},
        {returnDocument:'after'});
      if(run)return {run,owner};
    }
  }
  // Explicit approval hands an already completed editorial job to its first
  // media operation. It is not another editorial retry. Claim and advance it
  // atomically, so an expired lease cannot repeat this handoff indefinitely.
  const handoff = await TgRunModel.findOne({...(jobId?{_id:jobId}:{}),state:'queued',textApproval:{$exists:true},nextProductionAttemptAt:{$exists:false},
    $and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]}).lean();
  if(handoff){
    const job=serializeJob(handoff);
    if(job.product.productionMode!=='editorial'&&job.product.textReviewMode==='manual'&&manualTextApprovalIsCurrent(job,now)&&auditIsBound(job,now)){
      const run=await TgRunModel.findOneAndUpdate({_id:handoff._id,state:'queued',revision:job.revision,nextProductionAttemptAt:{$exists:false},
        $and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},
        {$set:{state:'voicing',leaseOwner:owner,leaseUntil:new Date(now.getTime()+120000)},$inc:{revision:1}}, {returnDocument:'after'});
      if(run)return {run,owner};
    }
  }
  const run = await TgRunModel.findOneAndUpdate({ ...(jobId ? {_id:jobId} : {}), state: { $in: ['queued', ...ACTIVE_STATES] }, $and:[{$or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lt: now } }]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]},{$or:[{nextProductionAttemptAt:{$exists:false}},{nextProductionAttemptAt:{$lte:now.toISOString()}}]}], $nor:[{state:'queued','releaseFreshness.copyCorrection.targets.0':{$exists:true},'releaseFreshness.copyCorrection.claimedAt':{$exists:false}},{state:'queued','mediaRecovery.status':'authorized'}], $or:[{attempts:{ $lt: 3 }},AUTOMATIC_DAILY_SITE_RUN] }, { $set: { leaseOwner: owner, leaseUntil: new Date(now.getTime() + 120000) }, $unset:{nextProductionAttemptAt:1}, $inc: { attempts: 1 } }, { sort: { createdAt: 1 }, returnDocument: 'after' });
  return run ? { run, owner } : undefined;
}
export async function checkpoint(id: string, owner: string, state: TgState, data: Partial<TgJob> = {}, detail: string = state) {
  const now = new Date();
  const result = await TgRunModel.updateOne({ _id: id, leaseOwner: owner, leaseUntil: { $gt: now } }, { $set: { ...Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)), state }, $inc: {revision:1}, ...(Object.values(data).some(value => value === undefined) ? { $unset: Object.fromEntries(Object.entries(data).filter(([, value]) => value === undefined).map(([key]) => [key, 1])) } : {}), $push: { events: { $each: [{ at: now.toISOString(), stage: state, detail }], $slice: -50 } } });
  if (!result.matchedCount) throw new Error('Lease TG persa');
}
export async function renewLease(id: string, owner: string) {
  return Boolean(await renewLeaseUntil(id,owner));
}
export async function renewLeaseUntil(id: string, owner: string) {
  const now=new Date(),until=new Date(now.getTime()+120000);
  const {matchedCount}=await TgRunModel.updateOne({ _id:id,leaseOwner:owner,leaseUntil:{$gt:now} },{$set:{leaseUntil:until}});
  return matchedCount===1?until:undefined;
}

/** Same CAS/lease rules as the normal runner; never reset attempts or approvals. */
export async function resumeEditorialJob(id:string,now=new Date(),options:{creditTopUpConfirmed?:boolean;schemaFixConfirmed?:boolean;budgetChangeConfirmed?:boolean;patch?:EditorialPatch}={}){
 await connectToDatabase();const record=await TgRunModel.findById(id).lean().orFail();
 const job=serializeJob(record);if(!canResumeEditorial(job,options,now))throw Error('Ripresa editoriale non ammessa per lo stato del job');
 if(options.patch&&(job.state!=='blocked'||!job.script||!job.research))throw Error('Patch assistita richiede copione bloccato e fonti conservate');
 // Validate a complete immutable copy before taking any write action. The same CAS consumes one repair.
 const corrected=options.patch?applyEditorialPatch(job.script!,options.patch,job.product,job.research!):undefined;
 const replaceFinalMedia=corrected&&job.manifest&&job.finalReview;
 if(replaceFinalMedia){
  if(await TgDeliveryModel.exists({jobId:id}))throw Error('Esiste un invio della versione precedente');
  await archiveReleaseAssets(id,replaceFinalMedia.inputSha256,job.assets,{before:job,patch:options.patch});
 }
 const lastPhase=job.events.findLast(e=>ACTIVE_STATES.includes(e.stage))?.stage;
 const retainReports=!corrected&&['voicing','rendering','reviewing'].includes(lastPhase??'')&&auditIsBound({...job,issues:[]},now);
 const detail=job.state==='blocked'&&!job.script&&options.creditTopUpConfirmed?'Ripresa dopo ricarica: interruzione della raccolta per cutoff precedente; stessa edizione odierna già avviata, fonti e contatori conservati, approvazione manuale invariata':job.state==='failed'&&options.budgetChangeConfirmed?'Modifica del budget interno confermata: ripresa dello stesso copione con fonti, cronologia e contatori conservati; A/B obbligatori, nessuna approvazione implicita':job.state==='failed'&&options.schemaFixConfirmed?'Correzione dello schema tg_editorial_patch confermata: ripresa dello stesso job; errore tecnico, copione, fonti e contatori conservati; A/B obbligatori; nessuna approvazione implicita':job.state==='failed'?'Ricarica crediti confermata esplicitamente dall’utente: ripresa dello stesso job; errore tecnico, fonti e contatori conservati; nessuna approvazione implicita':'Ripresa editoriale standard: copione, fonti e contatori conservati; nessuna approvazione implicita';
 const patchDetail=corrected?`Patch assistita da operatore applicata e validata localmente; ${options.patch!.baseSha256} → ${scriptDigest(corrected)}; campi: ${options.patch!.changes.map(c=>c.target).join(', ')}; A/B da ripetere; nessuna approvazione implicita`:retainReports?'Ripresa tecnica dei media: copione invariato, A/B originali ancora validi, contatori conservati; nessuna approvazione di pubblicazione':detail;
 const changed=await TgRunModel.updateOne({_id:id,state:job.state,revision:job.revision,$and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},{$set:{state:'queued',nextProductionAttemptAt:now.toISOString(),...(corrected?{script:corrected,issues:[]}:retainReports?{issues:[]}: {}),...(replaceFinalMedia?{assets:[]}:{})},...(job.state==='blocked'&&!retainReports?{$unset:{audit:1,scriptReview:1,...(replaceFinalMedia?{manifest:1,finalReview:1,review:1,publicationPlan:1,'editorialRecovery.notice':1}:{})}}:{}),$inc:{revision:1,...(corrected?{editorialRepairs:1}:{})},$push:{events:{$each:[{at:now.toISOString(),stage:'queued',detail:patchDetail}],$slice:-50}}});
 if(changed.modifiedCount!==1)throw Error('Edizione cambiata o impegnata');
}

export async function authorizeMediaRecovery(id:string,confirmation:MediaRecoveryConfirmation,now=new Date()){
 await connectToDatabase();const record=await TgRunModel.findById(id).lean().orFail(),job=serializeJob(record);
 if(!canAuthorizeMediaRecovery(job,confirmation,now))throw Error('Ripresa media straordinaria non ammessa: consenso, checkpoint, verifiche o limite non validi');
 const mediaRecovery:MediaRecoveryAuthorization={version:1,defect:ASR_PREFIX_RECOVERY_DEFECT,status:'authorized',authorizedAt:now.toISOString(),reason:confirmation.reason,
  evidenceSha256:confirmation.evidenceSha256,fixSha256:confirmation.fixSha256,scriptSha256:scriptDigest(job.script!),previousAttempts:3,maximumAttempts:4,previousIssues:[...job.issues],
  ...(confirmation.websiteOnly?{websiteOnly:true}:{})};
 const changed=await TgRunModel.updateOne({_id:id,state:'blocked',attempts:3,revision:job.revision,mediaRecovery:{$exists:false},
  $and:[{$or:[{leaseUntil:{$exists:false}},{leaseUntil:{$lt:now}}]},{$or:[{publicationLeaseUntil:{$exists:false}},{publicationLeaseUntil:{$lt:now}}]}]},
  {$set:{state:'queued',issues:[],mediaRecovery,nextProductionAttemptAt:now.toISOString()},$inc:{revision:1},$push:{events:{$each:[{at:now.toISOString(),stage:'queued',detail:`Ripresa straordinaria media autorizzata esplicitamente: ${mediaRecovery.defect}; un solo claim aggiuntivo, contatori e budget conservati; prova ${mediaRecovery.evidenceSha256}; ${confirmation.websiteOnly?'controlli ordinari per il sito':'revisione manuale'}`}],$slice:-50}}});
 if(changed.modifiedCount!==1)throw Error('Edizione cambiata o impegnata: autorizzazione non applicata');
 return mediaRecovery;
}
