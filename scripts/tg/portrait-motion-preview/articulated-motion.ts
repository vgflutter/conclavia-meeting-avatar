import { adultPresenterArms, type RobotPose } from '@conclavia/avatar-kit/characters/robot';
import type { AlexLimb, AlexMotion } from './alex-retarget';
import { fittedElbow, type Arm, type Point } from './body-motion';
import type { DeskSupport } from './desk-support';

type Placement = (x: number, y: number) => Point;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const ease = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};
const angle = ([x, y]: Point, [u, v]: Point) => Math.atan2(v - y, u - x);
const blend = ([x, y]: Point, [u, v]: Point, weight: number): Point =>
  [x + (u - x) * weight, y + (v - y) * weight];

export function rotateAt([x, y]: Point, [u, v]: Point, turn: number): Placement {
  const c = Math.cos(turn), s = Math.sin(turn);
  return (px, py) => [u + (px - x) * c - (py - y) * s, v + (px - x) * s + (py - y) * c];
}

function sleeve([shoulder, elbow, wrist]: Arm, desiredShoulder: Point, wristAt: Point, limb?: AlexLimb) {
  const upperLength = Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]) * (limb?.upper ?? 1);
  const lowerLength = Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1]) * (limb?.lower ?? 1);
  const dx = desiredShoulder[0] - wristAt[0], dy = desiredShoulder[1] - wristAt[1];
  const distance = Math.hypot(dx, dy);
  // The clavicle can settle a little as it meets the end of the chain.
  // Bringing it closer keeps the resting hand planted at full extension.
  const reach = clamp(distance, Math.abs(upperLength - lowerLength) + .3, upperLength + lowerLength - .3);
  const shoulderAt: Point = [wristAt[0] + dx * reach / distance, wristAt[1] + dy * reach / distance];
  const elbowAt = fittedElbow([shoulder, elbow, wrist], shoulderAt, wristAt, [upperLength, lowerLength]);
  if (!elbowAt) throw new Error('The painted wrist is outside its calibrated reach');
  const upperAngle = angle(shoulder, elbow);
  const lowerAngle = angle(elbow, wrist);
  const segment = (previous: number, target: number, ratio: number) => {
    const rotate = rotateAt(elbow, elbowAt, target - previous);
    const c = Math.cos(previous), s = Math.sin(previous);
    return (x: number, y: number) => {
      // Only the projected length can change with depth. Preserve the width
      // perpendicular to the clothed bone and meet the wrist at its cuff.
      const foreshorten = ((x - elbow[0]) * c + (y - elbow[1]) * s) * (ratio - 1);
      return rotate(x + c * foreshorten, y + s * foreshorten);
    };
  };
  const upper = segment(upperAngle, angle(shoulderAt, elbowAt), limb?.upper ?? 1);
  const lower = segment(lowerAngle, angle(elbowAt, wristAt), limb?.lower ?? 1);
  const nx = Math.cos(upperAngle) + Math.cos(lowerAngle);
  const ny = Math.sin(upperAngle) + Math.sin(lowerAngle);
  const joint = Math.hypot(nx, ny);
  return {
    at: (x: number, y: number) => {
      // Only the cloth folds around the elbow. Both bone transforms are
      // rotations and translations, including when the wrist is planted.
      const along = ((x - elbow[0]) * nx + (y - elbow[1]) * ny) / joint;
      return blend(upper(x, y), lower(x, y), ease((along + 80) / 160));
    },
  };
}

type ArmRig = ReturnType<typeof adultPresenterArms>[number];
type FingerPose = NonNullable<RobotPose['seatedFingerKinematics']>['right'];
type SeatedTake = {
  view: 'front' | 'angle';
  farHand?: Point[];
  farPhase: number;
  farRoll: number;
  support: DeskSupport;
  source?: AlexMotion;
  headCenter?: Point;
  joined?: boolean;
  nod?: number;
};

/** Head and jacket use one set of vertices through the neck and lapels. */
export function joinedFrontPoint(
  [x, y]: Point, face: Point, body: Placement, head: Placement,
): Point {
  const neck = 1 - ease((y - 448) / 146);
  if (neck === 0) return body(x, y);
  const collar = 1 - ease((y - 414) / 70) * ease((Math.abs(x - 556) - 111) / 93);
  return blend(body(x, y), head(...face), neck * collar);
}

const digitStarts = [5, 9, 13, 17, 1] as const;

