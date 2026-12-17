import { createHash } from 'node:crypto';
import { sentenceDigest } from './editorial';
import type { TgCaptionEvidence,TgFinalAssessment,TgFinalReview, TgJob, TgMediaCheck } from './types';
import { masterSeconds, naturalDailyClock, validMasterClock } from './media-contract';
import {dailyEditorialQualityEnabled} from './narrative-policy';
import {publicationCopy,publicationSummaryIsPreserved} from './presentation';
import {PCM_TERMINAL_FROM,PCM_TERMINAL_SOURCE} from './speech-plan';
import {dailySiteProduct,localEditionDate} from './schedule';

export const FINAL_REVIEW_CHECKS = ['visual', 'headlines', 'captions', 'emotion', 'publication'] as const;
export type LocalFinalAssessments=Partial<Record<'captions'|'publication',TgFinalAssessment>>;
export function modelReviewChecks(local:LocalFinalAssessments){
  return FINAL_REVIEW_CHECKS.filter(key=>!Object.hasOwn(local,key));
}
export function finalTimelineIsValid(job: TgJob) {
  const manifest=job.manifest;
  return Boolean(job.script&&manifest&&!manifest.demo&&validMasterClock(job.product,manifest)&&manifest.date===job.date
    &&manifest.product.edition===job.edition&&manifest.cues.length===job.script.sentences.length&&manifest.cues.length>0
    &&sentenceDigest(manifest.cues)===sentenceDigest(job.script.sentences)
    &&manifest.cues.every((cue,i)=>Number.isFinite(cue.start)&&Number.isFinite(cue.end)&&cue.start>=0&&cue.end>cue.start
      &&cue.end<=manifest.seconds&&(!i||cue.start>=manifest.cues[i-1].end-.01)));
}
export function finalReviewInputDigest(job: TgJob) {
  return createHash('sha256').update(JSON.stringify({
    version: 1, product: job.product, date: job.date, script: job.script, audit: job.audit, scriptReview:job.scriptReview,
    manifest: job.manifest,
    assets: [...job.assets].sort((a, b) => a.name.localeCompare(b.name)),
    ...(dailyEditorialQualityEnabled(job.product,job.date)?{reviewContract:'listening-v1',publication:job.product.platforms.map(platform=>({platform,...publicationCopy(job,platform)}))}:{}),
  })).digest('hex');
}
export function mediaCheckIssues(media: TgMediaCheck[], seconds: number, requireDaily=false) {
  const issues: string[] = [];
  for (const format of ['landscape', 'portrait'] as const) {
    const m = media.find(m => m.format === format);
    if (!m || media.filter(m => m.format === format).length !== 1) { issues.push(`Controllo media ${format} mancante`); continue; }
    const values = [m.width, m.height, m.seconds, m.rms, m.peak, m.clippedRatio, m.leadingSilence, m.trailingSilence];
    if (!values.every(Number.isFinite) || values.some(v => v < 0)) { issues.push(`Misure media ${format} non valide`); continue; }
    const expected = format === 'landscape' ? 16 / 9 : 9 / 16;
    if (Math.min(m.width, m.height) < 720 || Math.abs(m.width / m.height - expected) > .01) issues.push(`Formato video ${format} non valido`);
    if (Math.abs(m.seconds - seconds) > .1) issues.push(`Minutaggio ${format} non conforme`);
    if(requireDaily&&(m.width!==(format==='landscape'?1920:1080)||m.height!==(format==='landscape'?1080:1920)||m.fps!==50))issues.push(`Master ${format} deve essere nativo Full HD a 50 fps`);
    if (m.rms < .004 || m.peak < .02) issues.push(`Audio ${format} assente o troppo basso`);
    if (m.clippedRatio > .001) issues.push(`Audio ${format} con distorsione`);
    if (m.leadingSilence > 3 || m.trailingSilence > 4) issues.push(`Silenzio eccessivo nel video ${format}`);
  }
  return issues;
}
/** A model verdict cannot replace the local sidecar/text/timing prerequisites. */
export function captionEvidenceIsBound(job:TgJob,caption:TgCaptionEvidence|undefined){
  const copy=job.script?.sentences.map(s=>s.text).join(' ').normalize('NFC').replace(/\s+/gu,' ').trim();
  return Boolean(caption&&copy&&caption.mode==='separate-webvtt'&&caption.textVerified===true&&caption.timingVerified===true
    &&caption.words===copy.split(' ').length&&[caption.cues,caption.measuredAnchors,caption.maxLines,caption.maxLineCharacters].every(n=>Number.isInteger(n)&&n>0)
    &&caption.maxLines<=2&&caption.maxLineCharacters<=42&&/^[a-f0-9]{64}$/u.test(caption.timingSha256)&&/^[a-f0-9]{64}$/u.test(caption.vttSha256)
    &&caption.vttSha256===job.assets.find(a=>a.name==='captions.vtt')?.sha256&&Array.isArray(caption.timingSources)&&caption.timingSources.length>0
    &&caption.timingSources.every(s=>['elevenlabs-native-characters','whisper-1-verified-anchors','elevenlabs-native-characters+whisper-1-verified-anchors'].includes(s)
      || (job.edition==='it' && job.product.automatic && dailySiteProduct(job.product) && (
        s==='elevenlabs-native-characters+local-whisper-verified-tail' && job.date>='2026-12-15' ||
        s===PCM_TERMINAL_SOURCE && job.date>=PCM_TERMINAL_FROM)))
    &&Array.isArray(caption.samples)&&caption.samples.length>0&&caption.samples.every(s=>s&&typeof s.text==='string'&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&s.end<=masterSeconds(job)+.02&&s.text.trim()&&copy.includes(s.text.normalize('NFC').replace(/\s+/gu,' ').trim())));
}
function finalReviewEvidenceIsBound(job:TgJob,report:TgFinalReview,now:Date,maxAge=6*3600000){
  const checked = Date.parse(report.checkedAt);
  if(dailyEditorialQualityEnabled(job.product,job.date)){
    const audio=report.media.map(m=>m.audioSha256);
    if(!captionEvidenceIsBound(job,report.captions)
      ||audio.length!==2||audio.some(hash=>!hash||!/^[a-f0-9]{64}$/u.test(hash))||audio[0]!==audio[1])return false;
  }
  if(report.publicationReview==='checked-copy'&&report.checks.publication!==publicationSummaryIsPreserved(job))return false;
  return finalTimelineIsValid(job)&&report.version===1
    && Number.isFinite(checked) && checked <= now.getTime() + 60000 && now.getTime() - checked < maxAge
    && report.inputSha256 === finalReviewInputDigest(job)
    && !mediaCheckIssues(report.media, masterSeconds(job),naturalDailyClock(job.product)).length
    && ['landscape', 'portrait'].every(format => report.samples.filter(s => s.format === format && Number.isFinite(s.at) && s.at >= 0 && s.at < masterSeconds(job)).length >= 3);
}
function finalCheckPassed(report:TgFinalReview,key:typeof FINAL_REVIEW_CHECKS[number]){
  const check=report.assessments?.[key];
  return report.checks[key]===true&&check?.status==='passed'&&Array.isArray(check.findings)&&!check.findings.length;
}
export function finalReviewIsBound(job:TgJob,now=new Date(),maxAge=6*3600000){
  const report=job.finalReview,structured=dailyEditorialQualityEnabled(job.product,job.date);
  return Boolean(report?.passed&&!report.issues.length&&FINAL_REVIEW_CHECKS.every(key=>structured?finalCheckPassed(report,key):report.checks[key]===true)
    &&finalReviewEvidenceIsBound(job,report,now,maxAge));
}
/** A same-day automatic Daily can retain its original positive media proof.
 * This checks frozen inputs, not whether the news is still current: release
 * must separately pass publicationAuditIsCurrent with current evidence. */
