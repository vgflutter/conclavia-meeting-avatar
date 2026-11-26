import assert from 'node:assert/strict';
import test from 'node:test';
import { fixedHand, type HandLock } from '../../scripts/tg/portrait-motion-preview/hand-lock';
import type { Point } from '../../scripts/tg/portrait-motion-preview/body-motion';

test('the photographic hand does not stretch along the wrist lift or on its return', () => {
  const lock: HandLock = {
    pivot: [505,1187],
    travel: [2,-128],
    turn: -.186,
    edge: 427,
    bounds: [.366,.776,.774,.947],
  };
  const landmarks: Point[] = [[505,1187],[693,1141],[840,1265],[839,1291],[751,1309]];
  const length = (a: Point,b: Point) => Math.hypot(a[0]-b[0],a[1]-b[1]);

  for (const phase of [0,.03,.15,.38,.70,1,.7,.15,0]) {
    const pose = fixedHand(lock,phase);
    const moved = landmarks.map(point => pose(...point));
    assert.deepEqual(moved[0],[505+2*phase,1187-128*phase]);
    for (const [i,point] of landmarks.entries()) {
      for (const [j,other] of landmarks.slice(0,i).entries()) {
        assert.ok(Math.abs(length(point,other)-length(moved[i],moved[j]))<1e-9);
      }
    }
  }
});
