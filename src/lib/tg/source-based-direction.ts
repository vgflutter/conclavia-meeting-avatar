import {normalizePerformanceDirection,performanceNuances} from '@conclavia/avatar-kit/performance';
import type {TgSentence} from './types';

/** Part of the same writer request. The renderer owns movement and timing. */
export const BRIEF_DIRECTION_INSTRUCTIONS=[
 'Direct each spoken passage by its meaning. Choose mood for the visible attitude, intensity for its strength, intent for what the speaker is doing, and voice.tone and voice.pace for the sound. Let changes of thought, uncertainty, human impact or explanation guide natural shifts. No fixed rotation, acting labels in speech or added pauses.',
 'Refine mood with nuance. Use focused for clear reporting, inquiring for an inviting explanation, concerned for harm to people, composed for restraint, firm for a clear distinction, reflective for an open question, warm for a personal connection and hopeful for a documented positive prospect. Stay impartial.',
 'For gestureWord copy a meaningful word or short phrase exactly as spoken in this segment, preferably within a sentence at the contrast, action, number or consequence. Choose a unique occurrence with room on both sides. Leave it empty for a quiet passage. No timestamps, physical poses or changes to the copy for a gesture.',
 'Use itemCount 2 or 3 only when explicitly introducing that many items in a list. Start gestureWord with the spoken count in that case. A figure, age or date by itself is never a list. Otherwise return 0.',
].join('\n');

export const briefDirectionFields={
  nuance:{type:'string',enum:performanceNuances},
  gestureWord:{type:'string',maxLength:40,description:'Unique verbatim emphasis inside text, or an empty string.'},
  itemCount:{type:'integer',enum:[0,2,3]},
};

/** App-owned pointers keep their own anchors. Writer hints never alter the copy. */
export function normalizeBriefDirection(sentence:TgSentence):TgSentence{
  if(typeof sentence?.text!=='string'||sentence.storyId==='intro'||sentence.storyId==='outro')return sentence;
  const {gestureWord,nuance,itemCount,...base}=sentence;
  return {...base,...normalizePerformanceDirection(sentence.text,{gestureWord,nuance,itemCount})};
}
