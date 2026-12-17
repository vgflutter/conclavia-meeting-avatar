import {createHash} from 'node:crypto';
import type {RecordedPodcastEpisode} from '../../src/lib/podcast/recorded-episode';
import {podcastVocalDirection} from '../../src/lib/podcast/vocal-direction';

export interface EpisodeVoiceBudget {
 schema:1;episodeId:string;model:'eleven_v4';voices:Record<string,string>;
 maxCalls:number;maxCharacters:number;maxCredits:number;
 verifiedVoicesFile:string;verifiedModelsFile:string;
}
export const audioDigest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export interface EpisodeRequestMarker {key:string;characters:number;reservedCredits:number;at:string;episodeSha256:string;uncertainCharge:true}
export function planEpisodeAudio(episode:RecordedPodcastEpisode,episodeSha256:string,budget:EpisodeVoiceBudget,
 catalog:{status:number;payload:{voices:{voice_id:string}[]}},models:{status:number;payload:{model_id:string;token_cost_factor:number}[]}){
 if(budget?.schema!==1||budget.episodeId!==episode.id||budget.model!=='eleven_v4'
  ||!Number.isInteger(budget.maxCalls)||budget.maxCalls<1||budget.maxCalls>36
  ||!Number.isInteger(budget.maxCharacters)||budget.maxCharacters<1||budget.maxCharacters>15000
  ||!Number.isInteger(budget.maxCredits)||budget.maxCredits<1||budget.maxCredits>15000
  ||!budget.voices||Object.keys(budget.voices).length!==episode.speakers.length
  ||catalog?.status!==200||models?.status!==200
  ||models.payload.find(model=>model.model_id===budget.model)?.token_cost_factor!==1
  ||episode.speakers.some(speaker=>!catalog.payload.voices.some(voice=>voice.voice_id===budget.voices[speaker.id])))
  throw Error('A separate episode budget and verified existing voice/model catalogue are required');
 const turns=episode.turns.map(turn=>{
  const tag=turn.mood==='curiosity'?'curious, conversational':turn.mood==='doubt'?'thoughtful, conversational'
   :turn.mood==='empathy'?'warm, conversational':'engaged, conversational';
  const audioTags=turn.performance?podcastVocalDirection(turn.text,undefined,turn.performance,'natural'):[{offset:0,tag}];
  const identity={text:turn.text,voiceId:budget.voices[turn.speakerId],model:budget.model,language:'it' as const,audioTags};
  return {turnId:turn.id,key:audioDigest(JSON.stringify(identity)),identity,
   characters:turn.text.length+audioTags.reduce((total,cue)=>total+cue.tag.length+3,0)};
 });
 const unique=[...new Map(turns.map(turn=>[turn.key,turn])).values()];
 const submittedCharacters=unique.reduce((sum,turn)=>sum+turn.characters,0);
 if(unique.length>budget.maxCalls||submittedCharacters>budget.maxCharacters||submittedCharacters>budget.maxCredits)
  throw Error('The complete episode exceeds its separately authorized synthesis budget');
 return {schema:1 as const,episodeId:episode.id,episodeSha256,provider:'elevenlabs' as const,model:budget.model,
  maxCalls:budget.maxCalls,maxCharacters:budget.maxCharacters,maxCredits:budget.maxCredits,
  plannedCalls:unique.length,submittedCharacters,reservedCredits:submittedCharacters,automaticRetries:0,publication:false,
  turns,scopeSha256:audioDigest(JSON.stringify({episodeSha256,budget,requests:turns.map(turn=>({turnId:turn.turnId,key:turn.key}))}))};
}

/** Markers count even when the response is uncertain; a missing journal cannot reset them. */
export function validateEpisodeRequestJournal(plan:ReturnType<typeof planEpisodeAudio>,markers:EpisodeRequestMarker[],journal?:{requests:EpisodeRequestMarker[]}){
 const seen=new Set<string>();
 for(const marker of markers){
  const source=plan.turns.find(turn=>turn.key===marker.key);
  if(!source||seen.has(marker.key)||marker.episodeSha256!==plan.episodeSha256||marker.characters!==source.characters
   ||marker.reservedCredits!==source.characters||marker.uncertainCharge!==true||!Number.isFinite(Date.parse(marker.at)))
   throw Error('Episode request markers are incomplete or altered');
  seen.add(marker.key);
 }
 if((markers.length&&!journal)||journal&&(!Array.isArray(journal.requests)||journal.requests.length!==markers.length
  ||journal.requests.some(row=>!markers.some(marker=>JSON.stringify(marker)===JSON.stringify(row)))))
  throw Error('Episode request journal differs from its durable markers');
 const characters=markers.reduce((sum,row)=>sum+row.characters,0),credits=markers.reduce((sum,row)=>sum+row.reservedCredits,0);
 if(markers.length>plan.maxCalls||characters>plan.maxCharacters||credits>plan.maxCredits)throw Error('Cumulative episode allowance exhausted');
 return {calls:markers.length,characters,credits};
}
