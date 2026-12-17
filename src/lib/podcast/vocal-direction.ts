import type { ElevenLabsAudioTag } from '@conclavia/avatar-kit/speech/server';
import { performanceNuances } from '@conclavia/avatar-kit/performance';
import type { TalkMoodStyle, VoiceDelivery } from '@/types/podcast';
import type { TalkRunPerformance } from '@/types/podcast-run';

/** Podcast editorial direction only. The shared adapter owns submission and native timing. */
export function podcastVocalDirection(text: string, delivery: VoiceDelivery | undefined, performance: TalkRunPerformance | undefined, style?: TalkMoodStyle): ElevenLabsAudioTag[] {
  const base = delivery === 'energetic' ? 'engaged, conversational' : delivery === 'authoritative' ? 'measured, confident' : 'conversational';
  const legacy = text.length + base.length + 3 <= 4000 ? [{ offset: 0, tag: base }] : [];
  if (!style || !performance || performance.source !== 'ai') return legacy;
  const tags: ElevenLabsAudioTag[] = [];
  let cursor = 0;
  for (const sentence of performance.sentences) {
    const offset = text.indexOf(sentence.text, cursor);
    if (offset < 0 || text.slice(cursor, offset).trim()) return legacy;
    cursor = offset + sentence.text.length;
    const strong = style === 'marked' && sentence.intensity >= .6;
    const subdued = style === 'subtle';
    const tone = sentence.mood === 'disagreement' ? strong ? sentence.intensity >= .8 ? 'frustrated, emphatic' : 'firm, emphatic' : 'firm, conversational'
      : sentence.mood === 'doubt' ? strong ? 'skeptical, pointed' : 'skeptical, thoughtful'
        : sentence.mood === 'curiosity' ? strong ? 'curious, animated' : 'curious, conversational'
          : sentence.mood === 'amusement' ? strong ? 'amused, playful' : 'amused, conversational'
            : sentence.mood === 'empathy' ? 'warm, gentle'
              : sentence.mood === 'surprise' ? strong ? 'surprised, animated' : 'surprised, conversational'
                : sentence.mood === 'agreement' ? strong ? 'warm, engaged' : 'warm, conversational'
                  : sentence.intensity < .4 ? 'calm, conversational'
                    : delivery === 'authoritative' ? 'confident, conversational' : 'engaged, conversational';
    // Shade the generic delivery only, retaining authored emphasis, the
    // existing cadence and the same tag budget. Listener cues stay silent.
    const shade = performanceNuances.find(value => value === sentence.nuance);
    const deliveryTone = shade && !tone.startsWith(shade + ', ')
      ? tone.replace(/, conversational$/u, ', ' + shade) : tone;
    const tag = subdued ? `restrained, ${deliveryTone}` : deliveryTone;
    if (tags.at(-1)?.tag !== tag) tags.push({ offset, tag });
  }
  if (text.slice(cursor).trim() || !tags.length || tags.length > 24 || text.length + tags.reduce((sum, cue) => sum + cue.tag.length + 3, 0) > 4000) return legacy;
  return tags;
}
