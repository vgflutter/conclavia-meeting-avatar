import type { Point } from './body-motion';
import { settleChannel } from '@conclavia/avatar-kit/performance';

export type HandLock = {
  pivot: Point;
  travel: Point;
  turn: number;
  edge: number;
  bounds: [number, number, number, number];
};

/** Work in image pixels. Rotating normalized UVs would shear the hand on a
 * non-square plate. Both the wrist and all skin pixels share this transform. */
export type HandTravel = { rotation: number; drift: number };

export function fixedHand(lock: HandLock, phase: number, travel?: HandTravel) {
  const angle = (travel?.rotation ?? phase)*lock.turn;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  const [x0,y0] = lock.pivot;
  const tx = x0+lock.travel[0]*phase+(travel?.drift ?? 0);
  const ty = y0+lock.travel[1]*phase;
  return (x: number, y: number): Point => {
    const dx = x-x0, dy = y-y0;
    return [tx + dx*cos - dy*sin, ty + dx*sin + dy*cos];
  };
}

type Spring = ReturnType<typeof settleChannel>;
export type HandMotion = { lift: Spring; roll: Spring };

export function advanceHandMotion(before: HandMotion | undefined, target: number, dt: number): HandMotion {
  const lift = settleChannel(before?.lift.value ?? 0,target,before?.lift.velocity ?? 0,dt,19);
  // Let the wrist establish the height before the palm finishes turning.
  const roll = settleChannel(before?.roll.value ?? 0,lift.value,before?.roll.velocity ?? 0,dt,24);
  return {lift,roll};
}

export function handMotionAt({lift,roll}: HandMotion): {phase:number; travel:HandTravel} {
  const phase = lift.value <= .003 ? 0 : (lift.value-.003)*.70/.697;
  const rotation = Math.max(0,Math.min(roll.value,phase*1.1));
  const drift = -12*phase;
  return {phase,travel:{rotation,drift}};
}
