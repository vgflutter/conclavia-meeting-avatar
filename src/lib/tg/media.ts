import 'server-only';
import {minimumDailySeconds} from './editorial-profile';
import { spawn } from 'node:child_process';
import {observeDailyEncoder,shutdownDailyEncoder,waitForEncoderDrain} from './encoder-shutdown';
import { writeFile, readFile, rename, mkdir } from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import { inworldSpeechResponse } from '@conclavia/avatar-kit/speech/server';
import { readSpeechLines, SPEECH_SAMPLE_RATE, alignSpeechSegments, type SpeechFrame, type SpeechWord, type SpeechPhone } from '@conclavia/avatar-kit/speech';
import { buildAudioLipSync } from '@conclavia/avatar-kit/speech';
import { jobDirectory, inspectArtifact, writeArtifact } from './artifacts';
import {readRenderBundleCache,writeRenderBundleReceipt} from './render-bundle-cache';
import {completeDailyVideos,readVideo,recordVideo,renderInputBinding,type DailyVideoFormat} from './render-format-cache';
import {renderWatchdog,renderWatchdogEnabled} from './render-watchdog';
import { captionsVtt } from './timeline';
import {tgSpeechPlan,directedTgPassage,tgSpeechPassages} from './speech-plan';
import type { TgAsset, TgCue, TgManifest, TgProduct, TgResearch, TgScript } from './types';
import {directDailyCueMotion} from './performance-direction';
import {scoredNarration} from './script-review';
import { assembleAlex2Take, recordAlex2Passages,readDailyBookends,dailyBookendPassage,type DailyBookendAssets } from './alex2-speech';
import { dailyRenderFps, naturalDailyClock, validExplainerSeconds } from './media-contract';
import { alex2Config, alex2ConfigDigest } from './alex2-config';
import {wave} from './wave';
import {DAILY_RENDER_PROFILE,dailyProductionRenderOptions} from './daily-render-profile';
import {manualTextApprovalIsCurrent} from './text-approval';
import {assertHistoricalMediaPermit,assertVerifiedDailyMediaSource,type HistoricalMediaPermit} from './historical-rehearsal';
import {dailyBookendCopy,hasDailyFixedBookends} from './narrative-policy';
import {newsSeparatorsEnabled,newsSeparatorsAreBound} from './news-separator-policy';
import {programmeStudioStyle,dailyBookendRevision,isBriefDailyBookendRevision} from './bookend-revision';
export {wave} from './wave';
export async function command(file: string, args: string[], signal: AbortSignal) {
  signal.throwIfAborted();
  const child = spawn(file, args, { stdio: ['ignore', 'pipe', 'pipe'], signal });
  const {closed,completed}=observeDailyEncoder(child);
  let output = '', error = '';
  child.stdout.on('data', b => { output = (output + String(b)).slice(-100000); });
  child.stderr.on('data', b => { error = (error + String(b)).slice(-3000); });
  try{
    const {code}=await completed;
    if (code !== 0) throw new Error(`${path.basename(file)}: elaborazione media non riuscita (${code}); ${error.includes('No such file') ? 'file non disponibile' : 'verificare il worker'}`);
    return output;
  }catch(failure){await shutdownDailyEncoder(child,closed);signal.throwIfAborted();throw failure;}
}
export class TgDurationError extends Error { constructor(public ratio: number, public actualSeconds: number) { super('Il parlato richiede una revisione del minutaggio'); } }
/** Legacy placement for archived mixes. Future editions use measured acoustic
 * boundaries in insertNewsSeparators, not this timestamp-gap heuristic. */
