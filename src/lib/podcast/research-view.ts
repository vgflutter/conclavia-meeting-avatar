import type {TalkInput} from '@/types/podcast';
import {PODCAST_RESEARCH_MAX_AGE_MS,researchRecordIsCurrent,type PodcastResearchRecord,type PodcastResearchSettings} from './research-contract';

export interface PodcastResearchReply {
 ready:boolean;enabled:boolean;configured:boolean;credentialConfigured:boolean;
 model:string|null;research?:PodcastResearchRecord;stale:boolean;scopeMatches?:boolean;blockCode?:string;
}

export const DEFAULT_PODCAST_RESEARCH:PodcastResearchSettings={enabled:false,lookbackDays:7,horizonMonths:12};

/** Call only from an explicit episode or research action. Only the dedicated
 * retry button supplies a previous attempt ID. A lost reply never retries. */
export async function prepareSavedPodcastResearch(id:string,signal?:AbortSignal,retryFailedAttemptId?:string):Promise<PodcastResearchReply>{
 const response=await fetch(`/api/podcast/talks/${encodeURIComponent(id)}/research`,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({retryFailedAttemptId}),signal,
 });
 const data=await response.json();
 if(!response.ok||data?.ready!==true||data.stale||data.scopeMatches===false||data.research?.status!=='ready'||!data.research.dossier){
  throw Error(typeof data?.error==='string'?data.error:data?.research?.issue||'Dossier non disponibile. Verifica lo stato della ricerca salvata.');
 }
 return data as PodcastResearchReply;
}

/** Submit authorable fields only; saved records may also carry a server-owned
 * dossier and metadata that must never be posted back as client evidence. */
export function podcastEditorPayload(talk:TalkInput):TalkInput{
 return {title:talk.title,topic:talk.topic,centralQuestion:talk.centralQuestion,editorialInstructions:talk.editorialInstructions,
  description:talk.description,language:talk.language,participants:talk.participants,moderator:talk.moderator,status:talk.status,settings:talk.settings};
}

/** Compare only research inputs. Changing a camera, voice or participant does
 * not require another web search; editing the question or sources does. */
export function podcastResearchDraftScope(talk:TalkInput){
 return JSON.stringify({title:talk.title.trim(),topic:talk.topic.trim(),centralQuestion:talk.centralQuestion?.trim()??'',
  description:talk.description?.trim()??'',editorialInstructions:talk.editorialInstructions?.trim()??'',language:talk.language,
  research:talk.settings.research??DEFAULT_PODCAST_RESEARCH});
}

export function podcastResearchExpiresAt(reply:PodcastResearchReply|undefined){
 const at=Date.parse(reply?.research?.asOf??'');
 return reply?.research?.status==='ready'&&Number.isFinite(at)?at+PODCAST_RESEARCH_MAX_AGE_MS:undefined;
}

export function podcastResearchView(settings:PodcastResearchSettings,reply:PodcastResearchReply|undefined,unsaved:boolean,busy=false,
 {checking=false,loadError=false,now=Date.now()}:{checking?:boolean;loadError?:boolean;now?:number}={}){
 const status=reply?.research?.status;
 const differentScope=Boolean(reply?.research&&reply.scopeMatches===false);
 const expired=status==='ready'&&!researchRecordIsCurrent(reply?.research,reply?.research?.fingerprint??'',now);
 const ready=settings.enabled&&!unsaved&&!busy&&!checking&&!loadError&&!differentScope&&!expired&&reply?.ready===true&&reply.stale===false&&status==='ready';
 return {
  ready,
  status:!settings.enabled?'disabled' as const:unsaved?'unsaved' as const:busy?'preparing' as const:checking?'loading' as const:loadError?'error' as const:status==='preparing'?'preparing' as const:
   differentScope?'stale' as const:status==='uncertain'?'uncertain' as const:status==='failed'?'failed' as const:reply?.stale||expired?'stale' as const:ready?'ready' as const:
   !reply?'loading' as const:!reply.configured?'unavailable' as const:'missing' as const,
  canPrepare:settings.enabled&&!unsaved&&!busy&&!checking&&!loadError&&!ready&&reply?.configured===true&&status!=='preparing'&&(status!=='uncertain'||differentScope),
 };
}

export function podcastResearchSourceUrl(value:string){
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:undefined;}catch{return undefined;}
}
