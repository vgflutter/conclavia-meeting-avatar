import test from "node:test";
import assert from "node:assert/strict";
import mongoose, { Types } from "mongoose";
import { GET, POST } from "../../src/app/api/podcast/runs/[id]/script/route";
import { newPodcast } from "../../src/components/podcast/podcast-defaults";
import { bitcoinPodcastTemplate } from "../../src/lib/podcast/bitcoin-template";
import { editScript, parseScriptChange, regenerationContext, scriptAllowance } from "../../src/lib/podcast/editorial-script";
import { resolveMessagePerformance } from "../../src/lib/podcast/performance";
import { serializeTalkRun } from "../../src/lib/podcast/serialize-talk-run";
import { createInitialDiscussionState } from "../../src/lib/podcast/talk-director";
import { buildTurnPrompt } from "../../src/lib/podcast/talk-run-prompt";
import { validateTalkInput } from "../../src/lib/podcast/talk-validation";
import { TalkRunModel } from "../../src/models/PodcastRun";
import type { TalkResponse } from "../../src/types/podcast";
import type { PodcastScript } from "../../src/types/podcast-script";

const stamp = new Date("2026-12-14T07:45:00Z");
function fixture(count = 3) {
  const talk: TalkResponse = { ...bitcoinPodcastTemplate(), id: new Types.ObjectId().toString(),
    createdAt: stamp.toISOString(), updatedAt: stamp.toISOString() };
  talk.settings.productionMode = "editorial";
  talk.participants.forEach(p => { p.modelOverride = "openai-default"; });
  const state = createInitialDiscussionState(talk);
  state.conclusionReason = "DISCARDED_CONCLUSION";
  const record = new TalkRunModel({
    talkId: talk.id, status: "completed", phase: "completed", maxTurns: 12, talkSnapshot: talk,
    discussionState: state, createdAt: stamp, updatedAt: stamp, startedAt: stamp,
    messages: Array.from({ length: count }, (_, i) => {
      const text = `Originale ${i + 1}.`;
      return { participantIndex: i % 3, speakerName: talk.participants[i % 3].name,
        speakerRole: talk.participants[i % 3].role, speakerType: "participant",
        sequence: i + 1, content: text, createdAt: stamp, threadLabel: "Lavoro", provider: "openai",
        model: "openai-default", providerModel: "recorded-model", inputTokens: 750, outputTokens: 45,
        performance: { version: 1, source: "ai", sentences: [
          { text, mood: "doubt", intensity: .5, listenerMood: "curiosity", listenerIntensity: .34, gestureWord: "Originale" },
        ] } };
    }),
  });
  const run = serializeTalkRun(record);
  const script: PodcastScript = { revision: 0, approved: false, messages: run.messages, remainingRegenerations: 14 };
  return { talk, run, record, script };
}

test("reorder, insert, delete and edit the cut without changing the session or inventing new model receipts", () => {
  const { talk, run, record, script } = fixture();
  const original = structuredClone(run.messages);
  const cut = editScript(talk, script, [
    { sequence: 3, participantIndex: 2, content: "Originale 3." },
    { participantIndex: 0, content: "Prima frase. Seconda frase?", mood: "curiosity" },
    { sequence: 2, participantIndex: 1, content: "Adesso la scelta è tua.", mood: "agreement" },
  ]);
  assert.deepEqual(run.messages, original);
  assert.deepEqual(cut.map(row => row.sequence), [1, 2, 3]);
  assert.deepEqual(cut.map(row => row.speakerName), ["Nico", "Alex", "Lia"]);
  assert.equal(cut[0].providerModel, "recorded-model");
  assert.deepEqual(cut[0].performance, original[2].performance);
  assert.equal(cut[1].providerModel, undefined);
  assert.equal(cut[2].inputTokens, undefined);
  assert.equal(cut[2].performance?.sentences[0].gestureWord, undefined);
  assert.deepEqual(resolveMessagePerformance(cut[1])?.sentences.map(s => s.mood), ["curiosity", "curiosity"]);
  assert.equal(resolveMessagePerformance(cut[2])?.sentences[0].mood, "agreement");
  const saved = new TalkRunModel({ ...record.toObject(), editorialScript: {
    revision: 1, approved: true, approvedAt: stamp, messages: cut,
  } });
  assert.equal(saved.validateSync(), undefined);
  assert.equal(saved.editorialScript?.messages[2].content, "Adesso la scelta è tua.");
  assert.deepEqual(serializeTalkRun(saved).messages, original);
});

