import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tgPromoFrameAt, type TgPromoCue, type TgPromoSequence } from '@conclavia/avatar-kit/formats/tg';
import { alexPreviewTiming, directAlexPreviewFrame } from '../../scripts/tg/alex-preview-timing';

const choreography = {version: 1 as const, key: 'preview', durationSeconds: 2.4, stance: 0, energy: 1, strokes: []};
const cue: TgPromoCue = {
  text: 'Notizia', scene: 'story', mood: 'attention', intensity: .8, start: 0, end: 1, frameSeconds: .01, levels: [],
  choreography, performanceWindow: {start: 0, end: 2.4},
  phones: [
    {start: 0, end: .12, viseme: 'a'},
    {start: .12, end: .15, viseme: 'rest'},
    {start: .15, end: .2, viseme: 'e'},
    {start: .2, end: .23, viseme: 'rest'},
    {start: .23, end: .3, viseme: 'mbp'},
    {start: .3, end: .34, viseme: 'o'},
    {start: .34, end: .37, viseme: 'rest'},
    {start: .37, end: .5, viseme: 'a'},
    {start: .5, end: .6, viseme: 'rest'},
    {start: .6, end: .7, viseme: 'u'},
  ],
};
const words = [{start: .02, end: .34, text: 'Notizia'}, {start: .37, end: .76, text: 'successiva'}];

test('the preview carries articulation inside a timed word and preserves the audio clock', () => {
  const second = {...cue, start: 1.16, end: 2.4, phones: []};
  const sequence: TgPromoSequence = {
    version: 1, duration: 2.4, brandLabel: 'Daily', claim: '', cta: '', url: '', disclosure: '', voice: '', title: '', description: '',
    cues: [cue, second], words,
    scenes: [{id: 'story', kind: 'host', start: 0, end: 2.4, kicker: 'Notizia', lines: []}],
  };
  const timing = alexPreviewTiming(sequence.cues, words);
  assert.deepEqual(timing.lips, [{start: .12, end: .15}]);
  assert.deepEqual(timing.hands, [{start: 1, end: 1.16}]);

  const frame = tgPromoFrameAt(sequence, .14);
  const prepared = directAlexPreviewFrame(frame, timing);
  assert.equal(prepared.speaker.audioLevel, frame.speaker.audioLevel);
  assert.equal(prepared.speaker.viseme, frame.speaker.viseme);
  assert.equal(prepared.activeWord, frame.activeWord);
  assert.ok('speechContinuation' in prepared.speaker && prepared.speaker.speechContinuation);

  const pause = directAlexPreviewFrame(tgPromoFrameAt(sequence, 1.12), timing);
  assert.equal(pause.speaker.speaking, false);
  assert.equal(pause.speaker.viseme, 'rest');
  const beat = pause.speaker.performance;
  assert.ok(beat && 'continueGesture' in beat && beat.continueGesture);
});

test('long pauses and cuts to a different shot or plan do not carry a gesture', () => {
  const next = {...cue, start: 1.2, end: 2.4};
  assert.deepEqual(alexPreviewTiming([cue, {...next, scene: 'next'}], words).hands, []);
  assert.deepEqual(alexPreviewTiming([cue, {...next, start: 1.6}], words).hands, []);
  assert.deepEqual(alexPreviewTiming([cue, {...next, choreography: {...choreography}}], words).hands, []);
});
