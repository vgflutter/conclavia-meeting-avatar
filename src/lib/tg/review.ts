import { createHash } from 'node:crypto';
import { dailyCopyIssues, dailySummaryIssues, requireDailyCoverage, scriptDigest } from './editorial';
import { localEditionDate } from './config';
import { publicationCopy, TG_REVIEW_CHECKS } from './presentation';
import { finalReviewIsBound,releaseVideoIsBound,finalTimelineIsValid } from './final-review-policy';
import { documentaryReleaseEnabled,freshnessIsCurrent } from './freshness';
import { dailyScopedReviewEnabled,editionSlot,slotHasClosed,sourceBasedDailyProduct } from './schedule';
import {scriptReviewIsCurrent} from './script-review';
import type { TgAudit,TgJob,TgPlatform,TgPublicationPlan,TgPublishedEdition,TgReview } from './types';
import { masterSeconds, naturalDailyClock, validMasterClock } from './media-contract';
import { dailyScriptDepthIssues } from './script-depth';
import {DAILY_SITE_ORIGIN,siteEditionPath} from './site-contract';
import {releaseAuditCandidate} from './release-freshness';

function reviewDestinations(job:TgJob,plan:TgPublicationPlan,env:Record<string,string|undefined>){
 return job.product.siteFirst?{website:DAILY_SITE_ORIGIN+siteEditionPath(job.edition,job.date)}:Object.fromEntries(plan.platforms.map(p=>[p,channelDestination(job.edition,p,env)]));
}

export const AUDIT_MAX_AGE_MS = 6 * 3600000;
export function factualAuditIsCurrent(job: TgJob, now = new Date(),baseline?:TgAudit) {
  if (!job.research || !job.script) return false;
  if(dailyScriptDepthIssues(job.product,job.script).length)return false;
  try { requireDailyCoverage(job.product, job.research, job.script); }
  catch { return false; }
  const checked = Date.parse(job.audit?.checkedAt ?? '');
  return Boolean(freshnessIsCurrent(job,now,undefined,baseline) && job.script && !dailyCopyIssues(job.script,dailyScopedReviewEnabled(job.product,job.date)).length && !dailySummaryIssues(job.script).length && job.audit?.passed && !job.audit.issues.length && job.audit.scriptSha256 === scriptDigest(job.script)
    && Number.isFinite(checked) && checked <= now.getTime() + 60000 && now.getTime() - checked < AUDIT_MAX_AGE_MS);
}
export function auditIsCurrent(job:TgJob,now=new Date()){
  return factualAuditIsCurrent(job,now)&&scriptReviewIsCurrent(job,now);
}
/** Release currentness is separate from the immutable text/media verdicts. */
export function publicationAuditIsCurrent(job:TgJob,now=new Date(),history?:TgPublishedEdition[]){
 if(job.releaseFreshness?.scriptSha256=== (job.script&&scriptDigest(job.script))){
  const refreshed=releaseAuditCandidate(job);
  const baseline=documentaryReleaseEnabled(job.product,job.date)?job.audit:undefined;
  return Boolean(refreshed&&auditIsBound({...job,issues:[]},now,history)&&factualAuditIsCurrent(refreshed,now,baseline));
 }
 return auditIsCurrent(job,now)&&freshnessIsCurrent(job,now,history);
}
/** A completed verdict certifies its frozen inputs at its ORIGINAL check time.
 * Receipt TTLs still apply when judging news again or releasing it publicly. */
