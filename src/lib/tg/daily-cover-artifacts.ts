import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,readdir,rename,unlink,writeFile} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {artifactRoot,inspectArtifact,jobDirectory} from './artifacts';
import {coverStories,dailyCoverFormats,dailyCoverInput,renderDailyCover,type DailyCoverKind,type HighlightSelection} from './daily-cover-renderer';
import type {TgAsset,TgManifest,TgScript} from './types';

const revision=2;
export const dailyKinds=['instagramDaily','youtubeDaily'] as const;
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
 return Object.fromEntries(['portrait.mp4','landscape.mp4'].map(name=>[name,assets.find(a=>a.name===name)?.sha256??null]));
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

export async function prepareCoverTransfer(input:Parameters<typeof prepareDailyCover>[0],publicationKey:string,root:string){
 if(!/^[a-f0-9]{64}$/u.test(publicationKey))throw Error('Chiave di pubblicazione non valida');
 const cover=await prepareDailyCover(input);
 const stories=coverStories(input.manifest,input.script).map(({storyId,title,start,end})=>({storyId,title,start,end}));
 const metadata=JSON.stringify({schema:1,date:input.manifest.date,edition:'it',publicationKey,kind:input.kind,stories,asset:cover.asset});
 const transferId=['cover',input.id,publicationKey,input.kind,cover.asset.sha256,digest(metadata)].join('-');
 const selection=cover.asset.selection;
 const receiptKey=selection?`${input.kind}-${digest(JSON.stringify([selection.storyId,selection.start,selection.end]))}`:input.kind;
 const directory=path.join(root,transferId);
 await writeCoverFile(path.join(directory,'cover.jpg'),cover.body);
 await writeCoverFile(path.join(directory,'cover.json'),metadata);
 return {transferId,jobId:input.id,kind:input.kind,cacheHit:cover.cacheHit,selection,receiptKey};
}

async function excerptBytes(file:string){
 const hash=createHash('sha256');
 let bytes=0;
 for await(const chunk of createReadStream(file)){hash.update(chunk);bytes+=chunk.length;}
 return {bytes,sha256:hash.digest('hex')};
}

/** The distributor supplies one selection for both the cut and its cover. */
export async function prepareHighlightTransfer(input:Parameters<typeof prepareDailyCover>[0],publicationKey:string,root:string){
 const {id,assets,manifest,script,selection,signal}=input;
 if(input.kind!=='instagramHighlight'||!selection||!/^[a-f0-9]{64}$/u.test(publicationKey))throw Error('Dati estratto non validi');
 dailyCoverInput(input.kind,manifest,script,selection);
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
 const cover=await prepareCoverTransfer(input,publicationKey,root);
 return {...cover,excerpt:{...excerpt,path:file,sourceVideoSha256:master.sha256,selection}};
}