/** The source supplies the three separate phalanx angles in each digit.
 * Transport the painted joints with their own fixed lengths. */
export function paintedDigits(hand: Point[], turns: number[][], departure: number) {
  return digitStarts.map((first, finger) => {
    const roots = hand.slice(first, first + 4);
    const centers: Point[] = [roots[0]];
    const bones = turns[finger].map((turn, index) => {
      const a = roots[index], b = roots[index + 1], start = centers[index];
      const rotate = rotateAt(a, start, turn * (.55 + departure * .45));
      const finish = rotate(...b);
      centers.push(finish);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { a, b, rotate, length };
    });
    return { roots, centers, bones };
  });
}

function trackedDigits(hand: Point[], limb: AlexLimb): Placement {
  const digits = paintedDigits(hand, limb.digits, limb.clearance);
  return (x, y) => {
    let dx = 0, dy = 0, total = 0;
    for (const { roots, bones } of digits) {
      for (const [index, { a, b, rotate, length }] of bones.entries()) {
        const at = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (length * length), 0, 1);
        const distance = Math.hypot(x - a[0] - (b[0] - a[0]) * at, y - a[1] - (b[1] - a[1]) * at);
        const radius = index === 2 ? 28 : 35;
        const w = ease(1 - distance / radius) ** 2;
        if (w === 0) continue;
        const [u, v] = rotate(x, y);
        const fade = ease(Math.hypot(x - roots[0][0], y - roots[0][1]) / 48);
        dx += (u - x) * w * fade;
        dy += (v - y) * w * fade;
        total += w;
      }
    }
    // The joints guide a continuous painted surface. Give neighbouring
    // pixels the same smooth field, including at the exact landmarks.
    const amount = Math.min(.60 / Math.max(.24, total), 7.5 / (Math.hypot(dx, dy) || 1));
    return [x + dx * amount, y + dy * amount];
  };
}

/** Project a retargeted stroke onto the seated portrait's contact plane. */
export function supportedWrist(base: Point, travel: Point, mark: number, unload: number): Point {
  const rise = Math.max(0, -travel[1]) + unload * 15;
  const lift = rise * ease(rise / 12);
  return [base[0] + mark + travel[0] * ease(lift / 36), base[1] - lift];
}

function paintedForearm(
  binding: ReturnType<typeof sleeve>, base: Point, wristAt: Point, hand: Point[], sign: 1 | -1,
  phase: number, roll: number, clearance: number, rig: ArmRig, movingFingers?: FingerPose, limb?: AlexLimb,
  joined = false,
) {
  const [wx, wy] = base;
  const { g } = rig;
  // A supported hand can unload and reset, but stays broadly palm-down.
  const wristFlex = clamp('wristFlexion' in rig && typeof rig.wristFlexion === 'number'
    ? rig.wristFlexion : 0, -.55, .55);
  const turn = clamp(-roll * .18 + wristFlex * phase * .13 - clearance * .025, -.17, .05);
  const rise = Math.max(0, wy - wristAt[1]);
  const release = ease(rise / 36);
  // The projected palm cannot roll through the table as the heel lands.
  // Fade the rotation in after departure, and leave the photographed rest flat.
  const orientation = limb ? (joined ? clamp(limb.palm, -.26, .26) * release
    : limb.palm - sign * clearance * .025) : sign * turn;
  const palm = rotateAt(base, wristAt, orientation);
  const retarget = limb && trackedDigits(hand, limb);
  const curls = [g.indexCurl, g.middleCurl, g.ringCurl, g.littleCurl];
  const repose = [.18, .26, .35, .45];
  const fingers = curls.map((curl, index) => {
    const start = 5 + index * 4;
    const pivot = hand[start + 1];
    const tip = hand[start + 3];
    const delayed = movingFingers?.[index + 1]?.[2];
    const pressure = clearance * (.092 - index * .014);
    const bend = clamp(((curl ?? repose[index]) - repose[index]) * .74
      + (delayed?.bendVelocity ?? 0) * .026 + pressure + phase * .03, -.12, .22);
    const fan = clamp((delayed?.fanVelocity ?? 0) * .015, -.04, .04);
    return { pivot, tip, flex: rotateAt(pivot, pivot, -sign * (bend + fan)) };
  });
  return (x: number, y: number, fingerMotion = 1): Point => {
    const along = (x - wx) * sign;
    const material = along + (y - wy) * .49;
    const skin = joined ? ease((material + 132) / 64) : ease((material + 94) / 81);
    if (skin === 0) return binding.at(x, y);
    if (retarget && limb) {
      const follow = ease((along - 35) / 70) * fingerMotion * (joined ? .28 + release * .72 : 1);
      const point = follow ? blend([x, y], retarget(x, y), follow) : [x, y] as Point;
      if (joined) {
        const landed = palm(...point);
        // Local finger motion can unload the tips while the heel stays put.
        // As the hand rises the naturally lowered fingers have room to open.
        landed[1] -= Math.max(0, landed[1] - y - 1) * (1 - release);
        return blend(binding.at(x, y), landed, skin);
      }
      const contact = 1 - ease(limb.clearance / .43);
      point[1] -= Math.max(0, point[1] - y - 1.5) * contact;
      return blend(binding.at(x, y), palm(...point), skin);
    }
    let wrist = palm(x, y);
    // Only digits past the knuckles rotate. The visible edge follows the
    // nearest digit, with a short feather into its neighbour and the palm.
    if (along > 88 && skin > .985) {
      let weight = 0;
      for (const { pivot, tip, flex } of fingers) {
        const distance = Math.hypot(x - tip[0], y - tip[1]);
        const distal = ease((Math.hypot(x - pivot[0], y - pivot[1]) - 10) / 68);
        const influence = ease(1 - distance / 46) * distal;
        if (influence > weight) {
          const bent = flex(x, y);
          // The desk stops a closing fingertip during the supported part
          // of the take. Other fingers can still release their pressure.
          bent[1] = Math.min(y + 4 * phase, bent[1]);
          wrist = blend(palm(x, y), palm(...bent), influence);
          weight = influence;
        }
      }
    }
    return blend(binding.at(x, y), wrist, skin);
  };
}