test("regenerating one slot rebuilds memory from every edited line before that slot only", () => {
  const { talk, run, script } = fixture(13);
  const lines = script.messages.map(({ participantIndex, sequence, content }) => ({
    participantIndex: participantIndex!, sequence, content: sequence === 1 ? "Quanto tempo si risparmia?" : content,
  }));
  const messages = editScript(talk, script, lines);
  const { context, plan } = regenerationContext(talk, run, messages, 12);
  assert.equal(context.messages.length, 11);
  assert.equal(plan.speakerName, "Nico");
  assert.equal(plan.targetSpeakerName, "Lia");
  assert.ok(context.discussionState.openQuestions.includes("Quanto tempo si risparmia?"));
  const prompt = buildTurnPrompt(talk, context, plan);
  for (const m of messages.slice(0, 11)) assert.ok(prompt.input.includes(m.content), m.content);
  assert.doesNotMatch(JSON.stringify(prompt), /Originale (?:1|12|13)\.|DISCARDED_CONCLUSION/);
  assert.throws(() => regenerationContext(talk, run, messages, 14));
  assert.equal(scriptAllowance(10, 11), 1);
  assert.equal(scriptAllowance(10, 12), 0);
});

test("Alex and Lia regenerate against the edited order, current objective and actual last line", () => {
  const validated = validateTalkInput(newPodcast());
  assert.ok(validated.success);
  const { talk, run, script } = fixture(2);
  Object.assign(talk, validated.data);
  assert.deepEqual(talk.participants.map(p => p.name), ["Alex", "Lia"]);
  Object.assign(script.messages[0], { intent: "challenge", targetSpeakerName: "DELETED_SPEAKER",
    threadLabel: "DELETED_TOPIC", arcPhase: "examination" });
  Object.assign(script.messages[1], { intent: "closing", arcPhase: "conclusion", threadLabel: "DELETED_TOPIC" });
  const cut = editScript(talk, script, [
    { sequence: 2, participantIndex: 1, content: "Originale 2." },
    { sequence: 1, participantIndex: 0, content: "Originale 1." },
    { participantIndex: 1, content: "Riepilogo da riscrivere." },
  ]);
  const first = regenerationContext(talk, run, cut, 1);
  assert.equal(first.plan.intent, "argument");
  assert.equal(first.plan.arcPhase, "positions");
  assert.equal(first.context.messages.length, 0);
  const middle = regenerationContext(talk, run, cut, 2);
  assert.equal(middle.plan.targetSpeakerName, "Lia");
  assert.equal(middle.context.discussionState.conclusionReadiness, "developing");
  assert.match(middle.context.discussionState.phaseObjective, /Mettere le tesi centrali/);
  const { context, plan } = regenerationContext(talk, run, cut, 3);
  assert.equal(plan.intent, "closing");
  assert.equal(context.phase, "closing");
  assert.equal(context.discussionState.arcPhase, "conclusion");
  assert.equal(context.discussionState.conclusionReadiness, "ready");
  const prompt = buildTurnPrompt(talk, context, plan);
  assert.match(prompt.input, /Stabilire cosa è emerso/);
  assert.match(prompt.input, /Lia: Originale 2\.\n\[2\] Alex → Lia: Originale 1\./);
  assert.doesNotMatch(JSON.stringify(prompt), /DELETED_|DISCARDED_|posizioni iniziali|Riepilogo da riscrivere/);
  assert.equal(cut[1].targetSpeakerName, "DELETED_SPEAKER");
});

