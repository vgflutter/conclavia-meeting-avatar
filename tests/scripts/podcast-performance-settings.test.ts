import assert from 'node:assert/strict';
import test from 'node:test';
import { bitcoinPodcastTemplate } from '../../src/lib/podcast/bitcoin-template';
import { validateTalkInput } from '../../src/lib/podcast/talk-validation';
import { podcastMoodInstruction, podcastPerformanceSettings, PODCAST_PERFORMANCE_PRESETS } from '../../src/lib/podcast/performance-settings';
import { podcastVocalDirection } from '../../src/lib/podcast/vocal-direction';
import { TalkModel } from '../../src/models/PodcastTalk';
import { serializeTalk } from '../../src/lib/podcast/serialize-talk';
import type { TalkRunPerformance } from '../../src/types/podcast-run';

test('GUI performance controls validate and survive model serialization without changing legacy records', () => {
  const input = bitcoinPodcastTemplate();
  const settings = { moodStyle: 'marked' as const, expressionStrength: .85, listenerReactivity: .8, gestureStrength: .85, cameraEnergy: .8, interruptionOverlapMs: 500 };
  Object.assign(input.settings, settings);
  const validated = validateTalkInput(input);
  assert.ok(validated.success);
  const record = new TalkModel({ ...input, createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(record.validateSync(), undefined);
  const serialized = serializeTalk(record);
  for (const [key, value] of Object.entries(settings)) assert.equal(serialized.settings[key as keyof typeof serialized.settings], value);
  assert.deepEqual(podcastPerformanceSettings({}), {});
  assert.deepEqual(podcastPerformanceSettings({ interruptionOverlapMs: 0, expressionStrength: 0 }), { expressionStrength: 0, interruptionOverlapMs: 0 });
});

test('invalid expression, mood and overlap input is rejected before it can enter a new session', () => {
  for (const values of [{ expressionStrength: NaN }, { expressionStrength: 1.01 }, { listenerReactivity: -1 }, { gestureStrength: NaN }, { gestureStrength: 1.1 }, { cameraEnergy: -.1 }, { cameraEnergy: 'high' }, { interruptionOverlapMs: 651 }, { interruptionOverlapMs: .5 }, { interruptionOverlapMs: Infinity }, { moodStyle: 'furious' }]) {
    const input = bitcoinPodcastTemplate();
    Object.assign(input.settings, values);
    assert.equal(validateTalkInput(input).success, false, JSON.stringify(values));
  }
  assert.equal(podcastMoodInstruction(undefined), undefined);
  assert.match(podcastMoodInstruction('marked')!, /0.65–0.95/u);
  assert.match(podcastMoodInstruction('marked')!, /not impose an emotion quota/u);
  assert.match(podcastMoodInstruction('subtle')!, /0.15–0.45/u);
  assert.match(podcastMoodInstruction('marked')!, /next sentence soften visibly and vocally/u);
});

test('each GUI direction preset validates as an opt-in episode choice with independently editable controls', () => {
  for (const preset of Object.values(PODCAST_PERFORMANCE_PRESETS)) {
    const definition = structuredClone(preset);
    const input = bitcoinPodcastTemplate();
    input.settings = { ...input.settings, ...preset };
    assert.ok(validateTalkInput(input).success);
    const snapshot = structuredClone(input.settings);
    input.settings.gestureStrength = 0;
    input.settings.cameraEnergy = 0;
    assert.notEqual(snapshot.gestureStrength, input.settings.gestureStrength);
    assert.notEqual(snapshot.cameraEnergy, input.settings.cameraEnergy);
    assert.deepEqual(preset, definition, 'customizing an episode leaves the shared preset unchanged');
  }
  assert.equal(PODCAST_PERFORMANCE_PRESETS.sparks.gestureStrength, .85);
  assert.equal(PODCAST_PERFORMANCE_PRESETS.sparks.cameraEnergy, .8);
  assert.equal(PODCAST_PERFORMANCE_PRESETS.sparks.interruptionOverlapMs, 500);
});

const performance: TalkRunPerformance = { version: 1, source: 'ai', sentences: [
  { text: 'Davvero?', mood: 'doubt', intensity: .8, listenerMood: 'disagreement', listenerIntensity: .7 },
  { text: 'Su questo hai ragione.', mood: 'agreement', intensity: .6, listenerMood: 'attention', listenerIntensity: .3 },
] };

test('ElevenLabs directions follow the exact authored sentences and reset when the mood changes', () => {
  const text = performance.sentences.map(sentence => sentence.text).join(' ');
  assert.deepEqual(podcastVocalDirection(text, 'natural', performance, 'marked'), [
    { offset: 0, tag: 'skeptical, pointed' },
    { offset: 9, tag: 'warm, engaged' },
  ]);
  assert.deepEqual(podcastVocalDirection(text, 'natural', performance), [{ offset: 0, tag: 'conversational' }]);
  assert.deepEqual(podcastVocalDirection('Testo diverso.', 'natural', performance, 'marked'), [{ offset: 0, tag: 'conversational' }]);
  const large = { ...performance, sentences: [{ ...performance.sentences[0], text: 'a'.repeat(3999) }] };
  assert.deepEqual(podcastVocalDirection(large.sentences[0].text, 'natural', large, 'marked'), []);
});

test('a marked challenge can enter emphatically then genuinely reset into a calm explanation', () => {
  const arc: TalkRunPerformance = { version: 1, source: 'ai', sentences: [
    { text: 'Questo non risponde alla domanda!', mood: 'disagreement', intensity: .9, listenerMood: 'surprise', listenerIntensity: .7 },
    { text: 'Provo a spiegarmi meglio.', mood: 'attention', intensity: .3, listenerMood: 'attention', listenerIntensity: .3 },
  ] };
  const text = arc.sentences.map(sentence => sentence.text).join(' ');
  assert.deepEqual(podcastVocalDirection(text, 'energetic', arc, 'marked'), [
    { offset: 0, tag: 'frustrated, emphatic' },
    { offset: arc.sentences[0].text.length + 1, tag: 'calm, conversational' },
  ]);
});
