import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout as pause} from 'node:timers/promises';
import {classifyProviderFailure,type ProviderFailure} from '../podcast/provider-failure';
import {maQuindiCandidates,planMaQuindi,selectMaQuindi,type MaQuindiAngle,type MaQuindiInput,type MaQuindiSelection,type MaQuindiSkip} from './ma-quindi-editorial';
import {researchMaQuindiAngle} from './ma-quindi-research';

export interface MaQuindiPreparationPorts {
 plan:(input:MaQuindiInput,signal:AbortSignal,rejected?:MaQuindiSkip)=>Promise<MaQuindiAngle|MaQuindiSkip>;
 research:(input:MaQuindiInput,angle:MaQuindiAngle,signal:AbortSignal)=>Promise<MaQuindiInput>;
 write:(input:MaQuindiInput,signal:AbortSignal,rejected?:MaQuindiSkip,angle?:MaQuindiAngle)=>Promise<MaQuindiSelection>;
 clock:()=>Date;
}
const defaults:MaQuindiPreparationPorts={plan:planMaQuindi,research:researchMaQuindiAngle,write:selectMaQuindi,clock:()=>new Date()};
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const same=(first:unknown,second:unknown)=>JSON.stringify(first)===JSON.stringify(second);
const isSkip=(value:unknown):value is MaQuindiSkip=>{
 const item=value as MaQuindiSkip|null;
 return item?.state==='absent'&&['already-explained','no-evidence','no-angle','review','timing'].includes(item.code)
  &&typeof item.reason==='string'&&Boolean(item.reason.trim());
};
const stopped=(stage:string):MaQuindiSkip=>({state:'absent',code:'review',
 reason:'Preparazione della rubrica non completata nel passaggio '+stage+'; richieste e ricevute conservate.'});

class PreparationBindingError extends Error {}
async function read<T>(file:string):Promise<T|undefined>{
 try{return JSON.parse(await readFile(file,'utf8')) as T;}
 catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}
async function save(file:string,value:unknown){
 const temporary=file+'.'+randomUUID()+'.partial';
 await writeFile(temporary,JSON.stringify(value)+'\n',{mode:0o600});
 await rename(temporary,file);
}
type Attempt={number:number;at:string;state:'started'|'failed'|'completed';uncertainCharge:boolean;failure?:ProviderFailure};
type Requests={inputSha256:string;attempts:Attempt[]};
type Checkpoint<T>={inputSha256:string;outputSha256:string;value:T};
type Result<T>={ok:true;value:T}|{ok:false;skip:MaQuindiSkip};

/** The caller owns the existing producer lock. Each completed paid phase is
 * reused; an interrupted phase has at most one recorded technical reissue. */
