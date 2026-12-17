import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,readdir,rename,unlink,writeFile,copyFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {artifactRoot,inspectArtifact,jobDirectory} from './artifacts';
import {coverStories,dailyCoverFormats,dailyCoverInput,renderDailyCover,type DailyCoverKind,type HighlightSelection} from './daily-cover-renderer';
import {DAILY_SITE_ORIGIN,siteEditionPath} from './site-contract';
import type {TgAsset,TgManifest,TgScript} from './types';

const revision=2;
export const dailyKinds=['instagramDaily','youtubeDaily'] as const;
const videoNames=['portrait.mp4','landscape.mp4'] as const;
const coverDirectory=(id:string)=>path.join(jobDirectory(id),'covers');
const digest=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
const run=promisify(execFile);
async function writeCoverFile(file:string,data:Buffer|string){
 await mkdir(path.dirname(file),{recursive:true,mode:0o700});
 const temporary=file+'.'+randomUUID()+'.partial';
 try{await writeFile(temporary,data,{mode:0o600,flag:'wx'});await rename(temporary,file);}
 finally{await unlink(temporary).catch(()=>undefined);}
}

function videoHashes(assets:TgAsset[]){
 return Object.fromEntries(videoNames.map(name=>[name,assets.find(a=>a.name===name)?.sha256??null]));
}
export async function recordCoverInputs(id:string,assets:TgAsset[]){
 const hashes=videoHashes(assets);
 if(Object.values(hashes).some(value=>!value))throw Error('Video definitivi mancanti');
 await writeCoverFile(path.join(coverDirectory(id),'inputs.json'),JSON.stringify(hashes));
 await writeCoverFile(path.join(artifactRoot(),'.daily-covers',id),'');
}
export async function coverInputsMatch(id:string,assets:TgAsset[]){
 try{return await readFile(path.join(coverDirectory(id),'inputs.json'),'utf8')===JSON.stringify(videoHashes(assets));}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return false;throw error;}
}

/** Restore a missing queue entry only from the verified masters in custody. */
export async function restoreCoverInputs(id:string,assets:TgAsset[]){
 for(const name of videoNames){
  const expected=assets.find(asset=>asset.name===name);
  if(!expected||expected.bytes<=0)return false;
  const actual=await inspectArtifact(id,name).catch(error=>{
   if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;
   throw error;
  });
  if(actual?.sha256!==expected.sha256||actual.bytes!==expected.bytes)return false;
 }
 await recordCoverInputs(id,assets);
 return true;
}

export async function registeredCoverJobs(){
 const queue=path.join(artifactRoot(),'.daily-covers');
 try{return (await readdir(queue)).filter(id=>/^[a-f0-9]{24}$/u.test(id));}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];throw error;}
}
export async function completeCoverJob(id:string){
 await unlink(path.join(artifactRoot(),'.daily-covers',id)).catch(error=>{
  if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
 });
}
function coverTransportReceipt(root:string,id:string,key:string,kind:DailyCoverKind){
 return path.join(root,'receipts',id,key,kind+'.json');
}
export async function coverTransportComplete(root:string,id:string,key:string,kind:DailyCoverKind){
 try{return JSON.parse(await readFile(coverTransportReceipt(root,id,key,kind),'utf8')).ready===true;}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'||error instanceof SyntaxError)return false;throw error;}
}

export async function prepareDailyCover({id,assets,manifest,script,kind,signal,selection}:{
 id:string;assets:TgAsset[];manifest:TgManifest;script:TgScript;kind:DailyCoverKind;signal:AbortSignal;selection?:HighlightSelection;
}){
 const format=dailyCoverFormats[kind],video=assets.find(asset=>asset.name===format.video);
 if(!video)throw Error('Video sorgente mancante');
 const input=dailyCoverInput(kind,manifest,script,selection);
 const cache=path.join(coverDirectory(id),kind+'-'+digest(JSON.stringify({revision,videoSha256:video.sha256,videoBytes:video.bytes,input})));
 const image=cache+'.jpg',receipt=cache+'.json';
 const binding={width:format.width,height:format.height,sourceVideoSha256:video.sha256,title:input.title,frameAt:input.frameAt,
  ...(selection?{selection}:{})};
 try{
  const cached=JSON.parse(await readFile(receipt,'utf8')),body=await readFile(image);
  if(body.length===cached.bytes&&digest(body)===cached.sha256&&
    Object.entries(binding).every(([key,value])=>JSON.stringify(cached[key])===JSON.stringify(value))){
   return {body,cacheHit:true,asset:{sha256:cached.sha256 as string,bytes:body.length,...binding}};
  }
 }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}
 const actual=await inspectArtifact(id,format.video);
 if(actual.sha256!==video.sha256||actual.bytes!==video.bytes)throw Error('Video sorgente diverso dal master');
 signal.throwIfAborted();
 const body=await renderDailyCover(path.join(jobDirectory(id),format.video),kind,input,signal);
 const after=await inspectArtifact(id,format.video);
 if(after.sha256!==video.sha256||after.bytes!==video.bytes)throw Error('Video sorgente cambiato durante la copertina');
 const asset={sha256:digest(body),bytes:body.length,...binding};
 await writeCoverFile(image,body);
 await writeCoverFile(receipt,JSON.stringify(asset));
 return {body,cacheHit:false,asset};
}

