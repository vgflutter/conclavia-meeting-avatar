import type {TgProduct,TgSentence,TgSpeechPlan,TgVoiceDirection} from './types';
import type {ElevenLabsAudioTag} from '@conclavia/avatar-kit/speech/server';

/** Existing bounded Alex 2 take size, not an editorial sentence-length target. */
export const ALEX2_PASSAGE_CHARACTERS=2400;
export const PCM_TERMINAL_FROM='2026-12-16';
export const PCM_TERMINAL_SOURCE='elevenlabs-native-characters+pcm-end';
export type Alex2TimingSource='elevenlabs-native-characters'|'whisper-1-verified-anchors'|'elevenlabs-native-characters+whisper-1-verified-anchors'|'elevenlabs-native-characters+local-whisper-verified-tail'|typeof PCM_TERMINAL_SOURCE;

export const DAILY_VOICE_TONES={engaged:'engaged, conversational',warm:'warm, conversational',serious:'serious, gentle',thoughtful:'thoughtful, composed',firm:'firm, composed',curious:'curious, conversational',light:'light, restrained'} as const;
export const DAILY_VOICE_PACES={flowing:'a touch faster, connected',measured:'slightly slower, clear diction',brisk:'slightly faster, connected speech'} as const;

/** The writer directs voice explicitly; archived scores retain their original
 * mood/intent delivery and paid cache identity. Spoken words never change. */
export function alex2AudioTags(sentences:TgSentence[],paces:Readonly<Record<TgVoiceDirection['pace'],string>>=DAILY_VOICE_PACES):ElevenLabsAudioTag[] {
  const tags:ElevenLabsAudioTag[]=[],details=new Set<number>();let offset=0,last='';
  const segmentation=new Intl.Segmenter('it',{granularity:'sentence'});
  for(const [index,sentence] of sentences.entries()){
    const previous=sentences[index-1],lead=!previous||previous.storyId!==sentence.storyId;
    const tone=sentence.voice?DAILY_VOICE_TONES[sentence.voice.tone]:{attention:'engaged, conversational',curiosity:'curious, conversational',doubt:'thoughtful, composed',agreement:'warm, conversational',amusement:'light, restrained',empathy:'serious, gentle',disagreement:'firm, composed',surprise:'surprised, restrained'}[sentence.mood];
    const emphasis=sentence.intensity>=.65?'clear emphasis':sentence.intensity<=.35?'subtle emphasis':'';
    const bookend=sentence.storyId==='intro'||sentence.storyId==='outro';
    const restrained=sentence.mood==='empathy'||sentence.mood==='doubt';
    const pace=sentence.voice?[paces[sentence.voice.pace],sentence.intent==='contrast'?'clear contrast':''].filter(Boolean).join(', ')
      :sentence.storyId==='intro'?'welcoming':sentence.storyId==='outro'?'warm closing'
      :sentence.intent==='question'?'inquiring':sentence.intent==='contrast'?'slightly slower, clear contrast'
      :sentence.intent==='reflect'?'measured':sentence.intent==='emphasize'||sentence.intent==='point-up'?'slightly slower, clear diction'
      :sentence.intent==='invite'||sentence.intent==='point-down'?'inviting':sentence.intent==='reassure'?'steady'
      :restrained?'steady, connected speech':lead?'slightly faster, connected speech':'flowing, connected speech';
    const beats=[{offset:0,pace}];
    // One local lead-to-explanation change, at a real written sentence boundary.
    // No cycling emotions, cue on every sentence, or numerical speed changes.
    if(!sentence.voice&&lead&&!bookend&&(!sentence.intent||sentence.intent==='explain')){
      const [first,detail]=segmentation.segment(sentence.text);
      // Sentence segmentation may split titles/initials; leave those untouched.
      if(detail&&!/(?:\b(?:sig|sigg|prof|dott|dr|avv|ing|on|sen|art|ecc)|\b[A-ZÀ-Ü])\.$/iu.test(first.segment.trimEnd())){
        const at=detail.index+detail.segment.length-detail.segment.trimStart().length;
        beats.push({offset:at,pace:restrained?'steady, clear diction':'slightly slower, clear diction'});
      }
    }
    for(const beat of beats){
      const tag=[tone,beat.pace,emphasis].filter(Boolean).join(', ');
      if(tag!==last||lead&&beat.offset===0){tags.push({offset:offset+beat.offset,tag});last=tag;if(beat.offset)details.add(offset+beat.offset);}
    }
    offset+=sentence.text.length+1;
  }
  // Keep the existing submitted-text ceiling. Only extra detail cues are
  // optional: never drop approved words or mandatory mood/intent directions.
  let submitted=sentences.map(s=>s.text).join(' ').length+tags.reduce((n,t)=>n+t.tag.length+3,0);
  for(let i=tags.length-1;submitted>4000&&i>=0;i--)if(details.has(tags[i].offset)){submitted-=tags[i].tag.length+3;tags.splice(i,1);}
  return tags;
}

/** Daily's casting/direction policy. Transport and synthesis remain in the kit. */
export function tgSpeechPlan(product:TgProduct):TgSpeechPlan {
  if(product.productionStandard==='cdaily-v1'||product.programme==='ma-quindi') return {provider:'elevenlabs',model:'eleven_v4',speakingRate:1,direction:'alex2-connected-v1',voices:['Alex 2 - daily']};
  return {provider:'inworld',model:'inworld-tts-2',speakingRate:1.08,direction:'daily-brisk-v3',
    voices:(product.language==='it'?['Gianni','Orietta']:['Dennis','Olivia']).slice(0,product.presenters)};
}

/** Keep a news paragraph fluent while its individual clauses carry moods. */
export function tgSpeechPassages(sentences:TgSentence[]) {
  const groups:TgSentence[][]=[];
  for(const sentence of sentences){
    const last=groups.at(-1),first=last?.[0];
    if(first&&first.speaker===sentence.speaker&&first.storyId===sentence.storyId&&last!.reduce((n,s)=>n+s.text.length+1,0)+sentence.text.length<1600&&[...last!,sentence].reduce((n,s)=>n+s.text.split(/\s+/u).length,0)<=80)last!.push(sentence);
    else groups.push([sentence]);
  }
  return groups;
}
export function directedTgPassage(sentences:TgSentence[],language:TgProduct['language']) {
  if(sentences.length===1)return directedTgText(sentences[0],language);
  const serious=sentences.some(s=>s.mood==='empathy');
  const tone=serious?'sober and compassionate, without dramatizing':'brisk, warm and engaged, with varied emphasis and short natural breaths';
  return `[Speak in native ${language==='it'?'Italian':'English'} as an experienced news podcast host: ${tone}. Read this as one flowing paragraph, not separate announcements. Keep momentum, link clauses and avoid long staged pauses. Natural breaths and connected phrasing, never robotic, theatrical or a commercial announcer] ${sentences.map(s=>s.text).join(' ')}`;
}
export function directedTgText(sentence:TgSentence,language:TgProduct['language']) {
  const care=sentence.mood==='empathy'?'sober and compassionate, without dramatizing':sentence.mood==='curiosity'?'engaged and curious':sentence.mood==='doubt'||sentence.mood==='disagreement'?'measured and thoughtful':sentence.mood==='amusement'||sentence.mood==='agreement'?'warm and lightly upbeat':'clear, brisk and engaged';
  // Supported TTS-2 inline direction is not part of the public script/captions.
  return `[Speak in native ${language==='it'?'Italian':'English'} as an experienced news podcast host: ${care}, conversational, with connected phrasing, varied emphasis and no long staged pauses, never a commercial announcer] ${sentence.text}`;
}
