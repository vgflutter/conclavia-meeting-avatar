import 'server-only';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import {createHash} from 'node:crypto';
import { jobDirectory, inspectArtifact,writeArtifact } from './artifacts';
import { captionEvidenceIsBound,finalTimelineIsValid,mediaCheckIssues } from './final-review-policy';
import { captionsVtt,findMeasuredCaptionLayout,inspectCaptionText } from './timeline';
import {dailyEditorialQualityEnabled} from './narrative-policy';
import type { TgAsset,TgCaptionEvidence,TgJob, TgMediaCheck } from './types';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import { masterSeconds, naturalDailyClock } from './media-contract';
import {NEWS_SEPARATOR,newsSeparatorsEnabled,newsSeparatorsAreBound} from './news-separator-policy';
import {assertNewsSeparatorAudio} from './news-separators';

const sha256=(value:string)=>createHash('sha256').update(value).digest('hex');
async function measuredCaptionTiming(directory:string){
  const receipt=await readFile(path.join(directory,'word-timings.json'),'utf8');
  const timing=JSON.parse(receipt) as {version?:number;words?:SpeechWord[];sources?:TgCaptionEvidence['timingSources']};
  if(timing.version!==1||!Array.isArray(timing.words)||!Array.isArray(timing.sources))throw Error('Provenienza dei tempi dei sottotitoli non verificabile');
  return {words:timing.words,timingSources:timing.sources,timingSha256:sha256(receipt)};
}
function captionAssetMatches(asset:TgAsset,vtt:string){return asset.bytes===Buffer.byteLength(vtt)&&asset.sha256===sha256(vtt);}

