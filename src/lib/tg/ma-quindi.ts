import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {auditIsBound,factualAuditIsCurrent} from './review';
import {scriptReviewIsCurrent} from './script-review';
import {finalEvidenceCanBeRechecked,finalReviewIsBound,finalTimelineIsValid} from './final-review-policy';
import {scriptDigest} from './editorial';
import {releaseContentChanged} from './release-freshness';
import {localEditionDate} from './schedule';
import {copyMaQuindiFile,maQuindiEpisodeId,MaQuindiCutError,measuredMaQuindiCut,sha256,type collectMaQuindiFiles} from './ma-quindi-media';
import {maQuindiPath} from './site-contract';
import {TgDurationError} from './media';
import {classifyProviderFailure,type ProviderFailure} from '../podcast/provider-failure';
import {maQuindiProduct,type MaQuindiDraft,type MaQuindiInput,type MaQuindiReviews,type MaQuindiSelection,type MaQuindiSkip} from './ma-quindi-editorial';
import {maQuindiCopy,maQuindiCopyInputDigest,maQuindiCopyIsApproved,type MaQuindiCopy,type MaQuindiCopyReview,type MaQuindiCopyVerdict} from './ma-quindi-publication';
import type {TgFinalReview,TgJob,TgManifest,TgAsset} from './types';

export async function readMaQuindiJson<T>(file:string){
 try{return JSON.parse(await readFile(file,'utf8')) as T;}
 catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}
async function save(file:string,value:unknown){
 const temporary=file+'.'+randomUUID()+'.partial';
 await writeFile(temporary,JSON.stringify(value)+'\n',{mode:0o600});
 await rename(temporary,file);
}

export interface MaQuindiDaily {date:string;publicationKey:string}
type MaQuindiStatus={schema:1;kind:'ma-quindi';edition:'it';episodeId:string;date:string;dailyPublicationKey:string;
 state:'absent'|'preparing'|'ready';reasonCode?:string;publicationKey?:string;releaseUrl?:string};
type Transfer={directory:string;status:MaQuindiStatus;digest:string};
export interface MaQuindiRuntime {
 clock:()=>Date; root:string; origin:string; preview?:true;
 input:()=>Promise<MaQuindiInput>;
 select:(input:MaQuindiInput)=>Promise<MaQuindiSelection>;
 selectAlternative?:(input:MaQuindiInput,rejected:MaQuindiSkip)=>Promise<MaQuindiSelection>;
 review:(draft:MaQuindiDraft,input:MaQuindiInput)=>Promise<MaQuindiReviews>;
 reviewCopy:(draft:MaQuindiDraft,copy:MaQuindiCopy)=>Promise<MaQuindiCopyVerdict>;
 freshen:(draft:MaQuindiDraft,baseline:MaQuindiReviews['audit'],findings?:MaQuindiReviews['audit'])=>Promise<MaQuindiReviews['audit']>;
 synthesize:(job:TgJob)=>Promise<TgManifest>;
 render:(job:TgJob)=>Promise<TgAsset[]>;
 inspect:(job:TgJob,publication:MaQuindiCopyReview)=>Promise<TgFinalReview>;
 files:(job:TgJob,draft:MaQuindiDraft,directory:string)=>ReturnType<typeof collectMaQuindiFiles>;
 confirm?:(transfer:Transfer)=>Promise<boolean>;
 deliver:(transfer:Transfer)=>Promise<unknown>;
}

function scope(daily:MaQuindiDaily,state:MaQuindiStatus['state']):MaQuindiStatus{
 return {schema:1,kind:'ma-quindi',edition:'it',episodeId:maQuindiEpisodeId(daily.date),date:daily.date,dailyPublicationKey:daily.publicationKey,state};
}

async function stage(root:string,status:MaQuindiStatus,release?:unknown,files:Awaited<ReturnType<typeof collectMaQuindiFiles>>['files']=[]){
 const body=JSON.stringify({status,...(release?{release}:{})})+'\n',digest=sha256(body);
 const directory=path.join(root,'transfers',status.date,digest);
 await mkdir(directory,{recursive:true,mode:0o700});
 for(const file of files)await copyMaQuindiFile(file,directory);
 if(release)await save(path.join(directory,'release.json'),release);
 await writeFile(path.join(directory,'package.json'),body,{mode:0o600});
 return {directory,status,digest};
}

