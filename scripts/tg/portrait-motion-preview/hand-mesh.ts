import type { Point } from './body-motion';

export function handMesh(width: number, height: number, side: 'near' | 'far') {
  // Only this part of the source alpha contains a sleeve and hand. Regular
  // cells follow the outline evenly, including between the marked knuckles.
  const left = side === 'near' ? 0 : width * .49;
  const right = side === 'near' ? width * .55 : width;
  const top = height * .68;
  const bottom = height * .975;
  const cols = Math.ceil((right - left) / 10);
  const rows = Math.ceil((bottom - top) / 10);
  const points: Point[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const index = points.length;
      points.push([left + (right - left) * col / cols, top + (bottom - top) * row / rows]);
      if (col === cols || row === rows) continue;
      const below = index + cols + 1;
      indices.push(index, index + 1, below, index + 1, below + 1, below);
    }
  }
  return { points, indices, base: new Float32Array(points.length * 2), offsets: new Float32Array(points.length * 2) };
}

/** Bound the displacement gradient relative to the posed sleeve and palm.
 * With operator norm below .22, the finger warp preserves orientation and
 * changes any local length by at most 22 percent. */
export function safeFingerWeight(base: Float32Array, offsets: Float32Array, indices: readonly number[]) {
  let weight = 1;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 2, indices[i + 1] * 2, indices[i + 2] * 2];
    const dx = offsets[b] - offsets[a], dy = offsets[b + 1] - offsets[a + 1];
    const ex = offsets[c] - offsets[a], ey = offsets[c + 1] - offsets[a + 1];
    if (dx === 0 && dy === 0 && ex === 0 && ey === 0) continue;
    const ux = base[b] - base[a], uy = base[b + 1] - base[a + 1];
    const vx = base[c] - base[a], vy = base[c + 1] - base[a + 1];
    const area = ux * vy - uy * vx;
    const gradient = Math.hypot(dx * vy - ex * uy, ex * ux - dx * vx,
      dy * vy - ey * uy, ey * ux - dy * vx);
    if (gradient > 0) weight = Math.min(weight, .22 * Math.abs(area) / gradient);
  }
  return weight;
}

export function poseHandMesh(
  { points, base, offsets, indices }: ReturnType<typeof handMesh>,
  place: (x: number, y: number, fingerMotion?: number) => Point,
  output: Float32Array, width: number, height: number,
) {
  for (const [index, [x, y]] of points.entries()) {
    const [u, v] = place(x, y, 0);
    const [a, b] = place(x, y, 1);
    const at = index * 2;
    base[at] = u;
    base[at + 1] = v;
    offsets[at] = a - u;
    offsets[at + 1] = b - v;
  }
  const weight = safeFingerWeight(base, offsets, indices);
  for (let i = 0; i < base.length; i += 2) {
    output[i] = (base[i] + offsets[i] * weight) / width;
    output[i + 1] = (base[i + 1] + offsets[i + 1] * weight) / height;
  }
}
