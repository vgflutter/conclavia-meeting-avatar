import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const testModule = { exports: {} };
const network = [];
let networkHandler;
const wallTimeouts = [];
const compiled = ts.transpileModule(readFileSync(new URL("../../src/lib/podcast/rehearsal-player.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
runInNewContext(compiled, {
  module: testModule, exports: testModule.exports, AbortController,
  AbortSignal: { any: AbortSignal.any.bind(AbortSignal), timeout(ms) { wallTimeouts.push(ms); return AbortSignal.timeout(ms); } },
  DOMException, Response, ReadableStream, TextDecoder, setTimeout, clearTimeout,
  fetch: (...args) => { if (networkHandler) return networkHandler(...args); network.push(args); throw new Error("Unexpected network request"); },
  require(name) {
    if (name === "@/lib/podcast/llm-models") {
      const models = { exports: {} };
      runInNewContext(ts.transpileModule(readFileSync(new URL("../../src/lib/podcast/llm-models.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: models, exports: models.exports });
      return models.exports;
    }
    if (name !== "@conclavia/avatar-kit/lib/streaming-voice-player") throw new Error(`Unexpected dependency: ${name}`);
    return {
      requestStreamingSpeech() { throw new Error("Unexpected default synthesis"); },
      playStreamingSpeech() { throw new Error("Unexpected default playback"); },
    };
  },
});
const { runPodcastRehearsal, runPodcastConversation } = testModule.exports;
const limiterModule = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL("../../src/lib/speech-request-limit.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { module: limiterModule, exports: limiterModule.exports, Response, ReadableStream });
const { createSpeechRequestLimiter } = limiterModule.exports;
const runId = "b".repeat(24);
const id = "a".repeat(24);

function message(sequence) {
  return { sequence, origin: "ai", speakerType: "participant", participantIndex: (sequence - 1) % 2,
    speakerName: sequence % 2 ? "Riccardo" : "Sofia", content: `Intervento ${sequence}`, createdAt: new Date(0).toISOString() };
}
function run(count = 0, status = "idle") {
  return { id: runId, talkId: id, status, phase: "discussion", maxTurns: 8, participantTurnCount: count,
    estimatedAirtimeSeconds: count * 8, messages: Array.from({ length: count }, (_, index) => message(index + 1)),
    talkSnapshot: { id, participants: [{ kind: "ai" }, { kind: "ai" }], moderator: { kind: "none" }, settings: { defaultModel: "openai-default" } } };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

function fixture(changes = {}, overrides = {}) {
  const state = { trace: [], phases: [], speech: [], frames: [], advance: 0, prepared: [], played: [], waits: [], ready: 0 };
  const controller = new AbortController();
  const options = { runId, maxTurns: 8, signal: controller.signal, audioContext: {}, pauseMs: 550,
    onRun(value) { state.trace.push(`run:${value.messages.length}`); },
    onSpeech(value) { state.speech.push(value?.sequence ?? null); },
    onFrame(shape, level) { state.frames.push([shape, level]); },
    onPhase(value) { state.phases.push(value); }, ...changes };
  const ports = {
    async loadRun() { state.trace.push("load"); return run(); },
    async checkReady() { state.trace.push("ready"); state.ready++; },
    async advance() { state.advance++; state.trace.push(`advance:${state.advance}`); return run(state.advance); },
    async prepareSpeech(value, turn) { state.prepared.push(turn.sequence); return new Response('{"done":true}\n'); },
    async playSpeech(value, turn, response, callbacks) { state.played.push(turn.sequence); callbacks.onStart(); },
    async wait(ms) { state.waits.push(ms); }, ...overrides,
  };
  return { options, ports, state, controller, start: () => runPodcastRehearsal(options, ports) };
}

test("rehearsal import and invalid budgets never start network, synthesis or loading", async () => {
  assert.equal(network.length, 0);
  for (const changes of [{ maxTurns: 0 }, { maxTurns: 9 }, { maxTurns: 1.5 }, { pauseMs: -1 }, { pauseMs: 1501 },
    { afterSequence: -1 }, { afterSequence: NaN }, { afterSequence: 1.5 }, { runId: "invalid" }]) {
    const f = fixture(changes);
    await assert.rejects(f.start());
    assert.equal(f.state.advance, 0);
    assert.deepEqual(f.state.prepared, []);
    assert.deepEqual(f.state.trace, []);
  }
});

test("rehearsal readiness is checked before the first generation or voice", async () => {
  const f = fixture({}, { async checkReady() { throw new Error("Services disabled"); } });
  await assert.rejects(f.start(), /Services disabled/u);
  assert.equal(f.state.advance, 0);
  assert.deepEqual(f.state.prepared, []);
  assert.deepEqual(f.state.played, []);
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

test("rehearsal rejects a loaded session with another identity before paid work", async () => {
  const f = fixture({}, { async loadRun() { return { ...run(), id: "c".repeat(24) }; } });
  await assert.rejects(f.start());
  assert.equal(f.state.advance, 0);
  assert.deepEqual(f.state.prepared, []);
});

test("rehearsal voices at most eight turns and never requests a ninth lookahead", async () => {
  const f = fixture();
  const result = await f.start();
  assert.equal(result.messages.length, 8);
  assert.equal(f.state.advance, 8);
  assert.deepEqual(f.state.prepared, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(f.state.played, f.state.prepared);
  assert.deepEqual(f.state.waits, [550, 550, 550, 550, 550, 550, 550]);
  assert.equal(f.state.phases.at(-1), "complete");
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

test("lookahead waits for the first audible frame, holds one response, and never overlaps playback", { timeout: 3000 }, async () => {
  const started = [deferred(), deferred(), deferred()];
  const ended = [deferred(), deferred(), deferred()];
  const secondPrepared = deferred(), thirdPrepared = deferred(), pause = deferred(), releasePause = deferred();
  let active = 0, maximum = 0, waits = 0;
  const f = fixture({ maxTurns: 3 }, {
    async prepareSpeech(value, turn) {
      f.state.prepared.push(turn.sequence);
      if (turn.sequence === 2) secondPrepared.resolve();
      if (turn.sequence === 3) thirdPrepared.resolve();
      return new Response('{"done":true}\n');
    },
    async playSpeech(value, turn, response, callbacks) {
      f.state.played.push(turn.sequence); active++; maximum = Math.max(maximum, active);
      started[turn.sequence - 1].resolve(callbacks);
      try { await ended[turn.sequence - 1].promise; } finally { active--; }
    },
    async wait(ms) { waits++; f.state.waits.push(ms); if (waits === 1) { pause.resolve(); await releasePause.promise; } },
  });
  const result = f.start();
  const first = await started[0].promise;
  await flush();
  assert.equal(f.state.advance, 1, "no speculative work before the voice starts");
  first.onStart();
  first.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await secondPrepared.promise;
  await flush();
  assert.equal(f.state.advance, 2);
  assert.deepEqual(f.state.prepared, [1, 2]);
  assert.deepEqual(f.state.played, [1], "prepared response stays silent while first voice plays");
  ended[0].resolve();
  await pause.promise;
  assert.deepEqual(f.state.played, [1], "no second voice during the editorial pause");
  releasePause.resolve();
  const second = await started[1].promise;
  second.onStart();
  second.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await thirdPrepared.promise;
  assert.equal(f.state.advance, 3);
  assert.deepEqual(f.state.played, [1, 2]);
  ended[1].resolve();
  const third = await started[2].promise;
  third.onStart();
  ended[2].resolve();
  await result;
  assert.equal(maximum, 1);
  assert.equal(active, 0);
  assert.deepEqual(f.state.waits, [550, 550]);
  assert.equal(f.state.advance, 3);
});

test("completed stored final turn is voiced once and the resume cursor skips already heard turns", async () => {
  const f = fixture({ afterSequence: 1 }, { async loadRun() { return run(2, "completed"); } });
  const result = await f.start();
  assert.equal(result.status, "completed");
  assert.deepEqual(f.state.played, [2]);
  assert.equal(f.state.advance, 0);
  const alreadyHeard = fixture({ afterSequence: 2 }, { async loadRun() { return run(2, "completed"); } });
  await alreadyHeard.start();
  assert.deepEqual(alreadyHeard.state.played, []);
  assert.equal(alreadyHeard.state.advance, 0);
});

test("human waiting state is never voiced or advanced automatically", async () => {
  const initial = fixture({}, { async loadRun() { return run(0, "waiting_for_human"); } });
  const result = await initial.start();
  assert.equal(result.status, "waiting_for_human");
  assert.equal(initial.state.advance, 0);
  assert.deepEqual(initial.state.prepared, []);
  const advanced = fixture({}, { async advance() { advanced.state.advance++; return run(0, "waiting_for_human"); } });
  const next = await advanced.start();
  assert.equal(next.status, "waiting_for_human");
  assert.equal(advanced.state.advance, 1);
  assert.deepEqual(advanced.state.prepared, []);
});

test("abort stops the active voice and cancels an already prepared unheard response", { timeout: 3000 }, async () => {
  const started = deferred(), ahead = deferred();
  let cancelled = false, active = false;
  const f = fixture({}, {
    async prepareSpeech(value, turn) {
      f.state.prepared.push(turn.sequence);
      if (turn.sequence === 2) {
        ahead.resolve();
        return new Response(new ReadableStream({ cancel() { cancelled = true; } }));
      }
      return new Response('{"done":true}\n');
    },
    async playSpeech(value, turn, response, callbacks) {
      active = true; f.state.played.push(turn.sequence); started.resolve(callbacks);
      try { await new Promise((resolve, reject) => callbacks.signal.addEventListener("abort", () => reject(callbacks.signal.reason), { once: true })); }
      finally { active = false; }
    },
  });
  const finished = f.start();
  const first = await started.promise;
  first.onStart();
  first.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await ahead.promise;
  await flush();
  f.controller.abort(new DOMException("Operator stopped", "AbortError"));
  await assert.rejects(finished, error => error.name === "AbortError");
  await flush();
  assert.equal(active, false);
  assert.equal(cancelled, true);
  assert.deepEqual(f.state.played, [1]);
  assert.equal(f.state.advance, 2);
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

test("lookahead generation failures are surfaced after current voice, with no unhandled rejection", async () => {
  const f = fixture({}, {
    async advance() {
      f.state.advance++;
      if (f.state.advance === 2) throw new Error("Generation failed");
      return run(1);
    },
  });
  await assert.rejects(f.start(), /Generation failed/u);
  assert.deepEqual(f.state.played, [1]);
  assert.equal(f.state.advance, 2);
  assert.deepEqual(f.state.prepared, [1]);
});

test("a response that resolves during cancellation is closed before any playback", async () => {
  const preparing = deferred(), release = deferred();
  let cancelled = false;
  const f = fixture({}, { async prepareSpeech() { preparing.resolve(); return release.promise; } });
  const finished = f.start();
  await preparing.promise;
  f.controller.abort(new DOMException("Stopped while buffering", "AbortError"));
  release.resolve(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
  await assert.rejects(finished, error => error.name === "AbortError");
  await flush();
  assert.equal(cancelled, true, "an unheard synthesis response must not stay open after Stop");
  assert.deepEqual(f.state.played, []);
});

test("stale generation results and an expired editorial budget cannot loop into more paid work", async () => {
  const stale = fixture({}, { async advance() { stale.state.advance++; return run(); } });
  await assert.rejects(stale.start(), /No new AI intervention/u);
  assert.equal(stale.state.advance, 1);
  assert.deepEqual(stale.state.prepared, []);
  const expired = fixture({}, { async loadRun() { return { ...run(), estimatedAirtimeSeconds: 120 }; } });
  await expired.start();
  assert.equal(expired.state.advance, 0);
  assert.deepEqual(expired.state.prepared, []);
});

test("short overlaps require actual complete PCM timing, distinct AI voices and a heated exchange", () => {
  const { overlapAllowed } = testModule.exports;
  const a = { ...message(1), performance: { sentences: [{ mood: "disagreement", intensity: .7 }] } };
  const b = { ...message(2), intent: "challenge" };
  const progress = { seconds: 2.7, bufferedSeconds: 3, complete: true, sentenceIndex: 0 };
  assert.equal(overlapAllowed(a, b, progress, { allowInterruptions: true }), true);
  for (const [first, second, timing, settings] of [
    [a, b, { ...progress, complete: false }, { allowInterruptions: true }],
    [a, b, { ...progress, seconds: 1 }, { allowInterruptions: true }],
    [a, b, progress, { allowInterruptions: false }],
    [{ ...a, origin: "human" }, b, progress, { allowInterruptions: true }],
    [a, { ...b, participantIndex: 0 }, progress, { allowInterruptions: true }],
    [a, { ...b, intent: "closing" }, progress, { allowInterruptions: true }],
    [{ ...a, performance: undefined }, b, progress, { allowInterruptions: true }],
  ]) assert.equal(overlapAllowed(first, second, timing, settings), false);
});

test("configured overlap changes only the measured audible tail and invalid clocks never permit a handoff", () => {
  const { overlapAllowed } = testModule.exports;
  const first = { ...message(1), performance: { sentences: [{ mood: "disagreement", intensity: .8 }] } };
  const next = { ...message(2), intent: "interruption" };
  const progress = { seconds: 2.4, bufferedSeconds: 3, complete: true, sentenceIndex: 0 };
  assert.equal(overlapAllowed(first, next, progress, { allowInterruptions: true }), false, "legacy overlap remains bounded to 420 ms");
  assert.equal(overlapAllowed(first, next, progress, { allowInterruptions: true, interruptionOverlapMs: 650 }), true);
  for (const interruptionOverlapMs of [0, 180, 420, -1, 651, NaN, Infinity]) {
    assert.equal(overlapAllowed(first, next, progress, { allowInterruptions: true, interruptionOverlapMs }), false);
  }
  for (const timing of [
    { ...progress, seconds: NaN }, { ...progress, seconds: Infinity }, { ...progress, seconds: -1 },
    { ...progress, bufferedSeconds: NaN }, { ...progress, bufferedSeconds: Infinity },
    { ...progress, seconds: 3.1 }, { ...progress, complete: false },
  ]) assert.equal(overlapAllowed(first, next, timing, { allowInterruptions: true, interruptionOverlapMs: 650 }), false);
  assert.equal(overlapAllowed(first, { ...next, intent: "answer" }, progress, { allowInterruptions: true, interruptionOverlapMs: 650 }), false, "a longer overlap setting does not invent an interruption or mood");
});

test("an explicitly configured forceful challenger can interrupt a curious speaker without inventing heat for either", () => {
  const { overlapAllowed } = testModule.exports;
  const first = { ...message(1), performance: { sentences: [{ mood: "curiosity", intensity: .75 }] } };
  const next = { ...message(2), intent: "challenge", performance: { sentences: [{ mood: "disagreement", intensity: .7 }] } };
  const progress = { seconds: 2.7, bufferedSeconds: 3, complete: true, sentenceIndex: 0 };
  assert.equal(overlapAllowed(first, next, progress, { allowInterruptions: true }), false, "omitted overlap configuration keeps the legacy mood rule");
  assert.equal(overlapAllowed(first, next, progress, { allowInterruptions: true, interruptionOverlapMs: 650 }), true);
  for (const [challenger, settings] of [
    [next, { allowInterruptions: false, interruptionOverlapMs: 650 }],
    [next, { allowInterruptions: true, interruptionOverlapMs: 0 }],
    [{ ...next, performance: { sentences: [{ mood: "disagreement", intensity: .54 }] } }, { allowInterruptions: true, interruptionOverlapMs: 650 }],
    [{ ...next, performance: { sentences: [{ mood: "attention", intensity: .9 }] } }, { allowInterruptions: true, interruptionOverlapMs: 650 }],
    [{ ...next, intent: "answer" }, { allowInterruptions: true, interruptionOverlapMs: 650 }],
  ]) assert.equal(overlapAllowed(first, challenger, progress, settings), false);
  assert.equal(overlapAllowed(first, { ...next, performance: { sentences: [{ mood: "doubt", intensity: .65 }] } }, progress, { allowInterruptions: true, interruptionOverlapMs: 650 }), true);
});

test("streamed generation releases stored speech before editorial completion and rejects truncated completion", async () => {
  const { advanceRehearsalTurn } = testModule.exports;
  let output;
  networkHandler = async () => new Response(new ReadableStream({ start(controller) { output = controller; } }), { headers: { "Content-Type": "text/event-stream" } });
  try {
    let stored = 0, completed = false;
    const final = advanceRehearsalTurn(runId, new AbortController().signal, ready => { stored++; assert.equal(ready.messages.length, 1); });
    await flush();
    const event = new TextEncoder().encode(`data: ${JSON.stringify({ type: "speech_stored", run: run(1, "generating") })}\r\n\r\n`);
    output.enqueue(event.slice(0, 17)); output.enqueue(event.slice(17));
    final.then(() => { completed = true; });
    await flush();
    assert.equal(stored, 1);
    assert.equal(completed, false);
    output.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ type: "complete", run: run(1) })}\n\n`)); output.close();
    assert.equal((await final).messages.length, 1);
    networkHandler = async () => new Response(`data: ${JSON.stringify({ type: "speech_stored", run: run(1) })}\n\n`);
    await assert.rejects(advanceRehearsalTurn(runId, new AbortController().signal), /Incomplete/u);
  } finally { networkHandler = undefined; }
});

test("default pauses adapt to pace instead of imposing the previous fixed silence", async () => {
  const f = fixture({ pauseMs: undefined, maxTurns: 2 });
  await f.start();
  assert.equal(f.state.waits.length, 1);
  assert.ok(f.state.waits[0] >= 60 && f.state.waits[0] <= 340);
});

function threeRun(count = 0, status = "idle") {
  const names = ["Alex", "Lia", "Nico"], models = ["openai-default", "claude-default", "gemini-default"], providers = ["openai", "claude", "gemini"];
  const value = run(count, status);
  value.maxTurns = 36;
  value.talkSnapshot.participants = names.map((name, index) => ({ kind: "ai", name, modelOverride: models[index], personalityPrompt: `PRIVATE_CHARACTER_${index}` }));
  value.messages = value.messages.map(turn => { const index = (turn.sequence - 1) % 3; return { ...turn, participantIndex: index, speakerName: names[index], model: models[index], provider: providers[index] }; });
  return value;
}
function conversationFixture(changes = {}, overrides = {}) {
  const f = fixture({ maxTurns: 16, maxDurationSeconds: 180, ...changes }, overrides);
  if (!overrides.loadRun) f.ports.loadRun = async () => { f.state.trace.push("load"); return threeRun(); };
  if (!overrides.advance) f.ports.advance = async () => { f.state.advance++; return threeRun(f.state.advance); };
  return { ...f, start: () => runPodcastConversation(f.options, f.ports) };
}

/** Deterministic audio boundary: a voice stays audible until its explicit end or Stop. */
function overlappingConversation(interruptionOverlapMs = 650) {
  const started = Array.from({ length: 3 }, deferred), ended = Array.from({ length: 3 }, deferred), prepared = Array.from({ length: 3 }, deferred);
  const active = new Set(), snapshots = [], heard = [];
  let maximum = 0;
  const castRun = count => {
    const value = threeRun(count);
    value.talkSnapshot.settings = { ...value.talkSnapshot.settings, allowInterruptions: true, interruptionOverlapMs };
    value.messages = value.messages.map(turn => ({ ...turn, intent: turn.sequence > 1 ? "interruption" : "answer", performance: { sentences: [{ mood: "disagreement", intensity: .8 }] } }));
    return value;
  };
  const f = conversationFixture({ maxTurns: 3, onHeard: sequence => heard.push(sequence), onVoices: value => snapshots.push(Array.from(value, voice => voice.message.sequence)) }, {
    async loadRun() { return castRun(0); },
    async advance() { f.state.advance++; return castRun(f.state.advance); },
    async prepareSpeech(value, turn) { f.state.prepared.push(turn.sequence); prepared[turn.sequence - 1].resolve(); return new Response('{"done":true}\n'); },
    async playSpeech(value, turn, response, callbacks) {
      f.state.played.push(turn.sequence); active.add(turn.sequence); maximum = Math.max(maximum, active.size);
      callbacks.onStart(); started[turn.sequence - 1].resolve(callbacks);
      let abort;
      try {
        await Promise.race([ended[turn.sequence - 1].promise, new Promise((resolve, reject) => {
          abort = () => reject(callbacks.signal.reason);
          callbacks.signal.addEventListener("abort", abort, { once: true });
        })]);
      } finally { callbacks.signal.removeEventListener("abort", abort); active.delete(turn.sequence); }
    },
  });
  return { ...f, started, ended, prepared, active, snapshots, heard, maximum: () => maximum };
}

test("configured interruptions start the next audible AI inside its PCM tail, never adding a third simultaneous voice", { timeout: 3000 }, async () => {
  const f = overlappingConversation(), running = f.start();
  const first = await f.started[0].promise;
  first.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await f.prepared[1].promise; await flush();
  first.onProgress({ seconds: 2.3, bufferedSeconds: 3, complete: true });
  await flush(); assert.deepEqual(f.state.played, [1], "700 ms is outside the configured 650 ms tail");
  first.onProgress({ seconds: 2.4, bufferedSeconds: 3, complete: true });
  const second = await f.started[1].promise;
  assert.deepEqual([...f.active], [1, 2], "both real playback boundaries are still active after the handoff");
  assert.ok(f.snapshots.some(value => value.join(',') === '1,2'));
  second.onProgress({ seconds: 2.8, bufferedSeconds: 3, complete: true });
  await f.prepared[2].promise; await flush();
  assert.deepEqual(f.state.played, [1, 2], "a third response may buffer but stays silent during overlap");
  f.ended[0].resolve(); await flush();
  second.onProgress({ seconds: 2.9, bufferedSeconds: 3, complete: true });
  await flush(); assert.deepEqual(f.state.played, [1, 2], "consecutive overlapping handoffs remain disabled");
  f.ended[1].resolve();
  await f.started[2].promise; f.ended[2].resolve();
  await running;
  assert.equal(f.maximum(), 2); assert.equal(f.active.size, 0);
  assert.deepEqual(f.heard, [1, 2, 3]); assert.deepEqual(f.snapshots.at(-1), []);
});

test("a short interruption cannot commit a heard cursor past the still-audible outgoing tail", { timeout: 3000 }, async () => {
  const f = overlappingConversation(); f.options.maxTurns = 2;
  const running = f.start(), first = await f.started[0].promise;
  first.onProgress({ seconds: 2.4, bufferedSeconds: 3, complete: true });
  await f.started[1].promise;
  f.ended[1].resolve(); await flush();
  assert.deepEqual([...f.active], [1], "the interjection is finished while the original sentence is still audible");
  assert.deepEqual(f.heard, [], "resume must retain the first unheard tail instead of jumping to sequence 2");
  f.ended[0].resolve(); await running;
  assert.deepEqual(f.heard, [1, 2], "both finished voices become resumable in playback order");
});

test("Stop after a short interruption preserves the unheard tail for cached resume without regeneration", { timeout: 3000 }, async () => {
  const f = overlappingConversation(); f.options.maxTurns = 2;
  const running = f.start(), first = await f.started[0].promise;
  first.onProgress({ seconds: 2.4, bufferedSeconds: 3, complete: true });
  await f.started[1].promise;
  f.ended[1].resolve(); await flush();
  f.controller.abort(new DOMException("Stopped before the outgoing tail finished", "AbortError"));
  await assert.rejects(running, error => error.name === "AbortError"); await flush();
  assert.deepEqual(f.heard, []);
  assert.equal(f.state.advance, 2); assert.deepEqual(f.state.prepared, [1, 2]);
  const resumed = conversationFixture({ maxTurns: 2, afterSequence: f.heard.at(-1) ?? 0 }, {
    async loadRun() { return threeRun(2, "completed"); },
  });
  await resumed.start();
  assert.deepEqual(resumed.state.played, [1, 2], "resume replays the cached prefix, including the unfinished first sentence");
  assert.equal(resumed.state.advance, 0, "no dialogue generation is repeated on resume");
});

test("Stop silences queued audio callbacks and a late generation response without starting another request", { timeout: 3000 }, async () => {
  const started = deferred(), advanceStarted = deferred(), lateRun = deferred();
  const snapshots = [], progress = [], clocks = [], heard = [], context = { currentTime: 50 };
  const f = conversationFixture({ maxTurns: 2, audioContext: context,
    onVoices: value => snapshots.push(Array.from(value, voice => voice.message.sequence)),
    onProgress: value => progress.push(value), onProgrammeTime: value => clocks.push(value), onHeard: sequence => heard.push(sequence) }, {
    async advance() {
      f.state.advance++;
      if (f.state.advance === 1) return threeRun(1);
      advanceStarted.resolve();
      return lateRun.promise; // A transport can already have queued its final delivery when Stop arrives.
    },
    async playSpeech(value, turn, response, callbacks) {
      f.state.played.push(turn.sequence); callbacks.onStart(); started.resolve(callbacks);
      await new Promise((resolve, reject) => callbacks.signal.addEventListener("abort", () => reject(callbacks.signal.reason), { once: true }));
    },
  });
  const running = f.start(), callbacks = await started.promise;
  await advanceStarted.promise;
  f.controller.abort(new DOMException("Stopped with queued callbacks", "AbortError"));
  await assert.rejects(running, error => error.name === "AbortError"); await flush();
  const stopped = { trace: f.state.trace.length, phases: f.state.phases.length, speech: f.state.speech.length,
    frames: f.state.frames.length, snapshots: snapshots.length, progress: progress.length, clocks: clocks.length };
  context.currentTime = 55;
  callbacks.onFrame("a", .9);
  callbacks.onProgress({ seconds: 5, bufferedSeconds: 6, complete: true });
  callbacks.onStart();
  lateRun.resolve(threeRun(2)); await flush();
  assert.deepEqual({ trace: f.state.trace.length, phases: f.state.phases.length, speech: f.state.speech.length,
    frames: f.state.frames.length, snapshots: snapshots.length, progress: progress.length, clocks: clocks.length }, stopped,
  "a closed player cannot publish old audio, phases, clock updates or the late run into the next session");
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]); assert.deepEqual(snapshots.at(-1), []);
  assert.deepEqual(heard, []); assert.equal(f.state.advance, 2);
  assert.deepEqual(f.state.prepared, [1]); assert.deepEqual(f.state.played, [1]);
});

test("Stop cleans up synchronously once while a late load cannot clear a replacement session", { timeout: 3000 }, async () => {
  const oldLoad = deferred(), newStarted = deferred(), events = [];
  const surface = { speech: null, frame: ["rest", 0], voices: [] };
  let disposed = 0;
  const shared = {
    onSpeech(value) { surface.speech = value?.sequence ?? null; events.push("speech"); },
    onFrame(shape, level) { surface.frame = [shape, level]; events.push("frame"); },
    onVoices(value) { surface.voices = Array.from(value, voice => voice.message.sequence); events.push("voices"); },
  };
  const old = conversationFixture({ ...shared, mixer: { dispose() { disposed++; } } }, {
    async loadRun() { return oldLoad.promise; }, // Intentionally ignores AbortSignal.
  });
  const previous = old.start();
  old.controller.abort(new DOMException("Replaced while loading", "AbortError"));
  const disposedAtStop = disposed, cleanupsAtStop = events.length;
  const next = conversationFixture({ ...shared, maxTurns: 1 }, {
    async loadRun() { return threeRun(1, "completed"); },
    async playSpeech(value, turn, response, callbacks) {
      const stopped = new Promise((resolve, reject) => callbacks.signal.addEventListener("abort", () => reject(callbacks.signal.reason), { once: true }));
      callbacks.onStart(); callbacks.onFrame("a", .7); newStarted.resolve();
      await stopped;
    },
  });
  const replacement = next.start(); await newStarted.promise;
  const replacementSurface = structuredClone(surface), replacementEvents = events.length;
  oldLoad.resolve(threeRun());
  await assert.rejects(previous, error => error.name === "AbortError"); await flush();
  assert.deepEqual(surface, replacementSurface, "the old load's late finally must not reset the speaking replacement");
  assert.equal(events.length, replacementEvents, "the old cleanup must not publish a second time");
  assert.equal(disposedAtStop, 1, "Stop releases the mixer synchronously even when loading ignores abort");
  assert.equal(cleanupsAtStop, 3, "Stop emits one immediate speech/frame/voice reset");
  assert.equal(disposed, 1); assert.equal(old.state.advance, 0); assert.deepEqual(old.state.prepared, []);
  next.controller.abort(new DOMException("Finished replacement test", "AbortError"));
  await assert.rejects(replacement, error => error.name === "AbortError");
});

test("the shared measured programme clock survives a new voice-local zero during an interruption and holds with suspended audio", { timeout: 3000 }, async () => {
  const f = overlappingConversation(), context = { currentTime: 100 }, clocks = [], snapshots = [];
  f.options.audioContext = context;
  f.options.onProgrammeTime = seconds => clocks.push(seconds);
  f.options.onVoices = value => snapshots.push(Array.from(value, voice => ({ sequence: voice.message.sequence, programmeSeconds: voice.programmeSeconds, local: voice.progress?.seconds })));
  const running = f.start(), first = await f.started[0].promise;
  context.currentTime = 100.1; first.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await f.prepared[1].promise; await flush();
  context.currentTime = 102.4; first.onProgress({ seconds: 2.4, bufferedSeconds: 3, complete: true });
  const second = await f.started[1].promise;
  context.currentTime = 102.5; second.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  const pair = snapshots.findLast(value => value.length === 2 && value[1].local === .1);
  assert.deepEqual(pair.map(voice => voice.programmeSeconds), [2.5, 2.5], "both audible voices use one AudioContext clock, not the new voice-local zero");
  second.onFrame("a", .5); second.onProgress({ seconds: .2, bufferedSeconds: 3, complete: true });
  assert.equal(clocks.at(-1), 2.5, "a suspended measured audio clock never advances from callbacks or wall time");
  first.onProgress({ seconds: 2.6, bufferedSeconds: 3, complete: true });
  assert.equal(clocks.at(-1), 2.5, "a late outgoing callback cannot replace the programme clock");
  f.ended[0].resolve(); f.ended[1].resolve();
  const third = await f.started[2].promise;
  context.currentTime = 103.2; third.onFrame("a", .4); f.ended[2].resolve();
  await running;
  assert.ok(clocks.every((value, index) => index === 0 || value >= clocks[index - 1]));
  assert.equal(snapshots.at(-1).length, 0); assert.ok(Math.abs(clocks.at(-1) - 3.2) < 1e-9);
  const count = clocks.length; context.currentTime = 200; await flush();
  assert.equal(clocks.length, count, "a completed or stopped player has no synthetic programme timer");
});

test("legacy playback ports without a real AudioContext clock do not invent programme seconds", async () => {
  const clocks = [], snapshots = [], f = fixture({ maxTurns: 2, onProgrammeTime: seconds => clocks.push(seconds), onVoices: voices => snapshots.push(voices) });
  await f.start();
  assert.deepEqual(clocks, []);
  assert.ok(snapshots.flat().every(voice => voice.programmeSeconds === undefined));
});

test("zero overlap keeps every voice sequential even when planned interruptions are heated", { timeout: 3000 }, async () => {
  const f = overlappingConversation(0), running = f.start();
  const first = await f.started[0].promise;
  first.onProgress({ seconds: 2.9, bufferedSeconds: 3, complete: true });
  await f.prepared[1].promise; await flush();
  assert.deepEqual(f.state.played, [1]); f.ended[0].resolve();
  const second = await f.started[1].promise;
  second.onProgress({ seconds: 2.9, bufferedSeconds: 3, complete: true });
  await f.prepared[2].promise; await flush();
  assert.deepEqual(f.state.played, [1, 2]); f.ended[1].resolve();
  await f.started[2].promise; f.ended[2].resolve();
  await running; assert.equal(f.maximum(), 1); assert.equal(f.active.size, 0);
});

test("Stop during a configured interruption cancels both audible voices and never starts the buffered third", { timeout: 3000 }, async () => {
  const f = overlappingConversation(), running = f.start();
  const first = await f.started[0].promise;
  first.onProgress({ seconds: 2.4, bufferedSeconds: 3, complete: true });
  const second = await f.started[1].promise;
  second.onProgress({ seconds: .1, bufferedSeconds: 3, complete: true });
  await f.prepared[2].promise; await flush();
  assert.deepEqual([...f.active], [1, 2]);
  f.controller.abort(new DOMException("Stopped overlapping voices", "AbortError"));
  await assert.rejects(running, error => error.name === "AbortError"); await flush();
  assert.equal(f.active.size, 0); assert.equal(f.maximum(), 2);
  assert.deepEqual(f.state.played, [1, 2]); assert.deepEqual(f.heard, []);
  assert.deepEqual(f.snapshots.at(-1), []); assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

test("Studio conversation requires explicit bounded duration/turn limits and retains the rehearsal's smaller fixed scope", async () => {
  for (const changes of [{ maxTurns: 0 }, { maxTurns: 61 }, { maxTurns: 1.5 }, { maxDurationSeconds: undefined },
    { maxDurationSeconds: 29 }, { maxDurationSeconds: 1201 }, { maxDurationSeconds: NaN }, { maxDurationSeconds: Infinity }]) {
    const f = conversationFixture(changes);
    await assert.rejects(f.start(), /Invalid conversation limits/u);
    assert.deepEqual(f.state.trace, []); assert.equal(f.state.advance, 0); assert.deepEqual(f.state.played, []);
  }
  for (const snapshot of [undefined,
    { ...threeRun().talkSnapshot, participants: [{ kind: "ai" }] },
    { ...threeRun().talkSnapshot, participants: Array.from({ length: 4 }, () => ({ kind: "ai" })) },
    { ...threeRun().talkSnapshot, participants: [{ kind: "ai" }, { kind: "human" }] },
    { ...threeRun().talkSnapshot, moderator: { kind: "human" } },
    { ...threeRun().talkSnapshot, moderator: { kind: "ai" } }]) {
    const f = conversationFixture({}, { async loadRun() { return { ...threeRun(), talkSnapshot: snapshot }; } });
    await assert.rejects(f.start(), /two or three AI participants and no additional moderator/u);
    assert.equal(f.state.advance, 0); assert.deepEqual(f.state.prepared, []); assert.equal(f.state.ready, 0);
  }
  const extended = conversationFixture();
  await extended.start();
  assert.equal(extended.state.advance, 16); assert.equal(extended.state.played.length, 16);
  assert.equal(wallTimeouts.at(-1), 1_200_000);
  const ceiling = conversationFixture({ maxTurns: 60, maxDurationSeconds: 1200 });
  await ceiling.start();
  assert.equal(ceiling.state.advance, 60); assert.equal(ceiling.state.played.length, 60, "the explicit cap must not prepare a 61st turn");
  const two = fixture({ maxTurns: 2, maxDurationSeconds: 30 });
  await runPodcastConversation(two.options, two.ports); assert.deepEqual(two.state.played, [1, 2]);
  const legacy = fixture({ maxDurationSeconds: 1200 }, { async loadRun() { return { ...run(), estimatedAirtimeSeconds: 120 }; } });
  await legacy.start();
  assert.equal(legacy.state.advance, 0, "extra JS properties cannot enlarge the rehearsal's 120-second allowance");
  assert.equal(wallTimeouts.at(-1), 240_000);
});

test("live playback hears the last reply and its closing once when speech reaches the target", async () => {
  for (const seconds of [60, 63]) {
    const heard = [];
    const episode = { ...run(2), maxTurns: 2, targetDurationMinutes: 1, estimatedAirtimeSeconds: seconds, phase: "closing" };
    const f = conversationFixture({ maxTurns: 3, maxDurationSeconds: 1200, afterSequence: 1, onHeard: n => heard.push(n) }, {
      async loadRun() { return episode; },
      async advance() {
        f.state.advance++;
        return { ...episode, status: "completed", phase: "completed", estimatedAirtimeSeconds: seconds + 9,
          messages: [...episode.messages, { ...message(3), intent: "closing" }] };
      },
    });
    const final = await f.start();
    assert.equal(final.status, "completed");
    assert.equal(f.state.advance, 1);
    assert.deepEqual(f.state.prepared, [2, 3]);
    assert.deepEqual(heard, [2, 3]);
  }
});

test("a live speech target allows no extra discussion and never relaxes explicit transport limits", async () => {
  for (const [phase, seconds, maxTurns, maxDurationSeconds] of [
    ["discussion", 60, 3, 1200], ["closing", 60, 2, 1200],
    ["closing", 60, 3, 60], ["closing", 1200, 3, 1200],
  ]) {
    const f = conversationFixture({ maxTurns, maxDurationSeconds, afterSequence: 2 }, {
      async loadRun() {
        return { ...run(2), phase, targetDurationMinutes: 1, estimatedAirtimeSeconds: seconds };
      },
    });
    await f.start();
    assert.equal(f.state.advance, 0);
    assert.deepEqual(f.state.prepared, []);
    assert.deepEqual(f.state.played, []);
  }
});

test("three Studio AI participants retain provider choices, all speak, and use distinct mixer channels 0/1/2", async () => {
  const channels = [], heard = [], voices = [], modelByVoice = [], disposed = [];
  const mixer = { start(index) { channels.push(["start", index]); }, input(index) { channels.push(["input", index]); return { channel: index }; },
    end(index) { channels.push(["end", index]); }, dispose() { disposed.push(true); } };
  const f = conversationFixture({ maxTurns: 3, mixer, onHeard: sequence => heard.push(sequence), onVoices: value => voices.push(value.map(voice => voice.message.participantIndex)) }, {
    async prepareSpeech(value, turn) {
      modelByVoice.push(value.talkSnapshot.participants[turn.participantIndex].modelOverride);
      return new Response('{"done":true}\n');
    },
    async playSpeech(value, turn, response, callbacks) {
      assert.equal(callbacks.destination.channel, turn.participantIndex);
      assert.equal(value.talkSnapshot.participants[turn.participantIndex].name, turn.speakerName);
      f.state.played.push(turn.sequence); callbacks.onStart(); callbacks.onFrame("a", .5);
    },
  });
  const result = await f.start();
  assert.deepEqual(f.state.played, [1, 2, 3]); assert.deepEqual(heard, [1, 2, 3]);
  assert.deepEqual(modelByVoice, ["openai-default", "claude-default", "gemini-default"]);
  assert.deepEqual(channels.filter(([kind]) => kind === "start").map(([, index]) => index), [0, 1, 2]);
  assert.equal(result.talkSnapshot.participants[2].modelOverride, "gemini-default");
  assert.equal(voices.at(-1).length, 0); assert.equal(disposed.length, 1);
});

test("Studio resume consumes stored unheard turns without regeneration and advances only beyond the saved transcript", async () => {
  const heard = [], f = conversationFixture({ maxTurns: 10, afterSequence: 7, onHeard: sequence => heard.push(sequence) }, {
    async loadRun() { return threeRun(9); },
    async advance() { f.state.advance++; return threeRun(10, "completed"); },
  });
  await f.start();
  assert.deepEqual(f.state.played, [8, 9, 10]); assert.deepEqual(heard, [8, 9, 10]);
  assert.equal(f.state.advance, 1);
  const heardAll = conversationFixture({ afterSequence: 10 }, { async loadRun() { return threeRun(10, "completed"); } });
  await heardAll.start(); assert.equal(heardAll.state.advance, 0); assert.deepEqual(heardAll.state.played, []);
});

test("stopping Studio cancels the active voice and next generation and leaves no audible channels or later playback", { timeout: 3000 }, async () => {
  const started = deferred(), ahead = deferred();
  let active = false, advancing = false, cancelled = false;
  const voices = [], heard = [], ended = [], disposed = [];
  const f = conversationFixture({ onVoices: value => voices.push(value), onHeard: sequence => heard.push(sequence),
    mixer: { start() {}, input() { return {}; }, end(index) { ended.push(index); }, dispose() { disposed.push(true); } } }, {
    async advance(_id, signal) {
      f.state.advance++;
      if (f.state.advance === 1) return threeRun(1);
      advancing = true; ahead.resolve();
      try { await new Promise((resolve, reject) => signal.addEventListener("abort", () => { cancelled = true; reject(signal.reason); }, { once: true })); }
      finally { advancing = false; }
    },
    async playSpeech(value, turn, response, callbacks) {
      active = true; f.state.played.push(turn.sequence); started.resolve(callbacks);
      try { await new Promise((resolve, reject) => callbacks.signal.addEventListener("abort", () => reject(callbacks.signal.reason), { once: true })); }
      finally { active = false; }
    },
  });
  const result = f.start();
  (await started.promise).onStart(); await ahead.promise;
  f.controller.abort(new DOMException("Operator stopped Studio", "AbortError"));
  await assert.rejects(result, error => error.name === "AbortError"); await flush();
  assert.equal(active, false); assert.equal(advancing, false); assert.equal(cancelled, true);
  assert.deepEqual(heard, []); assert.deepEqual(f.state.played, [1]); assert.deepEqual(ended, [0]);
  assert.equal(voices.at(-1).length, 0); assert.equal(disposed.length, 1); assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

test("Studio preflight checks every selected provider before generation or speech and does not replace an unavailable Gemini", async () => {
  const f = conversationFixture({ maxTurns: 3 });
  delete f.ports.checkReady;
  networkHandler = async () => Response.json({ ai: { enabled: true, providers: { openai: true, claude: true, gemini: false } }, speech: { enabled: true, providers: { inworld: true } } });
  try {
    await assert.rejects(f.start(), /Activate the selected AI and voice services/u);
    assert.equal(f.state.advance, 0); assert.deepEqual(f.state.prepared, []);
    networkHandler = async () => Response.json({ ai: { enabled: true, providers: { openai: true, claude: true, gemini: true } }, speech: { enabled: true, providers: { inworld: true } } });
    await f.start(); assert.deepEqual(f.state.played, [1, 2, 3]);
  } finally { networkHandler = undefined; }
});

test("Studio disposes its mixer even when loading the session fails before the first turn", async () => {
  let disposed = 0;
  const f = conversationFixture({ mixer: { dispose() { disposed++; } } }, { async loadRun() { throw new Error("Session unavailable"); } });
  await assert.rejects(f.start(), /Session unavailable/u);
  assert.equal(disposed, 1); assert.equal(f.state.advance, 0); assert.deepEqual(f.state.played, []);
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});

for (const provider of ['claude', 'gemini']) {
  test(`two ${provider} speakers can converse when unused OpenAI is unavailable`, async () => {
    const castRun = count => {
      const value = run(count);
      value.talkSnapshot.participants = value.talkSnapshot.participants.slice(0, 2).map(person => ({ ...person, modelOverride: `${provider}-default` }));
      return value;
    };
    const f = conversationFixture({ maxTurns: 2 }, {
      async loadRun() { return castRun(0); },
      async advance() { f.state.advance++; return castRun(f.state.advance); },
    });
    delete f.ports.checkReady;
    networkHandler = async () => Response.json({ ai: { enabled: true, ready: false, providers: { openai: false, [provider]: true } }, speech: { enabled: true, providers: { inworld: true } } });
    try {
      await f.start();
      assert.deepEqual(f.state.played, [1, 2]);
    } finally { networkHandler = undefined; }
  });
}

test("next text is prepared early but the real per-run limiter permits TTS2 only after TTS1 HTTP completes", { timeout: 3000 }, async () => {
  const claim = createSpeechRequestLimiter(() => 0), firstStarted = deferred(), nextText = deferred(), secondSpeech = deferred();
  const finishFirst = deferred(), finishSecond = deferred(), secondStarted = deferred();
  const releases = new Map(), streams = new Map();
  let firstEnded = false, requests = 0;
  const f = conversationFixture({ maxTurns: 2 }, {
    async advance() {
      f.state.advance++;
      if (f.state.advance === 2) nextText.resolve();
      return threeRun(f.state.advance);
    },
    async prepareSpeech(value, turn) {
      requests++;
      const release = claim(`podcast:${value.id}`);
      if (!release) throw new Error("Voice busy (HTTP 429)");
      releases.set(turn.sequence, release);
      const response = new Response(new ReadableStream({ start(controller) { streams.set(turn.sequence, controller); }, cancel() { release(); } }));
      f.state.prepared.push(turn.sequence);
      if (turn.sequence === 2) secondSpeech.resolve();
      return response;
    },
    async playSpeech(value, turn, response, callbacks) {
      f.state.played.push(turn.sequence); callbacks.onStart();
      callbacks.onProgress({ seconds: .1, bufferedSeconds: .6, complete: false });
      if (turn.sequence === 1) {
        firstStarted.resolve(callbacks); await finishFirst.promise; firstEnded = true;
      } else { secondStarted.resolve(callbacks); await finishSecond.promise; }
    },
  });
  const running = f.start(), first = await firstStarted.promise;
  await nextText.promise; await flush();
  assert.equal(f.state.advance, 2, "the next LLM keeps working before the preceding HTTP body finishes");
  assert.equal(requests, 1, "TTS2 must not race the per-run request limiter");
  streams.get(1).close(); releases.get(1)();
  first.onProgress({ seconds: .4, bufferedSeconds: 3, complete: true });
  await secondSpeech.promise;
  assert.equal(firstEnded, false, "speech prefetch remains possible while the first voice is audible");
  assert.equal(requests, 2);
  finishFirst.resolve();
  const second = await secondStarted.promise;
  streams.get(2).close(); releases.get(2)(); second.onProgress({ seconds: .5, bufferedSeconds: 3, complete: true }); finishSecond.resolve();
  await running;
  assert.deepEqual(f.state.prepared, [1, 2]); assert.deepEqual(f.state.played, [1, 2]); assert.equal(requests, 2);
});

test("Stop while the next TTS waits for HTTP completion cancels that wait without a second provider request", { timeout: 3000 }, async () => {
  const claim = createSpeechRequestLimiter(() => 0), firstStarted = deferred(), nextText = deferred();
  let requests = 0, active = false;
  const f = conversationFixture({ maxTurns: 2 }, {
    async advance() { f.state.advance++; if (f.state.advance === 2) nextText.resolve(); return threeRun(f.state.advance); },
    async prepareSpeech(value, turn) {
      requests++;
      const release = claim(`podcast:${value.id}`);
      if (!release) throw new Error("Voice busy (HTTP 429)");
      f.state.prepared.push(turn.sequence);
      return new Response(new ReadableStream({ cancel() { release(); } }));
    },
    async playSpeech(value, turn, response, callbacks) {
      active = true; f.state.played.push(turn.sequence); callbacks.onStart();
      callbacks.onProgress({ seconds: .1, bufferedSeconds: .5, complete: false }); firstStarted.resolve();
      try { await new Promise((resolve, reject) => callbacks.signal.addEventListener("abort", () => reject(callbacks.signal.reason), { once: true })); }
      finally { active = false; await response.body.cancel(); }
    },
  });
  const running = f.start(); await firstStarted.promise; await nextText.promise; await flush();
  assert.equal(requests, 1); assert.equal(f.state.advance, 2);
  f.controller.abort(new DOMException("Stopped while TTS waits", "AbortError"));
  await assert.rejects(running, error => error.name === "AbortError"); await flush();
  assert.equal(active, false); assert.equal(requests, 1); assert.deepEqual(f.state.prepared, [1]); assert.deepEqual(f.state.played, [1]);
  assert.deepEqual(f.state.frames.at(-1), ["rest", 0]);
});
