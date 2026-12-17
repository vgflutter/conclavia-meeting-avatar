import 'server-only';
import {createHash,randomUUID} from 'node:crypto';
import {lstat,mkdir,readFile,rename,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {inspectArtifact,jobDirectory} from './artifacts';
import {dailySiteProduct,localEditionDate} from './schedule';
import type {TgAsset,TgJob,TgManifest} from './types';

const names=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'] as const;
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
interface BundleReceipt{version:1;state:'render-complete';jobId:string;date:string;manifestSha256:string;completedAt:string;assets:TgAsset[];sha256:string;binding?:string}
const validAssets=(assets:TgAsset[],manifest:TgManifest)=>Array.isArray(assets)&&assets.length===names.length&&names.every(name=>assets.filter(asset=>asset?.name===name).length===1)
 &&assets.every(asset=>Number.isSafeInteger(asset.bytes)&&asset.bytes>0&&/^[a-f\d]{64}$/u.test(asset.sha256)
  &&Object.keys(asset).every(key=>['name','bytes','sha256','duration'].includes(key))
  &&(asset.duration===undefined||Number.isFinite(asset.duration)&&Math.abs(asset.duration-manifest.seconds)<=.1)
  &&(!asset.name.endsWith('.mp4')||asset.duration!==undefined));
const location=(id:string,manifest:TgManifest,binding?:string)=>path.join(jobDirectory(id),'render-bundles',
 digest(binding?JSON.stringify([manifest,binding]):JSON.stringify(manifest))+'.json');
const checkSignal=(signal:AbortSignal)=>signal.throwIfAborted();

/** This opt-in belongs only to the current automatic Daily worker. Interactive
 * renderMedia callers keep their ordinary fresh-render default. */
export function renderBundleCacheAllowed(job:TgJob,manifest:TgManifest,context:{macDaily:boolean;mediaReviewMode:string|undefined;now:Date}){
 return context.macDaily&&context.mediaReviewMode==='ai'&&job.edition==='it'&&job.product.automatic&&dailySiteProduct(job.product)
  &&job.product.productionMode==='full'&&job.product.textReviewMode!=='manual'&&job.product.programme!=='ma-quindi'
  &&!job.privateEditorial&&!job.textApproval&&!manifest.demo&&!manifest.historicalRehearsal
  &&manifest.date===job.date&&job.date===localEditionDate(context.now,job.product.timezone);
}

async function filesMatch(id:string,manifest:TgManifest,assets:TgAsset[],signal:AbortSignal){
 if(!validAssets(assets,manifest)||assets.find(asset=>asset.name==='manifest.json')?.sha256!==digest(JSON.stringify(manifest)))return false;
 for(const asset of assets){
  checkSignal(signal);
  const file=await lstat(path.join(jobDirectory(id),asset.name));if(!file.isFile()||file.isSymbolicLink())return false;
  const actual=await inspectArtifact(id,asset.name);checkSignal(signal);
  if(actual.bytes!==asset.bytes||actual.sha256!==asset.sha256)return false;
 }
 return true;
}

/** A missing, partial or altered bundle is a cache miss, never an approval and
 * never a new permanent block. Permission/storage errors retain normal retry. */
export async function readRenderBundleCache(id:string,manifest:TgManifest,signal:AbortSignal,binding?:string):Promise<TgAsset[]|undefined>{
 checkSignal(signal);const file=location(id,manifest,binding);let text:string;
 try{
  const stat=await lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>64_000)return undefined;
  text=await readFile(file,'utf8');checkSignal(signal);if(Buffer.byteLength(text)>64_000)return undefined;
 }catch(error){checkSignal(signal);if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw error;}
 let receipt:BundleReceipt;
 try{receipt=JSON.parse(text) as BundleReceipt;}catch{return undefined;}
 if(!receipt||receipt.version!==1||receipt.state!=='render-complete'||receipt.jobId!==id||receipt.date!==manifest.date
  ||receipt.binding!==binding
  ||receipt.manifestSha256!==digest(JSON.stringify(manifest))||!Number.isFinite(Date.parse(receipt.completedAt))
  ||Date.parse(receipt.completedAt)>Date.now()+60_000||!validAssets(receipt.assets,manifest)
  ||Object.keys(receipt).sort().join(',')!=='assets,'+(binding?'binding,':'')+'completedAt,date,jobId,manifestSha256,sha256,state,version')return undefined;
 const {sha256,...value}=receipt;if(sha256!==digest(JSON.stringify(value)))return undefined;
 try{if(!await filesMatch(id,manifest,receipt.assets,signal))return undefined;}
 catch(error){checkSignal(signal);const code=(error as NodeJS.ErrnoException).code;if(code&&code!=='ENOENT')throw error;return undefined;}
 checkSignal(signal);return receipt.assets;
}

/** Call only with assets returned by a completed, validated render (or an
 * explicit verified recovery). This records bytes, never a final-review verdict. */
export async function writeRenderBundleReceipt(id:string,manifest:TgManifest,assets:TgAsset[],signal:AbortSignal,binding?:string):Promise<void>{
 checkSignal(signal);
 if(!await filesMatch(id,manifest,assets,signal))throw Error('Pacchetto render non completo o non corrispondente: ricevuta non salvata');
 const value={version:1 as const,state:'render-complete' as const,jobId:id,date:manifest.date,manifestSha256:digest(JSON.stringify(manifest)),completedAt:new Date().toISOString(),assets};
 const file=location(id,manifest,binding),temporary=file+'.'+randomUUID()+'.partial';
 await mkdir(path.dirname(file),{recursive:true,mode:0o700});
 try{
  const payload=binding?{...value,binding}:value;
  await writeFile(temporary,JSON.stringify({...payload,sha256:digest(JSON.stringify(payload))}),{flag:'wx',mode:0o600});
  checkSignal(signal);await rename(temporary,file);checkSignal(signal);
 }finally{await unlink(temporary).catch(()=>undefined);}
}
