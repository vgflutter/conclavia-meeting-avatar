import 'server-only';
import {connectAlex2} from './alex2-connection';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { elevenLabsSpeechPcm,ElevenLabsSpeechError } from '@conclavia/avatar-kit/speech/server';
import { buildWordAnchoredLipSync,punctuateSpeechWordAnchors, SPEECH_SAMPLE_RATE as RATE, type SpeechWord } from '@conclavia/avatar-kit/speech';
import {nativeAlex2Take,alignAlex2Pcm,Alex2TerminalRecoveryError} from './alex2-alignment';
import {replaceAlex2Terminal} from './alex2-terminal-replacement';
import {alex2ProofDirectory,verifiedPcmEnd} from './alex2-proof';
import {wave} from './wave';
import { jobDirectory } from './artifacts';
import { alex2ConfigDigest, verifyAlex2Identity } from './alex2-config';
import { TgEditorialError } from './editorial';
import {ProviderHttpError} from '../podcast/provider-failure';
import { DAILY_OPENING_PAUSE_SECONDS, insertDailyOpeningPause } from './opening-pause';
import { directDailyCueMotion } from './performance-direction';
import { PCM_TERMINAL_FROM, PCM_TERMINAL_SOURCE, type Alex2TimingSource, alex2AudioTags, DAILY_VOICE_PACES, ALEX2_PASSAGE_CHARACTERS } from './speech-plan';
import {freshAlex2AudioTags,newsroomVocalDirectionEnabled} from './vocal-direction';
import type { TgCue, TgSentence } from './types';
import {dailyBookendCopy} from './narrative-policy';
import {NEWS_SEPARATOR,newsSeparatorsEnabled} from './news-separator-policy';
import {insertNewsSeparators} from './news-separators';
import {usesBriefAlexAudio,BRIEF_DAILY_BOOKENDS,isBriefDailyBookendRevision,LEGACY_DAILY_BOOKENDS,dailyStudioStyle,type DailyBookendRevision} from './bookend-revision';
import type {TgNewsSeparators} from './types';