test("script requests cannot spoof attribution, inject voice commands, duplicate or invent source lines", () => {
  const { talk, script } = fixture();
  const row = { sequence: 1, participantIndex: 0, content: "Nuovo testo." };
  const rows = Array.from({ length: 60 }, () => ({ participantIndex: 0, content: "Ciao." }));
  assert.doesNotThrow(() => parseScriptChange({ revision: 0, action: "save", lines: rows }));
  assert.throws(() => parseScriptChange({ revision: 0, action: "save", lines: [...rows, row] }));
  for (const lines of [[], [row, row], [{ ...row, provider: "openai" }], [{ ...row, mood: "angry" }],
    [{ ...row, content: " " }], [{ ...row, content: "a".repeat(2001) }], [{ ...row, sequence: -1 }]]) {
    assert.throws(() => parseScriptChange({ revision: 0, action: "approve", lines }));
  }
  assert.throws(() => parseScriptChange({ revision: 0, action: "regenerate", sequence: 1, model: "other" }));
  assert.throws(() => editScript(talk, script, [{ ...row, content: "[fake tag] ciao" }]));
  assert.throws(() => editScript(talk, script, [{ ...row, participantIndex: 9 }]));
  assert.throws(() => editScript(talk, script, [{ ...row, sequence: 99 }]));
  assert.throws(() => editScript(talk, script, [{ ...row, content: "Questa frase. ".repeat(30) }]));
});

test("the script route is private, versioned, limited to completed editorial runs and uses no TTS", async t => {
  // Keep mongoose validation and casting but replace the storage boundary.
  const { record } = fixture();
  const cache = (globalThis as typeof globalThis & { mongooseCache: { connection: typeof mongoose | null } }).mongooseCache;
  const previous = cache.connection;
  cache.connection = mongoose;
  t.after(() => { cache.connection = previous; });
  t.mock.method(TalkRunModel.collection, "findOne", async () => record.toObject());
  let matchedCount = 1;
  const writes: { $set: { editorialScript: unknown } }[] = [];
  t.mock.method(TalkRunModel.collection, "updateOne", async (_filter: object, update: { $set: { editorialScript: unknown } }) => {
    writes.push(update); return { matchedCount };
  });
  const fetcher = t.mock.method(globalThis, "fetch", () => { throw new Error("No providers"); });
  const context = { params: Promise.resolve({ id: record._id.toString() }) };
  const url = "http://localhost/api/podcast/runs/test/script";
  const submit = (input: unknown, origin = "http://localhost") => POST(new Request(url, {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(input),
  }), context);
  const body = { action: "approve", revision: 0, lines: [{ sequence: 1, participantIndex: 0, content: "Testo approvato." }] };
  assert.equal((await submit(body, "https://other.example")).status, 403);
  assert.equal((await submit({ ...body, revision: 1 })).status, 409);
  record.status = "idle";
  assert.equal((await submit(body)).status, 409);
  record.status = "completed";
  record.talkSnapshot!.settings.productionMode = "live";
  assert.equal((await submit(body)).status, 409);
  record.talkSnapshot!.settings.productionMode = "editorial";
  const initial = (await (await GET(new Request(url), context)).json()).script;
  assert.equal(initial.revision, 0);
  assert.equal(initial.approved, false);
  assert.equal(writes.length, 0);
  const unchanged = initial.messages.map(({ sequence, participantIndex, content }: PodcastScript["messages"][number]) =>
    ({ sequence, participantIndex, content }));
  assert.equal((await submit({ ...body, lines: unchanged })).status, 200);
  // Inspect the actual cast Mongo update, not just what the HTTP client receives.
  const saved = JSON.parse(JSON.stringify(writes[0].$set.editorialScript));
  assert.deepEqual(saved.messages, JSON.parse(JSON.stringify(record.messages)));
  assert.equal(saved.approved, true);
  const approved = await submit(body);
  assert.equal(approved.status, 200);
  const { script } = await approved.json();
  assert.equal(script.revision, 1);
  assert.equal(script.approved, true);
  assert.equal(script.messages[0].content, "Testo approvato.");
  matchedCount = 0;
  assert.equal((await submit(body)).status, 409);
  assert.equal(fetcher.mock.callCount(), 0);
});

