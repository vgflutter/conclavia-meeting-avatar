import assert from 'node:assert/strict';
import test from 'node:test';
import { adultPresenterArms, advanceRobotPose, type RobotPose } from '@conclavia/avatar-kit/characters/robot';
import type { PerformanceChoreography } from '@conclavia/avatar-kit/performance';
import { dailySeatedStudioVideoIdentity } from '../../src/components/tg/daily-seated-studio-video-identity';
import { bindAlexMotion } from '../../scripts/tg/portrait-motion-preview/alex-retarget';
import { articulations, joinedFrontPoint, paintedDigits, supportedWrist } from '../../scripts/tg/portrait-motion-preview/articulated-motion';
import { fittedElbow, type Arm, type Point } from '../../scripts/tg/portrait-motion-preview/body-motion';
import { deskSupportAt, planDeskSupport } from '../../scripts/tg/portrait-motion-preview/desk-support';
import { lidDisplacement, measuredLids, portraitExpression } from '../../scripts/tg/portrait-motion-preview/face-motion';
import { advanceHandMotion, handMotionAt, type HandMotion } from '../../scripts/tg/portrait-motion-preview/hand-lock';
import { safeFingerWeight } from '../../scripts/tg/portrait-motion-preview/hand-mesh';
import { phraseBreaths, phraseMotionAt } from '../../scripts/tg/portrait-motion-preview/phrase-breath';
import { seatedDirectionAt, seatedScore, seatLimb } from '../../scripts/tg/portrait-motion-preview/seated-direction';
import { portraitSpeechTrack } from '../../scripts/tg/portrait-motion-preview/speech-motion';

test('the raised palm follows the wrist and settles to desk contact', () => {
  let state: HandMotion | undefined;
  for (let frame=0; frame<20; frame++) state=advanceHandMotion(state,.7,1/50);
  const raised=handMotionAt(state!);
  assert.ok(raised.phase>.6 && raised.phase<=.7);
  assert.ok(raised.travel.rotation<raised.phase);
  for (let frame=0; frame<65; frame++) state=advanceHandMotion(state,0,1/50);
  const planted=handMotionAt(state!);
  assert.equal(planted.phase,0);
  assert.equal(planted.travel.rotation,0);
  assert.ok(Math.abs(planted.travel.drift)===0);
});