export function articulations(
  pose: RobotPose, [near, far]: [Arm, Arm], hand: Point[], phase: number, wristRoll: number, breath: number,
  take?: SeatedTake,
) {
  const { motion, acting } = pose;
  const [farRig, nearRig] = adultPresenterArms(pose, 'desk', 'anatomical');
  const front = take?.view === 'front';
  const pressure = take?.support.weight ?? 0;
  const look = take?.support.head ?? 0;
  const [a, b] = take?.support.clearance ?? [0, 0];
  const source = take?.source;
  const nearSource = source?.limbs[0], farSource = source?.limbs[1];
  const shift = clamp(motion.shift * .55 + (motion.chestShift ?? 0) * 198 + pressure * 16, -26, 26);
  const roll = clamp(shift / 780 + motion.torso * .52 + (motion.chestTilt ?? 0) * .80, -.052, .052);
  const lean = clamp((motion.chestLean ?? acting.lean) * 150 + breath * 8, -10, 17);
  const hip: Point = [555, front ? 1233 : 1250];
  const directed = take?.nod !== undefined;
  const trunk = directed ? rotateAt(hip, hip, pressure * .017)
    : rotateAt(hip, source ? [hip[0] + source.hip[0], hip[1] + source.hip[1] - (take?.joined ? 0 : breath)]
      : [hip[0] + shift * .19, hip[1] - lean * .35],
    source ? clamp(source.tilt + pressure * .023, -.065, .065) : roll);
  const torso: Placement = (x, y) => {
    const [u, v] = trunk(x, y);
    if (!take?.joined) return [u, v];
    // The weight settles into the upper back. The hem stays at the desk,
    // while a small measured inhale lifts the sternum and collar together.
    const upper = 1 - ease((y - 681) / 498);
    return [u + upper * pressure * 7, v - upper * breath * (directed ? 1.8 : 4.2)];
  };
  function shoulderAt([x, y]: Point, height: number, contact: number, side: -1 | 1, limb?: AlexLimb): Point {
    const [u, v] = torso(x, y);
    if (limb) return [u + limb.clavicle[0] + side * contact * 3,
      v + limb.clavicle[1] - contact * 3.4 + pressure * side * 2];
    return [u + side * contact * 3, v + clamp(height * 3.4 - contact * 4 + pressure * side * 2.8, -15, 14)];
  }

  const [wx, wy] = near[2];
  const [fx, fy] = far[2];
  const [nearPlace, farPlace] = take?.support.wrists ?? [0, 0];
  const place = (base: Point, wrist: Point, mark: number, unload: number): Point => {
    if (!directed) return supportedWrist(base, wrist, mark, unload);
    const [x, y] = supportedWrist(base, [0, 0], mark, unload);
    return [x + wrist[0], y + Math.min(0, wrist[1])];
  };
  const nearLead = take ? clamp(nearRig.g.sweep ?? 0, -.4, .4) * 22 : 0;
  const reach = clamp(nearRig.g.reach, -.4, .55);
  const nearWrist: Point = nearSource && take?.joined ? place(near[2], nearSource.wrist, nearPlace, a)
    : nearSource ? [
    wx + nearSource.wrist[0] + nearPlace * (1 - nearSource.clearance * .35),
    wy + nearSource.wrist[1] - 8 * a,
  ] : [
    wx + nearPlace * (1 - phase * .32) + phase * (5 + reach * 42 + nearLead),
    wy - phase * (front ? 107 : 132) - 9 * a,
  ];
  const farRelease = take?.farPhase ?? ease((farRig.g.lift - .10) / .30);
  const farWrist: Point = farSource && take?.joined ? place(far[2], farSource.wrist, farPlace, b)
    : farSource ? [
    fx + farSource.wrist[0] + farPlace * (front ? 1 - farSource.clearance * .35 : .44),
    fy + farSource.wrist[1] - (front ? 8 : 4) * b,
  ] : [
    fx + farPlace * (front ? 1 - farRelease * .32 : .44)
      + farRelease * (7 + clamp(farRig.g.sweep ?? 0, -.5, .5) * 32) * (front ? -1 : 1),
    fy - (front ? 110 : take ? 42 : 23) * farRelease - (front ? 9 : 4) * b,
  ];
  const nearSleeve = sleeve(near, shoulderAt(near[0], motion.shoulderRight, a, -1, nearSource), nearWrist, nearSource);
  const farSleeve = sleeve(far, shoulderAt(far[0], motion.shoulderLeft, b, 1, farSource), farWrist, farSource);

  const hinge: Point = [front ? 559 : 509, 595];
  const [nx, ny] = torso(...hinge);
  const center = take?.headCenter ?? hinge;
  const head = directed ? rotateAt(hinge, [nx + look * 3, ny + (take?.nod ?? 0) * .72], -pressure * .009 + look * .015)
    : source ? rotateAt(center, [center[0] + source.head[0] + pressure * 8 + look * 2,
    center[1] + source.head[1] - breath * (take?.joined ? 3.2 : 1.5)], source.headTurn + pressure * .013)
    : rotateAt(hinge, [
    nx + clamp(acting.yaw * 62 + look * 5, -11, 11),
    ny + clamp(acting.pitch * 144 + acting.downcast * 8 - lean * .42 + breath * 1.6, -13, 13),
  ], roll * .50 + clamp(acting.tilt * .82 - look * .012, -.052, .052));

  return {
    nearWrist,
    farWrist,
    nearLift: nearSource?.clearance ?? phase / .68,
    farLift: farSource?.clearance ?? farRelease / .68,
    head: (x: number, y: number) => blend(head(x, y), torso(x, y), ease((y - 489) / 100)),
    body: (x: number, y: number) => {
      const neutral = torso(x, y);
      // Blend at the actual shoulder seams on this view. The shirt and
      // lapels use the same rigid transform for the whole rib cage.
      let nearWeight = (1 - ease((x - (front ? 146 : 125) - ease((y - 640) / 270) * 78) / (front ? 160 : 91)))
        * ease((y - 540) / 245);
      let farWeight = ease((x - ((front ? 824 : 752) - ease((y - 737) / 283) * 45)) / 132)
        * ease((y - 587) / 260);
      if (take?.joined) {
        // The jacket revealed behind a rising wrist is part of the chest.
        // Let its lower side follow the ribs, while the outer sleeve bends.
        const below = ease((y - 908) / 131);
        nearWeight *= 1 - below * ease((x - 173) / 43);
        farWeight *= 1 - below * ease((951 - x) / 48);
      }
      if (nearWeight > 0) return blend(neutral, nearSleeve.at(x, y), nearWeight);
      if (farWeight > 0) return blend(neutral, farSleeve.at(x, y), farWeight);
      return neutral;
    },
    near: paintedForearm(nearSleeve, near[2], nearWrist, hand, 1, phase, wristRoll, a, nearRig,
      pose.seatedFingerKinematics?.right, nearSource, take?.joined),
    far: take?.farHand && paintedForearm(farSleeve, far[2], farWrist, take.farHand, -1,
      farRelease, take.farRoll, b, farRig, pose.seatedFingerKinematics?.left, farSource, take.joined),
  };
}
