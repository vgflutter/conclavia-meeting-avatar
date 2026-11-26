import {
  adultHeadFrame, adultPresenterArms, adultPresenterHands, adultTorsoPoint, advanceRobotPose,
  studioActorStageView, studioActorView, studioHeadView,
  type AdultHandGeometry, type RobotPalette, type RobotPose,
} from '@conclavia/avatar-kit/characters/robot';
import type { Arm, Point } from './body-motion';

type Spatial = { x: number; y: number; z: number };
const identity = (point: Spatial) => point;
const planar = ({ x, y }: Spatial): Point => [x, y];
const delta = ([x, y]: Point, [u, v]: Point): Point => [x - u, y - v];
const distance = (a: Point, b: Point) => Math.hypot(...delta(a, b));
const direction = ([x, y]: Point, [u, v]: Point) => Math.atan2(v - y, u - x);
const difference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const soft = (value: number, limit: number) => limit * Math.tanh(value / limit);
const scale = ([x, y]: Point, horizontal: number, vertical = horizontal): Point =>
  [x * horizontal, y * vertical];
const midpoint = ([x, y]: Point, [u, v]: Point): Point => [(x + u) / 2, (y + v) / 2];
const stable = (value: number, tolerance: number) =>
  value * (1 - Math.exp(-((value / tolerance) ** 2)));
const projectedTurn = (direction: number, rest: number, authority: number, limit: number) =>
  soft(Math.sin(direction - rest) * authority, limit);

function standingWristAtDesk(travel: number) {
  // Project the standing travel into a supported arm. The wrist departs
  // the table with zero velocity when the old trajectory crosses its plane.
  const rise = Math.max(0, -travel);
  return -(rise < 14 ? rise * rise / 28 : rise - 7);
}

function handAngles(hand: AdultHandGeometry, project: (point: Spatial) => Point) {
  const base = project(hand.project(0, 0)), middle = project(hand.project(0, 29));
  const forward = direction(base, middle);
  return {
    forward,
    visibility: distance(base, middle) / 32,
    digits: hand.digits.map(({ joints }) => joints.slice(1).map((joint, index) => {
      const [before, after] = [project(joints[index]), project(joint)];
      const length = Math.hypot(joint.x - joints[index].x, joint.y - joints[index].y, joint.z - joints[index].z);
      return { direction: difference(direction(before, after), forward), visibility: distance(before, after) / (length || 1) };
    })),
  };
}

type Lens = Parameters<typeof studioActorStageView>[1];

function sample(pose: RobotPose, posture: 'desk' | 'standing', lens: Lens) {
  const stage = studioActorStageView(pose, lens);
  const project = (point: Spatial) => planar(stage.point(point));
  const torso = (x: number, y: number) => project({ ...adultTorsoPoint(pose, x, y), z: 0 });
  const headFrame = adultHeadFrame(pose);
  const headView = pose.headGeometry === 'spatial' && studioHeadView(pose, stage);
  const headPoint = ({x, y, z}: Spatial) => headView
    ? planar(headView.point({x, y, z})) : project({ ...headFrame.point(x, y), z });
  const head = headPoint({ x: 0, y: -8, z: 63 });
  const headAxis = direction(headPoint({ x: 0, y: 67, z: 45 }), headPoint({ x: 0, y: -75, z: 44 }));
  const arms = adultPresenterArms(pose, posture, 'anatomical');
  const hands = adultPresenterHands(pose, posture, 'anatomical');
  return {
    head, headAxis, hip: torso(0, 490),
    collar: [torso(-68, 299), torso(68, 299)] as [Point, Point],
    arms: arms.map((arm, index) => ({
      shoulder: project(arm.shoulder), elbow: project(arm.elbow), wrist: project(arm.wrist),
      contact: 'support' in arm && typeof arm.support === 'number' ? arm.support : 0,
      hand: handAngles(hands[index], project),
    })),
  };
}

const quiet = { id: 'promo-host', name: 'CDaily', speaking: false, emotion: 'attention',
  intensity: 0, audioLevel: 0, viseme: 'rest' } as const;

export type AlexLimb = {
  wrist: Point;
  clavicle: Point;
  upper: number;
  lower: number;
  clearance: number;
  palm: number;
  digits: number[][];
};

export type AlexMotion = {
  limbs: [AlexLimb, AlexLimb];
  hip: Point;
  tilt: number;
  head: Point;
  headTurn: number;
};

/** Bind the production presenter's solved joints to the measurements of the
 * painted portrait. The live solver still owns stroke timing and contacts. */
