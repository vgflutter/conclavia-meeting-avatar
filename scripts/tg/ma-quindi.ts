import {readdir,mkdir,writeFile,rename,appendFile} from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob} from '../../src/lib/tg/store';
import {renderMedia,synthesize} from '../../src/lib/tg/media';
import {reviewFinalVideo} from '../../src/lib/tg/final-review';
import {collectMaQuindiFiles} from '../../src/lib/tg/ma-quindi-media';
import {readMaQuindiJson,runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {reviewMaQuindi,reviewMaQuindiCopy,refreshMaQuindiFacts,type MaQuindiArchive,type MaQuindiPrevious} from '../../src/lib/tg/ma-quindi-editorial';
import {prepareMaQuindi} from '../../src/lib/tg/ma-quindi-preparation';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {inspectArtifact,jobDirectory} from '../../src/lib/tg/artifacts';
import {DAILY_SITE_ORIGIN,maQuindiPath,siteEditionPath} from '../../src/lib/tg/site-contract';
import {addCalendarDays,localEditionDate} from '../../src/lib/tg/schedule';
import {DAILY_EDITORIAL_MODEL} from '../../src/lib/tg/model-policy';
import type {TgJob,TgManifest} from '../../src/lib/tg/types';
import {macRenderServer} from './mac-render-server.mjs';
import {runMacCommand} from './mac-process.mjs';
import {withProviderTelemetry} from '../../src/lib/podcast/provider-telemetry';

type Entry={edition:string;kind:string;date:string;publicationKey:string;releaseUrl:string;coversUrl?:string};
type ParentRelease=Entry&{publishedAt:string;review:{facts:boolean;editorial:boolean;video:boolean;scope:string;mode:string;technicalMedia?:boolean;sourcesCollectedAt?:string}};
function parentReviewAccepted(release:ParentRelease){
 const review=release.review;if(review?.scope!=='website')return false;
 if(review.mode!=='source-based')return review.mode==='ai'&&[review.facts,review.editorial,review.video].every(Boolean);
 const at=review.sourcesCollectedAt,source=Date.parse(at??''),published=Date.parse(release.publishedAt);
 return release.kind==='daily'&&release.edition==='it'&&review.technicalMedia===true
  &&[review.facts,review.editorial,review.video].every(value=>value===false)
  &&typeof at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(at)
  &&Number.isFinite(source)&&Number.isFinite(published)&&source<=published;
}
const root=path.resolve('.daily-agent/ma-quindi');
async function getPublic<T>(url:string,signal:AbortSignal){
 const result=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
 if(!result.ok)throw Error('Metadati pubblici non disponibili');
 return result.json() as Promise<T>;
}

async function inputFor(date:string,publicationKey:string,signal:AbortSignal){
 const now=new Date();
 await connectToDatabase();
 const catalog=await getPublic<{editions:Entry[]}>(DAILY_SITE_ORIGIN+'/edizioni/index.json',signal);
 const entries=catalog.editions.filter(item=>item.edition==='it'&&item.kind==='daily'&&item.date>=addCalendarDays(date,-2)&&item.date<=date)
  .sort((a,b)=>b.date.localeCompare(a.date));
 if(!entries.some(item=>item.date===date&&item.publicationKey===publicationKey))throw Error('Daily di partenza non più presente nel catalogo');
 const archives:MaQuindiArchive[]=[];
 for(const entry of entries){
  if(!/^[a-f0-9]{64}$/u.test(entry.publicationKey))continue;
  const prefix=DAILY_SITE_ORIGIN+siteEditionPath('it',entry.date)+entry.publicationKey+'/';
  if(entry.releaseUrl!==prefix+'release.json')continue;
  const release=await getPublic<ParentRelease&{transcript:string;
   distribution:{eligible:boolean;notBefore:string}}>(entry.releaseUrl,signal);
  if(release.publicationKey!==entry.publicationKey||release.date!==entry.date||release.edition!=='it'||release.kind!=='daily'
   ||release.distribution?.eligible!==true||!(Date.parse(release.distribution.notBefore)<=now.getTime())
   ||!parentReviewAccepted(release))continue;
  const record=await TgRunModel.findOne({edition:'it',date:entry.date,'sitePublication.bundleSha256':entry.publicationKey}).lean();
  let job=record?serializeJob(record):undefined,manifest=job?.manifest;
  if(!job){
   const base=path.resolve('.daily-agent/site-replacement',entry.date,entry.publicationKey);
   const binding=await readMaQuindiJson<{id:string;sourceHash:string}>(path.join(base,'cover-source.json'));
   if(binding&&/^[a-f0-9]{24}$/u.test(binding.id)&&/^[a-f0-9]{64}$/u.test(binding.sourceHash)){
    const source=await readMaQuindiJson<TgJob>(path.resolve('.tg-artifacts/private-editorial',entry.date,binding.id,'session.json'));
    if(source?.script&&scriptDigest(source.script)===binding.sourceHash&&source.date===entry.date){
     job=source;
     manifest=await readMaQuindiJson<TgManifest>(path.resolve('.tg-artifacts/verified-daily-media',entry.date,binding.id,binding.sourceHash,'measured-manifest.json'));
    }
   }
  }
  if(!job?.research||!job.script||job.script.sentences.map(s=>s.text).join('\n\n')!==release.transcript)continue;
  const highlights:MaQuindiArchive['highlights']=[];
  if(entry.coversUrl===prefix+'covers/covers.json'&&manifest){
   const covers=await getPublic<{date:string;publicationKey:string;assets:{instagramHighlights?:{selection:MaQuindiArchive['highlights'][number]}[];
    instagramHighlight?:{selection:MaQuindiArchive['highlights'][number]}}}>(entry.coversUrl,signal).catch(()=>undefined);
   if(covers?.date===entry.date&&covers.publicationKey===entry.publicationKey)
    for(const {selection} of covers.assets.instagramHighlights??(covers.assets.instagramHighlight?[covers.assets.instagramHighlight]:[])){
     if(!selection)continue;
     highlights.push({...selection,text:manifest.cues.filter(c=>c.storyId===selection.storyId&&c.start<selection.end&&c.end>selection.start).map(c=>c.text).join(' ')});
    }
  }
  archives.push({date:entry.date,publicationKey:entry.publicationKey,research:job.research,script:job.script,highlights});
 }
 const previous:MaQuindiPrevious[]=[];
 const dates=(await readdir(root)).filter(day=>/^\d{4}-\d{2}-\d{2}$/u.test(day)&&day<date).sort().slice(-14);
 for(const day of dates){
  const directory=path.join(root,day);
  const completed=await readMaQuindiJson<{status:{state:string};directory:string}>(path.join(directory,'delivered.json'));
  if(completed?.status.state!=='ready')continue;
  const result=await readMaQuindiJson<{question:string;topic:string;description:string}>(path.join(completed.directory,'release.json'));
  type RecordedDraft={script?:{sentences:{text:string}[]}};
  const alternative=await readMaQuindiJson<RecordedDraft>(path.join(directory,'selection-alternative.json'));
  const draft=alternative?.script?alternative:await readMaQuindiJson<RecordedDraft>(path.join(directory,'selection.json'));
  if(result)previous.push({date:day,topic:result.topic,question:result.question,answer:draft?.script?.sentences.map(s=>s.text).join(' ')??result.description});
 }
 return {date,now,archives,previous};
}

async function main(){
 const [date,publicationKey]=process.argv.slice(2);
 if(process.env.TG_MA_QUINDI_ENABLED!=='true'||process.env.TG_PUBLISH_ENABLED!=='false'||date!==localEditionDate(new Date(),'Europe/Rome')
  ||!/^[a-f0-9]{64}$/u.test(publicationKey??''))throw Error('La rubrica richiede la release pubblica italiana del giorno');
 const signal=AbortSignal.timeout(34*60_000);
 process.env.PODCAST_OPENAI_MODEL ||= DAILY_EDITORIAL_MODEL;
 process.env.TG_ARTIFACT_DIR=path.resolve('.tg-artifacts/ma-quindi');
 process.env.TG_RESEARCH_TRACE_DIR=path.join(root,date,'review-trace');
 await mkdir(process.env.TG_RESEARCH_TRACE_DIR,{recursive:true,mode:0o700});
 const media=async(job:TgJob)=>{
  const stored=[];
  const missing:('landscape'|'portrait')[]=[];
  for(const format of ['landscape','portrait'] as const){
   const name=format+'.mp4' as 'landscape.mp4'|'portrait.mp4';
   const expected=await readMaQuindiJson<{sha256:string;bytes:number;duration:number}>(path.join(jobDirectory(job.id),format+'-verified.json'));
   if(!expected){missing.push(format);continue;}
   const actual=await inspectArtifact(job.id,name,expected?.duration).catch(()=>undefined);
   if(actual&&actual.sha256===expected?.sha256&&actual.bytes===expected.bytes)stored.push(actual);
   else missing.push(format);
  }
  const renderer=await macRenderServer();
  try{
   process.env.TG_RENDER_ORIGIN=renderer.origin;
   process.env.TG_RENDER_PATH='/__cdaily-render__/';
   process.env.TG_CHROME_CHANNEL='chrome';
   // Each completed orientation is checkpointed before starting the next one.
   for(const format of missing){
    const updated=await renderMedia(job.id,job.manifest!,signal,[format],async videos=>{
     const checkpoint=path.join(jobDirectory(job.id),format+'-verified.json');
     await writeFile(checkpoint+'.partial',JSON.stringify(videos[0]),{mode:0o600});
     await rename(checkpoint+'.partial',checkpoint);
    });
    stored.push(updated[0]);
    if(format===missing.at(-1))return [...stored,...updated.slice(1)];
   }
   // After interruption between verified masters and sidecars, rebuild only
   // the small derived audio/manifest files from the same measured source.
   return [...stored,...await renderMedia(job.id,job.manifest!,signal,[])];
  }finally{await renderer.close();}
 };
 const confirm:NonNullable<MaQuindiRuntime['confirm']>=async({status:expected})=>{
  const status=await getPublic<typeof expected>(DAILY_SITE_ORIGIN+maQuindiPath+expected.date+'/status.json',signal);
  if(status.episodeId!==expected.episodeId||status.date!==expected.date||status.state!==expected.state||status.dailyPublicationKey!==expected.dailyPublicationKey
   ||status.publicationKey!==expected.publicationKey||status.releaseUrl!==expected.releaseUrl)return false;
  if(!expected.releaseUrl)return true;
  const release=await getPublic<{episodeId:string;publicationKey:string;distribution:{eligible:boolean}}>(expected.releaseUrl,signal);
  return release.episodeId===expected.episodeId&&release.publicationKey===expected.publicationKey&&release.distribution.eligible===true;
 };
 const result=await withProviderTelemetry(event=>appendFile(path.join(root,date,'provider-observations.jsonl'),JSON.stringify(event)+'\n',{mode:0o600}),
 ()=>runMaQuindi({date,publicationKey},{
  root,origin:DAILY_SITE_ORIGIN,clock:()=>new Date(),input:()=>inputFor(date,publicationKey,signal),
  select:input=>prepareMaQuindi({...input,now:new Date()},signal,{directory:path.join(root,date,'preparation','initial')}),
  selectAlternative:(input,rejected)=>prepareMaQuindi(input,signal,{directory:path.join(root,date,'preparation','alternative'),rejected}),
  review:(draft,input)=>reviewMaQuindi(draft,input,signal),
  reviewCopy:(draft,copy)=>reviewMaQuindiCopy(draft,copy,signal),
  freshen:(draft,baseline,findings)=>refreshMaQuindiFacts(draft,baseline,signal,findings),
  synthesize:job=>synthesize(job.id,job.product,job.date,job.research!,job.script!,signal),render:media,
  inspect:(job,publication)=>reviewFinalVideo(job,signal,undefined,{maQuindiCopyReviewed:publication.passed}),
  files:(job,draft,directory)=>collectMaQuindiFiles(job,draft,directory,signal),
  confirm:transfer=>confirm(transfer).catch(()=>false),
  async deliver(transfer){
   const {date,state,episodeId,publicationKey}=transfer.status;
   const recovery=state==='ready'?(await readMaQuindiJson<{priorDigest:string}>(path.join(root,date,'recover-review.json'))
    ??await readMaQuindiJson<{priorDigest:string}>(path.join(root,date,'recover-alternative-retry.json'))
    ??await readMaQuindiJson<{priorDigest:string}>(path.join(root,date,'recover-alternative.json'))):undefined;
   if(recovery&&!/^[a-f0-9]{64}$/u.test(recovery.priorDigest))throw Error('Ricevuta originale della rubrica non valida');
   const response=await runMacCommand(process.execPath,['bin/conclavia.mjs','daily-site','ma-quindi','--bundle='+transfer.directory,
    ...(recovery?['--recover-review='+recovery.priorDigest]:[])],
    {cwd:path.resolve('../conclavia-deploy'),timeout:5*60_000,signal});
   const receipt=JSON.parse(response);
   if(receipt.confirmed!==true||receipt.date!==date||receipt.state!==state||receipt.episodeId!==episodeId||receipt.publicationKey!==publicationKey)
    throw Error('Ricevuta della rubrica non corrispondente al pacchetto');
   if(!await confirm(transfer))throw Error('Lo stato della rubrica non è ancora visibile sul sito');
   return receipt;
  },
 }));
 console.log(JSON.stringify(result));
}

void main().catch(error=>{
 // Provider messages may include private URLs. Persist named phases via
 // checkpoints while keeping the parent Daily result independent.
 console.error(error instanceof Error?error.name:'Error');process.exitCode=1;
}).finally(()=>mongoose.disconnect());