export function releaseVideoIsBound(job:TgJob,now=new Date()){
  const reusable=dailySiteProduct(job.product)&&job.edition==='it'&&job.product.automatic
    &&job.product.programme!=='ma-quindi'&&job.product.productionMode!=='editorial'
    &&job.product.textReviewMode!=='manual'&&!job.textApproval&&!job.privateEditorial
    &&!job.manifest?.historicalRehearsal&&!job.manifest?.demo
    &&job.date===localEditionDate(now,job.product.timezone);
  return finalReviewIsBound(job,now,reusable?Infinity:6*3600000);
}
/** Recheck bound media after a copy finding or a sidecar issue. */
export function finalEvidenceCanBeRechecked(job:TgJob,now=new Date(),repairCaptions=false){
  const report=job.finalReview;
  if(!dailyEditorialQualityEnabled(job.product,job.date)||!report||report.passed||!report.issues.length)return false;
  if(repairCaptions&&report.assessments?.captions.status!=='failed')return false;
  const findings:string[]=[];
  for(const key of FINAL_REVIEW_CHECKS){
    if(finalCheckPassed(report,key))continue;
    const assessment=report.assessments?.[key];
    const eligible=key==='publication'&&assessment?.status==='failed'
      ||key==='captions'&&(assessment?.status==='inconclusive'||repairCaptions&&assessment?.status==='failed');
    if(!eligible||report.checks[key]!==false||!assessment?.findings.length)return false;
    findings.push(...assessment.findings.map(finding=>`${key}: ${finding}`));
  }
  return JSON.stringify(report.issues)===JSON.stringify(findings)&&finalReviewEvidenceIsBound(job,report,now);
}
export function validateFinalReview(value: unknown,structured=false,local:LocalFinalAssessments={}): Pick<TgFinalReview, 'checks' | 'issues' | 'summary' | 'passed'|'assessments'> {
  if(structured){
    const requested=modelReviewChecks(local);
    const raw=value as {assessments?:Record<string,{status?:unknown;findings?:unknown}>}|null;
    if(!raw||Object.keys(raw).length!==1||!raw.assessments||Object.keys(raw.assessments).length!==requested.length
      ||requested.some(k=>{const a=raw.assessments![k];return !a||Object.keys(a).length!==2||!['passed','failed','inconclusive'].includes(String(a.status))||!Array.isArray(a.findings)||a.findings.length>2||a.findings.some(f=>typeof f!=='string'||!f.trim()||f.length>500);}))throw Error('Esito strutturato del revisore finale non valido');
    const assessments=Object.fromEntries(FINAL_REVIEW_CHECKS.map(k=>{
      const verified=k==='captions'||k==='publication'?local[k]:undefined;
      if(verified)return [k,verified];
      const a=raw.assessments![k],findings=[...(a.findings as string[])],status=a.status as TgFinalAssessment['status'];
      // A positive label cannot conceal substantive findings. No keyword or
      // sentiment heuristic, automatic retry, or promotion to harmless advice.
      return [k,{status:status==='passed'&&findings.length?'inconclusive':status,findings:status!=='passed'&&!findings.length?['Controllo negativo o inconclusivo senza motivazione verificabile']:findings,...(status==='passed'&&findings.length?{reportedStatus:'passed' as const}:{})}];
    })) as Record<typeof FINAL_REVIEW_CHECKS[number],TgFinalAssessment>;
    const checks=Object.fromEntries(FINAL_REVIEW_CHECKS.map(k=>[k,assessments[k].status==='passed'])) as TgFinalReview['checks'];
    const issues=FINAL_REVIEW_CHECKS.flatMap(k=>assessments[k].findings.map(f=>`${k}: ${f}`));
    const passed=FINAL_REVIEW_CHECKS.every(k=>checks[k])&&!issues.length;
    return {checks,issues,assessments,passed,summary:'Controllati soltanto i fotogrammi campionati nei due formati, il copione, i sottotitoli separati e le misure tecniche; nessun ascolto o visione integrale. '+(passed?'Nessun rilievo nei controlli effettuati.':'Rilievi: '+FINAL_REVIEW_CHECKS.filter(k=>!checks[k]).join(', ')+'.')};
  }
  const raw = value as { checks?: Record<string, unknown>; issues?: unknown; summary?: unknown } | null;
  if (!raw || !raw.checks || !FINAL_REVIEW_CHECKS.every(k => typeof raw.checks![k] === 'boolean')
    || !Array.isArray(raw.issues) || raw.issues.length > 12 || raw.issues.some(x => typeof x !== 'string' || x.length > 500)
    || typeof raw.summary !== 'string' || !raw.summary.trim() || raw.summary.length > 1500) throw new Error('Esito del revisore finale non valido');
  const checks = Object.fromEntries(FINAL_REVIEW_CHECKS.map(key => [key, raw.checks![key]])) as TgFinalReview['checks'];
  const issues = raw.issues as string[];
  if (FINAL_REVIEW_CHECKS.some(key => !checks[key]) && !issues.length) issues.push('Il revisore AI non ha superato tutti i controlli finali');
  return { checks, issues, summary: raw.summary, passed: !issues.length && FINAL_REVIEW_CHECKS.every(k => checks[k]) };
}
