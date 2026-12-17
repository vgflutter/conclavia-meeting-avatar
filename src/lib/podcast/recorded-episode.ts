import {performanceMoods} from '@conclavia/avatar-kit/performance';
import {parseGeneratedPerformance} from './performance';
import type {PodcastPilotSpeaker,PodcastPilotSource,PodcastPilotTurn} from './pilot-bitcoin';

/** Public editorial programme; provider receipts and private personas stay outside it. */
export interface PodcastProgramme {
 id:string;title:string;subtitle:string;description:string;language:'it';
 mode:'scripted-pilot'|'generated-dialogue';factCheckedAt:string;
 speakers:readonly PodcastPilotSpeaker[];turns:readonly PodcastPilotTurn[];
 sources:readonly PodcastPilotSource[];
 chapters?:readonly {id:string;title:string;firstTurnId:string}[];
}
export interface RecordedPodcastEpisode extends PodcastProgramme {schema:1}
export const recordedEpisodeIdPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const intents=new Set(['opening','argument','reply','challenge','question','answer','clarification','partial_agreement','interruption','moderation','closing']);
const text=(value:unknown,maximum:number)=>typeof value==='string'&&value.trim().length>0&&value.length<=maximum;

/** Only canonical, already normalized AI annotations may accompany a recorded
 * turn. A second text, stray keys or a different sentence split cannot change
 * what the programme presents while its audio stays the same. */
function matchesRecordedScore(turn:PodcastPilotTurn){
 const score=turn.performance;
 if(score===undefined)return true;
 if(score?.version!==1||score.source!=='ai'||Object.keys(score).length!==3)return false;
 const {content,performance}=parseGeneratedPerformance({sentences:score.sentences});
 return content===turn.text&&performance.sentences.length===score.sentences.length
  &&performance.sentences.every((sentence,index)=>{
   const stored=score.sentences[index];
   return Object.keys(sentence).length===Object.keys(stored).length
    &&Object.entries(sentence).every(([key,value])=>stored[key as keyof typeof stored]===value);
  });
}

export function validateRecordedEpisode(value:unknown):RecordedPodcastEpisode{
 const episode=value as RecordedPodcastEpisode;
 if(episode?.schema!==1||!text(episode.id,80)||!recordedEpisodeIdPattern.test(episode.id)
  ||!text(episode.title,150)||!text(episode.subtitle,250)||!text(episode.description,1500)
  ||episode.language!=='it'||!['scripted-pilot','generated-dialogue'].includes(episode.mode)
  ||!/^\d{4}-\d{2}-\d{2}$/u.test(episode.factCheckedAt)
  ||!Array.isArray(episode.speakers)||episode.speakers.length<2||episode.speakers.length>3
  ||!Array.isArray(episode.turns)||!episode.turns.length||episode.turns.length>60
  ||!Array.isArray(episode.sources)||!episode.sources.length||episode.sources.length>20)
  throw Error('Il documento della puntata non è valido.');
 const speakers=new Set<string>(),sources=new Set<string>(),turns=new Set<string>();
 for(const speaker of episode.speakers){
  if(!text(speaker.id,40)||speakers.has(speaker.id)||!text(speaker.name,40)||!text(speaker.role,100)
   ||speaker.studioPortrait!==undefined&&(speaker.studioPortrait!=='alex-graphite'||speaker.id!=='alex'||speaker.appearance!=='male'||speaker.name!=='Alex')
   ||!text(speaker.perspective,1200)||!/^#[0-9a-f]{6}$/iu.test(speaker.accent)
   ||!['male','female'].includes(speaker.appearance))throw Error('Il cast della puntata non è valido.');
  speakers.add(speaker.id);
 }
 for(const source of episode.sources){
  let url:URL;try{url=new URL(source.url);}catch{throw Error('Una fonte della puntata non è valida.');}
  if(!text(source.id,80)||sources.has(source.id)||!text(source.title,250)||url.protocol!=='https:'||url.username||url.password
   ||!Array.isArray(source.claims)||!source.claims.length||source.claims.some((claim:unknown)=>!text(claim,1800)))
   throw Error('Una fonte della puntata non è valida.');
  sources.add(source.id);
 }
 for(const turn of episode.turns){
  if(!text(turn.id,80)||turns.has(turn.id)||!speakers.has(turn.speakerId)||turn.addresseeId&&!speakers.has(turn.addresseeId)
   ||!text(turn.text,2500)||!intents.has(turn.intent)||!performanceMoods.includes(turn.mood)
   ||!Number.isFinite(turn.intensity)||turn.intensity<0||turn.intensity>1||!matchesRecordedScore(turn)
   ||!Array.isArray(turn.sourceIds)||turn.sourceIds.some((id:unknown)=>typeof id!=='string'||!sources.has(id)))
   throw Error('Un intervento della puntata non è valido.');
  turns.add(turn.id);
 }
 if(episode.turns.reduce((sum,turn)=>sum+turn.text.length,0)>16000)throw Error('La puntata supera il limite di testo previsto.');
 let previous=-1;const chapterIds=new Set<string>();
 if(episode.chapters!==undefined){
  if(!Array.isArray(episode.chapters)||episode.chapters.length>12)throw Error('I capitoli della puntata non sono validi.');
  for(const chapter of episode.chapters){
   const index=episode.turns.findIndex(turn=>turn.id===chapter.firstTurnId);
   if(!text(chapter.id,80)||chapterIds.has(chapter.id)||!text(chapter.title,90)||index<=previous)
    throw Error('I capitoli della puntata non sono validi.');
   previous=index;chapterIds.add(chapter.id);
  }
 }
 return episode;
}
