/** Prepare auxiliary artwork for a committed Italian Daily. No provider calls. */
import path from 'node:path';
import {readFile,realpath} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob} from '../../src/lib/tg/store';
import {approvalIsBound} from '../../src/lib/tg/review';
import {completeCoverJob,coverInputsMatch,coverTransportComplete,dailyKinds,prepareCoverTransfer,prepareHighlightTransfer,registeredCoverJobs,restoreCoverInputs} from '../../src/lib/tg/daily-cover-artifacts';
import {dailyCoverFormats,type DailyCoverKind,type HighlightSelection} from '../../src/lib/tg/daily-cover-renderer';
import {DAILY_SITE_ORIGIN} from '../../src/lib/tg/site-contract';
import {scriptDigest} from '../../src/lib/tg/editorial';
import type {TgAsset,TgJob,TgManifest} from '../../src/lib/tg/types';

const arg=(name:string)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
type EditionRef={date:string;edition:string;publicationKey:string;releaseUrl:string};
async function getPublic<T>(url:string){
 const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Indice copertine non disponibile');
 return response.json() as Promise<T>;
}
function officialEdition(entry:EditionRef){
 const {date,publicationKey,releaseUrl}=entry;
 return entry.edition==='it'&&/^\d{4}-\d{2}-\d{2}$/u.test(date)&&/^[a-f0-9]{64}$/u.test(publicationKey)
  &&releaseUrl===DAILY_SITE_ORIGIN+'/edizioni/it/'+date+'/'+publicationKey+'/release.json'?entry:undefined;
}
async function replacementCoverSource(latest:EditionRef,key?:string){
 const read=async<T,>(file:string)=>JSON.parse(await readFile(file,'utf8')) as T;
 let entry=latest;
 if(key&&entry.publicationKey!==key){
  const index=await getPublic<{editions:EditionRef[]}>(DAILY_SITE_ORIGIN+'/edizioni/index.json');
  const found=index.editions.find(item=>item.publicationKey===key&&officialEdition(item));
  if(!found)return;
  entry=found;
 }
 const {date,publicationKey,releaseUrl}=entry;
 const bundle=path.resolve('.daily-agent/site-replacement',date,publicationKey);
 const binding=await read<{id:string;sourceHash:string}>(path.join(bundle,'cover-source.json')).catch(error=>{
  if(error.code==='ENOENT')return;
  throw error;
 });
 if(!binding)return;
 const {id,sourceHash}=binding;
 if(await realpath(bundle)!==bundle||!(/^[a-f0-9]{24}$/u).test(id)||!(/^[a-f0-9]{64}$/u).test(sourceHash))
  throw Error('Riferimento alla sorgente delle copertine non valido');
 const release=await getPublic<EditionRef&{kind:string;media:Record<string,{sha256:string;bytes:number}>;sha256:string;
   distribution:{eligible:boolean;notBefore:string;notAfter?:string};review:{mode:string;scope:string;facts:boolean;editorial:boolean;video:boolean};seconds:number}>(releaseUrl);
 const {sha256,...body}=release;
 if(sha256!==digest(JSON.stringify(body))||release.kind!=='daily'||release.edition!=='it'||release.date!==date
   ||release.publicationKey!==publicationKey||release.releaseUrl!==releaseUrl||release.review.mode!=='ai'||release.review.scope!=='website'
   ||[release.review.facts,release.review.editorial,release.review.video].some(value=>value!==true))
  throw Error('Release sostitutiva non verificata');
 const {eligible,notBefore,notAfter}=release.distribution,now=Date.now();
 if(eligible!==true||!(Date.parse(notBefore)<=now)||notAfter&&!(now<=Date.parse(notAfter)))return {waiting:true as const};
 const mediaDir=path.resolve('.tg-artifacts/verified-daily-media',date,id,sourceHash);
 const artifactRoot=path.join(mediaDir,'artifacts');
 if(await realpath(artifactRoot)!==artifactRoot)throw Error('Percorso dei master sostitutivi non canonico');
 const [source,result,manifest,assets]=await Promise.all([
  read<TgJob>(path.resolve('.tg-artifacts/private-editorial',date,id,'session.json')),
  read<{id:string;date:string;state:string;finalReviewPassed:boolean;sourceScriptSha256:string}>(path.join(mediaDir,'media-result.json')),
  read<TgManifest>(path.join(mediaDir,'measured-manifest.json')),read<TgAsset[]>(path.join(mediaDir,'assets.json')),
 ]);
 if(source.id!==id||source.date!==date||source.edition!=='it'||!source.script||scriptDigest(source.script)!==sourceHash
   ||result.id!==id||result.date!==date||result.sourceScriptSha256!==sourceHash||result.state!=='complete'||result.finalReviewPassed!==true
   ||manifest.date!==date||manifest.seconds!==release.seconds||['landscape.mp4','portrait.mp4'].some(name=>
    !assets.some(asset=>asset.name===name&&asset.sha256===release.media[name]?.sha256&&asset.bytes===release.media[name]?.bytes)))
  throw Error('I master delle copertine non coincidono con la release sostitutiva');
 return {waiting:false as const,artifactRoot,id,date,publicationKey,manifest,script:source.script,assets};
}
async function main(){
 const id=arg('job'),key=arg('publication-key'),requested=arg('asset'),rawSelection=arg('highlight'),slot=arg('slot');
 const excerpt=process.argv.includes('--prepare-excerpt');
 if(id&&!/^[a-f0-9]{24}$/u.test(id)||key&&!/^[a-f0-9]{64}$/u.test(key)||requested&&!Object.hasOwn(dailyCoverFormats,requested)
  ||Boolean(rawSelection)!==(requested==='instagramHighlight')||rawSelection&&!key||excerpt&&!rawSelection
  ||slot&&(!['diurno','serale'].includes(slot)||!excerpt))throw Error('Argomenti copertina non validi');
 let selection:HighlightSelection|undefined;
 if(rawSelection){
  const match=/^([a-zA-Z0-9_-]{1,80}),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/u.exec(rawSelection);
  if(!match)throw Error('Indicare servizio, secondo iniziale e secondo finale');
  selection={storyId:match[1],start:Number(match[2]),end:Number(match[3])};
 }
 const root=path.resolve(process.env.TG_COVER_TRANSFER_DIR||'.daily-agent/cover-upload');
 const latest=id?undefined:await getPublic<EditionRef>(DAILY_SITE_ORIGIN+'/edizioni/it/latest.json').then(officialEdition).catch(()=>undefined);
 const replacement=latest?await replacementCoverSource(latest,key):undefined;
 if(replacement?.waiting&&key)return {state:'waiting',transfers:[]};
 if(replacement&&!replacement.waiting){
  const {id,date,publicationKey,assets,manifest,script}=replacement;
  const kinds=(requested?[requested as DailyCoverKind]:dailyKinds);
  const open=await Promise.all(kinds.map(async kind=>({kind,pending:requested||!(await coverTransportComplete(root,id,publicationKey,kind))})));
  const pending=open.filter(item=>item.pending).map(item=>item.kind);
  if(pending.length||key){
   process.env.TG_ARTIFACT_DIR=replacement.artifactRoot;
   return prepare(date,publicationKey,{id,assets,manifest,script},pending);
  }
 }
 const ids=id?[id]:key?undefined:await registeredCoverJobs();
 if(ids?.length===0&&!latest)return {state:'waiting',transfers:[]};
 await connectToDatabase();
 // Website-only publication sets the committed receipt, independently of
 // the worker's state (normally still ready).
 const records=await TgRunModel.find({edition:'it','sitePublication.bundleSha256':key??{$exists:true},
  ...(ids?{$or:[{_id:{$in:ids}},...(latest?[{date:latest.date,'sitePublication.bundleSha256':latest.publicationKey}]:[])]}:{})}).sort({date:-1}).lean();
 const open=[];
 for(const record of records){
  const job=serializeJob(record),publicationKey=job.sitePublication?.bundleSha256;
  if(key&&publicationKey!==key)throw Error('Chiave del Daily diversa dalla selezione');
  if(!job.script||!job.manifest||!publicationKey||publicationKey!==job.review?.bundleSha256
    ||job.review?.scope!=='website'||!approvalIsBound(job,process.env,new Date(job.approvedAt??job.sitePublication!.publishedAt))||!job.publicationPlan
    ||!(Date.parse(job.publicationPlan.scheduledAt)<=Date.now()))continue;
  const kinds:DailyCoverKind[]=[];
  for(const kind of requested?[requested as DailyCoverKind]:dailyKinds){
   if(requested||!(await coverTransportComplete(root,job.id,publicationKey,kind)))kinds.push(kind);
  }
  if(!kinds.length){if(!requested)await completeCoverJob(job.id);continue;}
  const queueEntryMissing=!id&&!key&&!ids?.includes(job.id);
  if((queueEntryMissing||!(await coverInputsMatch(job.id,job.assets)))&&!(await restoreCoverInputs(job.id,job.assets)))continue;
  open.push({job,publicationKey,kinds});
 }
 if(!open.length)return {state:'waiting',transfers:[]};
 // New releases get priority. The durable list also admits older unfinished
 // editions after midnight, without rerunning any production stages.
 const {job,publicationKey,kinds}=open[0];
 return prepare(job.date,publicationKey,{id:job.id,assets:job.assets,manifest:job.manifest!,script:job.script!},kinds);

 async function prepare(date:string,publicationKey:string,input:Pick<Parameters<typeof prepareCoverTransfer>[0],'id'|'assets'|'manifest'|'script'>,kinds:readonly DailyCoverKind[]){
  const transfer=excerpt?prepareHighlightTransfer:prepareCoverTransfer;
  const results=await Promise.allSettled(kinds.map(kind=>transfer({...input,kind,selection,slot:slot as 'diurno'|'serale'|undefined,signal:AbortSignal.timeout(excerpt?180_000:45_000)},publicationKey,root)));
  return {state:kinds.length?'prepared':'waiting',date,publicationKey,
   transfers:results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]),
   pending:results.flatMap((result,i)=>result.status==='rejected'?[{kind:kinds[i],reason:result.reason instanceof Error?result.reason.message:'Preparazione non riuscita'}]:[])};
 }
}
main().then(result=>console.log(JSON.stringify(result))).catch(error=>{
 console.error('Copertine Daily: '+(error instanceof Error?error.message:'Preparazione non disponibile'));process.exitCode=1;
}).finally(()=>mongoose.disconnect());