export async function prepareCoverTransfer(input:Parameters<typeof prepareDailyCover>[0]&{slot?:'diurno'|'serale'},publicationKey:string,root:string,
 excerpt?:Awaited<ReturnType<typeof prepareVerticalExcerpt>>&{youtubeShort:ReturnType<typeof youtubeShortEditorial>}){
 if(!/^[a-f0-9]{64}$/u.test(publicationKey))throw Error('Chiave di pubblicazione non valida');
 const cover=await prepareDailyCover(input);
 const stories=coverStories(input.manifest,input.script).map(({storyId,title,start,end,shortRank})=>({
  storyId,title,start,end,...(shortRank?{shortRank}:{})
 }));
 const publicExcerpt=excerpt?{bytes:excerpt.bytes,sha256:excerpt.sha256,seconds:excerpt.seconds,width:1080,height:1920,
  sourceVideoSha256:excerpt.sourceVideoSha256,sourceCaptionsSha256:excerpt.sourceCaptionsSha256,selection:excerpt.selection,
  captions:{bytes:excerpt.captions.bytes,sha256:excerpt.captions.sha256},youtubeShort:excerpt.youtubeShort}:undefined;
 const metadata=JSON.stringify({schema:1,date:input.manifest.date,edition:'it',publicationKey,kind:input.kind,stories,
  asset:{...cover.asset,...(input.slot?{slot:input.slot}:{}),...(publicExcerpt?{excerpt:publicExcerpt}:{})}});
 const transferId=['cover',input.id,publicationKey,input.kind,cover.asset.sha256,digest(metadata)].join('-');
 const selection=cover.asset.selection;
 const receiptKey=selection?`${input.kind}-${digest(JSON.stringify([selection.storyId,selection.start,selection.end]))}`:input.kind;
 const directory=path.join(root,transferId);
 await writeCoverFile(path.join(directory,'cover.jpg'),cover.body);
 await writeCoverFile(path.join(directory,'cover.json'),metadata);
 if(excerpt){await copyFile(excerpt.path,path.join(directory,'excerpt.mp4'));await copyFile(excerpt.captions.path,path.join(directory,'excerpt.vtt'));}
 return {transferId,jobId:input.id,kind:input.kind,cacheHit:cover.cacheHit,selection,receiptKey};
}

