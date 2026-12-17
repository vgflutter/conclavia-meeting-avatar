import assert from 'node:assert/strict';
import test from 'node:test';
import { resizePodcastAiCast } from '../../src/lib/podcast/cast-configuration';
import { bitcoinPodcastTemplate } from '../../src/lib/podcast/bitcoin-template';
import { validateTalkInput } from '../../src/lib/podcast/talk-validation';

test('switching 3 → 2 → 3 retains edited identity, private character, provider and voice without saving parked AI', () => {
  const talk = bitcoinPodcastTemplate();
  talk.participants[2] = { ...talk.participants[2], name: 'Terza voce', modelOverride: 'claude-default', goals: 'Istruzioni private modificate' };
  const before = structuredClone(talk);
  const two = resizePodcastAiCast(talk, 2);
  assert.equal(two.talk.participants.length, 2);
  assert.ok(two.talk.participants.every(person => !person.goals?.includes('Nico')));
  assert.match(two.talk.editorialInstructions ?? '', /soltanto i partecipanti presenti/u);
  assert.doesNotMatch(two.talk.editorialInstructions ?? '', /fra tre personaggi/u);
  assert.equal(JSON.stringify(two.talk).includes('Terza voce'), false);
  assert.deepEqual(two.parked, [before.participants[2]]);
  const three = resizePodcastAiCast(two.talk, 3, two.parked);
  assert.deepEqual(three.talk, before);
  assert.deepEqual(three.parked, []);
  assert.deepEqual(talk, before, 'resizing never mutates the original episode');
});

test('a new third AI inherits the episode provider and receives a distinct voice from the existing catalog', () => {
  const talk = resizePodcastAiCast(bitcoinPodcastTemplate(), 2).talk;
  talk.settings.defaultModel = 'gemini-default';
  const { talk: three } = resizePodcastAiCast(talk, 3);
  assert.equal(three.participants[2].kind, 'ai');
  assert.equal(three.participants[2].modelOverride, talk.settings.defaultModel);
  assert.equal(new Set(three.participants.map(person => person.voiceId)).size, 3);
  assert.ok(validateTalkInput(three).success);
});

test('restoring a parked character after changing voice provider replaces only an incompatible voice selection', () => {
  const two = resizePodcastAiCast(bitcoinPodcastTemplate(), 2);
  two.talk.settings.voiceProvider = 'kokoro';
  two.talk.participants = two.talk.participants.map(person => ({ ...person, voiceId: undefined }));
  const three = resizePodcastAiCast(two.talk, 3, two.parked).talk;
  assert.equal(three.participants[2].name, 'Nico');
  assert.equal(three.participants[2].modelOverride, two.parked[0].modelOverride);
  assert.notEqual(three.participants[2].voiceId, two.parked[0].voiceId);
  assert.ok(validateTalkInput(three).success);
});

test('explicitly selecting three AI clears a reserved guest panel without mutating the prior saved settings',()=>{
 const source=resizePodcastAiCast(bitcoinPodcastTemplate(),2).talk;
 source.settings.studioGuest='reserve';
 const before=structuredClone(source);
 const next=resizePodcastAiCast(source,3).talk;
 assert.equal(next.settings.studioGuest,'hidden');
 assert.equal(next.participants.length,3);
 assert.deepEqual(source,before);
 const historical={...next,settings:{...next.settings,studioGuest:'reserve' as const}};
 assert.equal(resizePodcastAiCast(historical,3).talk.settings.studioGuest,'hidden','explicitly reselecting three also removes a historical reservation from the draft');
 assert.equal(historical.settings.studioGuest,'reserve');
});