export function alex2Passages(sentences: TgSentence[]) {
  // At the measured Alex 2 pace, 3600 characters can exceed the provider’s
  // four-minute take ceiling. Keep connected takes comfortably below it.
  const groups: TgSentence[][] = [];
  for (const sentence of sentences) {
    const previous = groups.at(-1);
    const joined=previous?[...previous,sentence]:[sentence],text=joined.map(s=>s.text).join(' ');
    const dateLead=previous?.[0].storyId==='intro'&&/^Oggi è (?:il |l['’])[\p{L}]+ [\p{L}]+(?: \d{4})?\.$/u.test(previous[0].text);
    if (previous && previous[0].speaker === sentence.speaker
      && (previous[0].storyId === sentence.storyId || (dateLead||!['intro','outro'].includes(previous[0].storyId))&&!['intro','outro'].includes(sentence.storyId))
      && text.length <= ALEX2_PASSAGE_CHARACTERS
      && (!joined.some(s=>s.voice)||text.length+alex2AudioTags(joined).reduce((n,t)=>n+t.tag.length+3,0)<=4000)) previous.push(sentence);
    else groups.push([sentence]);
  }
  return groups;
}
export interface Alex2Passage { sentences: TgSentence[]; pcm: Buffer; words: SpeechWord[]; timingSource?:Alex2TimingSource;fixed?:{name:'opening'|'closing';cues:TgCue[]} }
type BookendVideos=Record<'landscape'|'portrait',{file:string;sha256:string}>;
interface DailyBookendAsset {seconds:number;pcm:string;pcmSha256:string;audio:string;audioSha256:string;words:SpeechWord[];cues:TgCue[];videos:BookendVideos}
export interface DailyBookendAssets {version:1;revision:DailyBookendRevision;voiceConfigSha256:string;opening:DailyBookendAsset;closing:DailyBookendAsset;sting:{file:string;sha256:string;seconds:number;peak:number;minimumWordMarginSeconds:number};newsSeparator?:Pick<typeof NEWS_SEPARATOR,'revision'|'file'|'sha256'|'seconds'|'gain'|'beforeSeconds'|'afterSeconds'>}
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const retryableVoiceRefusals=new Set(['too_many_concurrent_requests','concurrent_limit_exceeded','rate_limit_exceeded','system_busy']);
/** Product assets, not a new generation path. Missing/changed approved media
 * must never be silently replaced with another paid voice request. */
export async function readDailyBookends(date?:string,revision:DailyBookendRevision=LEGACY_DAILY_BOOKENDS){
  const studio=dailyStudioStyle(revision);
  if(revision!==LEGACY_DAILY_BOOKENDS&&!studio)throw new TgEditorialError('Versione delle sigle Daily non riconosciuta');
  const brief=isBriefDailyBookendRevision(revision);
  // Alex A and Rame are visual revisions only. Retain the original
  // brief score, measured word anchors, cues, PCM and mixed audio verbatim.
  const audioRevision=usesBriefAlexAudio(revision)?BRIEF_DAILY_BOOKENDS:brief?revision:LEGACY_DAILY_BOOKENDS;
  const assets=JSON.parse(await readFile(path.resolve(`config/tg/${audioRevision.slice(1)}.json`),'utf8')) as DailyBookendAssets;
  if(assets.version!==1||assets.revision!==audioRevision)throw new TgEditorialError('Versione delle sigle Daily non riconosciuta');
  const studioDirectory=studio?revision.slice(1):undefined;
  if(studioDirectory&&revision!==audioRevision){
    const videoConfig=JSON.parse(await readFile(path.resolve(`config/tg/${studioDirectory}.json`),'utf8')) as {version:1;revision:DailyBookendRevision;opening:BookendVideos;closing:BookendVideos};
    if(videoConfig.version!==1||videoConfig.revision!==revision)throw new TgEditorialError('Versione delle sigle Studio non riconosciuta');
    assets.revision=revision;assets.opening.videos=videoConfig.opening;assets.closing.videos=videoConfig.closing;
  }
  const check=async(file:string,hash:string,expectedFile?:string)=>{
    if(expectedFile&&file!==expectedFile)throw new TgEditorialError('Ordine o formato delle sigle Studio non valido');
    if((!expectedFile&&!/^assets\/tg\/daily-bookends-v1\/[a-z0-9.-]+$/u.test(file))||digest(await readFile(path.resolve(file)))!==hash)
      throw new TgEditorialError('Asset delle sigle Daily mancante o alterato: ripristinare il file approvato, senza nuova sintesi');
  };
  for(const name of ['opening','closing'] as const){
    const a=assets[name];
    await check(a.pcm,a.pcmSha256,brief?`assets/tg/${audioRevision.slice(1)}/${name}-voice.pcm`:undefined);
    await check(a.audio,a.audioSha256,brief?`assets/tg/${audioRevision.slice(1)}/${name}.wav`:undefined);
    for(const format of ['landscape','portrait'] as const){
      const video=a.videos?.[format];
      if(!video)throw new TgEditorialError('Formato delle sigle Daily mancante');
      await check(video.file,video.sha256,studioDirectory?`assets/tg/${studioDirectory}/${name}-${format}.mp4`:undefined);
    }
  }
  if(date&&newsSeparatorsEnabled({productionStandard:'cdaily-v1'},date)){
    const separator=assets.newsSeparator;
    if(!separator||Object.entries(separator).length!==7||(['revision','file','sha256','seconds','gain','beforeSeconds','afterSeconds'] as const).some(k=>separator[k]!==NEWS_SEPARATOR[k]))throw new TgEditorialError('Stacco Daily approvato non configurato: produzione fermata prima della voce');
    await check(separator.file,separator.sha256);
  }else await check(assets.sting.file,assets.sting.sha256);
  return assets;
}
export async function dailyBookendPassage(assets:DailyBookendAssets,name:'opening'|'closing'):Promise<Alex2Passage>{
 const asset=assets[name],sentences=structuredClone(dailyBookendCopy(assets.revision)[name]),pcm=await readFile(path.resolve(asset.pcm));
 validateTake(sentences.map(s=>s.text).join(' '),pcm,asset.words);
 if(Math.abs(pcm.length/(RATE*2)-asset.seconds)>1/RATE)throw new TgEditorialError('Durata della sigla Daily non corrispondente al video approvato');
 return {sentences,pcm,words:asset.words,timingSource:'elevenlabs-native-characters',fixed:{name,cues:asset.cues}};
}
function validateTake(text: string, pcm: Buffer, words: SpeechWord[]) {
  const seconds = pcm.length / (RATE * 2);
  if (pcm.length < 2400 || pcm.length % 2 || seconds > 240 || !Array.isArray(words) || !words.length
    || words.some((w, i) => !w.text.trim() || !Number.isFinite(w.start) || !Number.isFinite(w.end)
      || w.start < 0 || w.end <= w.start || w.end > seconds + .02 || i > 0 && w.start < words[i - 1].end - .03)) throw new TgEditorialError('Take Alex 2 incompleto o non allineato: nessuna stima sostitutiva');
  try{punctuateSpeechWordAnchors([text],words);}catch{throw new TgEditorialError('Il take non contiene il copione completo');}
}

/** Connected body passages preserve delivery across news changes; bookends
 * remain separate. Cache includes exact text/context/settings and a
 * durable attempt marker; interrupted/uncertain paid requests are not repeated. */
export async function recordAlex2Passages(id: string, sentences: TgSentence[], signal: AbortSignal,context:{previousText?:string;nextText?:string;editionDate?:string;retryRefusedVoice?:boolean}={}): Promise<Alex2Passage[]> {
  const config = await verifyAlex2Identity(signal), groups = alex2Passages(sentences);
  const directory = path.join(jobDirectory(id), '.speech', 'alex2');
  await mkdir(directory, {recursive:true, mode:0o700});
  const existing = new Set(await readdir(directory));
  const allowPcmEnd=context.retryRefusedVoice===true && (context.editionDate??'')>=PCM_TERMINAL_FROM;
  const parts: Alex2Passage[] = [];
  for (const [index, group] of groups.entries()) {
    signal.throwIfAborted();
    const text = group.map(s => s.text).join(' ');
    const previousText = (groups[index - 1]?.map(s => s.text).join(' ')??context.previousText)?.slice(-1800);
    const nextText = (groups[index + 1]?.map(s => s.text).join(' ')??context.nextText)?.slice(0, 1800);
    const request = {version:1,config:alex2ConfigDigest(config),text,previousText,nextText};
    const plainKey = digest(JSON.stringify(request));
    // An already recorded/started historical take keeps its original delivery;
    // adding voice direction must never silently resynthesize paid audio.
    // Read-only compatibility with already paid mood-only takes. A new policy
    // must not bypass their completed response or uncertain-charge marker.
    const legacyTags:ReturnType<typeof alex2AudioTags>=[],descriptiveTags:ReturnType<typeof alex2AudioTags>=[];let legacyOffset=0;
    for(const [i,sentence] of group.entries()){
      const tag=sentence.mood==='empathy'?'serious, measured':sentence.mood==='curiosity'?'curious'
        :sentence.mood==='doubt'||sentence.mood==='disagreement'?'thoughtful'
        :sentence.mood==='agreement'||sentence.mood==='amusement'?'warm, conversational':'conversational';
      if(tag!==legacyTags.at(-1)?.tag)legacyTags.push({offset:legacyOffset,tag});
      // Frozen pre-cadence request identity, used only to READ paid caches.
      const lead=!i||group[i-1].storyId!==sentence.storyId;
      const tone={attention:'engaged, conversational',curiosity:'curious, conversational',doubt:'thoughtful, composed',agreement:'warm, conversational',amusement:'light, restrained',empathy:'serious, gentle',disagreement:'firm, composed',surprise:'surprised, restrained'}[sentence.mood];
      const emphasis=sentence.intensity>=.65?'clear emphasis':sentence.intensity<=.35?'subtle emphasis':'natural emphasis';
      const phrasing=sentence.storyId==='intro'?'welcoming delivery':sentence.storyId==='outro'?'warm closing'
        :sentence.intent==='question'?'inquiring phrasing':sentence.intent==='contrast'?'clear contrast'
        :sentence.intent==='reflect'?'reflective phrasing':sentence.intent==='emphasize'||sentence.intent==='point-up'?'focused phrasing'
        :sentence.intent==='invite'||sentence.intent==='point-down'?'inviting phrasing':sentence.intent==='reassure'?'steady phrasing'
        :lead?'direct phrasing':'flowing explanation';
      const descriptive=[tone,emphasis,phrasing,'varied intonation'].join(', ');
      if(descriptive!==descriptiveTags.at(-1)?.tag||lead)descriptiveTags.push({offset:legacyOffset,tag:descriptive});
      legacyOffset+=sentence.text.length+1;
    }
    const saved=(key:string)=>['.json','.response.json','.attempt.json'].some(ext=>existing.has(key+ext));
    const historical=[legacyTags,descriptiveTags,alex2AudioTags(group,{...DAILY_VOICE_PACES,flowing:'flowing, connected speech'}),alex2AudioTags(group)].find(audioTags=>saved(digest(JSON.stringify({...request,audioTags}))));
    const audioTags = saved(plainKey) ? [] : historical??(newsroomVocalDirectionEnabled(context.editionDate)?freshAlex2AudioTags(group):alex2AudioTags(group));
    const key = audioTags.length ? digest(JSON.stringify({...request,audioTags})) : plainKey;
    const file = path.join(directory, key), metadataFile = file + '.json';
    let take: {pcm:Buffer; words:SpeechWord[];timingSource?:Alex2Passage['timingSource'];recovery?:unknown} | undefined;
    let metadata: {pcmSha256?:string; words:SpeechWord[];recovery?:unknown;timingSource?:Alex2Passage['timingSource']} | undefined;
    try {
      metadata = JSON.parse(await readFile(metadataFile, 'utf8'));
      if(!metadata||typeof metadata!=='object'||!Array.isArray(metadata.words)||!metadata.pcmSha256)throw Error();
    }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new TgEditorialError('Cache Alex 2 non leggibile: revisione richiesta, nessun nuovo addebito'); }
    if (metadata) {
      try {
        const pcm = await readFile(file + '.pcm');
        if (digest(pcm) !== metadata.pcmSha256) throw Error();
        validateTake(text, pcm, metadata.words);
        if(metadata.timingSource===PCM_TERMINAL_SOURCE&&!verifiedPcmEnd(pcm,metadata.words,metadata.recovery))throw Error();
        take = {pcm,words:metadata.words,timingSource:metadata.timingSource,...(metadata.timingSource===PCM_TERMINAL_SOURCE?{recovery:metadata.recovery}:{})};
      } catch { throw new TgEditorialError('Cache Alex 2 alterata o incompleta: nessuna rigenerazione automatica'); }
    }
    if (!take) {
      // Only a new alignment is eligible. Keep the existing precedence of
      // complete receipts, uncertain attempts and any replacement in flight.
      const measureTerminal=allowPcmEnd && ![...existing].some(name=>
        name.startsWith(key+'.asr')||name.startsWith(key+'.terminal-replacement-'));
      let savedResponse:string|undefined;
      let refusal:ProviderHttpError|undefined;
      try{savedResponse=await readFile(file+'.response.json','utf8');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new TgEditorialError('Risposta vocale conservata non leggibile');}
      if(!savedResponse){
       try { await writeFile(file + '.attempt.json', JSON.stringify({version:1,requestSha256:key,audioTags,startedAt:new Date().toISOString()}), {flag:'wx', mode:0o600}); }
       catch { throw new TgEditorialError('Richiesta Alex 2 già iniziata con esito non confermato: controllare prima di ripetere la sintesi'); }
      }
      try {
        try{
         const recorded = await elevenLabsSpeechPcm({text,voiceId:config.voiceId,model:config.model,language:'it',settings:config.settings,audioTags,previousText,nextText,signal}, {apiKey:config.apiKey,measureTerminal,fetcher:async(input,init)=>{
          if(savedResponse)return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});
          const response=await connectAlex2(input,init,context.retryRefusedVoice===true);
          if(!response.ok){
           if(context.retryRefusedVoice&&response.status===429){
            const body=await response.json().catch(()=>undefined);
            const code=body?.detail?.code??body?.detail?.status;
            if(typeof code==='string'&&retryableVoiceRefusals.has(code))
             refusal=new ProviderHttpError('ElevenLabs',429,{error:{code}},response.headers.get('retry-after'));
            return new Response(null,{status:429});
           }
           return response;
          }
          if(!response.body)throw Error();const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
          try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>17000000)throw Error();chunks.push(next.value);}}
          finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
          savedResponse=Buffer.concat(chunks).toString();await writeFile(file+'.response.json.partial',savedResponse,{mode:0o600});await rename(file+'.response.json.partial',file+'.response.json');
          return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});
         }});
         take = nativeAlex2Take(recorded);
        }catch(error){
         // Timing is validated after PCM by the canonical provider adapter.
         // Reuse that exact saved take before considering a bounded replacement.
         if(!(error instanceof ElevenLabsSpeechError)||error.stage!=='timing'||!savedResponse)throw error;
         const pcm=Buffer.from(JSON.parse(savedResponse).audio_base64,'base64');
         // Reconcile the same paid PCM first. Only a definitive, exhausted
         // terminal measurement can authorise one identical replacement.
         try{take={pcm,...await alignAlex2Pcm(file,group.map(s=>s.text),pcm,signal,error.alignedPrefix,error.unalignedWordStart,true,context.retryRefusedVoice,context.retryRefusedVoice===true && (context.editionDate??'')>='2026-12-15')};}
         catch(alignmentError){
          if(!(alignmentError instanceof Alex2TerminalRecoveryError)||!context.retryRefusedVoice)throw alignmentError;
          take=await replaceAlex2Terminal(file,key,savedResponse,{text,voiceId:config.voiceId,model:config.model,language:'it',settings:config.settings,audioTags,previousText,nextText,signal},config.apiKey,group.map(s=>s.text),allowPcmEnd && ![...existing].some(name=>name.startsWith(key+'.terminal-replacement-v1.asr')));
         }
        }
        validateTake(text, take.pcm, take.words);
        await writeFile(file + '.pcm.partial', take.pcm, {mode:0o600}); await rename(file + '.pcm.partial', file + '.pcm');
        await writeFile(metadataFile + '.partial', JSON.stringify({version:1,pcmSha256:digest(take.pcm),words:take.words,timingSource:take.timingSource,recovery:take.recovery}), {mode:0o600});
        await rename(metadataFile + '.partial', metadataFile);
      } catch(error) {
        if(refusal&&error instanceof ElevenLabsSpeechError&&error.stage==='speech'&&error.status===429){
         // The provider definitively refused the submission. Clear only this
         // attempt marker so the normal worker can resume the same passage.
         await unlink(file+'.attempt.json');
         throw refusal;
        }
        if(error instanceof TgEditorialError||error instanceof ProviderHttpError)throw error;
        const detail=error instanceof ElevenLabsSpeechError?` (fase ${error.stage}, adapter ${error.status})`:'';
        throw new TgEditorialError(`Registrazione Alex 2 non completata${detail}: take precedenti conservati; nessun cambio voce o nuovo tentativo a pagamento automatico`);
      }
    }
    parts.push({sentences:group,...take});
    if(take.pcm.length<=RATE*2*60){
     const proof=alex2ProofDirectory(),audio=wave(take.pcm);await mkdir(proof,{recursive:true,mode:0o700});
     await writeFile(path.join(proof,'take.wav.partial'),audio,{mode:0o600});await rename(path.join(proof,'take.wav.partial'),path.join(proof,'take.wav'));
     await writeFile(path.join(proof,'proof.json.partial'),JSON.stringify({version:2,checkedAt:new Date().toISOString(),configSha256:alex2ConfigDigest(config),text,seconds:take.pcm.length/(RATE*2),audioSha256:digest(audio),words:take.words,alignmentSource:take.timingSource??'elevenlabs-native-characters',...(take.timingSource===PCM_TERMINAL_SOURCE?{recovery:take.recovery}:{})}),{mode:0o600});await rename(path.join(proof,'proof.json.partial'),path.join(proof,'proof.json'));
    }
  }
  return parts;
}

