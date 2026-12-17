import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inspectFile,jobDirectory} from './artifacts';
import {prepareDailyCover,prepareVerticalExcerpt} from './daily-cover-artifacts';
import {mediaCommand,measurePcm} from './final-review-media';
import {captionsVtt,inspectCaptionText} from './timeline';
import {punctuateSpeechWordAnchors,type SpeechWord} from '@conclavia/avatar-kit/speech';
import type {TgJob,TgManifest} from './types';
import type {MaQuindiDraft} from './ma-quindi-editorial';

export const sha256=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export const maQuindiEpisodeId=(date:string)=>'ma-quindi-it-'+date;
export const maQuindiFiles=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','clip.mp4','clip.vtt',
 'cover-youtube.jpg','cover-vertical.jpg','cover-clip.jpg'] as const;
export type MaQuindiFileName=typeof maQuindiFiles[number];
export class MaQuindiCutError extends Error {}

export function maQuindiCut(manifest:TgManifest,through:number,words:SpeechWord[]){
 const cues=manifest.cues.slice(0,through+1),last=cues.at(-1),next=manifest.cues[through+1];
 if(!last||!next||!manifest.fps||cues.some(c=>c.storyId!==cues[0].storyId))throw new MaQuindiCutError('Il passaggio non ha confini verificabili');
 const fps=manifest.fps;
 const start=Math.max(0,Math.floor((cues[0].start-.10)*fps)/fps);
 const end=Math.floor(Math.min(last.end+.18,next.start)*fps)/fps;
 const seconds=Math.round((end-start)*fps)/fps;
 if(end<last.end||seconds<30||seconds>60)throw new MaQuindiCutError('Il parlato misurato non consente un taglio completo da 30 a 60 secondi');
 const selection={storyId:last.storyId,start,end};
 const included=words.filter(word=>word.start>=start-1e-7&&word.end<=end+1e-7)
  .map(word=>({...word,start:word.start-start,end:word.end-start}));
 const excerpt={...manifest,seconds,cues:cues.map(c=>({...c,start:c.start-start,end:c.end-start}))};
 const captions=captionsVtt(excerpt,included);
 const evidence=inspectCaptionText(excerpt,included,captions);
 return {selection,seconds,captions,evidence};
}

export async function measuredMaQuindiCut(job:TgJob,draft:MaQuindiDraft){
 const timing=JSON.parse(await readFile(path.join(jobDirectory(job.id),'word-timings.json'),'utf8')) as {words:SpeechWord[]};
 return maQuindiCut(job.manifest!,draft.clipThrough,punctuateSpeechWordAnchors(draft.script.sentences.map(s=>s.text),timing.words));
}

export async function collectMaQuindiFiles(job:TgJob,draft:MaQuindiDraft,work:string,signal:AbortSignal){
 const {id,assets}=job,manifest=job.manifest!,script=job.script!,directory=jobDirectory(id);
 const cut=await measuredMaQuindiCut(job,draft);
 const excerpt=await prepareVerticalExcerpt({id,assets,manifest,script,selection:cut.selection,signal},
  sha256(JSON.stringify([id,cut.selection])),work);
 const pcm=await mediaCommand('ffmpeg',['-v','error','-xerror','-i',excerpt.path,'-map','0:a:0','-ac','1','-ar','16000','-f','s16le','pipe:1'],signal);
 const audio=measurePcm(pcm);
 if(Math.abs(pcm.length/32000-cut.seconds)>.12||audio.rms<.004||audio.clippedRatio>.001
  ||audio.leadingSilence>1||audio.trailingSilence>1)throw new MaQuindiCutError('Audio del taglio incompleto o margini del parlato non conformi');
 await mediaCommand('ffmpeg',['-v','error','-xerror','-i',excerpt.path,'-map','0:v:0','-an','-f','null','-'],signal,1000);
 for(const at of [0,cut.seconds-1/(manifest.fps??50)]){
  const frame=await mediaCommand('ffmpeg',['-v','error','-xerror','-ss',String(at),'-i',excerpt.path,'-frames:v','1','-vf','scale=360:-2','-f','image2pipe','-vcodec','mjpeg','pipe:1'],signal,600000);
  if(frame.length<1000)throw new MaQuindiCutError('Fotogramma al confine del taglio mancante');
 }
 const coverSpecs=[
  {name:'cover-youtube.jpg',kind:'youtubeDaily'},
  {name:'cover-vertical.jpg',kind:'instagramDaily'},
  {name:'cover-clip.jpg',kind:'instagramHighlight',selection:cut.selection},
 ] as const;
 const mediaDirectory=path.join(work,'delivery-media');
 await mkdir(mediaDirectory,{recursive:true,mode:0o700});
 const coverFiles=[];
 for(const spec of coverSpecs){
  const {name,...settings}=spec;
  const cover=await prepareDailyCover({id,assets,manifest,script,signal,...settings});
  const file=path.join(mediaDirectory,name);
  await writeFile(file,cover.body,{mode:0o600});
  coverFiles.push({name,path:file,bytes:cover.asset.bytes,sha256:cover.asset.sha256,width:cover.asset.width,height:cover.asset.height});
 }
 const captionsFile=path.join(mediaDirectory,'clip.vtt');
 await writeFile(captionsFile,cut.captions,{mode:0o600});
 const checkedAssets=await Promise.all(maQuindiFiles.slice(0,4).map(async raw=>{
  const name=raw as 'landscape.mp4'|'portrait.mp4'|'audio.mp3'|'captions.vtt';
  const expected=assets.find(asset=>asset.name===name);
  const file=path.join(directory,name),actual=await inspectFile(file,name,expected?.duration);
  if(!expected||expected.sha256!==actual.sha256||expected.bytes!==actual.bytes)throw Error('Asset originale cambiato durante la consegna');
  return {...actual,path:file,...(name==='landscape.mp4'?{width:1920,height:1080}:name==='portrait.mp4'?{width:1080,height:1920}:{})};
 }));
 return {selection:cut.selection,seconds:cut.seconds,subtitleProof:{maxLines:cut.evidence.maxLines,maxLineCharacters:cut.evidence.maxLineCharacters},
  files:[...checkedAssets,{name:'clip.mp4',path:excerpt.path,sha256:excerpt.sha256,bytes:excerpt.bytes,duration:cut.seconds,width:1080,height:1920},
   {...await inspectFile(captionsFile,'clip.vtt'),path:captionsFile},...coverFiles]};
}

export async function copyMaQuindiFile(file:{path:string;name:string;bytes:number;sha256:string},target:string){
 const destination=path.join(target,file.name);
 await copyFile(file.path,destination,constants.COPYFILE_FICLONE);
 const actual=await inspectFile(destination,file.name);
 if(actual.sha256!==file.sha256||actual.bytes!==file.bytes)throw Error('Asset cambiato prima del trasferimento');
}