export function auditIsBound(job:TgJob,now=new Date(),history?:TgPublishedEdition[]){
  const a=Date.parse(job.audit?.checkedAt??''),b=Date.parse(job.scriptReview?.checkedAt??'');
  return !job.issues.length&&Number.isFinite(a)&&Number.isFinite(b)&&a<=now.getTime()+60000&&b<=now.getTime()+60000
    &&factualAuditIsCurrent(job,new Date(a))&&scriptReviewIsCurrent(job,new Date(b))
    &&(!history||freshnessIsCurrent(job,new Date(a),history));
}
export function channelDestination(edition: TgJob['edition'], platform: TgPlatform, env: Record<string,string|undefined> = process.env) {
  const prefix = edition === 'it' ? 'TG_IT_' : 'TG_WORLD_';
  if (platform === 'youtube') return env[prefix + 'YOUTUBE_CHANNEL_ID'] || '';
  if (platform === 'instagram') return env[prefix + 'INSTAGRAM_ACCOUNT_ID'] || '';
  if (platform === 'tiktok') return env[prefix + 'METRICOOL_BLOG_ID'] && env[prefix + 'TIKTOK_USERNAME']
    ? `${env[prefix + 'METRICOOL_BLOG_ID']}/@${env[prefix + 'TIKTOK_USERNAME']!.replace(/^@/u, '')}` : '';
  if(!env[prefix+'SPOTIFY_SHOW_ID']||!env.TG_SPOTIFY_PARTNER_URL)return '';
  try{const url=new URL(env.TG_SPOTIFY_PARTNER_URL);if(url.protocol!=='https:'||url.username||url.password)return '';return `${url.origin}${url.pathname}|${env[prefix+'SPOTIFY_SHOW_ID']}`;}catch{return '';}
}
export function publicationDigest(job: TgJob, plan: TgPublicationPlan, destinations: TgReview['destinations']) {
  return createHash('sha256').update(JSON.stringify({
    edition: job.edition, date: job.date, product: job.product, script: job.script && scriptDigest(job.script),
    audit: job.audit, scriptReview:job.scriptReview, research:job.research,
    assets: [...job.assets].sort((a,b) => a.name.localeCompare(b.name)).map(a => ({name:a.name,sha:a.sha256,bytes:a.bytes,duration:a.duration})),
    plan, destinations, finalReview: job.finalReview,...(job.releaseFreshness?{releaseFreshness:job.releaseFreshness}:{}), copy: (job.product.siteFirst?job.product.platforms:plan.platforms).map(p => ({platform:p,...publicationCopy(job,p)})),
  })).digest('hex');
}
export function approvalIsBound(job: TgJob, env: Record<string,string|undefined> = process.env, now = new Date()) {
  if(job.privateEditorial)return false;
  if(job.manifest?.historicalRehearsal||job.manifest?.demo)return false;
  if(job.product.productionMode==='editorial')return false;
  if (!job.approvedAt || job.review?.decision !== 'approved' || !job.publicationPlan || !job.review.bundleSha256) return false;
  if(job.review.mode==='source-based'){
    if(!sourceBasedMediaIsBound(job,now)||job.review.checks.sources!==true||job.review.checks.mediaIntegrity!==true
      ||Object.keys(job.review.checks).sort().join(',')!=='mediaIntegrity,sources'||job.approvedAt!==job.review.at||job.approvedAt!==job.publicationPlan.scheduledAt
      ||!Number.isFinite(Date.parse(job.approvedAt))||Date.parse(job.approvedAt)>now.getTime()+60000)return false;
  }else if(sourceBasedDailyProduct(job.product)||(job.review.mode === 'ai' ? !job.product.automatic || !finalReviewIsBound(job, now, Infinity) : !Object.keys(TG_REVIEW_CHECKS).every(key => job.review?.checks[key] === true)))return false;
  if(Boolean(job.product.siteFirst)!==(job.review.scope==='website')||job.product.siteFirst&&job.publicationPlan.platforms.length)return false;
  const destinations = reviewDestinations(job,job.publicationPlan,env);
  return Object.values(destinations).every(Boolean)
    && JSON.stringify(destinations) === JSON.stringify(job.review.destinations)
    && publicationDigest(job,job.publicationPlan,destinations) === job.review.bundleSha256;
}
export function parsePublicationPlan(value: unknown, job: TgJob, now = new Date()): TgPublicationPlan {
  const p = value as TgPublicationPlan;
  if (!p || !Array.isArray(p.platforms) || !p.platforms.length || new Set(p.platforms).size !== p.platforms.length
    || p.platforms.some(x => !job.product.platforms.includes(x))) throw new Error('Seleziona almeno un canale previsto per questa edizione');
  const at = Date.parse(p.scheduledAt);
  if (!Number.isFinite(at) || at < now.getTime() - 60000 || at >= Date.parse(job.audit?.checkedAt ?? '') + AUDIT_MAX_AGE_MS
    || !freshnessIsCurrent(job,new Date(at))
    || localEditionDate(new Date(at),job.product.timezone) !== job.date || localEditionDate(now,job.product.timezone) !== job.date)
    throw new Error('Scegli un’uscita di oggi entro la validità del controllo di attualità');
  return {platforms:[...p.platforms].sort(),scheduledAt:new Date(at).toISOString()};
}
function requireMediaBundle(job: TgJob) {
  if(job.privateEditorial)throw Error('Prova editoriale privata: media e pubblicazione vietati');
  if(job.manifest?.historicalRehearsal||job.manifest?.demo)throw new Error('Prova privata/storica: pubblicazione vietata');
  if(job.product.productionMode==='editorial')throw new Error('Modalità solo redazione: nessuna approvazione dei media o pubblicazione');
  if(naturalDailyClock(job.product)&&!validMasterClock(job.product,job.manifest))throw new Error('Standard del master non verificato');
  for (const name of ['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json']) {
    const a = job.assets.find(a => a.name === name);
    if (!a || a.bytes <= 0 || !/^[a-f\d]{64}$/u.test(a.sha256)) throw new Error('Pacchetto video incompleto');
    if (name.endsWith('.mp4') && (!Number.isFinite(a.duration) || Math.abs(a.duration! - masterSeconds(job)) > .1)) throw new Error('Durata video non verificata');
  }
}
/** Deterministic package integrity, never an independent factual/editorial verdict. */
export function sourceBasedMediaIsBound(job:TgJob,now=new Date()){
  if(!sourceBasedDailyProduct(job.product)||job.privateEditorial||job.manifest?.historicalRehearsal||job.manifest?.demo
    ||!['rendering','reviewing','ready','publishing','published'].includes(job.state)||job.issues.length||!job.research||!job.script||!job.manifest
    ||localEditionDate(now,job.product.timezone)!==job.date||JSON.stringify(job.manifest.product)!==JSON.stringify(job.product)||!finalTimelineIsValid(job))return false;
  const collected=Date.parse(job.research.collectedAt),news=job.script.sentences.filter(s=>s.storyId!=='intro'&&s.storyId!=='outro');
  if(!Number.isFinite(collected)||collected>now.getTime()+60000||!news.length||news.some(s=>!s.sourceIds.length||s.sourceIds.some(id=>{
    const sources=job.research!.sources.filter(source=>source.id===id);if(sources.length!==1)return true;
    try{const url=new URL(sources[0].url);return url.protocol!=='https:'||!!url.username||!!url.password;}catch{return true;}
  })))return false;
  const names=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'],manifest=JSON.stringify(job.manifest);
  if(job.assets.length!==names.length||names.some(name=>job.assets.filter(a=>a.name===name).length!==1)
    ||job.assets.some(a=>!Number.isSafeInteger(a.bytes)||a.bytes<=0||a.bytes>1500000000||!/^[a-f\d]{64}$/u.test(a.sha256)
      ||(a.name.endsWith('.mp4')||a.duration!==undefined)&&(!Number.isFinite(a.duration)||Math.abs(a.duration!-job.manifest!.seconds)>.1)))return false;
  const asset=job.assets.find(a=>a.name==='manifest.json')!;
  return asset.bytes===Buffer.byteLength(manifest)&&asset.sha256===createHash('sha256').update(manifest).digest('hex');
}
export function createSourceBasedApproval(job:TgJob,now=new Date()){
  if(!sourceBasedMediaIsBound(job,now))throw Error('Pacchetto Daily basato sulle fonti non integro o non ammissibile');
  const slot=editionSlot(job.product,job.date);
  if(now.getTime()<Date.parse(slot.prepareAt)||slotHasClosed(slot,now))throw Error('Edizione fuori dalla finestra di produzione');
  const publicationPlan:TgPublicationPlan={platforms:[],scheduledAt:now.toISOString()},destinations=reviewDestinations(job,publicationPlan,{});
  const review:TgReview={mode:'source-based',scope:'website',decision:'approved',reviewer:'Daily · produzione basata sulle fonti',at:now.toISOString(),
    note:'Copione prodotto dalle fonti raccolte; integrità tecnica verificata senza revisione AI indipendente.',checks:{sources:true,mediaIntegrity:true},destinations};
  review.bundleSha256=publicationDigest(job,publicationPlan,destinations);
  return {review,publicationPlan,approvedAt:now.toISOString()};
}
export function createEditorialApproval(job: TgJob, input: {reviewer?: unknown; note?: unknown; checks?: unknown; plan?: unknown}, now = new Date(), env: Record<string,string|undefined> = process.env) {
  if(job.privateEditorial)throw Error('Prova editoriale privata: approvazione media e pubblicazione vietate');
  if(job.product.automatic)throw new Error('Edizione autonoma: richiedi una nuova revisione AI, senza sostituirla con un’approvazione umana');
  if (job.state !== 'needs_review' || !auditIsCurrent(job,now)) throw new Error('Serve una verifica attuale, positiva e corrispondente al copione');
  requireMediaBundle(job);
  const checks = input.checks as Record<string,boolean> | undefined;
  if (!checks || !Object.keys(TG_REVIEW_CHECKS).every(key => checks[key] === true)) throw new Error('Completa tutti i controlli editoriali');
  if (typeof input.reviewer !== 'string' || input.reviewer.trim().length < 2 || input.reviewer.length > 80) throw new Error('Indica il nome del revisore');
  if (input.note !== undefined && (typeof input.note !== 'string' || input.note.length > 1000)) throw new Error('Nota editoriale non valida');
  const plan = parsePublicationPlan(input.plan,job,now);
  const destinations = Object.fromEntries(plan.platforms.map(p => [p,channelDestination(job.edition,p,env)]));
  if (!Object.values(destinations).every(Boolean)) throw new Error('Configura la destinazione dei canali selezionati prima di approvare');
  const review: TgReview = {decision:'approved',reviewer:input.reviewer.trim(),at:now.toISOString(),note:typeof input.note==='string'?input.note.trim():'',checks:Object.fromEntries(Object.keys(TG_REVIEW_CHECKS).map(key=>[key,true])),destinations};
  review.bundleSha256 = publicationDigest(job,plan,destinations);
  return {review,publicationPlan:plan,approvedAt:now.toISOString()};
}
/** Machine approval is a distinct provenance, never fabricated human checklist attestations. */
export function createAiApproval(job: TgJob, now = new Date(), env: Record<string, string | undefined> = process.env,{reuseCheckedVideo=true}:{reuseCheckedVideo?:boolean}={}) {
  if(sourceBasedDailyProduct(job.product))throw Error('Il Daily basato sulle fonti non richiede né attesta una revisione AI indipendente');
  if(job.privateEditorial)throw Error('Prova editoriale privata: approvazione media e pubblicazione vietate');
  if(!publicationAuditIsCurrent(job,now))throw new Error('Verifica di attualità al rilascio assente, scaduta, negativa o non corrispondente al copione');
  if (!job.product.automatic || !(reuseCheckedVideo?releaseVideoIsBound(job,now):finalReviewIsBound(job,now))) throw new Error('Revisione AI finale assente, scaduta o non corrispondente ai media');
  requireMediaBundle(job);
  const slot = editionSlot(job.product, job.date), at = slot.scheduledAt?Math.max(Date.parse(slot.scheduledAt),now.getTime()):now.getTime();
  if (now.getTime() < Date.parse(slot.prepareAt) || slotHasClosed(slot,new Date(at))
    || !publicationAuditIsCurrent(job,new Date(at))) throw new Error('Finestra o verifica di attualità al rilascio non valida');
  const plan = { platforms: job.product.siteFirst?[]:[...job.product.platforms].sort(), scheduledAt: new Date(at).toISOString() };
  const destinations = reviewDestinations(job,plan,env);
  if (!Object.values(destinations).every(Boolean)) throw new Error('Destinazioni non configurate: edizione AI non programmata');
  const review: TgReview = { mode: 'ai', ...(job.product.siteFirst?{scope:'website' as const}:{}), decision: 'approved', reviewer: 'Daily · revisore AI indipendente', at: now.toISOString(),
    note: job.finalReview!.summary, checks: { ...job.finalReview!.checks }, destinations };
  review.bundleSha256 = publicationDigest(job, plan, destinations);
  return { review, publicationPlan: plan, approvedAt: now.toISOString() };
}

/** Operator confirmation releases a checked website package, never replaces AI verdicts. */
export function createConfirmedAiApproval(job:TgJob,input:{confirmed?:unknown;reviewer?:unknown;scriptSha256?:unknown;finalReviewInputSha256?:unknown},now=new Date(),env:Record<string,string|undefined>=process.env){
  if(job.state!=='needs_review'||!job.product.siteFirst||!job.product.automatic||job.approvedAt||job.sitePublication)throw Error('Pacchetto non in attesa di conferma per il sito');
  if(input.confirmed!==true||typeof input.reviewer!=='string'||input.reviewer.trim().length<2||input.reviewer.length>80)throw Error('Indica il revisore e conferma di aver controllato entrambi i video');
  if(!job.script||input.scriptSha256!==scriptDigest(job.script)||!job.finalReview||input.finalReviewInputSha256!==job.finalReview.inputSha256)throw Error('Il pacchetto è cambiato: aggiorna la pagina prima di confermare');
  const approval=createAiApproval(job,now,env,{reuseCheckedVideo:false});
  approval.review.note=`Conferma manuale di ${input.reviewer.trim()} sui due formati. Controllo finale AI: ${approval.review.note}`.slice(0,1000);
  return approval;
}
