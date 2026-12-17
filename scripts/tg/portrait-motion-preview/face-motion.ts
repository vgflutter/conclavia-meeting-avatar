import type { Point } from './body-motion';
import type { RobotPose } from '@conclavia/avatar-kit/characters/robot';

const unit = (x:number) => Math.max(0,Math.min(1,x));
const ease = (x:number) => { const t=unit(x); return t*t*(3-2*t); };
const eyes = [[33,133,159,145],[362,263,386,374]];

export function measuredLids(points: Point[]) {
  return eyes.map(([left,right,upper,lower])=>{
    const [x0,y0] = points[left], [x1,y1] = points[right];
    const [ux,uy] = points[upper], [lx,ly] = points[lower];
    const width = x1-x0;
    const slope = (y1-y0)/width;
    const top = Math.max(4,y0+(ux-x0)*slope-uy);
    const bottom = Math.max(3,ly-y0-(lx-x0)*slope);
    return {x0,y0,width,slope,top,bottom};
  });
}

type Lid = ReturnType<typeof measuredLids>[number];

/** Close toward the measured lower lid while leaving the brow and eye
 * corners in place. Only the nearby strip of surrounding skin follows. */
export function lidDisplacement(lid: Lid, x: number, y: number, blink: number): number {
  const across = (x-lid.x0)/lid.width*2-1;
  if (Math.abs(across)>=1 || blink>=.999) return 0;
  const fromLine = y-lid.y0-(x-lid.x0)*lid.slope;
  const arch = (1-across*across)**.64;
  const top = -lid.top*arch, bottom = lid.bottom*arch;
  const source = Math.max(top,Math.min(bottom,fromLine));
  const reach = fromLine<top ? 13 : 10;
  const falloff = ease(1-Math.abs(fromLine-source)/reach);
  const seam = top+(bottom-top)*.80;
  return (seam-source)*(1-blink)*.985*falloff*ease((1-Math.abs(across))/.17);
}

const influence = (x: number, y: number, [u, v]: Point, rx: number, ry: number) =>
  ease(1 - Math.hypot((x - u) / rx, (y - v) / ry));
const bounded = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** Bind the ceramic skin to measured features. Higher-level direction is
 * already in the Daily pose; the portrait only decides where it is visible. */
export function portraitExpression(points: Point[]) {
  const fields = points.map(([x, y]) => {
    const features = [0, 1].map(side => {
      const brow = points[side === 0 ? 105 : 334];
      const cheek = points[side === 0 ? 205 : 425];
      const corner = points[side === 0 ? 61 : 291];
      const iris = points[468 + side * 5];
      return {
        brow: influence(x, y, brow, 76, 32),
        forehead: influence(x, y, [brow[0], brow[1] - 30], 93, 72),
        cheek: influence(x, y, cheek, 96, 77),
        corner: influence(x, y, corner, 43, 39),
        iris: influence(x, y, iris, 27, 21),
      };
    });
    return { features, nose: influence(x, y, points[4], 148, 175) };
  });

  return (pose: RobotPose, glance: number, focus: number) => {
    const { face, acting, motion } = pose;
    const gazeX = bounded(motion.gazeX * 118 + focus * 3.6 - glance * 2.8, 6.8);
    const gazeY = bounded(motion.gazeY * 102 + acting.downcast * 17 + glance * 6, 5.4);
    const eyelids = [
      { blink: pose.blink, lower: face.lowerLidLeft },
      { blink: pose.trailingBlink ?? pose.blink, lower: face.lowerLidRight },
    ].map(({blink, lower}) => blink * (1 - unit((.91 - face.eyeOpen) / .25) * .23 - lower * .07));
    const brow = [face.browLeft, face.browRight];
    const cheek = [face.cheekLeft, face.cheekRight];
    const corners = [face.cornerLeft, face.cornerRight];
    const lip = corners.map(value => value - .06);
    const cheeks = cheek.map((value, side) => value * .86 + Math.max(0, lip[side]) * .46
      + Math.max(0, acting.downcast) * .22);
    const jaw = unit(face.jawDrop);
    const yaw = bounded(acting.yaw * 107, 7.0);
    const pitch = bounded(acting.pitch * 54, 2.9);

    return {
      eyelids,
      displacement(index: number): Point {
        const { features, nose } = fields[index];
        let dx = nose * yaw, dy = nose * pitch;
        for (const [side, feature] of features.entries()) {
          const outward = side === 0 ? -1 : 1;
          const cheekTravel = feature.cheek * cheeks[side];
          dx += feature.iris * gazeX * eyelids[side] + outward * (cheekTravel * 3.2 + feature.corner * lip[side] * 5);
          dy += feature.iris * gazeY * eyelids[side] - feature.brow * brow[side] * 8
            - feature.forehead * (brow[side] * 3.8 + face.innerBrow * 4.2)
            - cheekTravel * 12.5 - feature.corner * lip[side] * 17
            + jaw * (feature.cheek * 2.6 + feature.corner * 1.3);
        }
        return [dx, dy];
      },
    };
  };
}