test("regeneration reserves precisely one request before the synthetic provider, with a revision and usage receipt", async t => {
  const { record } = fixture();
  const cache = (globalThis as typeof globalThis & { mongooseCache: { connection: typeof mongoose | null } }).mongooseCache;
  const previous = cache.connection;
  cache.connection = mongoose;
  const env = process.env;
  process.env = { ...env, PODCAST_AI_ENABLED: "true", OPENAI_API_KEY: "synthetic-test-only" };
  t.after(() => { cache.connection = previous; process.env = env; });
  t.mock.method(TalkRunModel.collection, "findOne", async () => record.toObject());
  const calls: { filter: object; update: object }[] = [];
  let matchedCount = 1;
  t.mock.method(TalkRunModel.collection, "updateOne", async (filter: object, update: object) => {
    calls.push({ filter, update }); return { matchedCount };
  });
  let fail = false;
  const controller = new AbortController();
  let interrupt = false;
  const fetcher = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    assert.match(JSON.stringify(calls.at(-1)?.update), /"outcome":"uncertain"/);
    assert.match(String(init.body), /Originale 1\./);
    assert.doesNotMatch(String(init.body), /Originale [23]\./);
    if (interrupt) { controller.abort(); throw controller.signal.reason; }
    if (fail) throw new TypeError("fetch failed");
    return Response.json({
      model: "mock-editor-model", status: "completed", usage: { input_tokens: 310, output_tokens: 67 },
      output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({
        sentences: [{ text: "La risposta aggiornata.", mood: "agreement", intensity: .7,
          listenerMood: "curiosity", listenerIntensity: .6 }],
      }) }] }],
    });
  });
  const submit = (signal?: AbortSignal) => POST(new Request("http://localhost/api/podcast/runs/test/script", {
    signal,
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "regenerate", revision: 0, sequence: 2 }),
  }), { params: Promise.resolve({ id: record._id.toString() }) });
  const response = await submit();
  assert.equal(response.status, 200);
  const { script } = await response.json();
  assert.equal(script.approved, false);
  assert.equal(script.revision, 1);
  assert.equal(script.remainingRegenerations, 13);
  assert.deepEqual(script.messages.map((row: { content: string }) => row.content),
    ["Originale 1.", "La risposta aggiornata.", "Originale 3."]);
  assert.equal(fetcher.mock.callCount(), 1);
  assert.equal(calls.length, 2);
  assert.match(JSON.stringify(calls[0].filter), /editorialScript.revision/);
  assert.match(JSON.stringify(calls[0].filter), /finishedAt/);
  assert.match(JSON.stringify(calls[1].filter), /scriptAttempts.0.token/);
  assert.match(JSON.stringify(calls[1].update), /"scriptAttempts.0.outputTokens":67/);
  matchedCount = 0;
  assert.equal((await submit()).status, 409);
  assert.equal(fetcher.mock.callCount(), 1);
  matchedCount = 1; fail = true;
  assert.equal((await submit()).status, 502);
  assert.equal(fetcher.mock.callCount(), 2);
  assert.match(JSON.stringify(calls.at(-1)?.update), /"scriptAttempts.0.outcome":"uncertain"/);
  assert.doesNotMatch(JSON.stringify(calls.at(-1)?.update), /editorialScript/);
  interrupt = true;
  assert.equal((await submit(controller.signal)).status, 499);
  assert.equal(fetcher.mock.callCount(), 3);
  assert.match(JSON.stringify(calls.at(-1)?.update), /"scriptAttempts.0.outcome":"uncertain"/);
  assert.doesNotMatch(JSON.stringify(calls.at(-1)?.update), /editorialScript/);
  record.scriptAttempts = Array.from({length: 14}, () => ({
    token: "x", revision: 0, sequence: 2, startedAt: stamp, outcome: "uncertain", model: "openai-default",
  }));
  assert.equal((await submit()).status, 429);
  assert.equal(fetcher.mock.callCount(), 3);
});