/** Restore or update a recognisable sidecar when reusing the encoded Daily. */
export async function reconcileRenderedCaptions(job:TgJob,signal:AbortSignal){
  const saved=job.assets.find(asset=>asset.name==='captions.vtt'),manifest=job.manifest;
  if(!saved||!manifest||!finalTimelineIsValid(job))throw Error('Pacchetto dei sottotitoli diverso dal copione verificato');
  const directory=jobDirectory(job.id);
  const [vtt,timing]=await Promise.all([
    readFile(path.join(directory,'captions.vtt'),'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;}),
    measuredCaptionTiming(directory),
  ]);
  const expected=captionsVtt(manifest,timing.words);
  const savedMatches=vtt!==undefined&&captionAssetMatches(saved,vtt);
  if(savedMatches&&vtt===expected)return saved;

  const rendered=JSON.parse(await readFile(path.join(directory,'render-profile.json'),'utf8'));
  if(rendered.version!==1||rendered.state!=='video-rendered'||rendered.manifestSha256!==sha256(JSON.stringify(manifest))
    ||rendered.wordTimingsSha256!==sha256(JSON.stringify(timing.words))
    ||job.finalReview?.captions&&job.finalReview.captions.timingSha256!==timing.timingSha256)throw Error('Tempi dei sottotitoli diversi dal render verificato');
  // Recover a missing file or an interrupted write only when the old digest
  // identifies a known layout of these exact measured words.
  if(savedMatches)inspectCaptionText(manifest,timing.words,vtt);
  else if((vtt!==undefined&&vtt!==expected)||!findMeasuredCaptionLayout(manifest,timing.words,candidate=>captionAssetMatches(saved,candidate)))
    throw Error('Sottotitoli diversi dal pacchetto congelato');
  const repaired={...saved,bytes:Buffer.byteLength(expected),sha256:sha256(expected)};
  const assets=job.assets.map(asset=>asset===saved?repaired:asset);
  const proof={...inspectCaptionText(manifest,timing.words,expected),timingSources:timing.timingSources,timingSha256:timing.timingSha256,vttSha256:repaired.sha256};
  if(!captionEvidenceIsBound({...job,assets},proof))throw Error('Prova dei sottotitoli non corrispondente al pacchetto');
  signal.throwIfAborted();
  return vtt===expected?repaired:writeArtifact(job.id,'captions.vtt',expected);
}

/** Bounded binary output; no shell, URLs, or provider calls. */
export function mediaCommand(file: string, args: string[], signal: AbortSignal, maxBytes = 24_000_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
    const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'], signal: deadline });
    const chunks: Buffer[] = []; let bytes = 0, overflow = false;
    child.stdout.on('data', b => { bytes += b.length; if (bytes > maxBytes) { overflow = true; child.kill(); } else chunks.push(b); });
    child.stderr.resume(); child.on('error', error => reject(error.name === 'AbortError' && deadline.aborted ? deadline.reason : error));
    child.on('close', code => code === 0 && !overflow ? resolve(Buffer.concat(chunks)) : reject(new Error('Controllo media interrotto: file non decodificabile o troppo grande')));
  });
}
export function measurePcm(pcm: Buffer) {
  const count = pcm.length / 2;
  if (!count || !Number.isInteger(count)) throw new Error('Traccia audio non decodificabile');
  let power = 0, peak = 0, clipped = 0, first = -1, last = -1;
  for (let i = 0; i < count; i++) {
    const sample = Math.abs(pcm.readInt16LE(i * 2) / 32768);
    power += sample * sample; peak = Math.max(peak, sample); if (sample > .995) clipped++;
    if (sample > .01) { if (first < 0) first = i; last = i; }
  }
  return { rms: Math.sqrt(power / count), peak, clippedRatio: clipped / count,
    leadingSilence: (first < 0 ? count : first) / 16000, trailingSilence: (last < 0 ? count : count - last - 1) / 16000 };
}
export function reviewSampleTimes(job: TgJob) {
  const cues = job.manifest?.cues ?? [];
  // Cover beginning, middle and end plus story/mood transitions. Max six per format.
  const times = [1, masterSeconds(job) / 2, masterSeconds(job) - 3];
  for (let i = 1; i < cues.length && times.length < 6; i++) {
    if (cues[i].storyId !== cues[i - 1].storyId || cues[i].mood !== cues[i - 1].mood) times.push(cues[i].start + .7);
  }
  return [...new Set(times.filter(t => Number.isFinite(t) && t >= 0 && t < masterSeconds(job)).map(t => Math.round(t * 100) / 100))].sort((a, b) => a - b);
}
export async function inspectFinalMedia(job: TgJob, signal: AbortSignal, options:{bundle:boolean;candidateCaptions?:string}={bundle:true}) {
  const current=dailyEditorialQualityEnabled(job.product,job.date);
  let separatorReference:Buffer|undefined;
  if(newsSeparatorsEnabled(job.product,job.date)){
    if(!job.manifest||!newsSeparatorsAreBound(job.manifest))throw Error('Stacchi fra notizie mancanti o non conformi: revisione finale fermata');
    if(createHash('sha256').update(await readFile(path.resolve(NEWS_SEPARATOR.file))).digest('hex')!==NEWS_SEPARATOR.sha256)throw Error('Suono approvato mancante o alterato');
    separatorReference=await mediaCommand('ffmpeg',['-v','error','-i',path.resolve(NEWS_SEPARATOR.file),'-ar','16000','-ac','1','-f','s16le','pipe:1'],signal,100000);
  }
  let captions:TgCaptionEvidence|undefined;
  let captionVtt:string|undefined;
  for (const asset of job.assets) {
    const candidate=asset.name==='captions.vtt'?options.candidateCaptions:undefined;
    const actual=candidate===undefined?await inspectArtifact(job.id,asset.name)
      :{bytes:Buffer.byteLength(candidate),sha256:createHash('sha256').update(candidate).digest('hex')};
    if (actual.bytes !== asset.bytes || actual.sha256 !== asset.sha256) throw new Error('Media cambiati prima della revisione finale');
  }
  if(options.bundle){
    if(!job.manifest||!['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'].every(name=>job.assets.some(a=>a.name===name)))throw new Error('Pacchetto finale incompleto');
    const vtt=options.candidateCaptions??await readFile(path.join(jobDirectory(job.id),'captions.vtt'),'utf8');
    if(current){
      const timing=await measuredCaptionTiming(jobDirectory(job.id));
      captions={...inspectCaptionText(job.manifest,timing.words,vtt),timingSources:timing.timingSources,timingSha256:timing.timingSha256,vttSha256:sha256(vtt)};
      if(!captionEvidenceIsBound(job,captions))throw Error('Prova dei sottotitoli incompleta o non corrispondente al pacchetto');
      captionVtt=vtt;
    }else if(vtt!==captionsVtt(job.manifest))throw new Error('Sottotitoli non corrispondenti alla timeline');
    const manifest=await readFile(path.join(jobDirectory(job.id),'manifest.json'),'utf8');
    if(JSON.stringify(JSON.parse(manifest))!==JSON.stringify(job.manifest))throw new Error('Manifest del pacchetto non corrispondente alla timeline');
  }
  const media: TgMediaCheck[] = [], frames: { format: 'landscape' | 'portrait'; at: number; data: string }[] = [];
  if(separatorReference&&options.bundle){
    const mp3=await mediaCommand('ffmpeg',['-v','error','-xerror','-i',path.join(jobDirectory(job.id),'audio.mp3'),'-ac','1','-ar','16000','-f','s16le','pipe:1'],signal);
    assertNewsSeparatorAudio(mp3,separatorReference,16000,job.manifest!);
  }
  for (const format of ['landscape', 'portrait'] as const) {
    const file = path.join(jobDirectory(job.id), `${format}.mp4`);
    const probe = JSON.parse((await mediaCommand('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], signal, 200000)).toString());
    const video = probe.streams?.find((s: { codec_type: string }) => s.codec_type === 'video');
    if (!video || !probe.streams?.some((s: { codec_type: string }) => s.codec_type === 'audio')) throw new Error(`Video o audio ${format} mancanti`);
    const pcm = await mediaCommand('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'], signal);
    if(separatorReference)assertNewsSeparatorAudio(pcm,separatorReference,16000,job.manifest!);
    if (Math.abs(pcm.length / 32000 - masterSeconds(job)) > .2) throw new Error(`Traccia audio ${format} incompleta`);
    await mediaCommand('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-map', '0:v:0', '-an', '-f', 'null', '-'], signal, 1000);
    const rate=String(video.avg_frame_rate).split('/').map(Number);
    const audioSha256=createHash('sha256').update(pcm).digest('hex');
    if(current&&media[0]?.audioSha256&&media[0].audioSha256!==audioSha256)throw Error('Le due versioni video contengono tracce vocali diverse');
    media.push({ format, width: Number(video.width), height: Number(video.height), seconds: Number(probe.format?.duration), fps:rate[0]/rate[1], ...measurePcm(pcm),...(current?{audioSha256}:{}) });
    for (const at of reviewSampleTimes(job)) {
      const data = await mediaCommand('ffmpeg', ['-v', 'error', '-xerror', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1'], signal, 1200000);
      if (data.length < 1000) throw new Error('Fotogramma finale non disponibile');
      frames.push({ format, at, data: data.toString('base64') });
    }
  }
  const issues = mediaCheckIssues(media, masterSeconds(job),naturalDailyClock(job.product));
  if (issues.length) throw new Error(issues.join('; '));
  return { media, frames, ...(captions?{captions,captionVtt}:{}) };
}