/** Retain the exact official caption text and measured intervals of the cut. */
export function excerptCaptions(vtt:string,selection:HighlightSelection){
 const seconds=(s:string)=>s.split(':').reduce((n,v)=>n*60+Number(v),0);
 const stamp=(s:number)=>{const ms=Math.round(s*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
 const cues=[];
 for(const block of vtt.trim().split(/\r?\n\r?\n/u)){
  const lines=block.split(/\r?\n/u),i=lines.findIndex(line=>line.includes(' --> '));if(i<0)continue;
  const match=/^(\d{2}:\d{2}:\d{2}\.\d{3}) --> (\d{2}:\d{2}:\d{2}\.\d{3})$/u.exec(lines[i]);if(!match)throw Error('Tempi WebVTT ufficiali non validi');
  const start=seconds(match[1]),end=seconds(match[2]);if(end<=selection.start||start>=selection.end)continue;
  if(start<selection.start-.002||end>selection.end+.002)throw Error('Il taglio interrompe un sottotitolo ufficiale');
  cues.push(`${cues.length+1}\n${stamp(Math.max(0,start-selection.start))} --> ${stamp(Math.min(selection.end,end)-selection.start)}\n${lines.slice(i+1).join('\n')}`);
 }
 if(!vtt.startsWith('WEBVTT')||!cues.length)throw Error('Sottotitoli ufficiali del taglio mancanti');
 return 'WEBVTT\n\n'+cues.join('\n\n')+'\n';
}

async function excerptBytes(file:string){
 const hash=createHash('sha256');
 let bytes=0;
 for await(const chunk of createReadStream(file)){hash.update(chunk);bytes+=chunk.length;}
 return {bytes,sha256:hash.digest('hex')};
}

/** Give distribution exact approved copy for the interval it already selected. */
export function youtubeShortEditorial(manifest:Pick<TgManifest,'date'|'cues'>,script:Pick<TgScript,'sentences'|'headlines'>,
 selection:HighlightSelection,publicationKey:string){
 const approvedText=new Set(script.sentences.filter(sentence=>sentence.storyId===selection.storyId).map(sentence=>sentence.text));
 return {
  publicationKey,
  editionUrl:DAILY_SITE_ORIGIN+siteEditionPath('it',manifest.date),
  outsideCut:manifest.cues.filter(cue=>cue.storyId===selection.storyId&&approvedText.has(cue.text)
   &&(cue.end<=selection.start||cue.start>=selection.end)).map(({text,start,end})=>({text,start,end})),
  otherStories:coverStories(manifest,script).filter(story=>story.storyId!==selection.storyId)
   .map(({storyId,title})=>({storyId,title,bridge:`Nel Daily trovi anche «${title.trim()}».`})),
 };
}

/** Frame-accurate vertical cut, reusable by both Daily and original programmes. */
export async function prepareVerticalExcerpt({id,assets,manifest,script,selection,signal}:Omit<Parameters<typeof prepareDailyCover>[0],'kind'|'selection'>&{selection:HighlightSelection},publicationKey:string,root:string){
 if(!/^[a-f0-9]{64}$/u.test(publicationKey))throw Error('Dati estratto non validi');
 dailyCoverInput('instagramHighlight',manifest,script,selection);
 const master=assets.find(asset=>asset.name==='portrait.mp4');
 if(!master)throw Error('Master verticale mancante');
 const binding={revision:1,date:manifest.date,publicationKey,sourceVideoSha256:master.sha256,selection};
 const folder=path.join(root,'excerpts',id,publicationKey,digest(JSON.stringify(binding)));
 const file=path.join(folder,'excerpt.mp4'),receipt=path.join(folder,'excerpt.json');
 const cached=await readFile(receipt,'utf8').then(value=>JSON.parse(value)).catch(error=>{
  if((error as NodeJS.ErrnoException).code==='ENOENT'||error instanceof SyntaxError)return undefined;
  throw error;
 });
 const bound=cached&&Object.entries(binding).every(([key,value])=>JSON.stringify(cached[key])===JSON.stringify(value));
 const existing=bound?await excerptBytes(file).catch(error=>{
  if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;
  throw error;
 }):undefined;
 let excerpt=existing&&existing.bytes>0&&existing.bytes===cached.bytes&&existing.sha256===cached.sha256?existing:undefined;
 if(!excerpt){
  const verifyMaster=async()=>{
   const actual=await inspectArtifact(id,'portrait.mp4');
   if(actual.bytes!==master.bytes||actual.sha256!==master.sha256)throw Error('Video sorgente diverso dal master');
  };
  await verifyMaster();
  await mkdir(folder,{recursive:true,mode:0o700});
  const partial=path.join(folder,randomUUID()+'.partial.mp4');
  try{
   await run('ffmpeg',['-nostdin','-v','error','-ss',String(selection.start),'-i',path.join(jobDirectory(id),'portrait.mp4'),
    '-t',String(selection.end-selection.start),'-map','0:v:0','-map','0:a:0','-c:v','libx264','-preset','veryfast',
    '-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',partial],{signal});
   const {stdout}=await run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,width,height','-of','json',partial],{signal});
   const probe=JSON.parse(stdout),video=probe.streams.find((stream:{codec_type:string})=>stream.codec_type==='video');
   const duration=Number(probe.format.duration),expected=selection.end-selection.start;
   if(!video||video.width!==1080||video.height!==1920||!probe.streams.some((stream:{codec_type:string})=>stream.codec_type==='audio')
     ||!Number.isFinite(duration)||Math.abs(duration-expected)>1/(manifest.fps??50)+.025)throw Error('Formato o durata estratto non conformi');
   await verifyMaster();
   excerpt=await excerptBytes(partial);
   if(!excerpt.bytes)throw Error('Estratto video vuoto');
   await rename(partial,file);
   await writeCoverFile(receipt,JSON.stringify({...binding,...excerpt}));
  }finally{await unlink(partial).catch(()=>undefined);}
 }
 const sourceCaptions=assets.find(asset=>asset.name==='captions.vtt');
 const captionBody=await readFile(path.join(jobDirectory(id),'captions.vtt'));
 if(!sourceCaptions||sourceCaptions.bytes!==captionBody.length||sourceCaptions.sha256!==digest(captionBody))throw Error('Sottotitoli diversi dal master approvato');
 const body=excerptCaptions(captionBody.toString(),selection),captionsFile=path.join(folder,'excerpt.vtt');await writeCoverFile(captionsFile,body);
 return {...excerpt,path:file,sourceVideoSha256:master.sha256,selection,seconds:selection.end-selection.start,
  sourceCaptionsSha256:sourceCaptions.sha256,captions:{path:captionsFile,bytes:Buffer.byteLength(body),sha256:digest(body)}};
}

/** The distributor supplies one selection for both the cut and its cover. */
export async function prepareHighlightTransfer(input:Parameters<typeof prepareDailyCover>[0]&{slot?:'diurno'|'serale'},publicationKey:string,root:string){
 if(input.kind!=='instagramHighlight'||!input.selection)throw Error('Dati estratto non validi');
 const excerpt=await prepareVerticalExcerpt({...input,selection:input.selection},publicationKey,root);
 const youtubeShort=youtubeShortEditorial(input.manifest,input.script,input.selection,publicationKey);
 const cover=await prepareCoverTransfer(input,publicationKey,root,{...excerpt,youtubeShort});
 return {...cover,excerpt:{...excerpt,youtubeShort}};
}