async function assemble(daily:MaQuindiDaily,job:TgJob,draft:MaQuindiDraft,
 data:Awaited<ReturnType<typeof collectMaQuindiFiles>>,publication:MaQuindiCopyReview,runtime:MaQuindiRuntime){
 const approvedAt=runtime.clock().toISOString(),status=scope(daily,'ready'),scriptSha256=scriptDigest(draft.script);
 const {title,description,clipDescription,disclosure}=publication.copy;
 const files=data.files.map(({path:unused,...file})=>{void unused;return file;});
 const publicationKey=sha256(JSON.stringify({kind:'ma-quindi',episodeId:status.episodeId,question:draft.question,topic:draft.topic,
  source:draft.source,scriptSha256,researchSha256:sha256(JSON.stringify(draft.research)),selection:data.selection,files,
  publicationCopySha256:publication.inputSha256}));
 const base=runtime.origin+maQuindiPath+daily.date+'/'+publicationKey+'/';
 Object.assign(status,{publicationKey,releaseUrl:base+'release.json'});
 const assets=Object.fromEntries(files.map(({name,...file})=>[name,{...file,url:base+name}]));
 const sourceIds=new Set(draft.script.sentences.flatMap(sentence=>sentence.sourceIds));
 const sources=draft.research.sources.filter(source=>sourceIds.has(source.id)).map(({url,title,publisher,publishedAt})=>({url,title,publisher,publishedAt}));
 const release={schema:1,kind:'ma-quindi',edition:'it',date:daily.date,episodeId:status.episodeId,dailyPublicationKey:daily.publicationKey,
  source:draft.source,publicationKey,version:publicationKey,releaseUrl:status.releaseUrl,programme:maQuindiProduct.name,
  title,question:draft.question,topic:draft.topic,description,disclosure,
  seconds:job.manifest!.seconds,sources,assets,
  review:{mode:runtime.preview?'replay':'ai',facts:true,editorial:true,video:true,clip:true,approvedAt,scriptSha256,
   researchSha256:sha256(JSON.stringify(draft.research)),videoReviewSha256:job.finalReview!.inputSha256,publicationCopySha256:publication.inputSha256},
  distribution:{eligible:runtime.preview!==true,notBefore:approvedAt},
  ...(runtime.preview?{replay:{voice:'local-mac',wordTimings:'estimated',verdicts:'simulated'}}:{}),
  clip:{kind:'ma-quindi-clip',clipId:status.episodeId+'-clip',title,description:clipDescription,disclosure,
   video:'clip.mp4',captions:'clip.vtt',cover:'cover-clip.jpg',selection:data.selection,seconds:data.seconds,subtitleProof:data.subtitleProof,
   relatedEpisode:{episodeId:status.episodeId,publicationKey,releaseUrl:status.releaseUrl}},
  episode:{video:'landscape.mp4',verticalVideo:'portrait.mp4',audio:'audio.mp3',captions:'captions.vtt',covers:['cover-youtube.jpg','cover-vertical.jpg']}};
 return stage(runtime.root,status,release,data.files);
}

/** One durable record per Italian day. The dedicated Mac Ma quindi? worker
 * lock serializes live attempts independently of the Daily producer. */