export async function prepareMaQuindi(input:MaQuindiInput,signal:AbortSignal,
 options:{directory:string;rejected?:MaQuindiSkip},ports:MaQuindiPreparationPorts=defaults):Promise<MaQuindiSelection>{
 const {directory,rejected}=options;
 await mkdir(directory,{recursive:true,mode:0o700});
 const inputSha256=digest({date:input.date,archives:input.archives,previous:input.previous,rejected});
 const bindingFile=path.join(directory,'binding.json');
 const binding=await read<{inputSha256:string}>(bindingFile);
 if(binding&&binding.inputSha256!==inputSha256)return stopped('identità');
 if(!binding)await save(bindingFile,{inputSha256});

 async function stage<T>(name:string,stageInput:unknown,run:()=>Promise<T>,valid:(value:T)=>boolean):Promise<Result<T>>{
  const resultFile=path.join(directory,name+'.json'),requestsFile=path.join(directory,name+'-requests.json');
  const requestSha256=digest(stageInput);
  let requests=await read<Requests>(requestsFile);
  if(requests&&(requests.inputSha256!==requestSha256||!Array.isArray(requests.attempts)))return {ok:false,skip:stopped(name)};
  const cached=await read<Checkpoint<T>>(resultFile);
  if(cached!==undefined){
   if(!requests||cached.inputSha256!==requestSha256||cached.outputSha256!==digest(cached.value)||!valid(cached.value))return {ok:false,skip:stopped(name)};
   return {ok:true,value:cached.value};
  }
  requests??={inputSha256:requestSha256,attempts:[]};
  while(requests.attempts.length<2){
   signal.throwIfAborted();
   const previous=requests.attempts.at(-1);
   if(previous?.failure&&(!previous.failure.retryable||!['timeout','transport','rate_limit','transient'].includes(previous.failure.kind)))
    return {ok:false,skip:stopped(name)};
   if(previous?.failure?.retryAfterMs)await pause(Math.min(previous.failure.retryAfterMs,30_000),undefined,{signal});
   const attempt:Attempt={number:requests.attempts.length+1,at:ports.clock().toISOString(),state:'started',
    uncertainCharge:Boolean(previous&&(!previous.failure||['transport','timeout'].includes(previous.failure.kind)))};
   requests.attempts.push(attempt);
   await save(requestsFile,requests);
   try{
    const result=await run();
    if(!valid(result))throw new PreparationBindingError();
    await save(resultFile,{inputSha256:requestSha256,outputSha256:digest(result),value:result});
    attempt.state='completed';
    await save(requestsFile,requests);
    return {ok:true,value:result};
   }catch(error){
    attempt.state='failed';
    attempt.failure=error instanceof PreparationBindingError?{kind:'permanent',retryable:false,code:'preparation_binding'}:classifyProviderFailure(error);
    await save(requestsFile,requests);
    if(signal.aborted)throw error;
   }
  }
  return {ok:false,skip:stopped(name)};
 }

 const plan=await stage('plan',{inputSha256},()=>ports.plan(input,signal,rejected),value=>{
  if(isSkip(value))return true;
  return value?.state==='planned'&&maQuindiCandidates(input).some(item=>item.id===value.candidateId)
   &&typeof value.question==='string'&&value.question.length>=8&&value.question.length<=82&&value.question.endsWith('?')
   &&[value.whyInteresting,value.whatAdds,value.researchQuestion].every(text=>typeof text==='string'&&Boolean(text.trim()));
 });
 if(!plan.ok)return plan.skip;
 if(plan.value.state==='absent')return plan.value;
 const angle=plan.value,candidate=maQuindiCandidates(input).find(item=>item.id===angle.candidateId)!;
 const research=await stage('research',{inputSha256,angle},()=>ports.research(input,angle,signal),value=>{
  if(!value||value.date!==input.date||!same(value.previous,input.previous)||!Array.isArray(value.archives)||value.archives.length!==input.archives.length)return false;
  for(let index=0;index<input.archives.length;index++){
   const before=input.archives[index],after=value.archives[index];
   if(!after||!same({...before,research:undefined},{...after,research:undefined}))return false;
   if(before.date!==candidate.source.date||before.publicationKey!==candidate.source.publicationKey){if(!same(before,after))return false;continue;}
   if(!Array.isArray(after.research?.stories)||!Array.isArray(after.research.sources)||after.research.stories.length!==before.research.stories.length)return false;
   if(before.research.sources.some(source=>!after.research.sources.some(item=>same(item,source))))return false;
   for(let storyIndex=0;storyIndex<before.research.stories.length;storyIndex++){
    const original=before.research.stories[storyIndex],updated=after.research.stories[storyIndex];
    if(original.id===candidate.source.storyId){
     if(!updated||!same({...original,sourceIds:undefined},{...updated,sourceIds:undefined})||original.sourceIds.some(id=>!updated.sourceIds.includes(id)))return false;
    }else if(!same(original,updated))return false;
   }
  }
  return maQuindiCandidates({...value,now:input.now}).some(item=>item.id===angle.candidateId);
 });
 if(!research.ok)return research.skip;
 const enriched={...research.value,now:input.now};
 const selectedResearch=maQuindiCandidates(enriched).find(item=>item.id===angle.candidateId)!.research;
 const draft=await stage('draft',{inputSha256,angle,research:enriched.archives},()=>ports.write(enriched,signal,rejected,angle),value=>
  isSkip(value)||value?.state==='selected'&&same(value.source,candidate.source)&&value.question===angle.question
   &&value.script?.title===angle.question&&value.script.sentences[0]?.text===angle.question&&same(value.research,selectedResearch));
 return draft.ok?draft.value:draft.skip;
}
