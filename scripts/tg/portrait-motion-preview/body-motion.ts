import { adultPresenterArms, type RobotPose } from '@conclavia/avatar-kit/characters/robot';

export type Point = [number, number];
export type Arm = [shoulder: Point, elbow: Point, wrist: Point];

type BodyPlate = {
  angle: 'front'|'angle';
  width: number;
  height: number;
  arms?: [Arm, Arm];
};
type Bone = ReturnType<typeof bindBone>;

const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const ease = (x: number) => {
  const t = clamp(x,0,1);
  return t*t*(3-2*t);
};
const add = (a: Point, b: Point): Point => [a[0]+b[0],a[1]+b[1]];

/** Keep the bend on the side of the elbow in the original photograph. */
export function fittedElbow([shoulder,elbow,wrist]: Arm, shoulderTo: Point, wristTo: Point,
  lengths?: readonly [number, number]): Point | undefined {
  const [upper, lower] = lengths ?? [Math.hypot(elbow[0]-shoulder[0],elbow[1]-shoulder[1]),
    Math.hypot(wrist[0]-elbow[0],wrist[1]-elbow[1])];
  const dx = wristTo[0]-shoulderTo[0], dy = wristTo[1]-shoulderTo[1];
  const distance = Math.hypot(dx,dy);
  if (distance <= Math.abs(upper-lower) || distance >= upper+lower) return undefined;
  const along = (upper*upper-lower*lower+distance*distance)/(2*distance);
  const side = (wrist[0]-shoulder[0])*(elbow[1]-shoulder[1]) -
    (wrist[1]-shoulder[1])*(elbow[0]-shoulder[0]);
  const across = Math.sign(side)*Math.sqrt(Math.max(0,upper*upper-along*along));
  return [shoulderTo[0]+(along*dx-across*dy)/distance,shoulderTo[1]+(along*dy+across*dx)/distance];
}

function measuredTravel(value: number) {
  // Tiny changes in the shared wrist solver should not slide a planted hand.
  return Math.sign(value)*Math.max(0,Math.abs(value)-1.8)*ease(Math.abs(value)/5.5);
}

function bindBone(a: Point, b: Point, targetA: Point, targetB: Point, radius: number) {
  const restX = b[0]-a[0], restY = b[1]-a[1];
  const length = Math.hypot(restX,restY);
  const targetX = targetB[0]-targetA[0], targetY = targetB[1]-targetA[1];
  const spent = Math.hypot(targetX,targetY);
  return (x: number, y: number) => {
    const lx = x-a[0], ly = y-a[1];
    const at = (restX*lx+restY*ly)/(length*length);
    const t = clamp(at,0,1);
    const across = (restX*ly-restY*lx)/length;
    const distance = Math.hypot(across,(at-t)*length);
    // The cloth follows both endpoints but keeps its width along the bone.
    const dx = targetA[0] + at*targetX - across*targetY/spent - x;
    const dy = targetA[1] + at*targetY + across*targetX/spent - y;
    return {dx,dy,weight:ease(1-(distance-radius*.54)/(radius*.64))};
  };
}

function mixArm(upper: Bone, forearm: Bone, x: number, y: number) {
  const a = upper(x,y), b = forearm(x,y);
  const total = a.weight+b.weight;
  if (!total) return {x:0,y:0,weight:0};
  return {
    x: (a.dx*a.weight+b.dx*b.weight)/total,
    y: (a.dy*a.weight+b.dy*b.weight)/total,
    weight: Math.max(a.weight,b.weight),
  };
}