export async function runMaQuindi(daily:MaQuindiDaily,runtime:MaQuindiRuntime){
 if(!/^\d{4}-\d{2}-\d{2}$/u.test(daily.date)||!/^[a-f0-9]{64}$/u.test(daily.publicationKey))throw Error('Release Daily di partenza non valida');
 const directory=path.join(runtime.root,daily.date);
 await mkdir(directory,{recursive:true,mode:0o700});
 const file=(name:string)=>path.join(directory,name+'.json'),read=<T,>(name:string)=>readMaQuindiJson<T>(file(name));
 const write=(name:string,value:unknown)=>save(file(name),value);
 const recorded=await read<MaQuindiDaily>('identity');
 if(recorded&&recorded.publicationKey!==daily.publicationKey)return {state:'absent',reason:'Esiste già una valutazione per questa data e per la precedente release del Daily'};
 if(!recorded)await write('identity',daily);
 const completed=await read<Transfer>('delivered');
 const recovery=completed?.status.state==='absent'&&completed.status.reasonCode==='review'
  &&(await read<{priorDigest:string}>('recover-review'))?.priorDigest===completed.digest?completed:undefined;
 const sameDay=daily.date===localEditionDate(runtime.clock(),'Europe/Rome');
 const retryRecovery=await read<{priorDigest:string;originalDigest:string}>('recover-alternative-retry');
 const originalRecovery=await read<{priorDigest:string}>('recover-alternative');
 const initialSelection=await read<MaQuindiSelection>('selection');
 const interruptedAlternative=completed?.status.state==='absent'&&completed.status.reasonCode==='review'
  &&runtime.selectAlternative&&sameDay&&originalRecovery&&!await read('selection-alternative')
  &&await read('selection-alternative-request')&&!await read('selection-alternative-retry')
  &&initialSelection?.state==='absent'&&initialSelection.code==='already-explained'
  &&!await read('reviews')&&!await read('timing')&&!await read('assets')?completed:undefined;
 const resumedAlternative=completed?.status.state==='absent'&&completed.status.reasonCode==='review'
  &&runtime.selectAlternative&&sameDay&&retryRecovery?.priorDigest===completed.digest
  &&!await read('alternative-retry-completed')?completed:undefined;
 const alternativeRecovery=completed?.status.state==='absent'&&completed.status.reasonCode==='already-explained'
  &&runtime.selectAlternative&&sameDay&&!await read('alternative-completed')?completed:interruptedAlternative??resumedAlternative;
 if(completed&&!alternativeRecovery&&(!recovery||await read('publication-recovery-stop')))return {...completed.status,reused:true};
 if(interruptedAlternative&&!retryRecovery)await write('recover-alternative-retry',{
  priorDigest:interruptedAlternative.digest,originalDigest:originalRecovery!.priorDigest,
 });
 if(alternativeRecovery&&!await read('recover-alternative'))await write('recover-alternative',{priorDigest:alternativeRecovery.digest});
 const deliver=async(transfer:Transfer)=>{
  const receipt=await runtime.deliver(transfer);
  if(!receipt)throw Error('Consegna della rubrica non confermata');
  await write('delivered',transfer);
  return {...transfer.status,reused:false};
 };
 const absent=async(item:MaQuindiSkip)=>{
  if(recovery){
   await write('publication-recovery-stop',item);
   return {...recovery.status,reused:true};
  }
  await write('skip',item);
  const result=await deliver(await stage(runtime.root,{...scope(daily,'absent'),reasonCode:item.code}));
  if(alternativeRecovery)await write('alternative-completed',{at:runtime.clock().toISOString()});
  if(interruptedAlternative||resumedAlternative)await write('alternative-retry-completed',{at:runtime.clock().toISOString()});
  return result;
 };
 const skipped=await read<MaQuindiSkip>('skip');
 if(skipped&&!recovery&&!alternativeRecovery)return absent(skipped);
 if(!await read<boolean>('announced')){
  const receipt=await runtime.deliver(await stage(runtime.root,scope(daily,'preparing')));
  if(!receipt)throw Error('Stato in preparazione non confermato');
  await write('announced',true);
 }
 let pending=await read<Transfer>('ready');
 if(pending&&await runtime.confirm?.(pending)){
  await write('delivered',pending);
  return {...pending.status,reused:true};
 }
 const savedInput=await read<Omit<MaQuindiInput,'now'> & {now:string}>('input');
 const input=savedInput?{...savedInput,now:new Date(savedInput.now)}:await runtime.input();
 if(!savedInput)await write('input',input);
 const chooseAlternative=async(rejected:MaQuindiSkip):Promise<MaQuindiSelection>=>{
  let alternative=await read<MaQuindiSelection>('selection-alternative');
  if(!alternative){
   const requested=await read('selection-alternative-request');
   if(requested){
    const failure=await read<ProviderFailure>('selection-alternative-failure');
    if(await read('selection-alternative-retry')||failure&&(!failure.retryable||!['timeout','transport','rate_limit','transient'].includes(failure.kind)))
     return {state:'absent',code:'review',reason:'Richiesta del tema alternativo non completata; tentativi e ricevute conservati.'};
    await write('selection-alternative-retry',{at:runtime.clock().toISOString(),uncertainCharge:true,request:requested});
   }else await write('selection-alternative-request',{at:runtime.clock().toISOString(),rejected});
   try{alternative=await runtime.selectAlternative!({...input,now:runtime.clock()},rejected);}
   catch(error){await write('selection-alternative-failure',classifyProviderFailure(error));throw error;}
   await write('selection-alternative',alternative);
  }
  return alternative;
 };
 let selection=await read<MaQuindiSelection>('selection');
 if(!selection){selection=await runtime.select(input);await write('selection',selection);}
 let usingAlternative=false;
 if(selection.state==='absent'&&selection.code==='already-explained'&&runtime.selectAlternative){
  selection=await chooseAlternative(selection);usingAlternative=true;
 }
 if(selection.state==='absent')return absent(selection);
 const reviewed=async(draft:MaQuindiDraft,alternative:boolean)=>{
  const checkpoint=alternative?'reviews-alternative':'reviews',scriptSha256=scriptDigest(draft.script);
  let result=await read<MaQuindiReviews>(checkpoint);
  // Older interrupted alternative runs used the original checkpoint name.
  if(!result&&alternative){const legacy=await read<MaQuindiReviews>('reviews');if(legacy?.scriptSha256===scriptSha256)result=legacy;}
  if(!result){result=await runtime.review(draft,input);await write(checkpoint,result);}
  if(result.scriptSha256!==scriptSha256)throw Error('Controlli della rubrica associati a una versione diversa');
  return result;
 };
 const jobFor=(draft:MaQuindiDraft,reviews:MaQuindiReviews):TgJob=>({
  id:sha256(JSON.stringify([maQuindiEpisodeId(daily.date),draft.source,scriptDigest(draft.script)])).slice(0,24),
  date:daily.date,edition:'it',product:maQuindiProduct,state:'needs_review',script:draft.script,research:draft.research,
  audit:reviews.audit,scriptReview:reviews.scriptReview,assets:[],events:[],issues:[],deliveries:[],attempts:0,
  createdAt:input.now.toISOString(),updatedAt:runtime.clock().toISOString(),
 });
 let reviews=await reviewed(selection,usingAlternative);
 const rubricRejected=(value:MaQuindiReviews)=>value.rubric&&(value.rubric.interesting===false||value.rubric.newAnswer===false);
 const checkedAt=Date.parse(reviews.audit.checkedAt);
 if(!usingAlternative&&runtime.selectAlternative&&rubricRejected(reviews)&&Number.isFinite(checkedAt)
  &&checkedAt<=runtime.clock().getTime()+60_000&&factualAuditIsCurrent(jobFor(selection,reviews),new Date(checkedAt))){
  const rejected:MaQuindiSkip={state:'absent',code:reviews.rubric!.newAnswer?'no-angle':'already-explained',
   reason:'La domanda «'+selection.question+'» è stata scartata da B: '+reviews.rubric!.reason};
  const rejection={source:selection.source,question:selection.question,scriptSha256:scriptDigest(selection.script),
   reviewSha256:sha256(JSON.stringify(reviews)),rejected};
  const previous=await read<typeof rejection>('interest-rejection');
  if(previous&&JSON.stringify(previous)!==JSON.stringify(rejection))throw Error('Scarto editoriale della rubrica associato a una versione diversa');
  if(!previous)await write('interest-rejection',rejection);
  selection=await chooseAlternative(rejected);usingAlternative=true;
  if(selection.state==='absent')return absent(selection);
  reviews=await reviewed(selection,true);
 }
 if(rubricRejected(reviews))return absent({state:'absent',code:'review',reason:reviews.rubric!.reason});
 const scriptSha256=scriptDigest(selection.script),job=jobFor(selection,reviews);
 if(!auditIsBound(job,runtime.clock()))return absent({state:'absent',code:'review',reason:[...reviews.audit.issues,...reviews.scriptReview.issues].join('; ')||'A e B non sono positivi sullo stesso copione'});
 const now=runtime.clock;
 let manifest=await read<TgManifest>('timing');
 let assets=await read<TgAsset[]>('assets');
 let report=await read<TgFinalReview>('video-review');
 if(recovery){
  if(!manifest||!assets||!report||skipped?.code!=='review'||skipped.reason!==report.issues.join('; ')
   ||report.checks.publication!==false||!report.issues.every(issue=>issue.startsWith('publication: '))
   ||!finalEvidenceCanBeRechecked({...job,manifest,assets,finalReview:report},now()))
   return absent({state:'absent',code:'review',reason:'Il verbale originale non consente il recupero dei soli metadati'});
  if(!await read('publication-recovery-original'))
   await write('publication-recovery-original',{delivered:recovery,skip:skipped,videoReview:report});
 }
 type Audit=MaQuindiReviews['audit'];
 type FollowUp={initial:Audit;result?:Audit};
 let latestAudit=await read<Audit>('currentness')??reviews.audit;
 let followUp=await read<FollowUp>('currentness-follow-up');
 const current=(at=now())=>scriptReviewIsCurrent(job,at)&&factualAuditIsCurrent({...job,audit:latestAudit},at,reviews.audit);
 const refresh=async()=>{
  if(current())return true;
  if(latestAudit.passed){
   latestAudit=await runtime.freshen(selection,reviews.audit);
   await write('currentness',latestAudit);
  }
  const storyId=selection.source.storyId,findings=latestAudit;
  if(!findings.passed&&findings.scriptSha256===scriptSha256
    &&findings.researchRequired?.length===1&&findings.researchRequired[0]===storyId
    &&findings.freshness?.checks.some(check=>check.storyId===storyId&&(check.status==='unverifiable'||check.latest?.status==='unverifiable'))
    &&!findings.checks?.some(check=>check.status==='unsupported')&&!releaseContentChanged(job,findings)
    &&JSON.stringify(findings)!==JSON.stringify(followUp?.result)){
   if(JSON.stringify(findings)!==JSON.stringify(followUp?.initial)){
    followUp={initial:findings};
    await write('currentness-follow-up',followUp);
   }
   const result=followUp?.result??await runtime.freshen(selection,reviews.audit,findings);
   followUp={initial:findings,result};
   await write('currentness-follow-up',followUp);
   latestAudit=result;
   await write('currentness',latestAudit);
  }
  return current();
 };
 if(!await refresh())return absent({state:'absent',code:'review',reason:latestAudit?.issues.join('; ')||'Attualità della risposta non riconfermata'});
 if(pending)return deliver(pending);
 const reviewCopy=async(copy:MaQuindiCopy,checkpoint:string)=>{
  const inputSha256=maQuindiCopyInputDigest(selection,copy);
  const saved=await read<MaQuindiCopyReview>(checkpoint);
  if(saved){
   if(saved.inputSha256!==inputSha256||maQuindiCopyInputDigest(selection,saved.copy)!==inputSha256)
    throw Error('Verifica dei metadati associata a una versione diversa');
   return saved;
  }
  const verdict={...await runtime.reviewCopy(selection,copy),inputSha256,copy};
  await write(checkpoint,verdict);
  return verdict;
 };
 let publication:MaQuindiCopyReview;
 const repaired=maQuindiCopy(selection,true);
 if(recovery)publication=await reviewCopy(repaired,'publication-repair');
 else{
  const initial=maQuindiCopy(selection);
  publication=await reviewCopy(initial,'publication-review');
  if(!maQuindiCopyIsApproved(selection,publication)&&initial.description!==repaired.description)
   publication=await reviewCopy(repaired,'publication-repair');
 }
 if(!maQuindiCopyIsApproved(selection,publication))
  return absent({state:'absent',code:'review',reason:publication.issues.join('; ')||'Testi di pubblicazione non approvati'});
 if(!manifest){
  try{manifest=await runtime.synthesize(job);}catch(error){
   if(error instanceof TgDurationError)return absent({state:'absent',code:'timing',
    reason:'La voce misurata dura '+error.actualSeconds.toFixed(1)+' secondi. Il copione richiederebbe una nuova approvazione.'});
   throw error;
  }
  await write('timing',manifest);
 }
 job.manifest=manifest;
 if(!finalTimelineIsValid(job))return absent({state:'absent',code:'timing',reason:'Il parlato misurato non coincide con il copione approvato'});
 try{await measuredMaQuindiCut(job,selection);}catch(error){
  if(error instanceof MaQuindiCutError)return absent({state:'absent',code:'timing',reason:error.message});
  throw error;
 }
 if(!assets){assets=await runtime.render(job);await write('assets',assets);}
 job.assets=assets;
 if(!report){report=await runtime.inspect(job,publication);await write('video-review',report);}
 job.finalReview=report;
 if(!recovery&&!finalReviewIsBound(job,now(),Infinity))return absent({state:'absent',code:'review',reason:report.issues.join('; ')||'Verifica dei master assente o non corrispondente'});
 let media;
 try{media=await runtime.files(job,selection,directory);}catch(error){
  if(error instanceof MaQuindiCutError)return absent({state:'absent',code:'timing',reason:error.message});
  throw error;
 }
 if(!await refresh())return absent({state:'absent',code:'review',reason:latestAudit?.issues.join('; ')||'Attualità della risposta non riconfermata'});
 pending=await assemble(daily,job,selection,media,publication,runtime);
 await write('ready',pending);
 return deliver(pending);
}
