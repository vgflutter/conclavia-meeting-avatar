/** File persistence only. Editorial policy/adapters stay in production-runner. */
import {mkdir,open,readFile,writeFile,rename,unlink,realpath} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {privateEditorialDuration,localEditionDate} from './schedule';
import {applyEditorialPatch,type EditorialPatch} from './editorial-patch';
import type {TgJob,TgProduct} from './types';
import type {ProductionRuntime} from './production-runner';
const digest=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const privateStates=new Set(['queued','researching','writing','verifying','editorial_ready','blocked','failed']);
export async function createPrivateEditorialJob(root:string,product:TgProduct,now=new Date(),resumeId?:string,resumeFallback=false,resumeCorrected=false){
 if(process.env.TG_PUBLISH_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='false'||product.textReviewMode!=='manual'||product.productionStandard!=='cdaily-v1')throw Error('Prova privata: richiesti blocco voce/pubblicazione e gate manuale');
 if(resumeId!==undefined&&!/^[a-f0-9]{24}$/u.test(resumeId))throw Error('ID della prova da riprendere non valido');
 const base=path.resolve(await realpath(root),'.tg-artifacts/private-editorial');await mkdir(base,{recursive:true,mode:0o700});
 if(await realpath(base)!==base)throw Error('Percorso privato non canonico');
 const lock=path.join(base,'active.lock'),handle=await open(lock,'wx',0o600);
 let directory:string|undefined;
 try{
  await handle.writeFile(JSON.stringify({pid:process.pid,at:now.toISOString()}));
  const id=resumeId??randomBytes(12).toString('hex'),date=localEditionDate(now,product.timezone);
  const duration=privateEditorialDuration(product,date);
  directory=path.join(base,date,id);
  const file=path.join(directory,'session.json');
  const initial=resumeId?await readFile(file,'utf8'):undefined;
  const job:TgJob=initial?JSON.parse(initial):{id,date,edition:product.edition,product:structuredClone(product),state:'queued',assets:[],issues:[],events:[],attempts:0,editorialRepairs:0,durationRepairs:0,revision:0,deliveries:[],createdAt:now.toISOString(),updatedAt:now.toISOString(),
   privateEditorial:{kind:'private-editorial',publicationEligible:false,startedAt:now.toISOString(),deadline:new Date(now.getTime()+duration).toISOString()}};
  const identity=digest({id,date,product,permit:job.privateEditorial});
  const readJob=async()=>{
   const saved=JSON.parse(await readFile(file,'utf8')) as TgJob;
   if(digest({id:saved.id,date:saved.date,product:saved.product,permit:saved.privateEditorial})!==identity||!privateStates.has(saved.state)||saved.assets.length||saved.manifest||saved.approvedAt||saved.sitePublication||saved.deliveries.length||saved.textApproval)throw Error('Stato privato alterato o non isolato');
   return saved;
  };
  const persist=async(saved:TgJob)=>{await writeFile(file+'.partial',JSON.stringify(saved,null,2)+'\n',{mode:0o600});await rename(file+'.partial',file);};
  if(initial!==undefined){
   const permit=job.privateEditorial,deadline=Date.parse(permit?.deadline??''),started=Date.parse(permit?.startedAt??'');
   const pendingA=job.state==='failed'&&job.technicalFailure?.code==='editorial_budget_limit'&&job.scriptReview?.passed&&job.audit?.passed===undefined;
   const pendingFallback=job.state==='blocked'&&job.narrativeRevision?.status==='fallback'&&job.audit&&!job.scriptReview
    &&job.issues.length===1&&job.issues[0]==='Operazione tg_script_review_b non consentita in questa verifica limitata';
   const correctionInterrupted=job.state==='blocked'&&job.issues.length===1
    &&job.issues[0]==='Operazione tg_editorial_patch non consentita in questa verifica limitata'&&job.audit?.passed===false;
   const pendingCorrection=correctionInterrupted||job.state==='failed'&&job.technicalFailure?.code==='editorial_budget_limit'&&job.scriptReview?.passed===false;
   if(await realpath(directory)!==directory||await realpath(file)!==file||!(resumeCorrected?pendingCorrection:resumeFallback?pendingFallback:pendingA)
    ||!job.script||!job.research||permit?.kind!=='private-editorial'||permit.publicationEligible!==false
    ||!(started<=now.getTime()&&deadline>now.getTime()&&deadline-started<=duration))throw Error('Ripresa consentita solo alla fase di verifica interrotta della bozza privata odierna');
   await readJob();
   const journal=path.join(directory,'provider-calls.jsonl');
   if(await realpath(journal)!==journal||!(await readFile(journal,'utf8')).trim())throw Error('Diario provider originale mancante');
   if(resumeCorrected){
    const patchFile=path.join(directory,'bozza-corretta',correctionInterrupted?`patch-r${job.revision}.json`:'patch.json');
    if(await realpath(patchFile)!==patchFile)throw Error('Percorso della correzione privata non canonico');
    const patch=JSON.parse(await readFile(patchFile,'utf8')) as EditorialPatch&{sourceRevision?:number};
    if(patch.sourceRevision!==undefined){
     if(!correctionInterrupted||!Number.isSafeInteger(patch.sourceRevision)||patch.sourceRevision<0||patch.sourceRevision>=(job.revision??0))throw Error('Revisione di partenza non valida');
     const sourceFile=path.join(directory,`session-before-resume-${patch.sourceRevision}.json`);
     if(await realpath(sourceFile)!==sourceFile)throw Error('Percorso della revisione di partenza non canonico');
     const source=JSON.parse(await readFile(sourceFile,'utf8')) as TgJob;
     if(source.id!==id||source.date!==date||source.revision!==patch.sourceRevision||!source.script||!source.research
      ||digest({product:source.product,permit:source.privateEditorial})!==digest({product,permit}))throw Error('Revisione di partenza estranea alla prova');
     job.script=source.script;
     job.research=source.research;
    }
    job.script=applyEditorialPatch(job.script,patch,job.product,job.research);
    delete job.audit;
    delete job.scriptReview;
   }
   await writeFile(path.join(directory,`session-before-resume-${job.revision}.json`),initial,{flag:'wx',mode:0o600});
   Object.assign(job,{state:'queued',issues:[],revision:(job.revision??0)+1,updatedAt:now.toISOString()});
   delete job.technicalFailure;
   const detail=resumeCorrected?'Ripresa sul copione corretto; nuove verifiche A/B obbligatorie':resumeFallback?'Ripresa della verifica A/B sulla bozza originale dopo la revisione respinta':'Ripresa del solo controllo fattuale sul copione conservato, dopo rifiuto della stima di token';
   job.events=[...job.events,{at:job.updatedAt,stage:'queued' as const,detail}].slice(-50);
   await persist(job);
  }else{
   await mkdir(directory,{recursive:true,mode:0o700});
   await writeFile(file,JSON.stringify(job,null,2)+'\n',{flag:'wx',mode:0o600});
  }
  const checkpoint:ProductionRuntime['checkpoint']=async(state,data,detail)=>{
   if(!privateStates.has(state)||['id','date','product','privateEditorial','attempts'].some(k=>k in data)||data.manifest||data.assets?.length||data.approvedAt||data.sitePublication||data.deliveries?.length||data.textApproval||data.publicationPlan||data.review)throw Error('Prova privata: operazione non consentita');
   const current=await readJob();
   for(const [key,value] of Object.entries(data))if(value===undefined)delete (current as unknown as Record<string,unknown>)[key];
   Object.assign(current,Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined)),{state,revision:(current.revision??0)+1,updatedAt:new Date().toISOString()});
   current.events=[...current.events,{at:current.updatedAt,stage:state,detail}].slice(-50);await persist(current);
   console.log(JSON.stringify({event:'private_editorial_checkpoint',jobId:id,state,revision:current.revision,detail}));
  };
  return {directory,job,readJob,checkpoint,
   async beginAttempt(){const current=await readJob();if(current.state!=='queued')throw Error('Stato privato non riprendibile');current.attempts++;await persist(current);return current;},
   async release(){await handle.close();await unlink(lock);},
  };
 }catch(error){await handle.close();await unlink(lock);throw error;}
}
