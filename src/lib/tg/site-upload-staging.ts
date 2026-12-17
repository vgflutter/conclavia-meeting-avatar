import 'server-only';
import {constants} from 'node:fs';
import {copyFile,lstat,rename,unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {inspectFile} from './artifacts';
import {verificationEvidenceMaxAge} from './freshness';
import {releaseAuditCandidate} from './release-freshness';
import {dailyScopedReviewEnabled,localEditionDate} from './schedule';
import {assertSiteReady} from './site-publication';
import type {TgAsset,TgJob,TgPublishedEdition} from './types';

/** A failed handoff can renew only a previously positive, expired release. */
export function canRenewAfterUpload(job:TgJob,history:TgPublishedEdition[],now:Date){
 const receipt=job.releaseFreshness;
 const approvedAt=new Date(job.approvedAt??'');
 if(job.state!=='ready'||job.review?.mode!=='ai'||job.sitePublication||job.publishedAt||job.deliveries.length
  ||job.privateEditorial||job.textApproval||job.technicalFailure||job.issues.length||receipt?.failure
  ||!dailyScopedReviewEnabled(job.product,job.date)||localEditionDate(now,job.product.timezone)!==job.date
  ||!Number.isFinite(approvedAt.getTime())||approvedAt>now)return false;
 const candidate=releaseAuditCandidate(job);
 const audit=candidate?.audit;
 const retrievedAt=audit?.freshness?.evidenceRetrievedAt;
 if(!audit?.passed||audit.issues.length||audit.researchRequired?.length||!audit.freshness?.passed||!retrievedAt||!job.research)return false;
 try{assertSiteReady(job,history,approvedAt);}catch{return false;}
 const research=job.research;
 return research.stories.some(story=>now.getTime()-Date.parse(retrievedAt[story.id]??'')>verificationEvidenceMaxAge(research,story.id));
}

/** Reuse only the exact approved bytes. This is storage reuse, never an
 * approval or freshness receipt; the caller must run its current gates first. */
export async function stageSiteAsset(source:string,destination:string,expected:Pick<TgAsset,'name'|'bytes'|'sha256'>){
 if(!Number.isSafeInteger(expected.bytes)||expected.bytes<=0||!/^[a-f0-9]{64}$/u.test(expected.sha256))throw Error('Invalid approved staging asset');
 if(!(await lstat(source)).isFile())throw Error('Regular asset required');
 const matches=(actual:Pick<TgAsset,'bytes'|'sha256'>)=>actual.sha256===expected.sha256&&actual.bytes===expected.bytes;
 const actual=await inspectFile(source,expected.name);
 if(!matches(actual))throw Error('Asset differs from approval');
 const stored=await lstat(destination).catch(error=>{if(error.code==='ENOENT')return;throw error;});
 if(stored&&!stored.isFile())throw Error('Regular staged asset required');
 if(stored&&stored.size===expected.bytes&&matches(await inspectFile(destination,expected.name)))return {...actual,reused:true};
 const temporary=destination+'.'+randomUUID()+'.partial';
 try{
  await copyFile(source,temporary,constants.COPYFILE_EXCL);
  if(!matches(await inspectFile(temporary,expected.name)))throw Error('Asset changed while staging');
  await rename(temporary,destination);
 }finally{await unlink(temporary).catch(error=>{if(error.code!=='ENOENT')throw error;});}
 return {...actual,reused:false};
}