/** Retarget the canonical desk solve to the painted joints of each view. */
export function seatedBody(plate: BodyPlate, pose: RobotPose, raisedArm: number, phrasedBreath?: number) {
  if (!plate.arms) return undefined;
  const [left,right] = plate.arms;
  const {motion,acting} = pose;
  const [leftRig,rightRig] = adultPresenterArms(pose,'desk','anatomical');
  const middle = (left[0][0]+right[0][0])/2;
  const clavicle = (left[0][1]+right[0][1])/2;
  const half = (right[0][0]-left[0][0])/2;
  const waist = 1122;
  const roll = clamp((motion.chestTilt ?? 0)*1.46 + motion.torso*.4,-.074,.074);
  const turn = clamp((motion.chestTurn ?? 0)*1.52,-.12,.12);
  const side = clamp(motion.shift*8+(motion.chestShift ?? 0)*225,-28,28);
  const lean = (motion.chestLean ?? acting.lean);
  const breathing = phrasedBreath ?? pose.breath;
  const rise = clamp(lean*340 + breathing*(phrasedBreath === undefined ? 3.6 : 6.1),-11,29);
  const expansion = clamp(lean*.73+breathing*.007,-.017,.052);
  const neck: Point = [side+turn*55,-rise*.74];

  function spine(x: number, y: number): Point {
    const up = ease((waist-y)/(waist-clavicle));
    const lateral = clamp((x-middle)/half,-1.45,1.45);
    return [
      up*(side + turn*(91-56*Math.abs(lateral)) + roll*(clavicle-y)*.17 +
        lateral*expansion*half),
      up*(-rise + roll*(x-middle)*.79 - turn*lateral*67),
    ];
  }

  const bindings = [left,right].map((arm,i) => {
    // Canonical left/right are stage signs; the photographic plate faces us.
    const rig = i===0 ? rightRig : leftRig;
    const sign = i===0 ? -1 : 1;
    const channels = rig.g;
    const near = plate.angle==='angle' && i===0;
    const far = plate.angle==='angle' && i===1;
    const gesture = ease((channels.lift-.025)/.32);
    const [shoulder,elbow,wrist] = arm;
    const clavicleMove = i===0 ? motion.shoulderRight : motion.shoulderLeft;
    const shoulderTravel = spine(...shoulder);
    shoulderTravel[0] += sign*(clamp(channels.reach,0,.65)*11+gesture*7);
    shoulderTravel[1] += clavicleMove*4.5;
    const neutralElbowY = 424;
    const neutralWristY = rig.side < 0 ? 420 : 417;
    const neutralWristX = rig.side < 0 ? -75 : 81;
    const elbowTravel: Point = near
      ? [sign*gesture*6, -gesture*4]
      : [shoulderTravel[0]*.24 + sign*clamp((Math.abs(rig.elbow.x)-128)*1.4,-6,24),
         clamp((rig.elbow.y-neutralElbowY)*1.48 + shoulderTravel[1]*.20,-29,16)];
    // During a planted pause the wrists are independent of the rib cage.
    // The far wrist can shift along the tabletop while the near palm lifts.
    const wristTravel: Point = near
      ? [0,0]
      : [sign * clamp((Math.abs(rig.wrist.x)-Math.abs(neutralWristX))*(far ? .54 : .91),-8,39),
         clamp((rig.wrist.y-neutralWristY)*(far ? .35 : .8),far ? -13 : -26,3)];
    if (phrasedBreath !== undefined && !near) {
      wristTravel[0] = measuredTravel(wristTravel[0]);
      wristTravel[1] = measuredTravel(wristTravel[1]);
    }
    const shoulderTo = add(shoulder,shoulderTravel);
    const wristTo = add(wrist,wristTravel);
    const fitted = phrasedBreath !== undefined && !near ? fittedElbow(arm,shoulderTo,wristTo) : undefined;
    const elbowTo = fitted ?? add(elbow,elbowTravel);
    return {
      upper:bindBone(shoulder,elbow,shoulderTo,elbowTo,152),
      lower:bindBone(elbow,wrist,elbowTo,wristTo,109),
      wrist, wristTravel,
      handWidth: near ? 220 : far ? 81 : 164,
      fingerDirection: i===0 ? 1 : -1,
      near,
    };
  });

  function at(x: number, y: number): Point {
    if (y < 511) return [0,0];
    const join = ease((y-511)/104);
    const [tx,ty] = spine(x,y);
    let dx = tx;
    let dy = ty;
    for (const arm of bindings) {
      const [wx,wy] = arm.wrist;
      const handCentre = wx+arm.fingerDirection*arm.handWidth*.56;
      const hand = ease(1-(Math.abs(x-handCentre)-arm.handWidth*.52)/65)
        * ease((y-wy+74)/37) * ease((wy+151-y)/30);
      const blend = mixArm(arm.upper,arm.lower,x,y);
      const armWeight = blend.weight*ease((y-clavicle+42)/118);
      const nearHold = arm.near ? 1-raisedArm*ease((y-970)/135) : 1;
      dx += ((blend.x-tx)*armWeight*(1-hand) + (arm.wristTravel[0]-tx)*hand)*nearHold;
      dy += ((blend.y-ty)*armWeight*(1-hand) + (arm.wristTravel[1]-ty)*hand)*nearHold;
    }
    return [dx*join,dy*join];
  }
  return {neck,at};
}
