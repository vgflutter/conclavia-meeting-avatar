import {createHash} from 'node:crypto';
import {realpathSync} from 'node:fs';
import path from 'node:path';
import {auditIsCurrent} from './review';
import {scriptDigest} from './editorial';
import {scoredNarration} from './script-review';
import {artifactRoot} from './artifacts';
import {localEditionDate} from './schedule';
import type {TgJob,TgProduct,TgResearch,TgScript} from './types';

export interface HistoricalMediaReceipt {
 kind:'historical-private';publicationEligible:false;sourceJobId:string;sourceRevision:number;
 date:string;scriptSha256:string;scoreSha256:string;sourceSnapshotSha256:string;
 originalACheckedAt:string;originalBCheckedAt:string;approvedAt:string;reviewer:string;
 privateJobId:string;artifactRoot:string;
}
export interface HistoricalMediaPermit {source:TgJob;receipt:HistoricalMediaReceipt}
const sha=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sourceHash=(job:TgJob)=>sha({id:job.id,revision:job.revision,date:job.date,product:job.product,research:job.research,script:job.script,audit:job.audit,scriptReview:job.scriptReview});

/** Verify the ORIGINAL dated verdicts, never stamp them as current. No web or database. */
export function validateHistoricalSource(job:TgJob,expectedScript:string,revision:number){
 if(job.revision!==revision||!job.script||!job.research||scriptDigest(job.script)!==expectedScript
  ||job.state!=='editorial_ready'||job.product.productionStandard!=='cdaily-v1'||job.edition!=='it'
  ||job.assets.length||job.deliveries.length||job.sitePublication||job.approvedAt)throw Error('Snapshot storico diverso dalla versione approvata o già distribuito');
 const a=Date.parse(job.audit?.checkedAt??''),b=Date.parse(job.scriptReview?.checkedAt??'');
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.max(a,b)>Date.now())throw Error('Date originali A/B non valide');
 // This clock is ONLY a verification of archived evidence, never a rendering clock.
 if(!auditIsCurrent(job,new Date(Math.max(a,b)+1)))throw Error('Gli esiti A/B originali non validano il medesimo snapshot storico');
 return {sourceSnapshotSha256:sourceHash(job),scriptSha256:expectedScript,scoreSha256:createHash('sha256').update(scoredNarration(job.script).scoreMarkup).digest('hex'),originalACheckedAt:job.audit!.checkedAt,originalBCheckedAt:job.scriptReview!.checkedAt};
}
/** Exact editorial verdicts can authorize a same-day render in a private
 * directory. The source keeps its original product and verdict identities. */
export function assertVerifiedDailyMediaSource(job:TgJob,id:string,product:TgProduct,date:string,research:TgResearch,script:TgScript){
 const expected=scriptDigest(script),base=path.resolve('.tg-artifacts/verified-daily-media');
 const root=path.join(base,date,id,expected,'artifacts');
 if(!/^[a-f0-9]{24}$/u.test(id)||job.id!==id||job.date!==date||date!==localEditionDate(new Date(),'Europe/Rome')
  ||job.privateEditorial?.kind!=='private-editorial'||job.privateEditorial.publicationEligible!==false
  ||!product.automatic||!product.siteFirst||sha(product)!==sha(job.product)||sha(research)!==sha(job.research)
  ||process.env.TG_PUBLISH_ENABLED!=='false'||artifactRoot()!==root||realpathSync(root)!==root)
  throw Error('Il copione verificato richiede lo stesso job e una destinazione privata');
 validateHistoricalSource(job,expected,job.revision??-1);
}
export function createHistoricalReceipt(source:TgJob,input:{confirmed:boolean;reviewer:string;scriptSha256:string;revision:number;privateJobId:string;artifactRoot:string}):HistoricalMediaReceipt {
 if(input.confirmed!==true||!input.reviewer?.trim()||!/^[a-f\d]{24}$/u.test(input.privateJobId)||input.privateJobId===source.id)throw Error('Serve approvazione esplicita per un identificativo privato distinto');
 return {kind:'historical-private',publicationEligible:false,sourceJobId:source.id,sourceRevision:input.revision,date:source.date,...validateHistoricalSource(source,input.scriptSha256,input.revision),approvedAt:new Date().toISOString(),reviewer:input.reviewer,privateJobId:input.privateJobId,artifactRoot:path.resolve(input.artifactRoot)};
}
export function assertHistoricalMediaPermit(id:string,product:TgProduct,date:string,research:TgResearch,script:TgScript,permit:HistoricalMediaPermit){
 const {source,receipt:r}=permit,verified=validateHistoricalSource(source,r.scriptSha256,r.sourceRevision);
 const root=artifactRoot(),base=path.resolve('.tg-artifacts/rehearsals');
 if(r.kind!=='historical-private'||r.publicationEligible!==false||r.sourceJobId!==source.id||r.privateJobId!==id||r.date!==date
  ||Object.entries(verified).some(([k,v])=>r[k as keyof HistoricalMediaReceipt]!==v)
  ||sha(product)!==sha(source.product)||sha(research)!==sha(source.research)||scriptDigest(script)!==r.scriptSha256
  ||!r.reviewer.trim()||!Number.isFinite(Date.parse(r.approvedAt))||Date.parse(r.approvedAt)>Date.now()
  ||process.env.TG_PUBLISH_ENABLED!=='false'||root!==r.artifactRoot||!root.startsWith(base+path.sep)
  ||!new RegExp('^'+source.date+'/[a-z0-9-]{3,48}/artifacts$','u').test(path.relative(base,root))
  ||realpathSync(root)!==root||realpathSync(base)!==base)throw Error('Autorizzazione storica o isolamento privato non validi');
 return r;
}
