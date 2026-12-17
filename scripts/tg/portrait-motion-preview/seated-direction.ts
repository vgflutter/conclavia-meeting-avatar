import type { PerformanceBeat, PerformanceChoreography, PerformanceStroke } from '@conclavia/avatar-kit/performance';
import type { AlexLimb } from './alex-retarget';
import type { Point } from './body-motion';

const ease = (value: number) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * t * (10 + t * (-15 + t * 6));
};
const headAccents: Partial<Record<PerformanceStroke['kind'], number>> = {
  underline: 8, acknowledge: 8, reflect: -4.5, precision: 5.5,
};
type GesturePath = { reach: number; lift: number; arc: number; roll: number; fingers: number[] };
type DeskGesture = { wrist: Point; palm: number; fingers: number[] };
const open: GesturePath = { reach: 24, lift: 57, arc: -22, roll: -.13, fingers: [-.12, -.10, -.07, -.02, -.08] };
const measured: GesturePath = { reach: 37, lift: 31, arc: -8, roll: -.065, fingers: [-.19, -.09, .04, .11, .06] };
const precision: GesturePath = { reach: 15, lift: 38, arc: 9, roll: .075, fingers: [-.22, .12, .28, .32, .21] };
const emphasis: GesturePath = { reach: 28, lift: 22, arc: 5, roll: .045, fingers: [-.20, .14, .23, .28, .12] };
const gesturePaths: Partial<Record<PerformanceStroke['kind'], GesturePath>> = {
  compare: measured, gather: measured, reflect: measured, precision, underline: emphasis,
  'point-down': emphasis, 'point-up': precision, acknowledge: emphasis,
};

/** The hand reaches along the table, shapes at the accent and lands along
 * a different curve. The wrist, knuckles and fingertips don't turn as one. */
function deskGesture(stroke: PerformanceStroke, time: number): DeskGesture {
  const path = gesturePaths[stroke.kind] ?? open;
  const side = stroke.hand < 0 ? 1 : -1;
  const up = stroke.apex - stroke.start, down = stroke.end - stroke.apex - stroke.hold;
  const after = stroke.apex + stroke.hold;
  const load = ease((time - stroke.start) / up);
  const settle = ease((time - after) / down);
  const hold = ease((time - stroke.apex) / stroke.hold) * (1 - settle);
  const strokeWeight = load * (1 - settle) * stroke.strength;
  const arc = load * (1 - load) - settle * (1 - settle) * .62;
  const wrist: Point = [side * (path.reach * strokeWeight + path.arc * arc * 3 + hold * 5),
    -path.lift * strokeWeight + hold * 3 - load * (1 - load) * 7];
  const turn = ease((time - stroke.start - .075) / up) * (1 - ease((time - after + .11) / down));
  const fingers = path.fingers.map((bend, i) => {
    const delay = [.018, .050, .075, .098, .042][i];
    const shape = ease((time - stroke.start - delay) / up) * (1 - ease((time - after + delay) / down));
    return side * bend * shape * stroke.strength;
  });
  return { wrist, palm: side * path.roll * turn * stroke.strength, fingers };
}

/** Keep the original verbal accents and reserve time to settle between them. */
export function seatedScore(plan: PerformanceChoreography): PerformanceChoreography {
  const strokes: PerformanceStroke[] = [];
  for (const cue of plan.strokes) {
    if (cue.kind === 'fold-hands' || cue.kind === 'palms-joined' || cue.kind === 'chin-touch') continue;
    const precise = cue.kind === 'precision' || cue.kind === 'underline' || cue.kind === 'point-down' || cue.kind === 'point-up';
    const previous = strokes.at(-1);
    const start = Math.max(cue.start, cue.apex - (precise ? .36 : .60));
    if (previous && start - previous.end < 1.85) continue;
    const hold = Math.min(precise ? .31 : .46, plan.durationSeconds - cue.apex - .30);
    if (hold < .12) continue;
    const end = Math.min(plan.durationSeconds, cue.apex + hold + (precise ? .61 : .91));
    const hand = cue.hand || (previous?.hand === -1 || (!previous && plan.stance > 0) ? 1 : -1);
    strokes.push({ ...cue, hand, start, hold, end });
  }
  return { ...plan, strokes };
}

/** A hand stays on its mark until its own stroke. Head emphasis is sparse
 * and finishes before the hand completes its return to the desk. */
export function seatedDirectionAt(beat?: PerformanceBeat) {
  const plan = beat?.choreography;
  const weights: [number, number] = [0, 0];
  const gestures: [DeskGesture?, DeskGesture?] = [];
  let nod = 0;
  if (plan) {
    const time = (beat?.progress ?? 0) * plan.durationSeconds;
    for (const stroke of plan.strokes) {
      const travel = ease((time - stroke.start) / .16) * ease((stroke.end - time) / .22);
      const side = stroke.hand < 0 ? 0 : 1;
      if (travel > weights[side]) {
        weights[side] = travel;
        gestures[side] = deskGesture(stroke, time);
      }
      const emphasis = headAccents[stroke.kind] ?? (stroke.kind === 'compare' && side === 0 ? 5.5 : 0);
      if (emphasis !== 0) {
        const accent = time - stroke.apex;
        const down = ease((accent + .12) / .27) * (1 - ease((accent - .24) / .46));
        nod += down * stroke.strength * emphasis;
      }
    }
  }
  return { weights, gestures, nod };
}

export function seatLimb(limb: AlexLimb, weight: number, gesture?: DeskGesture): AlexLimb {
  return {
    wrist: gesture?.wrist ?? [0, 0],
    clavicle: [limb.clavicle[0] * weight * .34, limb.clavicle[1] * weight * .42],
    upper: 1 + (limb.upper - 1) * weight * .48,
    lower: 1 + (limb.lower - 1) * weight * .48,
    clearance: limb.clearance * weight,
    palm: (gesture?.palm ?? 0) + limb.palm * weight * .25,
    digits: limb.digits.map((digit, index) => digit.map((turn, joint) =>
      turn * weight * .42 + (gesture?.fingers[index] ?? 0) * [.55, .83, 1][joint])),
  };
}