export function dailyStingStarts(pcm:Buffer,cues:TgCue[],seconds=2){
 const starts:number[]=[];
 for(let i=1;i<cues.length;i++){
  const before=cues[i-1],after=cues[i];
  if(before.storyId===after.storyId||['intro','outro'].includes(before.storyId)||['intro','outro'].includes(after.storyId))continue;
  const from=Math.max(before.end,after.start-seconds);
  if(from>=0&&from+seconds<=after.start+1/SPEECH_SAMPLE_RATE&&from+seconds<=pcm.length/(SPEECH_SAMPLE_RATE*2))starts.push(from);
 }
 return starts;
}
// Alex's 24 kHz mono take only. Stay in floating point for the presence lift
// and catch strong sibilants before loudness matching. No lookahead or change
// of clock. The approved cue and both saved mixes enter downstream.
const briefVoiceFilters=[
  'aformat=sample_fmts=fltp',
  'highpass=f=78:p=2',
  'equalizer=f=290:t=q:w=0.95:g=-1.3',
  'equalizer=f=1900:t=q:w=0.84:g=2.25',
  'deesser=i=0.275:m=0.29:f=0.54',
];

/** Existing local mix, reusable without contacting a speech provider. */
export async function mixDailyBookends(dir:string,bookends:DailyBookendAssets,receipt:NonNullable<TgManifest['bookends']>,signal:AbortSignal){
  const length=receipt.closingStart-receipt.openingSeconds,n=receipt.stingStarts.length;
  // loudnorm/resampler flush PTS can jump despite an intact PCM sample count.
  // Keep that unchanged sample clock before trimming or joining fixed video.
  const voice=[
    `[0:a]atrim=start=${receipt.openingSeconds}:end=${receipt.closingStart},asetpts=PTS-STARTPTS`,
    ...(isBriefDailyBookendRevision(receipt.revision)?briefVoiceFilters:[]),
    'loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=sample_fmts=s32:channel_layouts=stereo',
    `asetpts=N/SR/TB,apad,atrim=duration=${length}[voice]`,
  ];
  const filter=[voice.join(','),
    '[1:a]aresample=48000,aformat=sample_fmts=s32:channel_layouts=stereo[opening]',
    '[2:a]aresample=48000,aformat=sample_fmts=s32:channel_layouts=stereo[closing]'];
  const separator=receipt.newsSeparators?bookends.newsSeparator:undefined;
  if(receipt.newsSeparators&&!separator)throw Error('Asset dello stacco approvato mancante');
  if(n){filter.push(`[3:a]aresample=48000,aformat=sample_fmts=s32:channel_layouts=stereo,volume=${separator?.gain??.42},asplit=${n}${receipt.stingStarts.map((_,i)=>`[sting${i}]`).join('')}`);
    receipt.stingStarts.forEach((at,i)=>filter.push(`[sting${i}]adelay=${Math.round((at-receipt.openingSeconds)*48000)}S:all=1[placed${i}]`));
    filter.push(`[voice]${receipt.stingStarts.map((_,i)=>`[placed${i}]`).join('')}amix=inputs=${n+1}:normalize=0:duration=first[middle]`);
  }else filter.push('[voice]anull[middle]');
  filter.push('[opening][middle][closing]concat=n=3:v=0:a=1[master]');
  await command('ffmpeg',['-y','-v','error','-i',path.join(dir,'raw.wav'),'-i',path.resolve(bookends.opening.audio),'-i',path.resolve(bookends.closing.audio),...(n?['-i',path.resolve(separator?.file??bookends.sting.file)]:[]),'-filter_complex',filter.join(';'),'-map','[master]','-ar','48000','-ac','2','-c:a','pcm_s24le',path.join(dir,'track.wav')],signal);
}
export async function synthesize(id: string, product: TgProduct, date: string, research: TgResearch, script: TgScript, signal: AbortSignal, options:{naturalDuration?:boolean;textApproval?:import('./types').TgJob['textApproval'];historicalRehearsal?:HistoricalMediaPermit;verifiedDailySource?:import('./types').TgJob;retryRefusedVoice?:boolean}={}): Promise<TgManifest> {
  const historical=options.historicalRehearsal?assertHistoricalMediaPermit(id,product,date,research,script,options.historicalRehearsal):undefined;
  if(options.verifiedDailySource)assertVerifiedDailyMediaSource(options.verifiedDailySource,id,product,date,research,script);
  else if(!historical&&product.textReviewMode==='manual'&&!manualTextApprovalIsCurrent({product,date,script,textApproval:options.textApproval}))throw new Error('Serve l’OK manuale dell’utente sul testo e sullo score prima di creare la voce');
  if (process.env.PODCAST_SPEECH_ENABLED !== 'true') throw new Error('Voci TG non abilitate');
  const narration=scoredNarration(script);
  const speech=tgSpeechPlan(product),cache=path.join(jobDirectory(id),'.speech');
  await mkdir(cache,{recursive:true,mode:0o700});
  await writeFile(path.join(jobDirectory(id),'narration.txt'),narration.narrationText,{mode:0o600});
  await writeFile(path.join(jobDirectory(id),'performance-score.txt'),narration.scoreMarkup,{mode:0o600});
  if (naturalDailyClock(product)) {
    if (product.edition !== 'it' || product.language !== 'it' || product.presenters !== 1) throw new Error('Alex 2 è approvato per Italia con un presentatore; configurare separatamente gli altri cast');
    const voiceConfigSha256=alex2ConfigDigest(alex2Config());
    const separators=newsSeparatorsEnabled(product,date);
    const revision=dailyBookendRevision(date,product),brief=isBriefDailyBookendRevision(revision);
    const {opening,closing}=dailyBookendCopy(revision);
    const bookends=hasDailyFixedBookends(narration.sentences,revision)?await readDailyBookends(date,revision):undefined;
    if(separators&&!bookends)throw new Error('Le nuove edizioni Daily richiedono sigle e stacchi approvati prima della voce');
    if(bookends&&bookends.voiceConfigSha256!==voiceConfigSha256)throw new Error('La configurazione Alex 2 differisce dalle sigle approvate: nessuna sostituzione o nuova sintesi automatica');
    const passages=await recordAlex2Passages(id,bookends?narration.sentences.slice(opening.length,-closing.length):narration.sentences,signal,{editionDate:date,retryRefusedVoice:options.retryRefusedVoice,...(bookends?{previousText:opening.map(s=>s.text).join(' '),nextText:closing.map(s=>s.text).join(' ')}:{})});
    const explainer=product.programme==='ma-quindi';
    const take = assembleAlex2Take(bookends?[await dailyBookendPassage(bookends,'opening'),...passages,await dailyBookendPassage(bookends,'closing')]:passages,date,{newsSeparators:separators,...(brief?{style:'expressive' as const}:{}),...(explainer?{openingPause:false as const}:{})});
    const minimumSeconds=minimumDailySeconds(product);
    if(explainer?!validExplainerSeconds(take.seconds):take.seconds<minimumSeconds)throw new TgDurationError(take.seconds/product.seconds,take.seconds);
    if(take.seconds>=600)throw new TgDurationError(take.seconds/product.seconds,take.seconds);
    const dir=jobDirectory(id);
    await writeFile(path.join(dir,'raw.wav'),wave(take.pcm),{mode:0o600});
    await writeFile(path.join(dir,'word-timings.json'),JSON.stringify({version:1,sources:take.timingSources,words:take.words}),{mode:0o600});
    const receipt=bookends?{revision:bookends.revision,openingSeconds:bookends.opening.seconds,closingStart:Math.round((take.seconds-bookends.closing.seconds)*50)/50,stingStarts:take.newsSeparators?.transitions.map(t=>t.start)??[],...(take.newsSeparators?{newsSeparators:take.newsSeparators}:{})}:undefined;
    if(bookends&&receipt)await mixDailyBookends(dir,bookends,receipt,signal);
    else await command('ffmpeg',['-y','-v','error','-i',path.join(dir,'raw.wav'),'-af',`apad=pad_dur=2,atrim=duration=${take.seconds},loudnorm=I=-16:TP=-1.5:LRA=11`,'-ar',String(SPEECH_SAMPLE_RATE),path.join(dir,'track.wav')],signal);
    return {...editionManifest(product,date,research,script,take.cues,take.seconds),speech,fps:50,voiceConfigSha256,lipSync:'word-anchored-estimate',openingPause:take.openingPause,...(receipt?{bookends:receipt}:{}),...(historical?{demo:true,historicalRehearsal:historical}:{})};
  }
  const chunks: Buffer[] = [], measured:TgCue[]=[]; let offset=0;
  for (const passage of tgSpeechPassages(narration.sentences)) {
    signal.throwIfAborted();
    const request={text:directedTgPassage(passage,product.language),language:product.language,voiceId:speech.voices[passage[0].speaker],model:speech.model,speakingRate:speech.speakingRate,signal};
    if(!request.voiceId)throw new Error('Voce del conduttore non configurata');
    const cached=path.join(cache,createHash('sha256').update(JSON.stringify({...request,signal:undefined})).digest('hex')+'.pcm');
    let pcm:Buffer|undefined, words:SpeechWord[]=[], nativePhones:SpeechPhone[]=[];
    try{const data=await readFile(cached);if(data.length>=2400&&data.length%2===0&&data.length<=SPEECH_SAMPLE_RATE*2*45)pcm=data;}catch{}
    if(pcm)try{const metadata=JSON.parse(await readFile(cached+'.json','utf8'));if(Array.isArray(metadata.words))words=metadata.words;if(Array.isArray(metadata.phones))nativePhones=metadata.phones;}catch{}
    if(!pcm){
    const response = await inworldSpeechResponse({...request,model:'inworld-tts-2'});
    if (!response.body) throw new Error('Audio TG vuoto');
    const pieces: Buffer[] = []; let done = false, bytes = 0;
    for await (const rawFrame of readSpeechLines(response.body)) {
      const frame = rawFrame as SpeechFrame;
      if (frame.error) throw new Error('Stream TG interrotto');
      if (frame.audio) { const chunk = Buffer.from(frame.audio, 'base64'); bytes += chunk.length; if (bytes > SPEECH_SAMPLE_RATE * 2 * 45) throw new Error('Segmento audio troppo lungo'); pieces.push(chunk); }
      if(frame.words)words.push(...frame.words);
      if(frame.phones)nativePhones.push(...frame.phones);
      if (frame.done === true) done = true;
    }
    if (!done || bytes < 2400 || bytes % 2) throw new Error('Audio TG incompleto');
    pcm=Buffer.concat(pieces);await writeFile(cached,pcm,{mode:0o600});await writeFile(cached+'.json',JSON.stringify({words,phones:nativePhones}),{mode:0o600});
    }
    const passageSeconds=pcm.length/(SPEECH_SAMPLE_RATE*2),timings=alignSpeechSegments(passage.map(s=>s.text),words,passageSeconds);
    for(let index=0;index<passage.length;index++){
    const sentence=passage[index],timing=timings[index],startSample=Math.floor(timing.start*SPEECH_SAMPLE_RATE),endSample=Math.min(pcm.length/2,Math.floor(timing.end*SPEECH_SAMPLE_RATE));
    const floats = new Float32Array(Math.max(0,endSample-startSample));
    for (let i = 0; i < floats.length; i++) floats[i] = pcm.readInt16LE((startSample+i) * 2) / 32768;
    const acting = buildAudioLipSync(sentence.text, floats, SPEECH_SAMPLE_RATE);
    const levels: number[] = [], phones: {start: number; end: number; viseme: string}[] = [];
    acting.frames.forEach((f, i) => { const start = i * acting.frameSeconds, end = Math.min(acting.durationSeconds, (i + 1) * acting.frameSeconds); const level = floats.subarray(Math.floor(start * SPEECH_SAMPLE_RATE), Math.floor(end * SPEECH_SAMPLE_RATE)); let power = 0; for (const sample of level) power += sample * sample; levels.push(Math.min(1, Math.sqrt(power / Math.max(1, level.length)) * 7)); const last = phones.at(-1); if (last?.viseme === f.viseme) last.end = end; else phones.push({ start, end, viseme: f.viseme }); });
    const alignedPhones=nativePhones.filter(p=>p.end>timing.start&&p.start<timing.end).map(p=>({...p,start:Math.max(0,p.start-timing.start),end:Math.min(timing.end-timing.start,p.end-timing.start)}));
    const anchor=sentence.gestureWord?words.find(w=>w.start>=timing.start-.01&&w.start<timing.end&&w.text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(' ').includes(sentence.gestureWord!.toLocaleLowerCase())):undefined;
    const gesture=sentence.intent?{gestureAlignment:anchor?'word' as const:'phrase' as const,...(anchor?{gestureAccent:Math.max(0,anchor.start-timing.start)}:{})}:{};
    measured.push({...sentence,...gesture,start:offset+timing.start,end:offset+timing.end,alignment:timing.alignment,levels,phones:alignedPhones.length?alignedPhones:phones,frameSeconds:acting.frameSeconds});
    }
    chunks.push(pcm, Buffer.alloc(Math.round(SPEECH_SAMPLE_RATE * .18) * 2));
    offset+=passageSeconds+.18;
  }
  const raw = Buffer.concat(chunks), rawSeconds = raw.length / (SPEECH_SAMPLE_RATE * 2), seconds=options.naturalDuration?Math.max(60,Math.ceil(rawSeconds+1)):product.seconds,ratio = options.naturalDuration?1:rawSeconds / (product.seconds - 2);
  if(seconds>600)throw new TgDurationError(ratio,rawSeconds);
  // The offline format can rewrite its copy instead of noticeably warping a voice.
  if (!options.naturalDuration&&(ratio < .95 || ratio > 1.05)) throw new TgDurationError(ratio, rawSeconds);
  const dir = jobDirectory(id); await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(dir, 'raw.wav'), wave(raw), { mode: 0o600 });
  const tempo=Math.abs(ratio-1)<1e-8?'':`atempo=${ratio},`;
  await command('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'raw.wav'), '-af', `${tempo}apad=pad_dur=2,atrim=duration=${seconds},loudnorm=I=-16:TP=-1.5:LRA=11`, '-ar', String(SPEECH_SAMPLE_RATE), path.join(dir, 'track.wav')], signal);
  const cues:TgCue[] = measured.map(c => ({...c,...(c.gestureAccent!==undefined?{gestureAccent:c.gestureAccent/ratio}:{}),start:c.start/ratio,end:c.end/ratio,frameSeconds:c.frameSeconds!/ratio,phones:c.phones!.map(p=>({...p,start:p.start/ratio,end:p.end/ratio}))}));
  directDailyCueMotion(cues,date);
  return {...editionManifest({...product,seconds},date,research,script,cues,seconds),speech};
}
function editionManifest(product:TgProduct,date:string,research:TgResearch,script:TgScript,cues:TgCue[],seconds:number):TgManifest {
  const order=[...new Set(script.sentences.map(s=>s.storyId))];
  return {version:1,product,date,seconds,cues,sources:research.sources,stories:research.stories.filter(s=>order.includes(s.id))
    .sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)).map(s=>({...s,headline:script.headlines?.find(h=>h.storyId===s.id)?.title??product.name,
      whyItMatters:script.cards?.find(c=>c.storyId===s.id)?.context??'',changedSinceYesterday:script.cards?.find(c=>c.storyId===s.id)?.change??''}))};
}
/** Reuse the already encoded fixed video; one complete audio clock, one mux. */
export async function joinDailyVideo(dir:string,format:'landscape'|'portrait',manifest:TgManifest,bookends:DailyBookendAssets,signal:AbortSignal){
  const receipt=manifest.bookends!,files=[path.resolve(bookends.opening.videos[format].file),path.join(dir,`dynamic-${format}.mp4`),path.resolve(bookends.closing.videos[format].file)],durations=[bookends.opening.seconds,receipt.closingStart-receipt.openingSeconds,bookends.closing.seconds];
  const list=path.join(dir,'concat-'+format+'.txt');
  await writeFile(list,files.map((file,i)=>`file '${file.replace(/'/gu,"'\\''")}'\nduration ${durations[i]}\n`).join(''),{mode:0o600});
  await command('ffmpeg',['-y','-v','error','-f','concat','-safe','0','-i',list,'-i',path.join(dir,'track.wav'),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-ac','2','-t',String(manifest.seconds),'-movflags','+faststart',path.join(dir,format+'.mp4.partial.mp4')],signal);
}
export async function renderMedia(id: string, manifest: TgManifest, signal: AbortSignal, formats:readonly ('landscape'|'portrait')[]=['landscape','portrait'], onVideosReady?:(videos:TgAsset[])=>Promise<void>,options:{reuseCompletedBundle?:boolean}={}): Promise<TgAsset[]> {
  const cache=options.reuseCompletedBundle===true&&formats.length===2&&formats.includes('landscape')&&formats.includes('portrait');
  const guarded=renderWatchdogEnabled(manifest,cache),watchdog=renderWatchdog(signal,guarded);
  const renderer=process.env.TG_DAILY_RENDER_SHA256;
  const legacyCache=cache&&!guarded;
  if(legacyCache){const completed=await readRenderBundleCache(id,manifest,signal);if(completed)return completed;}
  const { chromium } = await import('@playwright/test');
  const origin = new URL(process.env.TG_RENDER_ORIGIN || 'http://127.0.0.1:3105');
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/') throw new Error('Origine renderer TG non valida');
  const dir = jobDirectory(id); await mkdir(dir, { recursive: true, mode: 0o700 });
  if(!newsSeparatorsAreBound(manifest))throw new Error('Stacchi Daily non conformi: rendering fermato');
  const bookends=manifest.bookends?await readDailyBookends(manifest.date,manifest.bookends.revision):undefined;
  if(bookends&&bookends.revision!==manifest.bookends!.revision)throw new Error('Le sigle del master non corrispondono agli asset approvati');
  const studio=programmeStudioStyle(manifest);
  const renderOptions=naturalDailyClock(manifest.product)?dailyProductionRenderOptions(manifest,JSON.parse(await readFile(path.join(dir,'word-timings.json'),'utf8'))):undefined;
  const captionVtt=captionsVtt(manifest,renderOptions?.words);
  const renderReceipt=renderOptions?{version:1,profile:DAILY_RENDER_PROFILE,state:'video-rendered',
   manifestSha256:createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
   wordTimingsSha256:createHash('sha256').update(JSON.stringify(renderOptions.words)).digest('hex'),
   direction:renderOptions.direction,performance:renderOptions.performance,cardLabels:renderOptions.cardLabels,
   ...(renderOptions.motion?{motion:renderOptions.motion}:{}),
   ...(studio?{styleReference:studio}:{})}:undefined;
  // A missing production identity means a fresh sequential render. Never
  // restore an old manifest-only receipt for the guarded Daily.
  const inputBinding=async()=>guarded&&bookends&&renderer&&/^[a-f0-9]{64}$/u.test(renderer)
    ?renderInputBinding(id,manifest,renderer,{renderReceipt,renderOptions},bookends,signal):undefined;
  const binding=await inputBinding();
  const ensureUnchanged=async()=>{
    signal.throwIfAborted();
    if(binding&&binding!==await inputBinding())throw Error('Traccia Daily cambiata durante il rendering');
  };
  if(binding){
    const complete=await readRenderBundleCache(id,manifest,signal,binding);
    if(complete)return complete;
  }
  const renderPass=async(batch:readonly DailyVideoFormat[]):Promise<TgAsset[]>=>{
    const browser = await chromium.launch({ ...(process.env.TG_CHROME_CHANNEL ? { channel: process.env.TG_CHROME_CHANNEL } : {}) });
    const assets: TgAsset[] = [];
    const fps=dailyRenderFps(manifest.product);
    let preserveFailure=false;
    try {
      const page = await watchdog.wait('apertura pagina',()=>browser.newPage({ viewport: { width: 1280, height: 800 } }));
      await watchdog.wait('configurazione pagina',()=>page.route('**/*',route=>route.request().method()==='GET'&&new URL(route.request().url()).origin===origin.origin?route.continue():route.abort()));
      const renderPath=process.env.TG_RENDER_PATH||'/podcast/tg/render';
      if(!/^\/[a-zA-Z0-9/_-]+\/?$/u.test(renderPath))throw new Error('Percorso renderer non valido');
      await watchdog.wait('caricamento pagina',()=>page.goto(new URL(renderPath, origin).toString()));
      await watchdog.wait('avvio renderer',()=>page.waitForFunction(() => Boolean((window as unknown as {conclaviaTgRender?: unknown}).conclaviaTgRender)));
      for (const format of batch) {
        const portrait=format==='portrait';
        signal.throwIfAborted();
        const prepared=await watchdog.wait('preparazione '+format,()=>page.evaluate(({ manifest, portrait, renderOptions }) => (window as unknown as {conclaviaTgRender: {prepare(m: unknown, p: boolean,o?:unknown):{profile?:string;styleReference?:string}|undefined}}).conclaviaTgRender.prepare(manifest, portrait,renderOptions), { manifest, portrait,renderOptions }));
        if(renderOptions&&prepared?.profile!==DAILY_RENDER_PROFILE)throw Error('Renderer non aggiornato al profilo Combinata: nessun ritorno silenzioso alla vecchia regia');
        if(studio&&prepared?.styleReference!==studio)throw Error('Il renderer non ha caricato lo studio delle sigle selezionate');
        const name = portrait ? 'portrait.mp4' as const : 'landscape.mp4' as const, temporary = path.join(dir, name + '.partial.mp4');
        const from=manifest.bookends?.openingSeconds??0,to=manifest.bookends?.closingStart??manifest.seconds,length=to-from;
        if(bookends)await watchdog.wait('preriscaldamento '+format,()=>page.evaluate(({from,fps})=>{const api=(window as unknown as {conclaviaTgRender:{frame(t:number,capture?:boolean):string}}).conclaviaTgRender;for(let t=Math.max(0,from-3);t<from-1e-7;t+=1/fps)api.frame(t,false);},{from,fps}));
        const rendered=bookends?path.join(dir,'dynamic-'+name):temporary;
        const streamOptions=bookends?[
         ...(!studio?['-vf',`fade=t=in:st=0:d=0.16:color=0xfafbfc,fade=t=out:st=${Math.max(0,length-.16)}:d=0.16:color=0xfafbfc`]:[]),'-an',
        ]:['-c:a','aac','-b:a','160k'];
        const encoder = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',...(bookends?[]:['-i',path.join(dir,'track.wav')]),'-c:v', 'libx264', '-preset', 'veryfast', '-crf',studio?'17':'20','-pix_fmt', 'yuv420p',...streamOptions,'-t', String(length), '-movflags', '+faststart', rendered], { stdio: ['pipe', 'ignore', 'pipe'], signal });
        encoder.stderr.resume(); const {closed,completed}=observeDailyEncoder(encoder);
        try { for (let frame = Math.round(from*fps); frame < Math.round(to * fps); frame+=12) {
          signal.throwIfAborted();
          const batch=await watchdog.wait(`fotogrammi ${format} ${frame}`,()=>page.evaluate(({from,count,fps})=>{
           const api=(window as unknown as {conclaviaTgRender:{frame(t:number):string;sample?():{texts?:{overflow:boolean}[]}}}).conclaviaTgRender;
           const frames:string[]=[];for(let i=0;i<count;i++){frames.push(api.frame((from+i)/fps));if(api.sample?.().texts?.some(t=>t.overflow))throw Error('Testo oltre il layout approvato');}return frames;
          },{from:frame,count:Math.min(12,Math.round(to*fps)-frame),fps}));
          signal.throwIfAborted();
          for(const data of batch)if (!encoder.stdin.write(Buffer.from(data, 'base64'))) await watchdog.wait('scrittura '+format,()=>waitForEncoderDrain(encoder.stdin));
        } encoder.stdin.end(); const {code} = await watchdog.wait('chiusura encoder '+format,()=>completed); if (code !== 0) throw new Error('Encoder TG non riuscito'); }
        catch (error) { await shutdownDailyEncoder(encoder,closed); signal.throwIfAborted(); throw error; }
        if(bookends)await watchdog.child('montaggio '+format,childSignal=>joinDailyVideo(dir,format,manifest,bookends,childSignal));
        const probe = JSON.parse(await watchdog.child('verifica '+format,childSignal=>command('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_name,avg_frame_rate', '-of', 'json', temporary], childSignal)));
        const video=probe.streams.find((s:{codec_name:string})=>s.codec_name==='h264'), rate=String(video?.avg_frame_rate).split('/').map(Number);
        if(!Number.isFinite(rate[0]/rate[1])||Math.abs(rate[0]/rate[1]-fps)>.01)throw new Error('Frequenza video TG non conforme');
        const duration = Number(probe.format.duration);
        if (Math.abs(duration - manifest.seconds) > .1 || !probe.streams.some((s: {codec_name: string}) => s.codec_name === 'aac') || !probe.streams.some((s: {codec_name: string; width: number; height: number}) => s.codec_name === 'h264' && s.width === (portrait ? 1080 : 1920) && s.height === (portrait ? 1920 : 1080))) throw new Error('Durata o formato TG non conformi');
        signal.throwIfAborted();
        await rename(temporary, path.join(dir, name));
        const videoAsset=await inspectArtifact(id,name,duration);
        if(binding){
          await ensureUnchanged();
          await recordVideo(id,binding,format,manifest.seconds,videoAsset,signal);
        }
        assets.push(videoAsset);
      }
    } catch(error) {
      preserveFailure=guarded;
      throw error;
    } finally {
      // A browser that has already disconnected must not hide the reason for
      // this retry. Playwright closes this dedicated browser and owns its kill.
      try{await browser.close();}catch(error){if(!preserveFailure)throw error;}
    }
    return assets;
  };
  const assets=binding?await completeDailyVideos(formats,process.env.TG_DAILY_PARALLEL_RENDER==='true',signal,
   format=>readVideo(id,binding,format,manifest.seconds,signal,async file=>{
    await watchdog.child('verifica integrale '+format,child=>command('ffmpeg',
      ['-nostdin','-v','error','-xerror','-i',file,'-map','0:v:0','-map','0:a:0','-f','null','-'],child));
   }),async format=>(await renderPass([format]))[0]):await renderPass(formats);
  await ensureUnchanged();
  const covers=onVideosReady?.([...assets]).catch(error=>{
    console.warn('Copertine Daily da ritentare:',error instanceof Error?error.message:'errore sconosciuto');
  });
  if(renderReceipt)await writeFile(path.join(dir,'render-profile.json'),JSON.stringify(renderReceipt),{mode:0o600});
  await watchdog.child('codifica MP3',childSignal=>command('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'track.wav'), '-c:a', 'libmp3lame', '-b:a', '160k', path.join(dir, 'audio.mp3')], childSignal));
  assets.push(await inspectArtifact(id, 'audio.mp3', manifest.seconds));
  assets.push(await writeArtifact(id, 'captions.vtt', captionVtt));
  assets.push(await writeArtifact(id, 'manifest.json', JSON.stringify(manifest)));
  await ensureUnchanged();
  if(legacyCache||binding)await writeRenderBundleReceipt(id,manifest,assets,signal,binding);
  await covers;
  return assets;
}
