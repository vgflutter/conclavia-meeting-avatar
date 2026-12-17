import {mkdir,open,readdir,readFile,realpath,rename,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {withProviderTelemetry} from '../../src/lib/podcast/provider-telemetry';
import {scriptDigest,sentenceDigest} from '../../src/lib/tg/editorial';
import {finalEvidenceCanBeRechecked,finalReviewInputDigest,finalReviewIsBound} from '../../src/lib/tg/final-review-policy';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {validateHistoricalSource} from '../../src/lib/tg/historical-rehearsal';
import {synthesize,renderMedia} from '../../src/lib/tg/media';
import {inspectArtifact} from '../../src/lib/tg/artifacts';
import {auditIsBound,publicationAuditIsCurrent} from '../../src/lib/tg/review';
import {localEditionDate} from '../../src/lib/tg/schedule';
import {historyDigest} from '../../src/lib/tg/freshness';
import {applyEditorialPatch} from '../../src/lib/tg/editorial-patch';
import {judgeEdition,retrieveAuditEvidence,reviewEditionScript} from '../../src/lib/tg/agents';
import {narrativeOriginal} from '../../src/lib/tg/narrative-revision';
import {mergeEvidenceDossier} from '../../src/lib/tg/evidence-cache';
import {TG_SEARCH_DOMAINS} from '../../src/lib/tg/sources';
import {dailyOpenAiRetry} from '../../src/lib/tg/technical-retry';
import type {TgAsset,TgFinalReview,TgJob,TgManifest,TgPublishedEdition} from '../../src/lib/tg/types';
import {macRenderServer} from './mac-render-server.mjs';

/** File-only render of a same-day A/B-verified script in the Daily's AI mode. */
export function runVerifiedDailyMedia(args:readonly string[]){
 if(!args.includes('--recheck-description')&&!args.includes('--website-replacement'))return runMedia(args);
 const retry=dailyOpenAiRetry(undefined,async event=>{console.log(JSON.stringify(event));});
 return withProviderTelemetry(async()=>{},()=>runMedia(args),undefined,undefined,retry);
}
async function runMedia(args:readonly string[]){
 const id=args.find(arg=>arg.startsWith('--source-job='))?.slice(13),expected=args.find(arg=>arg.startsWith('--script-sha256='))?.slice(16);
 const reviseDescription=args.includes('--recheck-description');
 const websiteReplacement=args.includes('--website-replacement');
 if(reviseDescription&&websiteReplacement||!id||!/^[a-f0-9]{24}$/u.test(id)||!expected||!/^[a-f0-9]{64}$/u.test(expected)||args.length!==(reviseDescription||websiteReplacement?4:3)
  ||process.env.TG_PUBLISH_ENABLED!=='false'||process.env.PODCAST_SPEECH_ENABLED!=='true')throw Error('Indicare il job privato verificato e l’hash del copione');
 const now=new Date(),date=localEditionDate(now,'Europe/Rome');
 const sourceFile=path.resolve('.tg-artifacts/private-editorial',date,id,'session.json');
 if(await realpath(sourceFile)!==sourceFile)throw Error('Percorso della fonte privata non canonico');
 const source=JSON.parse(await readFile(sourceFile,'utf8')) as TgJob;
 if(source.id!==id||source.date!==date||source.privateEditorial?.kind!=='private-editorial'
  ||source.privateEditorial.publicationEligible!==false||typeof source.revision!=='number'||!source.script||!source.research)throw Error('Serve il checkpoint editoriale privato verificato di oggi');
 const verified=validateHistoricalSource(source,expected,source.revision);
 const {product}=source;
 if(!product.automatic||!product.siteFirst||!auditIsBound(source,now))throw Error('A e B devono validare il copione nel flusso AI');
 const root=path.resolve('.tg-artifacts/verified-daily-media',date,id,expected),artifactRoot=path.join(root,'artifacts');
 await mkdir(artifactRoot,{recursive:true,mode:0o700});
 if(await realpath(artifactRoot)!==artifactRoot)throw Error('Percorso dei video non canonico');
 const lockPath=path.join(root,'media.lock'),lock=await open(lockPath,'wx',0o600);
 const read=async<T,>(name:string)=>readFile(path.join(root,name),'utf8').then(text=>JSON.parse(text) as T).catch(error=>{
  if(error.code!=='ENOENT')throw error;
  return undefined;
 });
 const save=async(name:string,value:unknown)=>{
  const file=path.join(root,name);
  await writeFile(file+'.partial',JSON.stringify(value,null,2)+'\n',{mode:0o600});
  await rename(file+'.partial',file);
 };
 const stop=new AbortController(),interrupt=()=>stop.abort(),signal=stop.signal;
 process.once('SIGTERM',interrupt);process.once('SIGINT',interrupt);
 let renderer:Awaited<ReturnType<typeof macRenderServer>>|undefined;
 let phase='initializing';
 const mark=(next:string)=>{phase=next;console.log(JSON.stringify({phase,date,id}));};
 try{
  await lock.writeFile(String(process.pid));
  const configuration=JSON.parse(await readFile('config/tg/daily-agent.json','utf8'));
  if(!configuration.editorialModel||configuration.product.textReviewMode!=='ai')throw Error('Flusso Daily AI non attivo');
  process.env.PODCAST_OPENAI_MODEL=configuration.editorialModel;
  process.env.TG_AUTOMATIC_REVIEW_ENABLED='true';
  process.env.TG_ARTIFACT_DIR=artifactRoot;
  const identity={kind:'verified-daily-media',sourceJobId:id,sourceRevision:source.revision,...verified,publicationEligible:false};
  const prior=await read<typeof identity>('source.json');
  if(prior&&JSON.stringify(prior)!==JSON.stringify(identity))throw Error('Identità della verifica già registrata diversa');
  if(!prior)await save('source.json',identity);
  let manifest=await read<TgManifest>('measured-manifest.json');
  if(manifest&&(manifest.date!==date||manifest.demo||manifest.historicalRehearsal||JSON.stringify(manifest.product)!==JSON.stringify(product)
   ||sentenceDigest(manifest.cues)!==sentenceDigest(source.script.sentences)))throw Error('Il manifest conservato si riferisce a un copione diverso');
  if(reviseDescription&&!manifest)throw Error('La revisione della descrizione richiede i master esistenti');
  if(!manifest){
   mark('voice');
   manifest=await synthesize(id,product,date,source.research,source.script,signal,{verifiedDailySource:source});
   await save('measured-manifest.json',manifest);
  }
  let assets=await read<TgAsset[]>('assets.json');
  if(reviseDescription&&!assets)throw Error('La revisione della descrizione richiede gli asset già verificati');
  if(assets){
   for(const asset of assets){
    const actual=await inspectArtifact(id,asset.name);
    if(actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('Asset salvato non integro');
   }
  }else{
   mark('render');
   renderer=await macRenderServer();
   process.env.TG_RENDER_ORIGIN=renderer.origin;
   process.env.TG_RENDER_PATH='/__cdaily-render__/';
   process.env.TG_CHROME_CHANNEL='chrome';
   assets=await renderMedia(id,manifest,signal);
   await save('assets.json',assets);
  }
  const candidate:TgJob={...source,state:'needs_review',manifest,assets};
  let reportFile='final-review.json';
  if(reviseDescription||websiteReplacement){
   if(reviseDescription){
    const previous=await read<TgFinalReview>(reportFile);
    if(!previous||previous.assessments?.publication?.status!=='failed'
     ||previous.issues.some(issue=>!issue.startsWith('publication: '))||!finalEvidenceCanBeRechecked({...candidate,finalReview:previous}))
     throw Error('La revisione della descrizione richiede il precedente rapporto legato ai master');
   }
   const description=(await readFile(path.join(root,'publication-description.txt'),'utf8').catch(error=>{
    if(!websiteReplacement||error.code!=='ENOENT')throw error;
    return source.script!.description;
   })).trim();
   const patch={baseSha256:expected,changes:[{target:'description',before:source.script.description,after:description}]};
   const script=description===source.script.description?source.script:applyEditorialPatch(source.script,patch,product,source.research,['description']);
   if(sentenceDigest(script.sentences)!==sentenceDigest(manifest.cues))throw Error('La descrizione non può modificare il parlato');
   const revisedSha256=scriptDigest(script);
   reportFile=`final-review-${revisedSha256}.json`;
   const checkedFile=`description-checks-${revisedSha256}.json`;
   const saved=await read<Pick<TgJob,'audit'|'scriptReview'|'research'>>(checkedFile);
   candidate.script=script;
   Object.assign(candidate,saved);
   if(!auditIsBound(candidate)||!publicationAuditIsCurrent(candidate)){
    mark('description-review');
    process.env.TG_RESEARCH_TRACE_DIR=path.join(root,'description-trace');
    const sourceDirectory=path.dirname(sourceFile);
    const files=(await readdir(sourceDirectory)).filter(name=>/^isolation(?:-resume-\d+)?\.json$/u.test(name));
    const snapshots=await Promise.all(files.map(async name=>JSON.parse(await readFile(path.join(sourceDirectory,name),'utf8')) as {history?:TgPublishedEdition[]}));
    const history=snapshots.map(item=>item.history).find(old=>old&&historyDigest(old)===source.audit?.freshness?.historySha256);
    if(!history)throw Error('Cronologia originale delle pubblicazioni non verificabile');
    const leads=await read<Record<string,{reason:string;sourceUrls:string[]}>>('description-source-leads.json');
    const targeted=Object.keys(leads??{});
    if(targeted.some(storyId=>!source.research!.stories.some(story=>story.id===storyId)
     ||typeof leads?.[storyId]?.reason!=='string'||!Array.isArray(leads[storyId].sourceUrls)
     ||leads[storyId].sourceUrls.some(url=>!/^https:\/\//u.test(url))))throw Error('Riscontri mirati della descrizione non validi');
    const context=await read<{storyId:string;whyItMatters:string}>('publication-selection-context.json');
    if(context&&(!targeted.includes(context.storyId)||typeof context.whyItMatters!=='string'||!context.whyItMatters.trim()||context.whyItMatters.length>700))
     throw Error('Motivazione editoriale da verificare non valida');
    const baseResearch=context?{...source.research,stories:source.research.stories.map(story=>story.id===context.storyId
     ?{...story,whyItMatters:context.whyItMatters}:story)}:source.research;
    for(const domain of ['kriis.ee','valitsus.ee','riigiteataja.ee','err.ee','boe.es','rtve.es','psoe.es','afp.com','trenitalia.com','cub.it'])if(!TG_SEARCH_DOMAINS.includes(domain))TG_SEARCH_DOMAINS.push(domain);
    const refreshed=await retrieveAuditEvidence(baseResearch,script,signal,undefined,'verification',undefined,targeted,baseResearch.dossier,undefined,false,leads);
    const research={...baseResearch,dossier:mergeEvidenceDossier(baseResearch.dossier,refreshed.data.filter(item=>targeted.includes(item.storyId)))};
    const evidence=await retrieveAuditEvidence(research,script,signal,undefined,'verification',refreshed,[],research.dossier);
    const [audit,scriptReview]=await Promise.all([
     judgeEdition(product,research,script,evidence,signal,history,new Date(),undefined,websiteReplacement?source.audit:undefined),
     reviewEditionScript(product,date,research,script,evidence,signal,new Date(),narrativeOriginal(source.narrativeRevision)),
    ]);
    Object.assign(candidate,{audit,scriptReview,research});
    if(saved)await save(`description-checks-prior-${revisedSha256}-${Date.now()}.json`,saved);
    await save(checkedFile,{audit,scriptReview,research});
    if(!auditIsBound(candidate))throw Error([...audit.issues,...scriptReview.issues].join(' · ')||'La descrizione non ha superato A/B');
   }
  }
  mark('final-review');
  const savedReport=await read<TgFinalReview>(reportFile);
  if(savedReport?.inputSha256===finalReviewInputDigest(candidate))candidate.finalReview=savedReport;
  else{
   candidate.finalReview=await reviewFinalVideo(candidate,signal);
   if(savedReport)await save(`prior-${Date.now()}-${reportFile}`,savedReport);
  }
  await save(reportFile,candidate.finalReview);
  const passed=finalReviewIsBound(candidate,new Date(),Infinity);
  if(scriptDigest(source.script)!==expected)throw Error('Copione cambiato durante il rendering');
  const result={state:passed?'complete':'review-required',date,id,sourceScriptSha256:expected,scriptSha256:scriptDigest(candidate.script!),seconds:manifest.seconds,publicationEligible:false,
   finalReviewPassed:passed,issues:candidate.finalReview.issues,assets:assets.map(asset=>({...asset,path:path.join(artifactRoot,id,asset.name)}))};
  await save('media-result.json',result);
  console.log(JSON.stringify(result));if(!passed)process.exitCode=1;
 }catch(error){
  await save('media-result.json',{date,id,state:'incomplete',phase,issue:error instanceof Error?error.message:'Produzione incompleta',publicationEligible:false});
  throw error;
 }finally{
  process.removeListener('SIGTERM',interrupt);process.removeListener('SIGINT',interrupt);
  try{await renderer?.close();}finally{await lock.close();await unlink(lockPath);}
 }
}