/** Compose measured words first, edit the actual opening silence, then build
 * clause lip sync and semantic acting on that same clock. No time stretching. */
export function assembleAlex2Take(parts: Alex2Passage[], date: string,options:{newsSeparators?:boolean;openingPause?:false;style?:'expressive'}={}) {
  const chunks: Buffer[] = [], clauses: {sentence:TgSentence; from:number; to:number;frozen?:TgCue}[] = [], allWords: SpeechWord[] = [];
  let offset = 0;
  for (const part of parts) {
    validateTake(part.sentences.map(s => s.text).join(' '), part.pcm, part.words);
    let cursor = 0;
    for (const [index,sentence] of part.sentences.entries()) {
      const norm=(s:string)=>s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
      const expected=norm(sentence.text),from=allWords.length+cursor;let actual='';
      while(actual.length<expected.length&&cursor<part.words.length)actual+=norm(part.words[cursor++].text);
      if(actual!==expected)throw new TgEditorialError('Un intervallo vocale attraversa un cambio di mood');
      clauses.push({sentence,from,to:allWords.length+cursor,...(part.fixed?{frozen:part.fixed.cues[index]}:{})});
    }
    allWords.push(...part.words.map(w => ({...w,start:w.start+offset,end:w.end+offset})));
    const gap=part.fixed?0:.18;
    chunks.push(part.pcm, Buffer.alloc(Math.round(RATE * gap) * 2));
    offset += part.pcm.length / (RATE * 2) + gap;
  }
  const raw=Buffer.concat(chunks);
  const edited=options.openingPause===false?{pcm:raw,words:allWords,edit:undefined}:(()=>{
    const firstNews=clauses.findIndex(c=>c.sentence.storyId!=='intro');
    if(firstNews<=0||clauses.slice(firstNews).some(c=>c.sentence.storyId==='intro'))throw new TgEditorialError('Manca una sola introduzione completa prima delle notizie');
    return insertDailyOpeningPause(raw,allWords,RATE,allWords[clauses[firstNews-1].to-1].end,allWords[clauses[firstNews].from].start,DAILY_OPENING_PAUSE_SECONDS);
  })();
  let newsSeparators:TgNewsSeparators|undefined;
  if(options.newsSeparators){
    const boundaries=clauses.flatMap((after,i)=>{
      const before=clauses[i-1];
      return before&&before.sentence.storyId!==after.sentence.storyId&&![before.sentence.storyId,after.sentence.storyId].some(id=>['intro','outro'].includes(id))
        ?[{beforeStoryId:before.sentence.storyId,afterStoryId:after.sentence.storyId,beforeWord:before.to-1,afterWord:after.from}]:[];
    });
    const separated=insertNewsSeparators(edited.pcm,edited.words,RATE,boundaries);
    edited.pcm=separated.pcm;edited.words=separated.words;newsSeparators=separated.receipt;
  }
  const closing=parts.at(-1);
  if(closing?.fixed?.name==='closing'){
    const first=edited.words.length-closing.words.length,at=edited.words[first].start-closing.words[0].start;
    const sample=Math.round(at*RATE),extra=Math.round((Math.ceil(at*50-1e-7)/50-at)*RATE);
    if(extra>0){edited.pcm=Buffer.concat([edited.pcm.subarray(0,sample*2),Buffer.alloc(extra*2),edited.pcm.subarray(sample*2)]);for(const w of edited.words.slice(first)){w.start+=extra/RATE;w.end+=extra/RATE;}}
  }
  const cues: TgCue[] = clauses.map(({sentence,from,to,frozen}) => {
    const words = edited.words.slice(from,to), start = words[0].start, end = words.at(-1)!.end;
    const firstSample = Math.floor(start * RATE), lastSample = Math.min(edited.pcm.length/2, Math.ceil(end * RATE));
    const samples = new Float32Array(lastSample-firstSample);
    for (let i=0;i<samples.length;i++) samples[i] = edited.pcm.readInt16LE((firstSample+i)*2)/32768;
    const local = words.map(w => ({...w,start:Math.max(0,w.start-firstSample/RATE),end:Math.min(samples.length/RATE,w.end-firstSample/RATE)}));
    const acting = buildWordAnchoredLipSync(sentence.text,samples,RATE,local);
    const phones: NonNullable<TgCue['phones']> = [];
    acting.frames.forEach((frame,i) => {
      const at = i*acting.frameSeconds, until = Math.min(acting.durationSeconds,at+acting.frameSeconds), last = phones.at(-1);
      if (last?.viseme === frame.viseme) last.end = until; else phones.push({start:at,end:until,viseme:frame.viseme});
    });
    const anchor = sentence.gestureWord ? words.find(w => w.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'') === sentence.gestureWord!.toLowerCase()) : undefined;
    if (sentence.intent === 'point-down' && !anchor) throw new TgEditorialError('Gesto commenti senza la parola misurata: video fermato');
    return {...sentence,start,end,alignment:'word',frameSeconds:acting.frameSeconds,levels:acting.frames.map(f => f.level),phones,
      ...(frozen?{choreography:frozen.choreography,performanceWindow:frozen.performanceWindow?{start:frozen.performanceWindow.start+start-frozen.start,end:frozen.performanceWindow.end+start-frozen.start}:undefined}:{}),
      ...(sentence.intent ? {gestureAlignment:anchor?'word':'phrase',...(anchor?{gestureAccent:anchor.start-start}:{})} : {})} as TgCue;
  });
  directDailyCueMotion(cues,date,options.style?{delivery:'conversational',style:options.style,words:edited.words}:undefined);
  const seconds = parts.at(-1)?.fixed?Math.ceil(edited.pcm.length/(RATE*2)*50-1e-7)/50:Math.ceil((edited.pcm.length/(RATE*2)+1)*50)/50;
  return {pcm:edited.pcm,cues,seconds,openingPause:edited.edit,words:edited.words,...(newsSeparators?{newsSeparators}:{}),timingSources:[...new Set(parts.map(p=>p.timingSource??'elevenlabs-native-characters'))]};
}
