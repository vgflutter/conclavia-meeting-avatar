import { PODCAST_VOICES } from '@conclavia/avatar-kit/lib/podcast-voice-catalog';
import type { Participant, TalkInput } from '@/types/podcast';
import { personalityProfile } from './personality-presets';

/** Editor-only draft state. Parked characters are never sent to a saved episode. */
export function resizePodcastAiCast(talk: TalkInput, count: 2 | 3, parked: Participant[] = []) {
  if(count===3&&talk.settings.studioGuest==='reserve')talk={...talk,settings:{...talk.settings,studioGuest:'hidden'}};
  const ai = talk.participants.filter(person => person.kind === 'ai');
  if (count === ai.length) return { talk, parked };
  if (count < ai.length) {
    const keep = new Set(ai.slice(0, count));
    return {
      talk: { ...talk, participants: talk.participants.filter(person => person.kind !== 'ai' || keep.has(person)) },
      parked: [...ai.slice(count), ...parked],
    };
  }
  const english = talk.language === 'en';
  const next: Participant = parked[0] ? { ...parked[0] } : {
    kind: 'ai', sex: 'male', name: 'Nico', role: english ? 'Independent voice' : 'Voce indipendente',
    perspectiveMode: 'automatic', perspectivePrompt: '',
    goals: english ? 'Bring a useful new angle and respond to the other speakers.' : 'Portare un punto di vista utile e rispondere agli altri interlocutori.',
    ...personalityProfile('playful', talk.language)!,
    modelOverride: talk.settings.defaultModel, voiceDelivery: 'natural',
  };
  const voices = PODCAST_VOICES.filter(voice => voice.provider === (talk.settings.voiceProvider ?? 'inworld') && voice.language === talk.language && voice.gender === next.sex);
  if (!voices.some(voice => voice.id === next.voiceId)) {
    next.voiceId = (voices.find(voice => !ai.some(person => person.voiceId === voice.id)) ?? voices[0])?.id;
  }
  // Keep existing participant order; insert the new AI before a possible human guest.
  const participants = [...talk.participants];
  const guest = participants.findIndex(person => person.kind !== 'ai');
  participants.splice(guest < 0 ? participants.length : guest, 0, next);
  return { talk: { ...talk, participants }, parked: parked.slice(1) };
}
