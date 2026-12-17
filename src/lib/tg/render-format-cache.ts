import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {lstat,mkdir,readFile,rename,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {inspectArtifact,inspectFile,jobDirectory} from './artifacts';
import type {TgAsset,TgManifest} from './types';

export type DailyVideoFormat='landscape'|'portrait';
const sha=(obj:unknown)=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
const hex=/^[a-f0-9]{64}$/u;

/** The manifest includes the script, camera cues and master clock. The
 * producer adds the loaded visual bundle, verified bookends and timed words.
 * Bump this version when encoding or mux parameters change. */
export async function renderInputBinding(id:string,manifest:TgManifest,renderer:string,profile:unknown,bookends:unknown,signal:AbortSignal){
 signal.throwIfAborted();
 if(!hex.test(renderer))throw Error('Identità renderer mancante');
 const file=path.join(jobDirectory(id),'track.wav');
 if(!(await lstat(file)).isFile())throw Error('Traccia Daily non regolare');
 const audio=await inspectFile(file,'track.wav');
 signal.throwIfAborted();
 return sha({version:1,id,manifest,renderer,profile,bookends,audio});
}

function receiptFile(id:string,key:string,format:DailyVideoFormat){
 if(!hex.test(key))throw Error('Impronta video Daily non valida');
 return path.join(jobDirectory(id),'render-formats',key+'-'+format+'.json');
}

function valid(asset:TgAsset,format:DailyVideoFormat,seconds:number){
 return asset?.name===format+'.mp4'&&hex.test(asset.sha256)&&Number.isSafeInteger(asset.bytes)&&asset.bytes>0
  &&asset.duration!==undefined&&Number.isFinite(asset.duration)&&Math.abs(asset.duration-seconds)<=.1
  &&Object.keys(asset).sort().join(',')==='bytes,duration,name,sha256';
}

/** Only the renderer, after its successful mux and probe, records an asset.
 * An interrupted write cannot replace a previous receipt with partial JSON. */
export async function recordVideo(id:string,key:string,format:DailyVideoFormat,seconds:number,asset:TgAsset,signal:AbortSignal){
 signal.throwIfAborted();
 if(!valid(asset,format,seconds))throw Error('Formato video Daily non confermato');
 const file=receiptFile(id,key,format),tmp=file+'.'+randomUUID()+'.partial';
 const data={version:1,id,key,format,asset};
 await mkdir(path.dirname(file),{recursive:true,mode:0o700});
 try{
  await writeFile(tmp,JSON.stringify({...data,sha256:sha(data)}),{flag:'wx',mode:0o600});
  signal.throwIfAborted();
  await rename(tmp,file);
 }finally{await unlink(tmp).catch(()=>undefined);}
}

export async function readVideo(id:string,key:string,format:DailyVideoFormat,seconds:number,signal:AbortSignal,verify:(file:string)=>Promise<void>):Promise<TgAsset|undefined>{
 signal.throwIfAborted();
 try{
  const file=receiptFile(id,key,format),stat=await lstat(file);
  if(!stat.isFile()||stat.size>4096)return;
  const saved=JSON.parse(await readFile(file,'utf8'));
  if(!saved||saved.version!==1||saved.id!==id||saved.key!==key||saved.format!==format
   ||Object.keys(saved).sort().join(',')!=='asset,format,id,key,sha256,version'||!valid(saved.asset,format,seconds))return;
  const {sha256,...receipt}=saved;if(sha256!==sha(receipt))return;
  const target=path.join(jobDirectory(id),saved.asset.name);
  if(!(await lstat(target)).isFile())return;
  const asset=await inspectArtifact(id,saved.asset.name,saved.asset.duration);
  signal.throwIfAborted();
  if(asset.bytes!==saved.asset.bytes||asset.sha256!==saved.asset.sha256)return;
  await verify(target);
  signal.throwIfAborted();
  return asset;
 }catch(error){
  signal.throwIfAborted();
  const code=(error as NodeJS.ErrnoException).code;
  if(code&&code!=='ENOENT')throw error;
  // Malformed receipt or undecodable output. Only that format is rebuilt.
  return;
 }
}

/** Independent browser/encoder per orientation. Never restart while a sibling
 * still owns files. Even on rejection wait for both shutdown paths. */
export async function completeDailyVideos(formats:readonly DailyVideoFormat[],parallel:boolean,signal:AbortSignal,
 load:(format:DailyVideoFormat)=>Promise<TgAsset|undefined>,
 render:(format:DailyVideoFormat)=>Promise<TgAsset>){
 const ready=new Map<DailyVideoFormat,TgAsset>();
 signal.throwIfAborted();
 for(const format of formats){
  const cached=await load(format);
  if(cached)ready.set(format,cached);
 }
 const pending=formats.filter(f=>!ready.has(f));
 const one=async(format:DailyVideoFormat)=>{
  signal.throwIfAborted();
  const video=await render(format);
  signal.throwIfAborted();
  ready.set(format,video);
 };
 if(parallel&&pending.length===2){
  const both=await Promise.allSettled(pending.map(one));
  signal.throwIfAborted();
  for(const [i,result] of both.entries()){
   if(result.status!=='rejected')continue;
   const format=pending[i];
   // A browser may have failed only during shutdown after the file was committed.
   const saved=await load(format);
   if(saved)ready.set(format,saved);
   else{
    console.warn('Daily, ripresa sequenziale del formato '+format);
    await one(format);
   }
  }
 }else for(const format of pending)await one(format);
 signal.throwIfAborted();
 return formats.map(f=>ready.get(f)!);
}
