import type { TgPromoCue, TgPromoFrame } from '@conclavia/avatar-kit/formats/tg';
import type { SpeechWord } from '@conclavia/avatar-kit/speech';

type Interval = { start: number; end: number };
const articulating = new Set(['a', 'e', 'o', 'u', 'consonant']);
const contains = ({ start, end }: Interval, at: number) => at >= start && at < end;

export function alexPreviewTiming(cues: readonly TgPromoCue[], words: readonly SpeechWord[]) {
  const lips: Interval[] = [];
  const hands: Interval[] = [];
  for (const [index, cue] of cues.entries()) {
    const next = cues[index + 1];
    if (next && cue.choreography && next.choreography === cue.choreography && next.scene === cue.scene
        && next.start > cue.end && next.start - cue.end <= .42) {
      hands.push({ start: cue.end, end: next.start });
    }

    const cueWords = words.filter(word => word.start < cue.end && word.end > cue.start);
    for (const [phoneIndex, phone] of cue.phones.entries()) {
      if (phone.viseme !== 'rest' || phone.end - phone.start > .055) continue;
      const before = cue.phones[phoneIndex - 1];
      const after = cue.phones[phoneIndex + 1];
      if (!before || !after || !articulating.has(before.viseme) || !articulating.has(after.viseme)
          || Math.abs(before.end - phone.start) > .001 || Math.abs(after.start - phone.end) > .001) continue;
      const start = cue.start + phone.start;
      const end = cue.start + phone.end;
      // Only carry the previous shape across a short closure inside a measured word.
      if (cueWords.some(word => word.start + .008 <= start && word.end - .008 >= end)) {
        lips.push({ start, end });
      }
    }
  }
  return { lips, hands };
}

export function directAlexPreviewFrame(frame: TgPromoFrame, timing: ReturnType<typeof alexPreviewTiming>): TgPromoFrame {
  const { speaker, seconds } = frame;
  const speechContinuation = speaker.speaking === true && speaker.viseme === 'rest' && timing.lips.some(gap => contains(gap, seconds));
  const beat = speaker.performance;
  const performance = beat?.listening && timing.hands.some(gap => contains(gap, seconds))
    ? { ...beat, continueGesture: true }
    : beat;
  const directedSpeaker = { ...speaker, performance, speechContinuation };
  return { ...frame, speaker: directedSpeaker };
}
