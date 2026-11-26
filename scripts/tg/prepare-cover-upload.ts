/** Prepare auxiliary artwork for a committed Italian Daily. No provider calls. */
import path from 'node:path';
import mongoose from 'mongoose';
import {connectToDatabase} from '../../src/lib/mongodb';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {serializeJob} from '../../src/lib/tg/store';
import {approvalIsBound} from '../../src/lib/tg/review';
import {completeCoverJob,coverInputsMatch,coverTransportComplete,dailyKinds,prepareCoverTransfer,prepareHighlightTransfer,registeredCoverJobs} from '../../src/lib/tg/daily-cover-artifacts';
import {dailyCoverFormats,type DailyCoverKind,type HighlightSelection} from '../../src/lib/tg/daily-cover-renderer';

const arg=(name:string)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
async function main(){
 const id=arg('job'),key=arg('publication-key'),requested=arg('asset'),rawSelection=arg('highlight');
 const excerpt=process.argv.includes('--prepare-excerpt');
 if(id&&!/^[a-f0-9]{24}$/u.test(id)||key&&!/^[a-f0-9]{64}$/u.test(key)||requested&&!Object.hasOwn(dailyCoverFormats,requested)
  ||Boolean(rawSelection)!==(requested==='instagramHighlight')||rawSelection&&!key||excerpt&&!rawSelection)throw Error('Argomenti copertina non validi');
 let selection:HighlightSelection|undefined;
 if(rawSelection){
  const match=/^([a-zA-Z0-9_-]{1,80}),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/u.exec(rawSelection);
  if(!match)throw Error('Indicare servizio, secondo iniziale e secondo finale');
  selection={storyId:match[1],start:Number(match[2]),end:Number(match[3])};
 }
 const ids=id?[id]:key?undefined:await registeredCoverJobs();
 if(ids?.length===0)return {state:'waiting',transfers:[]};
 await connectToDatabase();
 // Website-only publication sets the committed receipt, independently of
 // the worker's state (normally still ready).
 const records=await TgRunModel.find({edition:'it','sitePublication.bundleSha256':key??{$exists:true},
  ...(ids?{_id:{$in:ids}}:{})}).sort({date:-1}).lean();
 const root=path.resolve(process.env.TG_COVER_TRANSFER_DIR||'.daily-agent/cover-upload');
 const open=[];
 for(const record of records){
  const job=serializeJob(record),publicationKey=job.sitePublication?.bundleSha256;
  if(key&&publicationKey!==key)throw Error('Chiave del Daily diversa dalla selezione');
  if(!job.script||!job.manifest||!publicationKey||publicationKey!==job.review?.bundleSha256
    ||job.review?.scope!=='website'||!approvalIsBound(job)||!job.publicationPlan
    ||!(Date.parse(job.publicationPlan.scheduledAt)<=Date.now())||!(await coverInputsMatch(job.id,job.assets)))continue;
  const kinds:DailyCoverKind[]=[];
  for(const kind of requested?[requested as DailyCoverKind]:dailyKinds){
   if(requested||!(await coverTransportComplete(root,job.id,publicationKey,kind)))kinds.push(kind);
  }
  if(kinds.length)open.push({job,publicationKey,kinds});
  else if(!requested)await completeCoverJob(job.id);
 }
 if(!open.length)return {state:'waiting',transfers:[]};
 // New releases get priority. The durable list also admits older unfinished
 // editions after midnight, without rerunning any production stages.
 const {job,publicationKey,kinds}=open[0];
 const prepare=excerpt?prepareHighlightTransfer:prepareCoverTransfer;
 const results=await Promise.allSettled(kinds.map(kind=>prepare({
  id:job.id,assets:job.assets,manifest:job.manifest!,script:job.script!,kind,selection,signal:AbortSignal.timeout(excerpt?180_000:45_000),
 },publicationKey,root)));
 return {state:'prepared',date:job.date,publicationKey,
  transfers:results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]),
  pending:results.flatMap((result,i)=>result.status==='rejected'?[{kind:kinds[i],reason:result.reason instanceof Error?result.reason.message:'Preparazione non riuscita'}]:[])};
}
main().then(result=>console.log(JSON.stringify(result))).catch(error=>{
 console.error('Copertine Daily: '+(error instanceof Error?error.message:'Preparazione non disponibile'));process.exitCode=1;
}).finally(()=>mongoose.disconnect());
