/** File persistence only. Editorial policy/adapters stay in production-runner. */
import {mkdir,open,readFile,writeFile,rename,unlink,realpath} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {privateEditorialDuration,localEditionDate} from './schedule';
import type {TgJob,TgProduct} from './types';
import type {ProductionRuntime} from './production-runner';
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const privateStates=new Set(['queued','researching','writing','verifying','editorial_ready','blocked','failed']);
export async function createPrivateEditorialJob(root:string,product:TgProduct,now=new Date()){
 if(process.env.TG_PUBLISH_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='false'||product.textReviewMode!=='manual'||product.productionStandard!=='cdaily-v1')throw Error('Prova privata: richiesti blocco voce/pubblicazione e gate manuale');
 const base=path.resolve(await realpath(root),'.tg-artifacts/private-editorial');await mkdir(base,{recursive:true,mode:0o700});
 if(await realpath(base)!==base)throw Error('Percorso privato non canonico');
 const lock=path.join(base,'active.lock'),handle=await open(lock,'wx',0o600);
 let directory:string|undefined;
 try{
  await handle.writeFile(JSON.stringify({pid:process.pid,at:now.toISOString()}));
  const id=randomBytes(12).toString('hex'),date=localEditionDate(now,product.timezone);
  const duration=privateEditorialDuration(product,date);
  const job:TgJob={id,date,edition:product.edition,product:structuredClone(product),state:'queued',assets:[],issues:[],events:[],attempts:0,editorialRepairs:0,durationRepairs:0,revision:0,deliveries:[],createdAt:now.toISOString(),updatedAt:now.toISOString(),
   privateEditorial:{kind:'private-editorial',publicationEligible:false,startedAt:now.toISOString(),deadline:new Date(now.getTime()+duration).toISOString()}};
  directory=path.join(base,date,id);await mkdir(directory,{recursive:true,mode:0o700});
  const file=path.join(directory,'session.json');await writeFile(file,JSON.stringify(job,null,2)+'\n',{flag:'wx',mode:0o600});
  const identity=digest({id,date,product,permit:job.privateEditorial});
  const readJob=async()=>{
   const saved=JSON.parse(await readFile(file,'utf8')) as TgJob;
   if(digest({id:saved.id,date:saved.date,product:saved.product,permit:saved.privateEditorial})!==identity||!privateStates.has(saved.state)||saved.assets.length||saved.manifest||saved.approvedAt||saved.sitePublication||saved.deliveries.length||saved.textApproval)throw Error('Stato privato alterato o non isolato');
   return saved;
  };
  const persist=async(saved:TgJob)=>{await writeFile(file+'.partial',JSON.stringify(saved,null,2)+'\n',{mode:0o600});await rename(file+'.partial',file);};
  const checkpoint:ProductionRuntime['checkpoint']=async(state,data,detail)=>{
   if(!privateStates.has(state)||['id','date','product','privateEditorial','attempts'].some(k=>k in data)||data.manifest||data.assets?.length||data.approvedAt||data.sitePublication||data.deliveries?.length||data.textApproval||data.publicationPlan||data.review)throw Error('Prova privata: operazione non consentita');
   const current=await readJob();
   for(const [key,value] of Object.entries(data))if(value===undefined)delete (current as unknown as Record<string,unknown>)[key];
   Object.assign(current,Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined)),{state,revision:(current.revision??0)+1,updatedAt:new Date().toISOString()});
   current.events=[...current.events,{at:current.updatedAt,stage:state,detail}].slice(-50);await persist(current);
   console.log(JSON.stringify({event:'private_editorial_checkpoint',jobId:id,state,revision:current.revision,detail}));
  };
  return {directory,job,readJob,checkpoint,
   async beginAttempt(){const current=await readJob();if(current.state!=='queued'||current.attempts>=3)throw Error('Budget o stato privato non riprendibile');current.attempts++;await persist(current);return current;},
   async release(){await handle.close();await unlink(lock);},
  };
 }catch(error){await handle.close();await unlink(lock);throw error;}
}
