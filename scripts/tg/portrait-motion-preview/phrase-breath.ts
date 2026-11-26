type TimedWord = { text:string; start:number; end:number };
type Breath = { start:number; apex:number; speech:number; end:number; strength:number };

const unit = (x:number) => Math.max(0,Math.min(1,x));
const ease = (x:number) => { const t=unit(x); return t*t*t*(t*(6*t-15)+10); };

/** Place a finite inhale in measured pauses. A new cue does not reset an
 * oscillator or move the body halfway through a word. */
export function phraseBreaths(words: TimedWord[]): Breath[] {
  const spoken = words.filter(word=>/[\p{L}\p{N}]/u.test(word.text));
  const breaths: Breath[] = [];
  for (const [index, next] of spoken.entries()) {
    const quiet = spoken[index-1]?.end ?? 0;
    const pause = next.start-quiet;
    if (pause<.22) continue;
    const start = Math.max(quiet+.024,next.start-.64);
    if (breaths.at(-1) && start<breaths.at(-1)!.end) continue;
    breaths.push({start,apex:next.start-.045,speech:next.start,end:next.start+.57+unit(pause)*.40,
      strength:.36+.54*unit((pause-.22)/.51)});
  }
  return breaths;
}

export function phraseMotionAt(beats: Breath[], time: number) {
  const beat = beats.find(current=>time>=current.start && time<current.end);
  if (!beat) return {breath:0,glance:0};
  const hold = beat.speech + .04;
  const breath = beat.strength * ease((time-beat.start)/(beat.apex-beat.start)) *
    (1-ease((time-hold)/(beat.end-hold)));
  // The eyes find the lens again before the next word. A short gap leaves
  // very little time to look away and naturally produces a smaller glance.
  const glance = beat.strength * ease((time-beat.start)/.17) *
    (1-ease((time-(beat.speech-.20))/.13));
  return {breath,glance};
}
