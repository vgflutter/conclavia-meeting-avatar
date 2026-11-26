import type {ElevenLabsAudioTag} from '@conclavia/avatar-kit/speech/server';
import type {TgSentence,TgVoiceDirection} from './types';
import {alex2AudioTags} from './speech-plan';

/** Daily product direction: connected phrasing, differentiated entries and
 * semantic emphasis. Never a numerical speed or a change to approved copy. */
export const NEWSROOM_VOCAL_DIRECTION='newsroom-connected-v2' as const;
export const NEWSROOM_VOCAL_DIRECTION_FROM='2026-11-17';
export const newsroomVocalDirectionEnabled=(date?:string)=>Boolean(date&&/^\d{4}-\d{2}-\d{2}$/u.test(date)&&date>=NEWSROOM_VOCAL_DIRECTION_FROM);
const tones:Record<TgVoiceDirection['tone'],string>={engaged:'engaged, conversational',warm:'warm, conversational',serious:'serious, composed',thoughtful:'thoughtful, matter of fact',firm:'firm, composed',curious:'curious, conversational',light:'light, restrained'};
const paces:Record<TgVoiceDirection['pace'],string>={flowing:'faster, connected speech',measured:'connected speech, clear',brisk:'brisk, flowing speech'};
export function newsroomAudioTags(sentences:readonly TgSentence[]):ElevenLabsAudioTag[]{
 if(sentences.every(s=>!s.voice||['intro','outro'].includes(s.storyId)))return alex2AudioTags([...sentences]);
 const tags:ElevenLabsAudioTag[]=[];let offset=0,last='';
 for(const [i,s]of sentences.entries()){
  const lead=i===0||sentences[i-1].storyId!==s.storyId,bookend=['intro','outro'].includes(s.storyId);
  // Archived/unscored copy and fixed programme speech keep their own policy.
  if(!s.voice||bookend){for(const t of alex2AudioTags([s])){tags.push({offset:offset+t.offset,tag:t.tag});last=t.tag;}}
  else{
   const tone=s.voice.tone==='serious'&&s.mood==='empathy'?'serious, gentle':tones[s.voice.tone];
   const entry=lead?(s.mood==='empathy'||s.mood==='doubt'?'composed entry':'direct entry'):'';
   const intention=s.intent==='contrast'?'clear contrast':s.intent==='emphasize'||s.intent==='point-up'?'focused emphasis':s.intent==='question'?'inquiring':s.intent==='reassure'?'steady':s.intent==='invite'||s.intent==='point-down'?'inviting':'';
   // Measured means clarity, not compulsory slowing. Visible intensity is
   // not a request to stress an entire spoken paragraph continuously.
   const tag=[tone,entry,paces[s.voice.pace],intention].filter(Boolean).join(', ');
   if(tag!==last||lead)tags.push({offset,tag});last=tag;
  }
  offset+=s.text.length+1;
 }
 return tags;
}

/** Retain the established take boundaries and provider ceiling. An unusually
 * dense score may keep its previous direction; never drop text or split paid
 * cache identities merely to fit more delivery instructions. */
export function freshAlex2AudioTags(sentences:readonly TgSentence[]):ElevenLabsAudioTag[]{
 const tags=newsroomAudioTags(sentences);
 return sentences.map(s=>s.text).join(' ').length+tags.reduce((n,t)=>n+t.tag.length+3,0)<=4000?tags:alex2AudioTags([...sentences]);
}