export function bindAlexMotion(
  arms: [Arm, Arm], view: 'angle' | 'front', palette: RobotPalette,
  yaw: number,
) {
  const posture = palette.posture === 'standing' ? 'standing' : 'desk';
  const lens = studioActorView({ ...palette, headGeometry: 'spatial' }, yaw)
    ?? { yaw: 0, point: identity, rotate: identity };
  const neutral = advanceRobotPose(undefined, quiet, 0, 0, false, posture, palette.headGeometry);
  let settled = neutral;
  for (let frame = 1; frame <= 42; frame++) {
    settled = advanceRobotPose(settled, quiet, frame / 50, 1 / 50, false, posture, palette.headGeometry);
  }
  const rest = sample(settled, posture, lens);
  const pixels = distance(arms[0][0], arms[1][0]) / distance(rest.arms[0].shoulder, rest.arms[1].shoulder);
  const restCollar = midpoint(...rest.collar);
  const shoulderHeight = 1250 - (arms[0][0][1] + arms[1][0][1]) * .5;
  let previous: { time: number; limbs: [AlexLimb, AlexLimb] } | undefined;

  return (pose: RobotPose): AlexMotion => {
    const next = sample(pose, posture, lens);
    const collar = midpoint(...next.collar);
    const collarChange = delta(collar, restCollar);
    const hipDelta = delta(next.hip, rest.hip);
    const hip: Point = [soft(hipDelta[0] * pixels * .45, 11), soft(hipDelta[1] * pixels * .45, 8)];
    const bend = (collarChange[0] - hipDelta[0] * .45) * pixels / shoulderHeight;
    const collarTilt = difference(direction(...next.collar), direction(...rest.collar));
    const tilt = soft(bend + collarTilt * .50, .059);
    const step = previous ? pose.seconds - previous.time : Infinity;
    const amount = step >= 0 && step <= .12
      ? -Math.expm1(-step / (posture === 'standing' ? .071 : .052)) : 1;

    const limbs = ([0, 1] as const).map(index => {
      const a = next.arms[index], b = rest.arms[index];
      const [x, y] = scale(delta(a.wrist, b.wrist), pixels);
      const behind = view === 'angle' && index === 1;
      // Project small depth changes through the selected camera. The far
      // hand is partly hidden by the table in the side photograph.
      const rise = posture === 'standing' ? standingWristAtDesk(y * .78) : y;
      const wrist: Point = [soft(stable(x, 1.25), behind ? 26 : 136),
        Math.min(1.2, soft(stable(rise, 1.1) * (behind ? .31 : 1), behind ? 24 : 164))];
      const shadow = Math.max(0, -wrist[1]) / 102;
      const clearance = Math.min(1, posture === 'desk' ? Math.max(1 - a.contact, shadow * .75) : shadow);
      const compact = scale(delta(delta(a.shoulder, b.shoulder), collarChange), pixels * .79);
      const clavicle: Point = [soft(compact[0], 10), soft(compact[1], 16)];
      // Apparent length follows the projected bone, never a scaled palm.
      const length = (p: Point, q: Point, u: Point, v: Point) =>
        1 + soft((distance(p, q) / distance(u, v) - 1) * .37, .105);
      const weight = Math.min(1, a.hand.visibility * 1.55, b.hand.visibility * 1.55);
      // Near an edge-on projection, the visible turn tends back through
      // zero, so one continuous 3D rotation cannot flip a flat texture.
      const before = previous?.limbs[index];
      const settle = (target: number, from = target) => from + (target - from) * amount;
      const palm = settle(projectedTurn(a.hand.forward, b.hand.forward, weight * .58, .34), before?.palm);
      const digits = a.hand.digits.map((digit, i) => digit.map((joint, j) => {
        const base = b.hand.digits[i][j];
        const visible = Math.min(1, joint.visibility * 2.6, base.visibility * 2.6);
        return settle(projectedTurn(joint.direction, base.direction, visible * .59, .31), before?.digits[i][j]);
      }));
      return {
        wrist, clavicle, clearance, palm, digits,
        upper: length(a.shoulder, a.elbow, b.shoulder, b.elbow),
        lower: length(a.elbow, a.wrist, b.elbow, b.wrist),
      };
    }) as [AlexLimb, AlexLimb];
    previous = { time: pose.seconds, limbs };

    const [hx, hy] = scale(delta(next.head, rest.head), pixels);
    return {
      limbs, hip, tilt, head: [soft(hx, 39), soft(hy, 21)],
      headTurn: soft(difference(next.headAxis, rest.headAxis) * .85, .063),
    };
  };
}
