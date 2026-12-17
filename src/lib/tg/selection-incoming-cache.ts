import {createHash,randomUUID} from 'node:crypto';
import {readFile,mkdir,writeFile,link,unlink} from 'node:fs/promises';
import path from 'node:path';
import {dailySiteProduct,localEditionDate} from './schedule';
import {selectionConfigurationDigest,selectionProductDigest,selectionSnapshotIsCurrent} from './selection-snapshot';
import type {CoverageRecoveryContext,CoverageRecoveryPorts} from './coverage-recovery';
import type {TgJob,TgResearch} from './types';

const canonical=(value:unknown):string=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
 ?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))):item);
const digest=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
export class SelectionIncomingCacheError extends Error{
 readonly code='selection_incoming_cache_invalid';
 constructor(){super('Checkpoint locale delle candidate non integro o non corrispondente: nessun nuovo invio automatico');this.name='SelectionIncomingCacheError';}
}
interface Binding{
 jobId:string;edition:string;date:string;round:number;productSha256:string;configurationSha256:string;snapshotSha256:string;priorSha256:string;
}
interface Receipt{version:1;binding:Binding;completedAt:string;incoming:TgResearch;sha256:string}
const scoped=(job:TgJob,now:Date)=>/^[a-f\d]{24}$/u.test(job.id)&&job.edition==='it'&&job.product.automatic&&dailySiteProduct(job.product)
 &&job.product.programme!=='ma-quindi'&&job.product.productionMode!=='editorial'&&job.product.textReviewMode!=='manual'
 &&!job.textApproval&&!job.privateEditorial&&!job.manifest?.demo&&!job.manifest?.historicalRehearsal
 &&['queued','researching'].includes(job.state)&&job.date===localEditionDate(now,job.product.timezone);

/** Completed candidate generation is durable before its Mongo checkpoint.
 * Reuse is not source admission: the ordinary corroborator still runs. */
export function selectionIncomingCache(job:TgJob,directory:string,options:{now?:()=>Date;onReuse?:(receipt:{round:number;completedAt:string;sha256:string})=>Promise<void>}={}):Pick<CoverageRecoveryPorts,'readIncoming'|'saveIncoming'>|undefined{
 const clock=()=>options.now?.()??new Date();
 if(!scoped(job,clock()))return undefined;
 const binding=(context:CoverageRecoveryContext):Binding|undefined=>{
  const snapshot=context.selection,now=clock();
  if(!scoped(job,now)||!snapshot||!selectionSnapshotIsCurrent(snapshot,job.product,context.round,new Date(snapshot.at))
   ||Date.parse(snapshot.at)>now.getTime()||localEditionDate(new Date(snapshot.at),job.product.timezone)!==job.date
   ||snapshot.productSha256!==selectionProductDigest(job.product)||snapshot.configurationSha256!==selectionConfigurationDigest(job.product))return undefined;
  return{jobId:job.id,edition:job.edition,date:job.date,round:context.round,productSha256:snapshot.productSha256,
   configurationSha256:snapshot.configurationSha256,snapshotSha256:digest(snapshot),
   priorSha256:digest({retained:context.retained,rejectedKeys:context.rejectedKeys,feedback:context.feedback})};
 };
 const file=(expected:Binding)=>path.join(directory,`round-${expected.round}-${digest(expected)}.json`);
 const read=async(expected:Binding):Promise<Receipt|undefined>=>{
  let text:string;
  try{text=await readFile(file(expected),'utf8');}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return undefined;throw new SelectionIncomingCacheError();}
  try{
   const receipt=JSON.parse(text) as Receipt,completed=Date.parse(receipt.completedAt);
   if(receipt.version!==1||canonical(receipt.binding)!==canonical(expected)||!receipt.incoming||!Array.isArray(receipt.incoming.stories)||!Array.isArray(receipt.incoming.sources)
    ||!Number.isFinite(completed)||completed>clock().getTime()+60_000
    ||receipt.sha256!==digest({version:receipt.version,binding:receipt.binding,completedAt:receipt.completedAt,incoming:receipt.incoming}))throw new SelectionIncomingCacheError();
   return receipt;
  }catch{throw new SelectionIncomingCacheError();}
 };
 return{
  readIncoming:async context=>{
   const expected=binding(context);if(!expected)return undefined;
   const receipt=await read(expected);if(!receipt)return undefined;
   if(receipt.incoming.collectedAt!==context.selection!.at||Date.parse(receipt.completedAt)<Date.parse(context.selection!.at))throw new SelectionIncomingCacheError();
   await options.onReuse?.({round:context.round,completedAt:receipt.completedAt,sha256:receipt.sha256});
   return{incoming:receipt.incoming,incomingAt:receipt.completedAt};
  },
  saveIncoming:async(context,incoming,incomingAt)=>{
   const expected=binding(context);if(!expected)return;
   if(incoming.collectedAt!==context.selection!.at||!Number.isFinite(Date.parse(incomingAt))||Date.parse(incomingAt)<Date.parse(context.selection!.at))throw new SelectionIncomingCacheError();
   const value={version:1 as const,binding:expected,completedAt:incomingAt,incoming},receipt={...value,sha256:digest(value)};
   const existing=await read(expected);
   if(existing){if(digest(existing.incoming)!==digest(incoming))throw new SelectionIncomingCacheError();return;}
   await mkdir(directory,{recursive:true,mode:0o700});
   const destination=file(expected),temporary=destination+'.'+randomUUID()+'.partial';
   try{
    await writeFile(temporary,JSON.stringify(receipt),{flag:'wx',mode:0o600});
    try{await link(temporary,destination);}catch(error){
     if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;
     const current=await read(expected);if(!current||digest(current.incoming)!==digest(incoming))throw new SelectionIncomingCacheError();
    }
   }finally{await unlink(temporary).catch(()=>undefined);}
  },
 };
}
