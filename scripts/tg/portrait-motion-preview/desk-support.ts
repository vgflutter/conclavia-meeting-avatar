import { seed } from '@conclavia/avatar-kit/performance';

type Word = { text: string; start: number; end: number };
type SupportShift = { start: number; duration: number; side: -1 | 1; amount: number; palm: number };
const unit = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => {
  const t = unit(value);
  return unit(t ** 3 * (10 + t * (-15 + t * 6)));
};

/** Settle on a new support at measured thought boundaries, then hold it.
 * Keep the selected marks independent of render speed, cuts and viewport. */
export function planDeskSupport(words: Word[], identity: string, quiet = false): SupportShift[] {
  const plan: SupportShift[] = [];
  const places = [1, 1];
  for (let i = 1; i < words.length; i++) {
    const before = words[i - 1], next = words[i];
    const gap = Math.max(0, next.start - before.end);
    const previous = plan.at(-1);
    const elapsed = next.start - (previous?.start ?? words[0].start);
    const phraseEnd = /[.!?;…][»”')]*$/u.test(before.text);
    const clauseEnd = /[,.:][»”')]*$/u.test(before.text);
    const shift = quiet ? (phraseEnd && elapsed >= 8.5 && gap >= .145) || (elapsed >= 12.8 && gap >= .18)
      : (phraseEnd && elapsed >= 4.45) || (clauseEnd && elapsed >= 5.8 && gap >= .025) || (elapsed >= 8.4 && gap >= .105);
    if (!shift) continue;
    const key = identity + ':' + next.start.toFixed(3);
    const side = previous && seed(key + ':side') < .76
      ? previous.side === -1 ? 1 : -1 : seed(key) < .5 ? -1 : 1;
    const active = side === -1 ? 0 : 1;
    places[active] = (places[active] + (seed(key + ':palm') < .5 ? 1 : 2)) % 3;
    plan.push({ start: next.start - Math.min(gap * .76, .35), duration: 1.22 + seed(key + ':ease') * .58,
      side, amount: .57 + seed(key + ':weight') * .40, palm: side * [-16, 0, 22][places[active]] });
  }
  return plan;
}

/** An unloaded heel may choose a new place. An already planted heel
 * stays fixed while the rib cage and the opposite shoulder settle. */
export function deskSupportAt(plan: readonly SupportShift[], time: number) {
  let weight = 0, head = 0, focus = 0;
  const wrists: [number, number] = [0, 0];
  const clearance: [number, number] = [0, 0];
  for (const shift of plan) {
    if (shift.start > time) break;
    const at = (time - shift.start) / shift.duration;
    const active = shift.side === -1 ? 0 : 1;
    // Head catches the lens before the new weight reaches the elbow.
    weight += (shift.side * shift.amount - weight) * ease((at - .15) / .85);
    head = shift.side * shift.amount * ease(at / .36) * (1 - ease((at - .45) / .70));
    focus = shift.side * shift.amount * ease(at / .15) * (1 - ease((at - .17) / .29));
    wrists[active] += (shift.palm - wrists[active]) * ease((at - .19) / .64);
    clearance[active] = shift.amount * ease(at / .24) * (1 - ease((at - .66) / .34));
  }
  return { weight, head, focus, wrists, clearance };
}

export type DeskSupport = ReturnType<typeof deskSupportAt>;