test('a moving shoulder is joined to a planted wrist by two fixed projected lengths', () => {
  const arm: Arm = [[251,643],[85,1074],[259,1197]];
  const shoulder: Point = [239,637];
  const wrist = arm[2];
  const elbow = fittedElbow(arm,shoulder,wrist);
  assert.ok(elbow);
  const distance = (a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  assert.ok(Math.abs(distance(shoulder,elbow)-distance(arm[0],arm[1]))<1e-9);
  assert.ok(Math.abs(distance(elbow,wrist)-distance(arm[1],arm[2]))<1e-9);
  assert.ok(elbow[0]<wrist[0]);
});

test('the isolated actor leans without changing torso or palm width and releases the planted wrist', () => {
  const neutral = advanceRobotPose(undefined, {
    name: 'Alex', speaking: false, emotion: 'attention', audioLevel: 0, viseme: 'rest',
  }, 0, 0, false, 'desk');
  const posed = { ...neutral, motion: { ...neutral.motion, shift: 15, chestLean: .06,
    chestTilt: .055, shoulderRight: -5 } };
  const arms: [Arm, Arm] = [
    [[165, 636], [59, 1136], [505, 1187]], [[761, 647], [941, 990], [1019, 1171]],
  ];
  const hand: Point[] = Array.from({ length: 21 }, () => [850, 1320]);
  const resting = articulations(posed, arms, hand, 0, 0, .6);
  assert.deepEqual(resting.near(...arms[0][2]), arms[0][2]);
  const raised = articulations(posed, arms, hand, .62, .55, .6);
  assert.deepEqual(raised.near(...arms[0][2]), raised.nearWrist);
  assert.ok(resting.nearWrist[1] - raised.nearWrist[1] > 80);

  const distance = ([x, y]: Point, [u, v]: Point) => Math.hypot(u - x, v - y);
  const body: [Point, Point] = [[325, 753], [722, 753]];
  const palm: [Point, Point] = [[531, 1205], [609, 1218]];
  assert.ok(Math.abs(distance(...body) - distance(raised.body(...body[0]), raised.body(...body[1]))) < 1e-9);
  assert.ok(Math.abs(distance(...palm) - distance(raised.near(...palm[0]), raised.near(...palm[1]))) < 1e-9);
  assert.ok(distance(body[0], raised.body(...body[0])) > 5);
});

test('the painted front follows the original wrist on the correct side and frame', () => {
  const motion = bindAlexMotion([
    [[251, 643], [85, 1074], [259, 1197]], [[879, 645], [1086, 1053], [926, 1176]],
  ], 'front', dailySeatedStudioVideoIdentity.palette, 0);
  const choreography: PerformanceChoreography = {
    version: 1, key: 'compare', durationSeconds: 4, stance: .23, energy: 1,
    articulation: 'spine', phrasing: 'connected', delivery: 'conversational',
    strokes: [{ kind: 'offer', hand: -1, start: .65, apex: 1.68, hold: .26, end: 3.16, strength: .85, variant: .25 }],
  };
  let pose: RobotPose | undefined;
  const incoming: number[] = [], outgoing: number[] = [];
  let largestOther = 0;
  for (let frame = 0; frame < 200; frame++) {
    const seconds = frame / 50;
    pose = advanceRobotPose(pose, {
      name: 'Alex', speaking: true, emotion: 'attention', intensity: .82, audioLevel: 0, viseme: 'rest',
      performance: { progress: seconds / 4, choreography },
    }, seconds, frame === 0 ? 0 : 1 / 50, false, 'desk', 'spatial');
    const target = motion(pose);
    const [lead, support] = target.limbs;
    // Compare the mapped height to the actual painter's shared root.
    const [left] = adultPresenterArms(pose, 'desk', 'anatomical');
    const roll = pose.motion.torso * .78;
    incoming.push(left.wrist.x * Math.sin(roll) + (left.wrist.y - 330) * Math.cos(roll) + pose.breath * .55);
    outgoing.push(lead.wrist[1]);
    largestOther = Math.max(largestOther, Math.abs(support.wrist[1]));
    assert.deepEqual(lead.digits.map(digit => digit.length), [3, 3, 3, 3, 3]);
  }
  const peak = (values: number[]) => values.indexOf(Math.min(...values));
  assert.equal(peak(incoming), peak(outgoing));
  assert.ok(Math.min(...outgoing) < -60);
  assert.ok(largestOther < -Math.min(...outgoing) * .60);
});

test('a seated heel lands at its mark without inheriting horizontal standing travel', () => {
  const mark: Point = [259, 1197];
  assert.deepEqual(supportedWrist(mark, [58, 1.2], 0, 0), mark);
  assert.deepEqual(supportedWrist(mark, [58, 0], 17, 0), [276, 1197]);
  const almostLanded = supportedWrist(mark, [58, -.5], 0, 0);
  assert.ok(almostLanded[0] - mark[0] < .01 && mark[1] - almostLanded[1] < .01);
  assert.deepEqual(supportedWrist(mark, [34, -70], 17, 0), [310, 1127]);
  assert.deepEqual(supportedWrist(mark, [0, 0], 17, 1), [276, 1182]);
});

test('frontal direction holds one hand in place and leaves quiet space between verbal accents', () => {
  const original: PerformanceChoreography = {
    version: 1, key: 'direction', durationSeconds: 10, stance: -.3, energy: .9,
    strokes: [
      { kind: 'underline', hand: 0, start: .65, apex: 1.4, hold: .2, end: 2, strength: .8, variant: .2 },
      { kind: 'gather', hand: 1, start: 2.6, apex: 3, hold: .2, end: 4, strength: .7, variant: .2 },
      { kind: 'offer', hand: 1, start: 5, apex: 6, hold: .2, end: 7.4, strength: .8, variant: .2 },
    ],
  };
  const score = seatedScore(original);
  const at = (time: number) => seatedDirectionAt({ choreography: score, progress: time / 10 });
  assert.deepEqual(score.strokes.map(stroke => [stroke.kind, stroke.apex, stroke.hand]), [
    ['underline', 1.4, -1], ['offer', 6, 1],
  ]);
  assert.deepEqual(at(.8), { weights: [0, 0], nod: 0, gestures: [] });
  assert.deepEqual(at(1.55).weights, [1, 0]);
  assert.ok(at(1.55).nod > 5);
  const attack = at(1.22).gestures[0]!, returnToDesk = at(2.015).gestures[0]!;
  assert.ok(attack.wrist[1] < 0 && returnToDesk.wrist[1] < 0);
  assert.ok(Math.abs(attack.wrist[0] - returnToDesk.wrist[0]) > 2);
  assert.deepEqual(at(3), { weights: [0, 0], nod: 0, gestures: [] });
  assert.deepEqual(at(6.25).weights, [0, 1]);
  assert.equal(at(6.25).nod, 0);
  assert.notEqual(at(6.25).gestures[1]?.fingers[0], at(6.25).gestures[1]?.fingers[3]);
  const limb = seatLimb({ wrist: [18, -38], clavicle: [4, -5], upper: .96, lower: 1.08,
    palm: .2, clearance: .4, digits: [[.12, .1, .07]] }, at(6.25).weights[0]);
  assert.deepEqual(limb.wrist.map(value => Math.abs(value)), [0, 0]);
  assert.equal(limb.upper, 1);
});

test('painted speech bridges brief level dips and still seals the lips on an aligned stop', () => {
  const levels = Array.from({ length: 65 }, (_, i) => i === 16 || i === 17 ? 0 : .8);
  const speech = portraitSpeechTrack([{
    text: 'a ma', scene: 'intro', mood: 'attention', intensity: .8, start: .10, end: .75, frameSeconds: .01, levels,
    phones: [{ start: 0, end: .34, viseme: 'a' }, { start: .34, end: .40, viseme: 'mbp' },
      { start: .40, end: .65, viseme: 'o' }],
  }], 1);
  assert.equal(speech(0).opening, 0);
  assert.ok(speech(.27).opening > 4);
  assert.equal(speech(.47).opening, 0);
  assert.ok(speech(.6).halfWidth < 11.5);
  assert.equal(speech(.9).opening, 0);
});

test('each painted phalanx keeps its length when the original fingers take different shapes', () => {
  const photo: Point[] = [[210, 1210], ...Array.from({ length: 20 }, (_, i): Point =>
    [240 + Math.floor(i / 4) * 24 + (i % 4) * 18, 1200 + Math.floor(i / 4) * 6 + (i % 4) * 22])];
  const bindings = paintedDigits(photo, [[.01,.01,.02], [.1,.2,.3], [.2,.3,.3], [.05,.2,.25], [.3,.1,.2]], .8);
  const length = ([x, y]: Point, [u, v]: Point) => Math.hypot(u - x, v - y);
  for (const { roots, centers } of bindings) {
    for (let i = 1; i < roots.length; i++) {
      assert.ok(Math.abs(length(roots[i - 1], roots[i]) - length(centers[i - 1], centers[i])) < 1e-9);
    }
  }
  assert.ok(length(bindings[0].roots[3], bindings[0].centers[3]) < 3);
  assert.ok(length(bindings[1].roots[3], bindings[1].centers[3]) > 10);
});

test('the frontal photo joins the head to the lapels without a jump across the neck', () => {
  const chest = (x: number, y: number): Point => [x - 12, y + 5];
  const head = (x: number, y: number): Point => [x + 34, y - 18];
  assert.deepEqual(joinedFrontPoint([555, 400], [557, 401], chest, head), [591, 383]);
  assert.deepEqual(joinedFrontPoint([555, 595], [557, 596], chest, head), [543, 600]);
  for (let x = 370; x < 740; x += 10) {
    let prior = joinedFrontPoint([x, 400], [x, 400], chest, head);
    for (let y = 401; y <= 600; y++) {
      const next = joinedFrontPoint([x, y], [x, y], chest, head);
      assert.ok(Math.hypot(next[0] - prior[0], next[1] - prior[1]) < 1.9);
      prior = next;
    }
  }
});

test('the finger surface damps a crossing while keeping a shallow bend intact', () => {
  const base = new Float32Array([0, 0, 10, 0, 0, 10]);
  const triangle = [0, 1, 2];
  const crossing = new Float32Array([0, 0, -19, 0, 0, 2]);
  const gain = safeFingerWeight(base, crossing, triangle);
  assert.ok(gain > 0 && gain < .2);
  const width = base[2] + crossing[2] * gain;
  const height = base[5] + crossing[5] * gain;
  assert.ok(width >= 7.8 && height <= 12.2 && width * height > 0);
  assert.equal(safeFingerWeight(base, new Float32Array([0, 0, .6, 0, 0, .3]), triangle), 1);
});

test('breath and gaze follow a measured pause and the gaze returns before speech', () => {
  const beats=phraseBreaths([
    {text:'prima',start:.1,end:.35},
    {text:'parola',start:.41,end:.65},
    {text:'seconda',start:1.28,end:1.55},
  ]);
  assert.equal(beats.length,1);
  assert.deepEqual(phraseMotionAt(beats,.5),{breath:0,glance:0});
  assert.ok(phraseMotionAt(beats,.91).glance>0);
  assert.ok(phraseMotionAt(beats,1.28).breath>0);
  assert.equal(phraseMotionAt(beats,1.28).glance,0);
  assert.deepEqual(phraseMotionAt(beats,2.4),{breath:0,glance:0});
});

test('a change of support leads with the eyes, moves one wrist and holds the new contact', () => {
  const words = [
    { text: 'Inizio', start: .1, end: .8 },
    { text: 'finito.', start: 4.2, end: 4.6 },
    { text: 'Poi', start: 4.64, end: 4.9 },
    { text: 'ancora.', start: 9.5, end: 9.85 },
    { text: 'Segue', start: 10.1, end: 10.5 },
  ];
  const plan = planDeskSupport(words, 'alex');
  assert.equal(plan.length, 2);
  assert.deepEqual(planDeskSupport(words, 'alex'), plan);
  const first = plan[0];
  const active = first.side === -1 ? 0 : 1;
  const anticipation = deskSupportAt(plan, first.start + first.duration * .17);
  assert.ok(Math.abs(anticipation.focus) > .45);
  assert.equal(anticipation.wrists[active], 0);
  const transport = deskSupportAt(plan, first.start + first.duration * .52);
  assert.ok(transport.clearance[active] > .45);
  assert.ok(Math.abs(transport.wrists[active]) > 3);
  assert.equal(transport.wrists[1 - active], 0);
  const settled = deskSupportAt(plan, first.start + first.duration + .32);
  assert.equal(settled.wrists[active], first.palm);
  assert.equal(settled.clearance[active], 0);
  assert.deepEqual(settled, deskSupportAt(plan, plan[1].start - .01));
});

test('the painted forehead, cheek and iris respond separately to the shared acting channels', () => {
  const neutral = advanceRobotPose(undefined, {
    name: 'Alex', speaking: false, emotion: 'attention', audioLevel: 0, viseme: 'rest',
  }, 0, 0, false, 'desk');
  const points: Point[] = Array.from({length: 478}, () => [10, 10]);
  points[4] = [560, 318];
  points[105] = [495, 243];
  points[50] = [495, 213];
  points[334] = [635, 243];
  points[205] = [478, 342];
  points[425] = [644, 354];
  points[61] = [497, 399];
  points[291] = [618, 401];
  points[468] = [500, 263];
  points[473] = [632, 270];
  const measured = portraitExpression(points);
  const baseline = measured(neutral, 0, 0);
  const changed = measured({
    ...neutral,
    face: { ...neutral.face, browLeft: .44, cheekLeft: .32 },
    motion: { ...neutral.motion, gazeX: .045 },
  }, 0, 0);
  assert.ok(changed.displacement(50)[1] < baseline.displacement(50)[1] - .7);
  assert.ok(changed.displacement(205)[1] < baseline.displacement(205)[1] - 2);
  assert.ok(changed.displacement(468)[0] > baseline.displacement(468)[0] + 3);
  assert.deepEqual(changed.displacement(1), [0, 0]);
});

test('a blink closes the measured opening with the eye corners and brow stationary', () => {
  const points: Point[]=Array.from({length:400},()=>[0,0]);
  for (const [index,point] of [
    [33,[100,200]],[133,[150,200]],[159,[125,190]],[145,[125,205]],
    [362,[170,200]],[263,[220,200]],[386,[195,190]],[374,[195,205]],
  ] as [number,Point][]) points[index]=point;
  const [lid]=measuredLids(points);
  const upper=190+lidDisplacement(lid,125,190,0);
  const lower=205+lidDisplacement(lid,125,205,0);
  assert.ok(upper>200 && lower-upper>0 && lower-upper<.3);
  assert.equal(lidDisplacement(lid,100,200,0),0);
  assert.equal(lidDisplacement(lid,125,170,0),0);
  assert.equal(lidDisplacement(lid,125,190,1),0);
});
