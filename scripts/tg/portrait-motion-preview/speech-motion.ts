import type { TgPromoCue } from '@conclavia/avatar-kit/formats/tg';
import { presenterMouth, smooth } from '@conclavia/avatar-kit/performance';

const rate = 100;
const window = [.08, .20, .38, .58, .78, .94, 1, 1, .94, .78, .58, .38, .20, .08];
const windowWeight = window.reduce((total, weight) => total + weight, 0);

/** Coarticulate the painted jaw on the original media clock. Loss of energy
 * inside a vowel is different from an aligned closure on M, B or P. */
export function portraitSpeechTrack(cues: readonly TgPromoCue[], duration: number) {
  const size = Math.ceil(duration * rate) + 1;
  const aperture = new Float32Array(size);
  const width = new Float32Array(size);
  const closure = new Float32Array(size).fill(1);
  for (const cue of cues) {
    let phone = 0;
    const start = Math.max(0, Math.ceil(cue.start * rate));
    const end = Math.min(size, Math.ceil(cue.end * rate));
    for (let i = start; i < end; i++) {
      const elapsed = i / rate - cue.start;
      while (phone < cue.phones.length && elapsed >= cue.phones[phone].end) phone++;
      const active = cue.phones[phone];
      const viseme = active && active.start <= elapsed ? active.viseme : 'rest';
      const target = presenterMouth({ speaking: true, viseme, level: cue.levels[Math.floor(elapsed / cue.frameSeconds)] ?? 0,
        gesture: 0, nod: 0, smile: 0, surprise: 0, disagree: 0, laugh: 0 });
      aperture[i] = target.opening;
      width[i] = target.halfWidth - 12;
    }
    for (const { viseme, start, end } of cue.phones) {
      if (viseme !== 'mbp' || end - start < .027) continue;
      const begin = cue.start + start, finish = Math.min(cue.end, cue.start + end);
      for (let i = Math.max(0, Math.floor((begin - .045) * rate)); i < Math.min(size, (finish + .048) * rate); i++) {
        const seconds = i / rate;
        const seal = smooth((seconds - begin + .045) / .057) * (1 - smooth((seconds - finish + .012) / .060));
        closure[i] = Math.min(closure[i], 1 - seal);
      }
    }
  }

  const opening = new Float32Array(size);
  const halfWidth = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    let jaw = 0, shape = 0;
    for (const [offset, weight] of window.entries()) {
      const at = i + offset - 6;
      jaw += (aperture[at] ?? 0) * weight;
      shape += (width[at] ?? 0) * weight;
    }
    opening[i] = (jaw / windowWeight) * .78 * closure[i];
    halfWidth[i] = 12 + (shape / windowWeight) * .62 * Math.max(.24, closure[i]);
  }
  return (time: number) => {
    const position = Math.max(0, Math.min(size - 1, time * rate));
    const from = Math.floor(position), to = Math.min(size - 1, from + 1);
    const fraction = position - from;
    return {
      opening: opening[from] + (opening[to] - opening[from]) * fraction,
      halfWidth: halfWidth[from] + (halfWidth[to] - halfWidth[from]) * fraction,
    };
  };
}
