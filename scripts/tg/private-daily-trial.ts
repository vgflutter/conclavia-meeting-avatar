/** One editorial step on a recorded edition. No live feeds, DB, media or release ports. */
import {createHash} from 'node:crypto';
import {appendFile,mkdir,open,readFile,realpath,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {withProviderTelemetry} from '../../src/lib/podcast/provider-telemetry';
import {collectDailySelection,writeEdition} from '../../src/lib/tg/agents';
import {consumptionJournal,editorialConsumption,editorialConsumptionGuard,editorialJobConsumptionLimits} from '../../src/lib/tg/consumption';
import {SOURCE_BASED_GENERATION} from '../../src/lib/tg/narrative-policy';
import {localEditionDate,sourceBasedDailyProduct} from '../../src/lib/tg/schedule';
import {sourceBasedProviderGuard} from '../../src/lib/tg/source-based-journal';
import type {TgProduct,TgResearch} from '../../src/lib/tg/types';

const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
async function read(file:string){
 if(await realpath(file)!==file)throw Error('Percorso della prova non canonico');
 return readFile(file,'utf8');
}
async function receipt<T>(directory:string,key:string):Promise<T>{
 const entry=JSON.parse(await read(join(directory,'verification-results',sha(key)+'.json')));
 if(entry.key!==key||entry.sha256!==sha(JSON.stringify(entry.value)))throw Error('Ricevuta Daily non integra');
 return entry.value;
}

export async function runDailyTrial(root:string,product:TgProduct,args:string[]){
 const stage=args[0]?.match(/^--(selection|writing)-only=([a-f0-9]{24})$/u),date=args[1]?.match(/^--date=(\d{4}-\d\d-\d\d)$/u)?.[1];
 if(!stage||!date||new Set(args).size!==args.length||args.slice(2).some(s=>!['--repeat-prompt','--dry-run'].includes(s)))
  throw Error('Indicare --selection-only=ID oppure --writing-only=ID e --date=AAAA-MM-GG');
 if(!sourceBasedDailyProduct(product)||process.env.TG_PUBLISH_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='false'||process.env.TG_EDITORIAL_ONLY!=='true')
  throw Error('Richiesto Daily da fonti in isolamento privato');
 const original=stage[2],selection=stage[1]==='selection',repeatPrompt=args.includes('--repeat-prompt'),dry=args.includes('--dry-run');
 const operation=selection?'tg_source_selection':'tg_script',model=SOURCE_BASED_GENERATION[selection?'selection':'writer'].model;
 const base=join(await realpath(root),'.tg-artifacts'),source=join(base,original);
 const originalLog=consumptionJournal(await read(join(source,'provider-calls.jsonl')),true);
 sourceBasedProviderGuard(original,originalLog);
 const queued=originalLog[0] as {date?:string;kind?:string};
 if(queued.kind!=='source-queued'||queued.date!==date||originalLog.some(row=>row.jobId!==original)
    ||!originalLog.some(row=>row.kind==='provider'&&row.operation==='tg_script'&&row.ok))throw Error('Richiesta edizione originale completa della data indicata');
 const research=await receipt<TgResearch>(source,'daily-source-selection-v1-'+date);
 const collected=new Date(research.collectedAt),digest=sha(JSON.stringify(research));
 if(localEditionDate(collected,product.timezone)!==date||!research.stories.length)throw Error('Dossier di un’altra edizione');
 // The original writer's key binds this complete dossier, including acquired pages.
 await receipt(source,'daily-source-script-v1-'+digest);
 const signal=AbortSignal.timeout(260_000);
 const run=async()=>{
  if(!selection)return writeEdition(product,research,signal,undefined,date,undefined,{repeatPrompt});
  const {eventCatalog,acquisition}=research.selectionReport??{};
  if(!eventCatalog||!acquisition||acquisition.collectedAt!==research.collectedAt||eventCatalog.sources.length!==acquisition.articles)
   throw Error('Catalogo originale incompleto');
  const previous=await receipt<string>(source,'daily-source-history-v1-'+date);
  let frontPages:string[]=[];
  if(acquisition.frontPagesRead){
   const trace=originalLog.findLast(r=>r.kind==='selection-artifact'&&'artifactKind' in r&&r.artifactKind==='selector-request') as
    {name:string;sha256:string;redacted:boolean}|undefined;
   if(!trace||trace.redacted!==false||!/^selection-trace\/[a-f0-9-]+-selector-request\.json$/u.test(trace.name))throw Error('Traccia della rassegna assente');
   const data=await read(join(source,trace.name));
   if(sha(data)!==trace.sha256)throw Error('Traccia della rassegna alterata');
   const {body}=JSON.parse(data);
   if(!originalLog.some(r=>r.kind==='provider'&&r.operation==='tg_source_selection'&&r.ok&&r.requestPayload?.sha256===sha(JSON.stringify(body))))throw Error('Rassegna estranea alla selezione');
   frontPages=JSON.parse(body.input.match(/<untrusted_front_pages>(.*?)<\/untrusted_front_pages>/u)?.[1]??'[]');
   if(!Array.isArray(frontPages)||frontPages.length!==acquisition.frontPagesRead||frontPages.some(p=>typeof p!=='string'))throw Error('Rassegna incompleta');
  }
  const {sources,sourceVariants}=eventCatalog;
  return collectDailySelection(product,collected,previous,signal,{feeds:{sources,sourceVariants,diagnostics:acquisition,warnings:[]},frontPages,repeatPrompt});
 };

 // All comparisons for the same edition share one private journal. Preserve
 // the original usage as a read-only baseline, including any existing limits.
 const privateRoot=join(base,'private-editorial'),jobId='trial-'+original,directory=join(privateRoot,date,jobId);
 await mkdir(directory,{recursive:true,mode:0o700});
 if(await realpath(directory)!==directory)throw Error('Percorso privato non canonico');
 const lock=join(privateRoot,'active.lock'),handle=await open(lock,'wx',0o600);
 try{
  const journal=join(directory,'provider-calls.jsonl');
  const text=await read(journal).catch(error=>{if(error.code==='ENOENT')return;throw error;});
  const trials=text===undefined?[]:consumptionJournal(text,true);
  const guard=sourceBasedProviderGuard(jobId,trials);
  if(trials.some(row=>row.jobId!==jobId))throw Error('Diario di un’altra prova');
  const records=[...originalLog,...trials],limit=process.env.TG_EDITORIAL_ADDITIONAL_USD_LIMIT;
  const additionalUsd=limit===undefined?undefined:Number(limit);
  const budget=editorialConsumptionGuard(records,editorialJobConsumptionLimits(records,original),{additionalUsd});
  const workerAttempt=1+editorialConsumption(trials).requests;
  const log=(row:object)=>appendFile(journal,JSON.stringify({jobId,workerAttempt,...row})+'\n',{mode:0o600,flush:true});
  const preflight=new Error('Prova senza invio');
  const info={original,date,operation,model,repeatPrompt,publicationEligible:false,sourceSha256:digest};
  let callId:string|undefined;
  try{
   const result=await withProviderTelemetry(async event=>{
    await log({kind:'provider',...event});guard.finish(event);budget.record(event);
   },run,async meta=>{
    if(callId||!meta.callId||meta.operation!==operation||meta.model!==model)throw Error('Prova limitata a una sola chiamata della fase richiesta');
    await budget.before(meta);
    if(dry)throw preflight;
    if(additionalUsd!==undefined&&!records.some(row=>row.kind==='budget-authorization'))
     await log({kind:'budget-authorization',maximumAdditionalUsd:additionalUsd,baseline:editorialConsumption(records)});
    callId=meta.callId;
    await log({...info,...guard.start(meta,workerAttempt)});
   });
   const output=join(directory,stage[1]+'-'+callId+'.json');
   await writeFile(output,JSON.stringify({...info,callId,result},null,2)+'\n',{flag:'wx',mode:0o600,flush:true});
   return {...info,output,requests:1,budget:budget.snapshot()};
  }catch(error){if(error===preflight)return {...info,dry:true,requests:0};throw error;}
 }finally{await handle.close();await unlink(lock);}
}
