import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Buffer } from "node:buffer";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { require as requireTs } from "tsx/cjs/api";

const nativeRequire = createRequire(import.meta.url);
const sharedPerformance = requireTs("@conclavia/avatar-kit/performance", import.meta.url);

/** Execute real recovered TS modules with explicit boundaries; never load env or a DB. */
function loader({ overrides = {}, env = {}, fetcher = () => { throw new Error("Unstubbed network"); } } = {}) {
  const cache = new Map();
  function load(name) {
    if (Object.hasOwn(overrides, name)) return overrides[name];
    if (name === "server-only") return {};
    if (name === "@conclavia/avatar-kit/performance") return sharedPerformance;
    if (!name.startsWith("@/") && !name.startsWith("@conclavia/avatar-kit/")) return nativeRequire(name);
    const base = name.startsWith("@/")
      ? resolve("src", name.slice(2))
      : resolve("../conclavia-avatar-kit/src", name.slice("@conclavia/avatar-kit/".length));
    // Match the application's file-before-index resolution on a clean checkout.
    const path = ts.sys.fileExists(base + ".ts") ? base + ".ts" : resolve(base, "index.ts");
    if (cache.has(path)) return cache.get(path).exports;
    const testModule = { exports: {} };
    cache.set(path, testModule);
    const compiled = ts.transpileModule(readFileSync(path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const localRequire = dependency => dependency.startsWith(".")
      ? load(name.slice(0, name.lastIndexOf("/") + 1) + dependency.replace(/^\.\//, ""))
      : load(dependency);
    runInNewContext(compiled, { module: testModule, exports: testModule.exports, require: localRequire,
      process: { env }, console, fetch: fetcher, Buffer, AbortController, AbortSignal, DOMException, TextDecoder, TextEncoder, Response, ReadableStream, setTimeout,
    }, { filename: path });
    return testModule.exports;
  }
  return load;
}

function fixture(count = 3) {
  return {
    id: "abc", title: "Due punti di vista", topic: "AI nel lavoro", centralQuestion: "Chi decide quando fidarsi?",
    editorialInstructions: "Chiedi esempi concreti e ascolta l'ospite.", language: "it", status: "ready",
    participants: Array.from({ length: count }, (_, index) => ({
      kind: index === 2 ? "human" : "ai", sex: index % 2 ? "female" : "male",
      name: `Persona ${index}`, role: index === 2 ? "Ospite reale" : "Conduttore", perspectiveMode: "custom",
      perspectivePrompt: `PRIVATE_POSITION_${index}`, speakingStylePrompt: `PRIVATE_VOICE_${index}`, personalityPrompt: `PRIVATE_PERSONALITY_${index}`,
      goals: `PRIVATE_GOAL_${index}`, assertiveness: 50, patience: 60, interruptiveness: 20, baselineTension: 20,
    })),
    moderator: { kind: "none", style: "neutral", canInterrupt: true, manageTime: true, summarizeAtEnd: true },
    settings: { maxTurns: 20, targetDurationMinutes: 5, videoMode: "cartoon", studioTheme: "clean-line", defaultModel: "openai-default", allowInterruptions: false, pace: "balanced" },
    createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(),
  };
}

function runFixture(talk, director) {
  return { id: "run", talkId: talk.id, status: "idle", phase: "discussion", participantTurnCount: 0,
    maxTurns: talk.settings.maxTurns, targetDurationMinutes: 5, estimatedAirtimeSeconds: 0, nextParticipantIndex: 0,
    hasPreparedTurn: false, discussionState: director.createInitialDiscussionState(talk), messages: [],
    startedAt: new Date(0).toISOString(), createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
}

const load = loader();
const validation = load("@/lib/podcast/talk-validation");
const director = load("@/lib/podcast/talk-director");
const prompt = load("@/lib/podcast/talk-run-prompt");
const performance = load("@/lib/podcast/performance");

function acting(text, changes = {}) {
  return { text, mood: "curiosity", intensity: 0.55, listenerMood: "attention", listenerIntensity: 0.3, ...changes };
}

test("structured spoken sentences preserve accents, punctuation and acting with complete sentence coverage", () => {
  const result = performance.parseGeneratedPerformance({ sentences: [
    acting("È una scelta interessante.\nQuale prova ti convincerebbe?"),
    acting("Capisco il dubbio.", { mood: "empathy", listenerMood: "doubt", intensity: 0.4 }),
  ] });
  assert.equal(result.content, "È una scelta interessante. Quale prova ti convincerebbe? Capisco il dubbio.");
  assert.equal(result.performance.version, 1);
  assert.equal(result.performance.source, "ai");
  assert.equal(result.performance.sentences.length, 3);
  assert.equal(result.performance.sentences[1].mood, "curiosity");
  assert.equal(result.performance.sentences[2].listenerMood, "doubt");
  assert.equal(result.content, result.performance.sentences.map(sentence => sentence.text).join(" "));
});

test("malformed or excessive performance never reaches spoken text", () => {
  const invalid = [
    null, [], {}, { sentences: [] }, { sentences: [acting(" ")] },
    { sentences: [acting("Ok.", { mood: "angry" })] },
    { sentences: [acting("Ok.", { intensity: "0.5" })] },
    { sentences: [acting("Ok.", { intensity: NaN })] },
    { sentences: [acting("Ok.", { listenerIntensity: Infinity })] },
    { sentences: [acting("Ok.", { intensity: -0.01 })] },
    { sentences: [acting("Ok.", { listenerIntensity: 1.01 })] },
    { sentences: [acting("Ok.", { listenerMood: null })] },
    { sentences: [acting("Ok.", { extra: "not allowed" })] },
    { sentences: [acting("Ok.")], content: "Unannotated speech must not leak." },
    { sentences: [acting("a".repeat(1601))] },
    { sentences: [acting("a".repeat(1100)), acting("b".repeat(1100))] },
    { sentences: Array.from({ length: 25 }, () => acting("Ok.")) },
    { sentences: [acting(Array.from({ length: 25 }, () => "Ok.").join(" "))] },
    { sentences: [acting("Bad\u0000text")] },
  ];
  for (const value of invalid) assert.throws(() => performance.parseGeneratedPerformance(value), /Invalid podcast performance/u);
});

test("legacy AI gets explicitly neutral sentence directions while humans never get inferred moods", () => {
  const legacy = performance.resolveMessagePerformance({ origin: "ai", content: "Non sono sicuro. Cosa proponi?" });
  assert.equal(legacy.source, "legacy");
  assert.equal(legacy.sentences.length, 2);
  assert.ok(legacy.sentences.every(sentence => sentence.mood === "attention" && sentence.listenerMood === "attention"));
  const annotated = performance.parseGeneratedPerformance({ sentences: [acting("Sono d'accordo.", { mood: "agreement" })] });
  assert.equal(performance.resolveMessagePerformance({ origin: "ai", ...annotated }).source, "ai");
  const mismatched = performance.resolveMessagePerformance({ origin: "ai", content: "Altro testo.", performance: annotated.performance });
  assert.equal(mismatched.source, "legacy");
  assert.equal(mismatched.sentences[0].text, "Altro testo.");
  assert.equal(performance.resolveMessagePerformance({ origin: "human", ...annotated }), undefined);
  assert.equal(performance.resolveMessagePerformance({ content: "La mia opinione." }), undefined);
  const exact = "La prima frase.\n\nLa  seconda frase.";
  const unmodified = performance.resolveMessagePerformance({ origin: "ai", content: exact });
  assert.equal(unmodified.source, "legacy");
  assert.equal(unmodified.sentences.map(sentence => sentence.text).join(" "), exact);
});

test("performance schema and prompt keep all eight emotions bounded to fictional avatars", () => {
  const schema = performance.TURN_PERFORMANCE_SCHEMA;
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.properties.sentences.items.additionalProperties, false);
  assert.equal(schema.properties.sentences.items.properties.mood.enum.length, 8);
  const { properties, required } = schema.properties.sentences.items;
  assert.deepEqual([...required], Object.keys(properties));
  assert.deepEqual([...properties.intent.enum], [...sharedPerformance.performanceIntents]);
  assert.deepEqual([...properties.nuance.enum], [...sharedPerformance.performanceNuances]);
  assert.deepEqual([...properties.listenerNuance.enum], [...sharedPerformance.performanceNuances]);
  assert.deepEqual([...properties.itemCount.enum], [0, 2, 3]);
  assert.equal(properties.gestureWord.maxLength, 40);
  const talk = fixture(), run = runFixture(talk, director);
  const built = prompt.buildTurnPrompt(talk, run, director.chooseNextTurn(talk, run));
  assert.match(built.instructions, /Every spoken sentence must have its acting directions/u);
  assert.match(built.instructions, /Never infer or prescribe the real human guest's emotions/u);
  for (const field of ["intent", "nuance", "listenerNuance", "gestureWord", "itemCount"])
    assert.ok(built.instructions.includes(field));
});

test("the shared performance engine binds a literal emphasis to only its own sentence", () => {
  const hints = { intent: "contrast", nuance: "focused", listenerNuance: "reflective", gestureWord: "due scelte", itemCount: 2 };
  const text = "Proviamo a capirci. Qui ci sono due scelte, aspettare o partire.";
  const parsed = performance.parseGeneratedPerformance({ sentences: [acting(text, hints)] });
  assert.equal(parsed.content, text);
  const [first, second] = parsed.performance.sentences;
  assert.equal(first.nuance, "focused");
  assert.equal(first.listenerNuance, "reflective");
  assert.equal(first.gestureWord, undefined);
  assert.equal(first.itemCount, undefined);
  assert.equal(second.intent, "contrast");
  assert.equal(second.gestureWord, "due scelte");
  assert.equal(second.itemCount, 2);
  const stored = performance.resolveMessagePerformance({ origin: "ai", ...parsed });
  assert.deepEqual(stored, parsed.performance);
  assert.equal(performance.resolveMessagePerformance({ origin: "human", ...parsed }), undefined);
  for (const gestureWord of ["scelte", "altrove", ""]) {
    const spoken = "Ci sono due scelte e altre due scelte.";
    const sanitized = performance.parseGeneratedPerformance({ sentences: [
      acting(spoken, { ...hints, intent: "point-down", gestureWord, listenerNuance: "injected" }),
    ] }).performance.sentences[0];
    assert.equal(sanitized.text, spoken);
    assert.equal(sanitized.mood, "curiosity");
    assert.equal(sanitized.nuance, "focused");
    for (const key of ["gestureWord", "itemCount", "intent", "listenerNuance"]) assert.equal(sanitized[key], undefined);
  }
});

test("podcast accepts 2–5 participants, preserves human identity and central question", () => {
  for (const count of [2, 3, 4, 5]) {
    const result = validation.validateTalkInput(fixture(count));
    assert.equal(result.success, true, JSON.stringify(result));
    assert.equal(result.data.participants.length, count);
    assert.equal(result.data.centralQuestion, "Chi decide quando fidarsi?");
    if (count >= 3) assert.equal(result.data.participants[2].kind, "human");
  }
  for (const count of [0, 1, 6]) assert.equal(validation.validateTalkInput(fixture(count)).success, false);
});

test("podcast settings accept four canonical compositions and default legacy records to the shared studio", () => {
  const legacy = validation.validateTalkInput(fixture());
  assert.equal(legacy.success, true);
  assert.equal(legacy.data.settings.studioLayout, "studio");
  for (const studioLayout of ["studio", "speaker", "table", "lounge"]) {
    const talk = fixture(); talk.settings.studioLayout = studioLayout;
    const result = validation.validateTalkInput(talk);
    assert.equal(result.success, true, JSON.stringify(result));
    assert.equal(result.data.settings.studioLayout, studioLayout);
    assert.equal(result.data.settings.studioTheme, "clean-line", "composition is independent of the art style");
    assert.equal(result.data.participants[2].kind, "human");
  }
  for (const studioLayout of ["unknown", "", null, 0, {}, ["studio"]]) {
    const talk = fixture(); talk.settings.studioLayout = studioLayout;
    const result = validation.validateTalkInput(talk);
    assert.equal(result.success, false);
    assert.ok(result.issues.some(issue => issue.startsWith("settings.studioLayout")));
  }
});

test("Mongoose round trips studio composition and serialized run snapshots keep their original staging", () => {
  const { Types } = nativeRequire("mongoose");
  const { TalkModel } = load("@/models/PodcastTalk");
  const { TalkRunModel } = load("@/models/PodcastRun");
  const { serializeTalk } = load("@/lib/podcast/serialize-talk");
  const { serializeTalkRun } = load("@/lib/podcast/serialize-talk-run");
  for (const studioLayout of ["studio", "speaker", "table", "lounge"]) {
    const input = fixture(); input.settings.studioLayout = studioLayout;
    const document = new TalkModel({ ...input, createdAt: new Date(0), updatedAt: new Date(0) });
    assert.equal(document.validateSync(), undefined);
    const reloaded = TalkModel.hydrate(document.toObject());
    const snapshot = serializeTalk(reloaded);
    assert.equal(snapshot.settings.studioLayout, studioLayout);
    const run = new TalkRunModel({ ...runFixture(snapshot, director), talkId: new Types.ObjectId(),
      talkSnapshot: snapshot, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
    reloaded.settings.studioLayout = studioLayout === "studio" ? "lounge" : "studio";
    const response = serializeTalkRun(run);
    assert.equal(response.talkSnapshot.settings.studioLayout, studioLayout, "later episode edits do not alter the run's snapshot");
    response.talkSnapshot.settings.studioLayout = "table";
    assert.equal(run.talkSnapshot.settings.studioLayout, studioLayout, "serialized snapshots never mutate stored staging");
  }
  const legacy = fixture();
  const document = new TalkModel({ ...legacy, createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(document.settings.studioLayout, "studio");
  const raw = document.toObject(); delete raw.settings.studioLayout;
  assert.equal(serializeTalk(TalkModel.hydrate(raw)).settings.studioLayout, "studio");
  document.settings.studioLayout = "unknown";
  assert.ok(document.validateSync()?.errors["settings.studioLayout"]);
  const legacyRun = new TalkRunModel({ ...runFixture(legacy, director), talkId: new Types.ObjectId(),
    talkSnapshot: legacy, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(serializeTalkRun(legacyRun).talkSnapshot.settings.studioLayout, "studio");
  assert.equal(legacyRun.talkSnapshot.settings.studioLayout, undefined, "read compatibility does not rewrite old database snapshots");
});

test("ten animated directions, three casts and optional guest staging validate and persist independently", () => {
  const { TalkModel } = load("@/models/PodcastTalk");
  const { TalkRunModel } = load("@/models/PodcastRun");
  const { Types } = nativeRequire("mongoose");
  const { serializeTalk } = load("@/lib/podcast/serialize-talk");
  const { serializeTalkRun } = load("@/lib/podcast/serialize-talk-run");
  const catalog = load("@/lib/podcast/studio-themes");
  assert.equal(catalog.STUDIO_THEME_IDS.length, 10);
  for (const studioTheme of catalog.STUDIO_THEME_IDS) {
    for (const studioCast of catalog.STUDIO_CAST_IDS) {
      for (const studioGuest of catalog.STUDIO_GUEST_MODES) {
        const input = fixture(2);
        Object.assign(input.settings, { studioTheme, studioCast, studioGuest });
        const validated = validation.validateTalkInput(input);
        assert.equal(validated.success, true, JSON.stringify(validated));
        const document = new TalkModel({ ...validated.data, createdAt: new Date(0), updatedAt: new Date(0) });
        assert.equal(document.validateSync(), undefined);
        const snapshot = serializeTalk(TalkModel.hydrate(document.toObject()));
        assert.equal(snapshot.settings.studioTheme, studioTheme);
        assert.equal(snapshot.settings.studioCast, studioCast);
        assert.equal(snapshot.settings.studioGuest, studioGuest);
        const run = new TalkRunModel({ ...runFixture(snapshot, director), talkId: new Types.ObjectId(), talkSnapshot: snapshot, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
        const restored = serializeTalkRun(run);
        assert.equal(restored.talkSnapshot.settings.studioTheme, studioTheme);
        assert.equal(restored.talkSnapshot.settings.studioCast, studioCast);
        assert.equal(restored.talkSnapshot.settings.studioGuest, studioGuest);
        assert.equal(restored.talkSnapshot.participants.length, 2, "reserving a video space never creates a human participant");
      }
    }
  }
  for (const setting of ["studioCast", "studioGuest"]) {
    for (const value of ["unknown", null, 0, {}, ["original"]]) {
      const input = fixture(); input.settings[setting] = value;
      const result = validation.validateTalkInput(input);
      assert.equal(result.success, false);
      assert.ok(result.issues.some(issue => issue.startsWith(`settings.${setting}`)));
      const document = new TalkModel(input);
      assert.ok(document.validateSync()?.errors[`settings.${setting}`]);
    }
  }
});

test("legacy visual settings read safely and shared query links preserve every explicit choice", () => {
  const { TalkModel } = load("@/models/PodcastTalk");
  const { TalkRunModel } = load("@/models/PodcastRun");
  const { Types } = nativeRequire("mongoose");
  const { serializeTalk } = load("@/lib/podcast/serialize-talk");
  const { serializeTalkRun } = load("@/lib/podcast/serialize-talk-run");
  const { studioSelectionQuery } = load("@/lib/podcast/studio-themes");
  const validated = validation.validateTalkInput(fixture());
  assert.equal(validated.data.settings.studioCast, "original");
  assert.equal(validated.data.settings.studioGuest, "auto");
  const document = new TalkModel({ ...fixture(), createdAt: new Date(0), updatedAt: new Date(0) });
  const raw = document.toObject(); delete raw.settings.studioCast; delete raw.settings.studioGuest;
  const response = serializeTalk(TalkModel.hydrate(raw));
  assert.equal(response.settings.studioCast, "original");
  assert.equal(response.settings.studioGuest, "auto");
  const legacy = fixture();
  const run = new TalkRunModel({ ...runFixture(legacy, director), talkId: new Types.ObjectId(), talkSnapshot: legacy, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(serializeTalkRun(run).talkSnapshot.settings.studioCast, "original");
  assert.equal(serializeTalkRun(run).talkSnapshot.settings.studioGuest, "auto");
  assert.equal(run.talkSnapshot.settings.studioCast, undefined);
  assert.equal(run.talkSnapshot.settings.studioGuest, undefined);
  assert.equal(studioSelectionQuery({ studioTheme: "original-anime", studioLayout: "lounge", studioCast: "expressive", studioGuest: "hidden" }), "style=original-anime&scenario=lounge&cast=expressive&guest=hidden");
  assert.equal(studioSelectionQuery({ studioTheme: "unknown", studioLayout: "unknown", studioCast: [], studioGuest: {} }), "style=clean-line&scenario=studio&cast=original&guest=auto");
});

test("obsolete paid-video modes, malformed characters and excessive run budgets are rejected", () => {
  for (const videoMode of ["liveavatar", "unreal", "anything"]) {
    const talk = fixture(); talk.settings.videoMode = videoMode;
    assert.equal(validation.validateTalkInput(talk).success, false);
  }
  for (const [key, value] of [["maxTurns", 51], ["maxTurns", 0], ["targetDurationMinutes", 61], ["targetDurationMinutes", 0]]) {
    const talk = fixture(); talk.settings[key] = value;
    assert.equal(validation.validateTalkInput(talk).success, false);
  }
  const invalid = fixture(); invalid.participants[0].assertiveness = 101;
  assert.equal(validation.validateTalkInput(invalid).success, false);
  invalid.participants[0].assertiveness = 50; invalid.topic = "x".repeat(2001);
  assert.equal(validation.validateTalkInput(invalid).success, false);
});

test("recovered director plans valid turns fairly for 2, 3 and 5 seats with bounded word budgets", () => {
  for (const count of [2, 3, 5]) {
    const talk = fixture(count), run = runFixture(talk, director), seen = new Set();
    assert.equal(run.discussionState.centralQuestion, talk.centralQuestion);
    assert.match(run.discussionState.phaseObjective, /posizioni/);
    for (let index = 0; index < 15; index++) {
      const plan = director.chooseNextTurn(talk, run);
      assert.ok(plan);
      assert.ok(plan.participantIndex >= 0 && plan.participantIndex < count);
      assert.ok(plan.minWords >= 8 && plan.maxWords >= plan.minWords && plan.maxWords <= 100);
      assert.equal(plan.speakerName, talk.participants[plan.participantIndex].name);
      seen.add(plan.participantIndex);
      const content = `Un punto concreto ${index}: servono prove. Quale condizione accetteresti?`;
      run.discussionState = director.updateDiscussionState(run.discussionState, plan, content, index + 1);
      run.messages.push({ ...plan, sequence: index + 1, content, origin: talk.participants[plan.participantIndex].kind, wordCount: 12, estimatedAirtimeSeconds: 5, createdAt: new Date(0).toISOString() });
      run.participantTurnCount++;
    }
    assert.equal(seen.size, count);
    assert.equal(run.discussionState.participantMemories.length, count);
    assert.ok(run.discussionState.participantMemories.every(memory => memory.statements.length <= 8));
  }
});

test("only the speaking AI's private character is included; real human is never scripted", () => {
  const talk = fixture(), run = runFixture(talk, director);
  const plan = director.chooseNextTurn(talk, run);
  const built = prompt.buildTurnPrompt(talk, run, plan);
  const sent = built.instructions + "\n" + built.input;
  assert.match(sent, new RegExp(`PRIVATE_POSITION_${plan.participantIndex}`));
  assert.match(sent, new RegExp(`PRIVATE_PERSONALITY_${plan.participantIndex}`));
  for (let index = 0; index < 3; index++) {
    if (index !== plan.participantIndex) assert.ok(!sent.includes(`PRIVATE_POSITION_${index}`));
    if (index !== plan.participantIndex) assert.ok(!sent.includes(`PRIVATE_PERSONALITY_${index}`));
  }
  assert.match(built.instructions, /Never write dialogue.*real human/);
  assert.match(built.input, /Chi decide quando fidarsi/);
  assert.match(built.input, /Chiedi esempi concreti/);
});

test("personality is optional for legacy records, bounded for AI, and never assigned to the human guest", () => {
  const input = fixture();
  const parsed = validation.validateTalkInput(input);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.participants[0].personalityPrompt, "PRIVATE_PERSONALITY_0");
  assert.equal(parsed.data.participants[2].personalityPrompt, undefined);
  const legacy = fixture();
  for (const person of legacy.participants) delete person.personalityPrompt;
  const original = JSON.stringify(legacy.participants);
  const result = validation.validateTalkInput(legacy);
  assert.equal(result.success, true);
  assert.equal(result.data.participants[0].personalityPrompt, undefined);
  assert.equal(result.data.participants[0].perspectivePrompt, "PRIVATE_POSITION_0");
  assert.equal(JSON.stringify(legacy.participants), original);
  for (const invalid of [25, {}, "a".repeat(2001)]) {
    input.participants[0].personalityPrompt = invalid;
    const rejected = validation.validateTalkInput(input);
    assert.equal(rejected.success, false);
    assert.ok(rejected.issues.some(issue => issue.includes("personalityPrompt")));
  }
});

test("personality and episode viewpoint survive persistence separately and run snapshots remain immutable", () => {
  const { Types } = nativeRequire("mongoose");
  const { TalkModel } = load("@/models/PodcastTalk");
  const { TalkRunModel } = load("@/models/PodcastRun");
  const { serializeTalk } = load("@/lib/podcast/serialize-talk");
  const { serializeTalkRun } = load("@/lib/podcast/serialize-talk-run");
  const input = fixture();
  const record = new TalkModel({ ...input, createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(record.validateSync(), undefined);
  const snapshot = serializeTalk(TalkModel.hydrate(record.toObject()));
  assert.equal(snapshot.participants[0].personalityPrompt, "PRIVATE_PERSONALITY_0");
  assert.equal(snapshot.participants[0].perspectivePrompt, "PRIVATE_POSITION_0");
  const run = new TalkRunModel({ ...runFixture(snapshot, director), talkId: new Types.ObjectId(),
    talkSnapshot: snapshot, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
  const persistedRun = TalkRunModel.hydrate(run.toObject());
  record.participants[0].personalityPrompt = "Later personality";
  snapshot.participants[0].personalityPrompt = "Later source edit";
  const serialized = serializeTalkRun(persistedRun);
  assert.equal(serialized.talkSnapshot.participants[0].personalityPrompt, "PRIVATE_PERSONALITY_0");
  serialized.talkSnapshot.participants[0].personalityPrompt = "Later response edit";
  assert.equal(persistedRun.talkSnapshot.participants[0].personalityPrompt, "PRIVATE_PERSONALITY_0");
});

test("simple personality profiles fill real character instructions without changing identity, voice or episode stance", () => {
  const { personalityProfile, selectedPersonalityProfile } = load("@/lib/podcast/personality-presets");
  for (const language of ["it", "en"]) {
    for (const id of ["curious", "analytical", "playful", "empathetic"]) {
      const before = fixture(2).participants[0];
      before.voiceId = "im_nicola";
      const person = { ...before, ...personalityProfile(id, language) };
      assert.equal(selectedPersonalityProfile(person), id);
      for (const key of ["voiceId", "name", "sex", "role", "perspectivePrompt", "goals"]) assert.equal(person[key], before[key]);
      assert.equal(selectedPersonalityProfile({ ...person, patience: person.patience - 1 }), "custom");
      assert.equal(selectedPersonalityProfile({ ...person, personalityPrompt: "My own character" }), "custom");
    }
  }
  assert.equal(selectedPersonalityProfile(fixture(2).participants[0]), "custom");
  assert.equal(personalityProfile("missing", "it"), undefined);
});

test("new hosts can start with a personality and no preassigned opinion", () => {
  const { defaultPodcast } = load("@/components/podcast/podcast-defaults");
  for (const english of [false, true]) {
    const talk = defaultPodcast(english);
    const parsed = validation.validateTalkInput(talk);
    assert.equal(parsed.success, true, JSON.stringify(parsed));
    for (const person of parsed.data.participants.filter(person => person.kind === "ai")) {
      assert.equal(person.perspectiveMode, "automatic");
      assert.equal(person.perspectivePrompt, "");
      assert.ok(person.personalityPrompt.length > 0);
    }
    const run = runFixture(talk, director);
    const plan = director.chooseNextTurn(talk, run);
    const built = prompt.buildTurnPrompt(talk, run, plan);
    assert.match(built.instructions, /Form your own position from the episode context/u);
    assert.match(built.instructions, /allowing your opinion and sentence moods to evolve/u);
  }
});

test("closing remains an AI turn with optional human guest; completed run has no next turn", () => {
  const talk = fixture(), run = runFixture(talk, director);
  run.phase = "closing";
  const closing = director.chooseNextTurn(talk, run);
  assert.equal(closing.intent, "closing");
  assert.equal(talk.participants[closing.participantIndex].kind, "ai");
  run.phase = "completed";
  assert.equal(director.chooseNextTurn(talk, run), undefined);
});

test("text and editorial generation refuse before any network when podcast AI opt-in is absent", async () => {
  let network = 0;
  const provider = loader({ fetcher: () => { network++; throw new Error("Unexpected provider call"); }, env: {} })("@/lib/podcast/llm-provider");
  const request = { model: "openai-default", instructions: "test", input: "test" };
  assert.equal(provider.isProviderConfigured("openai"), false);
  await assert.rejects(provider.generateLlmText(request), /disabled/);
  await assert.rejects(provider.generateLlmJson({ ...request, schemaName: "test", schema: {} }), /disabled/);
  assert.equal(network, 0);
});

test("pinned flagship provider models reach the selected endpoint without alias substitution and keep native provenance",async()=>{
 const cases=[
  {selection:'gpt-6.2-astra',provider:'openai',native:'gpt-6.2-astra-2026-12-01',endpoint:'https://api.openai.com/v1/responses',
   payload:{status:'completed',model:'gpt-6.2-astra-2026-12-01',output:[{type:'message',content:[{type:'output_text',text:'{"ok":true}'}]}]}},
  {selection:'claude-fable-5-2',provider:'claude',native:'claude-fable-5-2-20261201',endpoint:'https://api.anthropic.com/v1/messages',
   payload:{model:'claude-fable-5-2-20261201',stop_reason:'end_turn',content:[{type:'text',text:'{"ok":true}'}]}},
  {selection:'gemini-4-carbon',provider:'gemini',native:'gemini-4-carbon-001',endpoint:'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-carbon:generateContent',
   payload:{modelVersion:'gemini-4-carbon-001',candidates:[{finishReason:'STOP',content:{parts:[{text:'{"ok":true}'}]}}]}},
 ];
 for(const item of cases){
  let sent;
  const provider=loader({env:{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic',ANTHROPIC_API_KEY:'synthetic',GEMINI_API_KEY:'synthetic',PODCAST_OPENAI_MODEL:'old-openai',PODCAST_CLAUDE_MODEL:'old-claude',PODCAST_GEMINI_MODEL:'old-gemini'},
   fetcher:async(url,options)=>{sent={url,body:JSON.parse(options.body)};return Response.json(item.payload);}})('@/lib/podcast/llm-provider');
  assert.equal(provider.isProviderConfigured(item.provider,item.selection),true);
  const result=await provider.generateLlmJson({model:item.selection,instructions:'Offline only',input:'Synthetic',maxOutputTokens:1200,schemaName:'podcast_turn_performance',schema:performance.TURN_PERFORMANCE_SCHEMA});
  const wire=sent.body.text?.format?.schema??sent.body.output_config?.format?.schema??sent.body.generationConfig?.responseFormat?.text?.schema;
  const items=wire.properties.sentences.items;
  assert.deepEqual(items.required,[...performance.TURN_PERFORMANCE_SCHEMA.properties.sentences.items.required]);
  assert.deepEqual(items.properties.intent.enum,[...sharedPerformance.performanceIntents]);
  assert.deepEqual(items.properties.listenerNuance.enum,[...sharedPerformance.performanceNuances]);
  assert.equal(sent.url,item.endpoint);
  if(item.provider!=='gemini')assert.equal(sent.body.model,item.selection);
  assert.equal(result.generation.providerModel,item.native);
  assert.equal(result.generation.model,item.selection);
  assert.equal(result.generation.provider,item.provider);
  assert.equal(result.data.ok,true);
  if(item.provider==='claude')for(const forbidden of ['temperature','top_p','top_k','tool_choice'])assert.equal(Object.hasOwn(sent.body,forbidden),false);
  if(item.provider==='claude'){assert.equal(sent.body.output_config.effort,'low');assert.equal(sent.body.max_tokens,1200);assert.ok(sent.body.output_config.format);}
  if(item.provider==='gemini'){assert.equal(sent.body.generationConfig.thinkingConfig.thinkingLevel,'low');assert.equal(sent.body.generationConfig.maxOutputTokens,1200);}
  await provider.generateLlmJson({model:item.selection,instructions:'Offline only',input:'Synthetic',schemaName:'other_operation',schema:{}});
  if(item.provider==='claude')assert.equal(sent.body.output_config.effort,undefined,'non-dialogue operations preserve their effort default');
  if(item.provider==='gemini')assert.equal(sent.body.generationConfig.thinkingConfig,undefined,'non-dialogue operations preserve their thinking default');
 }
});

test('bounded podcast editorial reasoning merges with its schema only for the four explicit flagship IDs',async()=>{
 for(const model of ['claude-fable-5-2','claude-opus-5-5','gemini-4-carbon','gemini-4-neon']){
  const claude=model.startsWith('claude'),alias=claude?'claude-default':'gemini-default';
  let wire,sends=0;
  const provider=loader({env:{PODCAST_AI_ENABLED:'true',ANTHROPIC_API_KEY:'synthetic',PODCAST_CLAUDE_MODEL:model,GEMINI_API_KEY:'synthetic',PODCAST_GEMINI_MODEL:model},fetcher:async(_url,options)=>{
   sends++;wire=JSON.parse(options.body);
   return Response.json(claude?{model,stop_reason:'end_turn',content:[{type:'text',text:'{"summary":"Synthetic result"}'}]}:{modelVersion:model,candidates:[{finishReason:'STOP',content:{parts:[{text:'{"summary":"Synthetic result"}'}]}}]});
  }})('@/lib/podcast/llm-provider');
  const schema={type:'object',additionalProperties:false,properties:{summary:{type:'string',maxLength:100}},required:['summary']};
  for(const schemaName of ['podcast_turn_performance','conclavia_editorial_review','tg_script_review_b','conclavia_editorial_review-extra','other_operation']){
   const bounded=schemaName==='podcast_turn_performance'||schemaName==='conclavia_editorial_review';
   const result=await provider.generateLlmJson({model,instructions:'Offline only',input:'Synthetic transcript',schemaName,schema,maxOutputTokens:2200});
   assert.equal(result.data.summary,'Synthetic result');
   if(claude){
    assert.equal(wire.output_config.effort,bounded?'low':undefined);
    assert.equal(wire.output_config.format.type,'json_schema');
    assert.equal(wire.output_config.format.schema.properties.summary.type,'string');
    assert.equal(wire.max_tokens,2200);
   }else{
    assert.equal(wire.generationConfig.thinkingConfig?.thinkingLevel,bounded?'low':undefined);
    assert.equal(wire.generationConfig.responseFormat.text.schema.properties.summary.type,'string');
    assert.equal(wire.generationConfig.maxOutputTokens,2200);
   }
  }
  await provider.generateLlmJson({model:alias,instructions:'Offline only',input:'Synthetic transcript',schemaName:'conclavia_editorial_review',schema,maxOutputTokens:2200});
  if(claude)assert.equal(wire.output_config.effort,undefined,'legacy aliases keep their configured reasoning default');
  else assert.equal(wire.generationConfig.thinkingConfig,undefined,'legacy aliases keep their configured thinking default');
  assert.equal(sends,6,'each requested operation has one submission and no implicit retry');
 }
});

test('Claude keeps paid usage and native model when output is truncated, refused or empty',async()=>{
 for(const stop of ['max_tokens','refusal','empty','http']){
  let calls=0;
  const provider=loader({env:{PODCAST_AI_ENABLED:'true',ANTHROPIC_API_KEY:'synthetic'},fetcher:async()=>{calls++;return Response.json({
   model:'claude-fable-5-2-20261201',stop_reason:stop==='empty'?'end_turn':stop,content:[],
   usage:{input_tokens:50,output_tokens:1200,cache_read_input_tokens:20,cache_creation_input_tokens:10},
  },{status:stop==='http'?429:200});}})('@/lib/podcast/llm-provider');
  await assert.rejects(provider.generateLlmJson({model:'claude-fable-5-2',instructions:'Offline only',input:'Synthetic',maxOutputTokens:1200,schemaName:'podcast_turn_performance',schema:{}}),error=>{
   assert.deepEqual(JSON.parse(JSON.stringify(error.providerUsage)),{responseModel:'claude-fable-5-2-20261201',inputTokens:50,outputTokens:1200,cachedInputTokens:20,cacheWriteTokens:10});return true;
  });
  assert.equal(calls,1,'no paid retry or cap increase is introduced');
 }
});

test('OpenAI streaming keeps the completed native model rather than the configured selector',async()=>{
 const text='Risposta sintetica.',native='gpt-6.2-astra-2026-12-01';
 const events=[{type:'response.output_text.delta',delta:text},{type:'response.completed',response:{model:native,usage:{input_tokens:8,output_tokens:4}}}];
 const body=events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('');
 const provider=loader({env:{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic'},fetcher:async()=>new Response(body,{headers:{'content-type':'text/event-stream'}})})('@/lib/podcast/llm-provider');
 const generation=await provider.generateLlmTextStream({model:'gpt-6.2-astra',instructions:'Offline',input:'Fixture'});
 assert.equal(generation.providerModel,native);assert.equal(generation.content,text);
});

test('run messages and prepared turns preserve native model metadata while old turns stay unlabelled',()=>{
 const {TalkRunModel}=load('@/models/PodcastRun'),{serializeTalkRun}=load('@/lib/podcast/serialize-talk-run');
 const talk=fixture(2),plan=director.chooseNextTurn(talk,runFixture(talk,director));
 const native='gpt-6.2-astra-2026-12-01';
 const projected=load('@/lib/podcast/talk-run-state').projectedRunAfterTurn(talk,runFixture(talk,director),plan,'Una frase sintetica.',{provider:'openai',model:'gpt-6.2-astra',providerModel:native});
 const run=new TalkRunModel({talkId:'a'.repeat(24),talkSnapshot:talk,messages:[projected.messages[0]],preparedTurn:{basedOnSequence:1,plan,provider:'openai',model:'gpt-6.2-astra',providerModel:native,content:'Una replica sintetica.'},createdAt:new Date(0),updatedAt:new Date(0)});
 assert.equal(run.messages[0].providerModel,native);assert.equal(run.preparedTurn.providerModel,native);
 assert.equal(serializeTalkRun(run).messages[0].providerModel,native);
 run.messages[0].providerModel=undefined;assert.equal(serializeTalkRun(run).messages[0].providerModel,undefined);
});

test("structured provider responses reject truncation and refusals even when a valid JSON object is present", async () => {
  const request = { model: "openai-default", instructions: "Offline mock only", input: "Offline mock only", schemaName: "podcast_test", schema: {} };
  const data = { sentences: [acting("Una risposta completa.")] };
  const output = [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(data) }] }];
  for (const payload of [
    { status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output },
    { status: "failed", output },
    { status: "completed", output: [...output, { type: "message", content: [{ type: "refusal", refusal: "Refusal should stay private" }] }] },
    { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: '{"sentences":[' }] }] },
  ]) {
    let calls = 0;
    const provider = loader({ env: { PODCAST_AI_ENABLED: "true", OPENAI_API_KEY: "offline-test-placeholder" },
      fetcher: async () => { calls++; return Response.json(payload); } })("@/lib/podcast/llm-provider");
    await assert.rejects(provider.generateLlmJson(request), error => error.name === "ProviderError" && !error.message.includes("private"));
    assert.equal(calls, 1, "invalid output never triggers an automatic paid retry");
  }
  const provider = loader({ env: { PODCAST_AI_ENABLED: "true", OPENAI_API_KEY: "offline-test-placeholder" },
    fetcher: async () => Response.json({ status: "completed", output, usage: { input_tokens: 10, output_tokens: 12 } }) })("@/lib/podcast/llm-provider");
  const result = await provider.generateLlmJson(request);
  assert.equal(result.data.sentences[0].text, data.sentences[0].text);
  assert.equal(result.generation.inputTokens, 10);
  assert.equal(result.generation.outputTokens, 12);
});

test("Gemini structured responses reject token limits and blocked content without inspecting their text as speech", async () => {
  const request = { model: "gemini-default", instructions: "Offline mock only", input: "Offline mock only", schemaName: "podcast_test", schema: {} };
  const content = { parts: [{ text: JSON.stringify({ sentences: [acting("Una frase completa.")] }) }] };
  for (const payload of [
    { candidates: [{ finishReason: "MAX_TOKENS", content }] },
    { candidates: [{ finishReason: "SAFETY", content }] },
    { candidates: [{ finishReason: "STOP", content }], promptFeedback: { blockReason: "SAFETY" } },
  ]) {
    let calls = 0;
    const provider = loader({ env: { PODCAST_AI_ENABLED: "true", GEMINI_API_KEY: "offline-test-placeholder", PODCAST_GEMINI_MODEL: "offline-model" },
      fetcher: async () => { calls++; return Response.json(payload); } })("@/lib/podcast/llm-provider");
    await assert.rejects(provider.generateLlmJson(request), /did not complete/u);
    assert.equal(calls, 1);
  }
  const provider = loader({ env: { PODCAST_AI_ENABLED: "true", GEMINI_API_KEY: "offline-test-placeholder", PODCAST_GEMINI_MODEL: "offline-model" },
    fetcher: async () => Response.json({ candidates: [{ finishReason: "STOP", content }] }) })("@/lib/podcast/llm-provider");
  assert.equal((await provider.generateLlmJson(request)).data.sentences[0].text, "Una frase completa.");
});

test("Gemini receipts include paid thinking tokens and actual model for JSON, truncation and streamed replies", async () => {
  const env={PODCAST_AI_ENABLED:"true",GEMINI_API_KEY:"offline-test-placeholder",PODCAST_GEMINI_MODEL:"offline-model"};
  const request={model:"gemini-default",instructions:"Offline only",input:"Offline only",schemaName:"podcast_test",schema:{}};
  const usageMetadata={promptTokenCount:120,candidatesTokenCount:30,thoughtsTokenCount:70,cachedContentTokenCount:20};
  const content={parts:[{thought:true,text:"Private reasoning"},{text:'{"answer":"reply"}'}]};
  let wire;
  const jsonProvider=loader({env,fetcher:async(_url,options)=>{wire=JSON.parse(options.body);return Response.json({modelVersion:"actual-offline-version",candidates:[{finishReason:"STOP",content}],usageMetadata});}})("@/lib/podcast/llm-provider");
  const result=await jsonProvider.generateLlmJson(request);
  assert.equal(result.generation.inputTokens,120);assert.equal(result.generation.outputTokens,100);
  assert.equal(result.generation.reasoningTokens,70);assert.equal(result.generation.cachedInputTokens,20);
  assert.equal(result.generation.providerModel,"actual-offline-version");assert.equal(result.data.answer,"reply");
  assert.equal(wire.generationConfig.responseFormat.text.mimeType,"TYPE_APPLICATION_JSON","generateContent REST expects its enum, not an Interactions MIME string");
  const incomplete=loader({env,fetcher:async()=>Response.json({candidates:[{finishReason:"MAX_TOKENS",content}],usageMetadata})})("@/lib/podcast/llm-provider");
  await assert.rejects(incomplete.generateLlmJson(request),error=>error.providerUsage.outputTokens===100&&error.providerUsage.reasoningTokens===70);
  const chunks=[{modelVersion:"streamed-offline-version",candidates:[{content}],usageMetadata:{thoughtsTokenCount:70}},
    {usageMetadata:{promptTokenCount:120,candidatesTokenCount:30,cachedContentTokenCount:20}}];
  const streamed=loader({env,fetcher:async()=>new Response(chunks.map(chunk=>"data: "+JSON.stringify(chunk)+"\n\n").join(""))})("@/lib/podcast/llm-provider");
  const streamResult=await streamed.generateLlmText(request);
  assert.equal(streamResult.outputTokens,100);assert.equal(streamResult.reasoningTokens,70);
  assert.equal(streamResult.providerModel,"streamed-offline-version");assert.equal(streamResult.content,'{"answer":"reply"}');
  const denied=loader({env,fetcher:async()=>Response.json({error:{code:400,status:"INVALID_ARGUMENT",message:"Invalid output format"}},{status:400})})("@/lib/podcast/llm-provider");
  await assert.rejects(denied.generateLlmJson(request),error=>error.failure?.statusCode===400&&error.failure?.retryable===false);
});

test("malformed Claude and Gemini JSON retains actual usage and records failure before returning any result", async () => {
  for (const provider of ["claude", "gemini"]) {
    let sends = 0;
    const actualModel = provider === "claude" ? "claude-fable-5-2" : "gemini-4-carbon";
    const body = provider === "claude"
      ? { model: actualModel, stop_reason: "end_turn", usage: { input_tokens: 55, output_tokens: 11, cache_read_input_tokens: 7, cache_creation_input_tokens: 3 }, content: [{ type: "text", text: '{"sentences":' }] }
      : { modelVersion: actualModel, usageMetadata: { promptTokenCount: 55, candidatesTokenCount: 11, thoughtsTokenCount: 4, cachedContentTokenCount: 7 }, candidates: [{ finishReason: "STOP", content: { parts: [{ text: '{"sentences":' }] } }] };
    const loadProvider = loader({ env: { PODCAST_AI_ENABLED: "true", ANTHROPIC_API_KEY: "synthetic-claude", PODCAST_CLAUDE_MODEL: actualModel, GEMINI_API_KEY: "synthetic-gemini", PODCAST_GEMINI_MODEL: actualModel }, fetcher: async () => { sends++; return Response.json(body); } });
    const api = loadProvider("@/lib/podcast/llm-provider"), telemetry = loadProvider("@/lib/podcast/provider-telemetry"), observations = [];
    let returnedResult = false;
    await assert.rejects(telemetry.withProviderTelemetry(async event => { observations.push(event); }, async () => {
      await api.generateLlmJson({ model: provider + "-default", instructions: "Synthetic acting only", input: "No network fixture", schemaName: "podcast_turn_performance", schema: performance.TURN_PERFORMANCE_SCHEMA, maxOutputTokens: 1200, incompleteOutputLimit: 2400 });
      returnedResult = true;
    }), error => {
      assert.equal(error.code, "invalid_structured_output");
      assert.equal(error.providerUsage.responseModel, actualModel);
      assert.equal(error.providerUsage.inputTokens, 55);
      assert.equal(error.providerUsage.outputTokens, provider === "claude" ? 11 : 15);
      assert.equal(error.providerUsage.cachedInputTokens, 7);
      if (provider === "claude") assert.equal(error.providerUsage.cacheWriteTokens, 3);
      else assert.equal(error.providerUsage.reasoningTokens, 4);
      return true;
    });
    assert.equal(returnedResult, false, "invalid provider JSON never becomes an application result or speech input");
    assert.equal(sends, 1, "a malformed podcast response is not automatically retried");
    assert.equal(observations.length, 1); assert.equal(observations[0].ok, false);
    assert.equal(observations[0].responseModel, actualModel); assert.equal(observations[0].inputTokens, 55);
    assert.equal(observations[0].retryable, false); assert.equal(observations[0].providerCode, "invalid_structured_output");
  }
});

/** In-memory persistence boundary exercises orchestration without Mongo or a provider. */
function orchestrationFixture({ expectHuman = false, aiEnabled = false, configuredProviders, generation, review } = {}) {
  const { Types } = nativeRequire("mongoose");
  const talk = fixture(), run = runFixture(talk, director);
  const plan = { speakerType: "participant", participantIndex: 2, speakerName: talk.participants[2].name,
    speakerRole: talk.participants[2].role, intent: "answer", threadLabel: "Decisioni", arcPhase: "positions",
    preparationMode: "reactive", referenceStyle: "idea_first", minWords: 10, maxWords: 40 };
  const document = { ...run, _id: new Types.ObjectId(), talkId: new Types.ObjectId(),
    status: expectHuman ? "waiting_for_human" : "idle", activeTurn: expectHuman ? plan : undefined,
    talkSnapshot: talk, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) };
  let providerCalls = 0;
  function apply(update) {
    Object.assign(document, update.$set ?? {});
    for (const key of Object.keys(update.$unset ?? {})) delete document[key];
    for (const [key, value] of Object.entries(update.$push ?? {})) document[key].push(value);
    return document;
  }
  const query = value => ({ exec: async () => value === document ? { ...document, messages: [...document.messages] } : value });
  function matches(filter) {
    if (Object.hasOwn(filter, "generationToken") && filter.generationToken !== document.generationToken) return false;
    if (typeof filter.status === "string") return filter.status === document.status;
    if (filter.$or) return ["idle", "failed"].includes(document.status);
    return true;
  }
  const model = {
    findById: () => query(document),
    findOneAndUpdate: (filter, update) => {
      return query(matches(filter) ? apply(update) : null);
    },
    findByIdAndUpdate: (_id, update) => query(apply(update)),
    updateOne: (filter, update) => query(matches(filter) ? apply(update) : null),
  };
  const engine = loader({ overrides: {
    "@/lib/mongodb": { connectToDatabase: async () => {} },
    "@/models/PodcastRun": { TalkRunModel: model },
    "@/models/PodcastTalk": { TalkModel: { findById: () => { throw new Error("Snapshot must isolate live talk changes"); } } },
    "@/models/PodcastAudienceRoom": { AudienceRoomModel: {} },
    "@/lib/podcast/llm-provider": {
      isProviderConfigured: provider => aiEnabled && (!configuredProviders || configuredProviders.includes(provider)),
      generateLlmJson: async (request) => {
        providerCalls++;
        if (!aiEnabled) throw new Error("No paid calls");
        if (generation) return generation(request);
        const content = "La verifica umana deve seguire criteri chiari, altrimenti rischiamo di approvare ogni suggerimento senza comprenderlo.";
        const data = { sentences: [{ text: content, mood: "doubt", intensity: 0.55,
          listenerMood: "curiosity", listenerIntensity: 0.35, intent:"reflect", nuance:"reflective",
          listenerNuance:"inquiring", gestureWord:"criteri chiari", itemCount:0 }] };
        return { data, generation: { content: JSON.stringify(data), model: "openai-default", provider: "openai", inputTokens: 10, outputTokens: 10 } };
      },
      ProviderError: class ProviderError extends Error {},
    },
    "@/lib/podcast/talk-editorial-review": { reviewEditorialArc: (...args) => { providerCalls++; if (review) return review(...args); throw new Error("No paid editorial calls"); } },
  } })("@/lib/podcast/advance-talk-run");
  return { engine, document, id: document._id.toString(), providerCalls: () => providerCalls };
}

test("the original GUI Bitcoin preset dispatches three real engine turns to their distinct providers and private characters", async () => {
  const { bitcoinPodcastTemplate } = load("@/lib/podcast/bitcoin-template");
  const talk = { ...bitcoinPodcastTemplate(), id: "mixed-providers", createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
  const requests = [];
  const context = orchestrationFixture({ aiEnabled: true, generation: async request => {
    const speaker = talk.participants.find(person => request.instructions.includes(`You are ${person.name},`));
    assert.ok(speaker);
    assert.equal(request.model, speaker.modelOverride);
    assert.ok(request.instructions.includes(speaker.personalityPrompt));
    for (const other of talk.participants.filter(person => person !== speaker)) {
      assert.ok(!request.instructions.includes(other.personalityPrompt));
      assert.ok(!request.instructions.includes(other.goals));
    }
    requests.push({ speaker: speaker.name, model: request.model });
    const data = { sentences: [acting("Questa distinzione merita una prova concreta.")] };
    return { data, generation: { content: JSON.stringify(data), model: request.model,
      provider: load('@/lib/podcast/llm-models').getLlmModel(request.model).provider,providerModel:request.model,inputTokens: 10, outputTokens: 10 } };
  } });
  Object.assign(context.document, runFixture(talk, director), { talkSnapshot: talk,
    startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
  for (let index = 0; index < 3; index++) await context.engine.advanceTalkRun(context.id);
  assert.deepEqual(requests.slice().sort((a, b) => a.speaker.localeCompare(b.speaker)), [
    { speaker: "Alex", model: "gpt-6.2-astra" }, { speaker: "Lia", model: "claude-fable-5-2" }, { speaker: "Nico", model: "gemini-4-carbon" },
  ]);
  assert.equal(context.providerCalls(), 3);
  assert.equal(new Set(context.document.messages.map(message => message.provider)).size, 3);
  assert.equal(new Set(context.document.messages.map(message => message.providerModel)).size,3);
  assert.equal(context.document.discussionState.participantMemories.filter(memory => memory.statements.length).length, 3);
});

for (const providers of [['openai', 'openai', 'openai'], ['claude', 'claude'], ['gemini', 'gemini'], ['openai', 'claude'], ['openai', 'claude', 'gemini']]) {
  test(`the engine keeps separate characters with API cast ${providers.join(' + ')}`, async () => {
    const { bitcoinPodcastTemplate } = load("@/lib/podcast/bitcoin-template");
    const talk = { ...bitcoinPodcastTemplate(), id: 'provider-cast', createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
    talk.participants = talk.participants.slice(0, providers.length).map((person, index) => ({ ...person, modelOverride: `${providers[index]}-default` }));
    const requests = [];
    const context = orchestrationFixture({ aiEnabled: true, configuredProviders: providers, generation: async request => {
      const speaker = talk.participants.find(person => request.instructions.includes(`You are ${person.name},`));
      assert.ok(speaker);
      assert.equal(request.model, speaker.modelOverride);
      assert.ok(request.instructions.includes(speaker.personalityPrompt));
      for (const other of talk.participants.filter(person => person !== speaker)) assert.ok(!request.instructions.includes(other.personalityPrompt));
      requests.push(speaker.name);
      const data = { sentences: [acting('Questo argomento richiede un esempio concreto.')] };
      return { data, generation: { content: JSON.stringify(data), model: request.model, provider: request.model.split('-')[0], inputTokens: 10, outputTokens: 10 } };
    } });
    Object.assign(context.document, runFixture(talk, director), { talkSnapshot: talk, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0) });
    for (let index = 0; index < providers.length; index++) await context.engine.advanceTalkRun(context.id);
    assert.deepEqual(requests.sort(), Array.from(talk.participants, person => person.name).sort());
    assert.equal(context.providerCalls(), providers.length);
    assert.equal(context.document.discussionState.participantMemories.filter(memory => memory.statements.length).length, providers.length);
  });
}

test("human turn is saved once, attributed to the real guest, and returns the floor without model calls", async () => {
  const context = orchestrationFixture({ expectHuman: true });
  const attempts = await Promise.allSettled([
    context.engine.submitHumanTalkRunTurn(context.id, { content: "Io userei una verifica umana prima di decidere." }),
    context.engine.submitHumanTalkRunTurn(context.id, { content: "Duplicate request must not become another guest turn." }),
  ]);
  assert.equal(attempts.filter(item => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter(item => item.status === "rejected").length, 1);
  const run = attempts.find(item => item.status === "fulfilled").value;
  assert.equal(run.status, "idle");
  assert.equal(run.messages.length, 1);
  assert.equal(run.messages[0].origin, "human");
  assert.equal(run.messages[0].participantIndex, 2);
  assert.equal(run.messages[0].provider, undefined);
  assert.equal(run.messages[0].performance, undefined);
  assert.match(run.messages[0].content, /verifica umana/);
  assert.equal(run.nextParticipantIndex, 0); // modulo actual 3 seats, not historic 5
  assert.equal(context.providerCalls(), 0);
});

test("operator next returns explicit unavailable state and releases its lease while AI is disabled", async () => {
  const context = orchestrationFixture();
  await assert.rejects(context.engine.advanceTalkRun(context.id), error => {
    assert.equal(error.status, 503);
    assert.equal(error.code, "podcast_ai_unavailable");
    assert.equal(error.run.status, "idle");
    return true;
  });
  assert.equal(context.document.status, "idle");
  assert.equal(context.document.generationStartedAt, undefined);
  assert.equal(context.document.messages.length, 0);
  assert.equal(context.providerCalls(), 0);
});

test("a completed turn never clears a newer generation lease claimed during its saved hook", async () => {
  const context = orchestrationFixture({ aiEnabled: true });
  const run = await context.engine.advanceTalkRun(context.id, {
    onTurnSaved: async () => {
      // Another operator action claims a new generation after this turn becomes idle.
      context.document.status = "generating";
      context.document.generationToken = "newer-worker-token";
      context.document.generationStartedAt = new Date();
      context.document.activeTurn = { speakerName: "Next speaker" };
    },
  });
  assert.equal(run.messages.length, 1);
  assert.equal(run.messages[0].origin, "ai");
  assert.equal(context.document.status, "generating");
  assert.equal(context.document.generationToken, "newer-worker-token");
  assert.equal(context.document.activeTurn.speakerName, "Next speaker");
  assert.equal(context.providerCalls(), 1);
});

test("one structured generation supplies clean deltas and sentence moods before speech and persistence", async () => {
  const context = orchestrationFixture({ aiEnabled: true });
  context.document.talkSnapshot.settings.studioLayout = "lounge";
  const events = [], deltas = [];
  const result = await context.engine.advanceTalkRun(context.id, {
    onDelta(delta) { events.push("delta"); deltas.push(delta); },
    onSpeechReady(message) {
      events.push("speech");
      assert.equal(message.performance.source, "ai");
      assert.equal(message.performance.sentences[0].mood, "doubt");
      assert.equal(message.performance.sentences[0].gestureWord, "criteri chiari");
      assert.equal(message.performance.sentences[0].listenerNuance, "inquiring");
      assert.equal(message.performance.sentences[0].itemCount, undefined);
      assert.equal(message.content, message.performance.sentences.map(sentence => sentence.text).join(" "));
    },
    onTurnSaved(run) { events.push("saved"); assert.equal(run.messages.at(-1).performance.source, "ai"); },
  });
  const message = result.messages[0];
  assert.equal(deltas.join(""), message.content);
  assert.ok(deltas.every(delta => !/[{}]/u.test(delta)), "JSON annotations are never transcript or TTS text");
  assert.equal(events.filter(event => event === "speech").length, 1);
  assert.ok(events.indexOf("speech") < events.indexOf("saved"));
  assert.equal(message.inputTokens, 10);
  assert.equal(message.outputTokens, 10);
  assert.equal(context.providerCalls(), 1);
  assert.equal(result.talkSnapshot.settings.studioLayout, "lounge");
});

test("invalid structured acting fails the turn without deltas, speech or persisted dialogue", async () => {
  let speech = 0, deltas = 0;
  const context = orchestrationFixture({ aiEnabled: true, generation: async request => {
    assert.equal(request.schemaName, "podcast_turn_performance");
    return { data: { sentences: [acting("Questa frase non deve essere pronunciata.", { mood: "invalid" })] },
      generation: { provider: "openai", model: request.model, content: "raw JSON", inputTokens: 2, outputTokens: 5 } };
  } });
  await assert.rejects(context.engine.advanceTalkRun(context.id, {
    onDelta() { deltas++; }, onSpeechReady() { speech++; },
  }), error => error.status === 502 && error.run.status === "failed");
  assert.equal(speech, 0);
  assert.equal(deltas, 0);
  assert.equal(context.document.messages.length, 0);
  assert.equal(context.document.generationToken, undefined);
  assert.equal(context.providerCalls(), 1);
});

test("a prepared reply retains sentence moods and is consumed once without a second generation", async () => {
  for (const legacy of [false, true]) {
    const context = orchestrationFixture({ aiEnabled: true });
    const first = await context.engine.advanceTalkRun(context.id, {}, { prepareNext: true });
    assert.equal(first.hasPreparedTurn, true);
    assert.equal(context.document.preparedTurn.performance.source, "ai");
    assert.equal(context.document.preparedTurn.performance.sentences[0].nuance, "reflective");
    assert.equal(context.providerCalls(), 2, "one current and one explicitly requested prepared turn");
    if (legacy) delete context.document.preparedTurn.performance;
    const preparedContent = context.document.preparedTurn.content;
    const second = await context.engine.advanceTalkRun(context.id);
    assert.equal(second.messages.length, 2);
    assert.equal(second.messages[1].content, preparedContent);
    assert.equal(second.messages[1].performance.sentences[0].intent, legacy ? undefined : "reflect");
    assert.equal(second.messages[1].performance.source, legacy ? "legacy" : "ai");
    assert.equal(second.messages[1].performance.sentences[0].mood, legacy ? "attention" : "doubt");
    assert.equal(second.hasPreparedTurn, false);
    assert.equal(context.document.preparedTurn, undefined);
    assert.equal(context.providerCalls(), 2, "consuming a valid prepared turn never generates it again");
  }
});

test("an aborted structured request releases its own lease before speech or storage", async () => {
  const controller = new AbortController();
  const context = orchestrationFixture({ aiEnabled: true, generation: async request => {
    assert.equal(request.signal.aborted, false);
    controller.abort(new DOMException("Operator stopped", "AbortError"));
    assert.equal(request.signal.aborted, true);
    return { data: { sentences: [acting("Non deve partire.")] }, generation: { content: "JSON", model: request.model, provider: "openai" } };
  } });
  let spoken = 0;
  await assert.rejects(context.engine.advanceTalkRun(context.id, { onSpeechReady() { spoken++; } }, { signal: controller.signal }), error => error.status === 499);
  assert.equal(spoken, 0);
  assert.equal(context.document.messages.length, 0);
  assert.equal(context.document.status, "idle");
  assert.equal(context.document.generationToken, undefined);
});

test("Mongoose persists and serializes sentence acting for messages and prepared turns without internal fields", () => {
  const { Types } = nativeRequire("mongoose");
  const { TalkRunModel } = load("@/models/PodcastRun");
  const { serializeTalkRun } = load("@/lib/podcast/serialize-talk-run");
  const talk = fixture(), run = runFixture(talk, director), plan = director.chooseNextTurn(talk, run);
  const annotated = performance.parseGeneratedPerformance({ sentences: [acting("Quale prova proponi?"),
    acting("Ti ascolto su due punti.", { mood: "empathy", intent: "acknowledge", nuance: "warm",
      listenerNuance: "composed", gestureWord: "due punti", itemCount: 2 })] });
  const document = new TalkRunModel({ ...run, _id: new Types.ObjectId(), talkId: new Types.ObjectId(),
    messages: [{ ...plan, ...annotated, origin: "ai", sequence: 1, provider: "openai", model: "openai-default",
      wordCount: 5, estimatedAirtimeSeconds: 3, createdAt: new Date(0) }],
    preparedTurn: { basedOnSequence: 1, plan, ...annotated, provider: "openai", model: "openai-default", createdAt: new Date(0) },
    talkSnapshot: talk, startedAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
  });
  assert.equal(document.validateSync(["messages", "preparedTurn"]), undefined);
  assert.equal(document.preparedTurn.performance.sentences[1].mood, "empathy");
  assert.equal(document.preparedTurn.performance.sentences[1].gestureWord, "due punti");
  const serialized = serializeTalkRun(document);
  assert.equal(serialized.messages[0].performance.source, "ai");
  assert.equal(serialized.messages[0].performance.sentences.length, 2);
  assert.deepEqual(serialized.messages[0].performance.sentences[1], annotated.performance.sentences[1]);
  assert.deepEqual(Object.keys(serialized.messages[0].performance.sentences[0]).sort(),
    ["intensity", "listenerIntensity", "listenerMood", "mood", "text"]);
  document.messages[0].performance.sentences[0].intensity = 2;
  assert.ok(document.validateSync(["messages"])?.errors["messages.0.performance.sentences.0.intensity"]);
});

test("cancellation from an obsolete worker cannot release a newer worker's generation lease", async () => {
  let context;
  context = orchestrationFixture({ aiEnabled: true, generation: async () => {
    context.document.status = "generating";
    context.document.generationToken = "newer-worker-token";
    context.document.generationStartedAt = new Date();
    context.document.activeTurn = { speakerName: "New worker" };
    throw new DOMException("Cancelled old generation", "AbortError");
  } });
  await assert.rejects(context.engine.advanceTalkRun(context.id), error => error.status === 499);
  assert.equal(context.document.status, "generating");
  assert.equal(context.document.generationToken, "newer-worker-token");
  assert.equal(context.document.activeTurn.speakerName, "New worker");
  assert.equal(context.document.messages.length, 0);
});

test("new Kokoro settings preserve approved voice IDs while missing provider stays Inworld-compatible", () => {
  const legacy = validation.validateTalkInput(fixture());
  assert.equal(legacy.success, true); assert.equal(legacy.data.settings.voiceProvider, "inworld");
  const talk = fixture(); talk.settings.voiceProvider = "kokoro";
  talk.participants[0].voiceId = "im_nicola"; talk.participants[1].voiceId = "if_sara";
  const result = validation.validateTalkInput(talk);
  assert.equal(result.success, true, JSON.stringify(result));
  assert.equal(result.data.participants[0].voiceId, "im_nicola"); assert.equal(result.data.settings.voiceProvider, "kokoro");
  talk.participants[0].voiceId = "Gianni";
  assert.equal(validation.validateTalkInput(talk).success, false);
  talk.participants[0].voiceId = "im_nicola"; talk.language = "en";
  assert.equal(validation.validateTalkInput(talk).success, false);
});

test('explicit ElevenLabs talk settings and stored voice identities survive validation and serialization',()=>{
 const talk=fixture(2);talk.settings.voiceProvider='elevenlabs';
 talk.participants[0].voiceId='AoDiNCBmWOepj3vizqi1';talk.participants[1].voiceId='ZzFXkjuO1rPntDj6At5C';
 const result=validation.validateTalkInput(talk);assert.equal(result.success,true,JSON.stringify(result));
 assert.equal(result.data.settings.voiceProvider,'elevenlabs');
 const serializer=load('@/lib/podcast/serialize-talk');
 const saved=serializer.serializeTalk({...talk,_id:{toString:()=> 'a'.repeat(24)},createdAt:new Date(0),updatedAt:new Date(0)});
 assert.equal(saved.settings.voiceProvider,'elevenlabs');
 assert.equal(saved.participants[0].voiceId,'AoDiNCBmWOepj3vizqi1');assert.equal(saved.participants[1].voiceId,'ZzFXkjuO1rPntDj6At5C');
 talk.participants[0].voiceId='Gianni';assert.equal(validation.validateTalkInput(talk).success,false);
 talk.participants[0].voiceId='AoDiNCBmWOepj3vizqi1';talk.language='en';assert.equal(validation.validateTalkInput(talk).success,false);
});

test("visual format presets cover six distinct families and preserve editorial content and voices", () => {
  const formats = load("@/lib/podcast/studio-formats");
  const catalog = load("@/lib/podcast/studio-themes");
  assert.equal(formats.STUDIO_FORMATS.length, 8);
  assert.equal(new Set(Object.values(formats.STUDIO_STYLE_GUIDES).map(guide => guide.family)).size, 6);
  assert.deepEqual(Object.keys(formats.STUDIO_STYLE_GUIDES).sort(), [...catalog.STUDIO_THEME_IDS].sort());
  for (const format of formats.STUDIO_FORMATS) {
    const input = fixture(2);
    input.settings.voiceProvider = "kokoro";
    const before = JSON.stringify({ participants: input.participants, topic: input.topic, centralQuestion: input.centralQuestion, voiceProvider: input.settings.voiceProvider });
    Object.assign(input.settings, format.selection);
    assert.equal(formats.matchesStudioFormat(input.settings, format), true);
    assert.equal(validation.validateTalkInput(input).success, true, format.id);
    assert.equal(JSON.stringify({ participants: input.participants, topic: input.topic, centralQuestion: input.centralQuestion, voiceProvider: input.settings.voiceProvider }), before);
    assert.ok(formats.getStudioStyleGuide(format.selection.studioTheme).formats.some(item => item.id === format.id));
  }
});

test("low latency stores validated speech before editorial review and retains the lease until memory is ready", async () => {
  let finishReview, startedReview;
  const reviewing = new Promise(resolve => { startedReview = resolve; });
  const release = new Promise(resolve => { finishReview = resolve; });
  const context = orchestrationFixture({ aiEnabled: true, review: async (_talk, projected) => {
    startedReview(); await release; return { state: projected.discussionState };
  } });
  context.document.participantTurnCount = 3;
  let ready = 0;
  const generating = context.engine.advanceTalkRun(context.id, {
    onSpeechStored(run) {
      ready++;
      assert.equal(run.status, "generating");
      assert.equal(context.document.messages.length, 1);
      assert.equal(run.messages[0].performance.source, "ai");
      assert.equal(context.document.generationToken.length > 0, true);
    },
  }, { lowLatency: true });
  await reviewing;
  assert.equal(ready, 1);
  await assert.rejects(context.engine.advanceTalkRun(context.id), error => error.status === 409);
  finishReview();
  const result = await generating;
  assert.equal(result.messages.length, 1, "early save and final review never duplicate speech");
  assert.equal(result.status, "idle");
  assert.equal(context.document.generationToken, undefined);
});

test("Claude receives the selected character and context in one structured API request without altering the shared schema", async () => {
  const calls = [];
  const data = { sentences: [acting("Un esempio concreto aiuterebbe.")] };
  const schemaBefore = JSON.stringify(performance.TURN_PERFORMANCE_SCHEMA);
  const provider = loader({ env: { PODCAST_AI_ENABLED: "true", ANTHROPIC_API_KEY: "offline-test-key", PODCAST_CLAUDE_MODEL: "configured-claude-test" },
    fetcher: async (url, options) => {
      calls.push({ url, options });
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(data) }], usage: { input_tokens: 42, output_tokens: 23 } });
    } })("@/lib/podcast/llm-provider");
  const talk = fixture(2); talk.participants[0].modelOverride = "claude-default";
  const run = runFixture(talk, director), plan = { ...director.chooseNextTurn(talk, run), participantIndex: 0 };
  const built = prompt.buildTurnPrompt(talk, run, plan);
  const result = await provider.generateLlmJson({ model: "claude-default", ...built, schemaName: "podcast_turn_performance", schema: performance.TURN_PERFORMANCE_SCHEMA });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  const body = JSON.parse(calls[0].options.body);
  assert.equal(body.model, "configured-claude-test");
  assert.ok(body.system.includes("PRIVATE_PERSONALITY_0"));
  assert.ok(!body.system.includes("PRIVATE_PERSONALITY_1"));
  assert.ok(body.messages[0].content.includes(talk.centralQuestion));
  assert.equal(body.output_config.format.type, "json_schema");
  assert.equal(result.generation.provider, "claude");
  assert.equal(result.generation.inputTokens, 42);
  assert.equal(performance.parseGeneratedPerformance(result.data).performance.sentences[0].mood, "curiosity");
  assert.equal(JSON.stringify(performance.TURN_PERFORMANCE_SCHEMA), schemaBefore);
});

test("Claude readiness requires an explicit model and key; partial or refused messages never become speech", async () => {
  let network = 0;
  const disabled = loader({ env: { ANTHROPIC_API_KEY: "offline-key", PODCAST_CLAUDE_MODEL: "test-model" }, fetcher: () => { network++; } })("@/lib/podcast/llm-provider");
  assert.equal(disabled.isProviderConfigured("claude"), false);
  await assert.rejects(disabled.generateLlmJson({ model: "claude-default", instructions: "test", input: "test", schemaName: "test", schema: {} }));
  assert.equal(network, 0);
  for (const stop_reason of ["max_tokens", "refusal", "stop_sequence"]) {
    const provider = loader({ env: { PODCAST_AI_ENABLED: "true", ANTHROPIC_API_KEY: "offline-key", PODCAST_CLAUDE_MODEL: "test-model" },
      fetcher: async () => Response.json({ stop_reason, content: [{ type: "text", text: '{"sentences":[]}' }] }) })("@/lib/podcast/llm-provider");
    await assert.rejects(provider.generateLlmJson({ model: "claude-default", instructions: "test", input: "test", schemaName: "test", schema: {} }), /did not complete/u);
  }
});

test("disconnecting the podcast SSE stream cancels its generation signal", async () => {
  let observed;
  const streamRoute = loader({ overrides: {
    "@/lib/podcast/request-guard": { podcastMutationIsSameOrigin: () => true },
    "@/lib/podcast/advance-talk-run": {
      AdvanceTalkRunError: class AdvanceTalkRunError extends Error {},
      advanceTalkRun: async (_id, hooks, options) => {
        observed = options.signal;
        hooks.onPlan({ speakerName: "Offline fixture" });
        await new Promise((_, reject) => options.signal.addEventListener("abort", () => reject(new Error("Disconnected")), { once: true }));
      },
    },
  } })("@/app/api/podcast/runs/[id]/next/stream/route");
  const response = await streamRoute.POST(new Request("http://127.0.0.1/api/podcast/runs/aaaaaaaaaaaaaaaaaaaaaaaa/next/stream", { method: "POST" }), { params: Promise.resolve({ id: "a".repeat(24) }) });
  const reader = response.body.getReader();
  await reader.read(); assert.equal(observed.aborted, false);
  await reader.cancel(); assert.equal(observed.aborted, true);
});

test("public video topic modes validate, serialize, and preserve immutable episode snapshots", () => {
  const topic = load("@/lib/podcast/video-topic");
  const input = fixture();
  assert.equal(topic.resolveVideoTopic(input, "Un altro tema"), input.topic);
  input.settings.videoTopicMode = "conversation";
  assert.equal(topic.resolveVideoTopic(input), input.topic);
  assert.equal(topic.resolveVideoTopic(input, "Una domanda in onda"), "Una domanda in onda");
  input.settings.videoTopicMode = "hidden";
  assert.equal(topic.resolveVideoTopic(input, "Una domanda in onda"), "");
  input.settings.videoTopicMode = "custom";
  input.settings.videoTopicText = "  AI: aiuto o delega?  ";
  const valid = validation.validateTalkInput(input);
  assert.equal(valid.success, true);
  assert.equal(valid.data.settings.videoTopicText, "AI: aiuto o delega?");
  assert.equal(topic.resolveVideoTopic(valid.data, "Altro"), "AI: aiuto o delega?");
  const { TalkModel } = load("@/models/PodcastTalk");
  const { serializeTalk } = load("@/lib/podcast/serialize-talk");
  const record = new TalkModel({ ...valid.data, createdAt: new Date(0), updatedAt: new Date(0) });
  assert.equal(record.validateSync(), undefined);
  const saved = serializeTalk(TalkModel.hydrate(record.toObject()));
  assert.equal(saved.settings.videoTopicMode, "custom");
  assert.equal(saved.settings.videoTopicText, "AI: aiuto o delega?");
  for (const changes of [{ videoTopicMode: "unknown" }, { videoTopicText: 23 }, { videoTopicText: "x".repeat(81) }, { videoTopicText: "  " }]) {
    assert.equal(validation.validateTalkInput({ ...input, settings: { ...input.settings, ...changes } }).success, false);
  }
  const { studioSelectionQuery } = load("@/lib/podcast/studio-themes");
  const query = new URLSearchParams(studioSelectionQuery(saved.settings));
  assert.equal(query.get("topicText"), "AI: aiuto o delega?");
  assert.equal(query.get("topicMode"), "custom");
  assert.equal(topic.normalizeVideoTopicMode(undefined), "episode");
});


test("Daily JSON controls are opt-in and leave other callers' compact defaults unchanged", async () => {
  const bodies = [];
  const provider = loader({ env: { PODCAST_AI_ENABLED: "true", OPENAI_API_KEY: "synthetic-only" }, fetcher: async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: '{"ok":true}' }] }] });
  } })("@/lib/podcast/llm-provider");
  const request = { model: "openai-default", instructions: "Fixture", input: "Synthetic", schemaName: "fixture", schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false } };
  await provider.generateLlmJson(request);
  await provider.generateLlmJson({ ...request, openai: { reasoningEffort: "medium", verbosity: "medium", timeoutMs: 240_000 } });
  assert.equal(bodies[0].reasoning.effort, "low");assert.equal(bodies[0].text.verbosity, "low");
  assert.equal(bodies[1].reasoning.effort, "medium");assert.equal(bodies[1].text.verbosity, "medium");
  assert.deepEqual(bodies[0].text.format, bodies[1].text.format);
  assert.equal(bodies[0].store, false);assert.equal(bodies[1].store, false);
  await assert.rejects(provider.generateLlmJson({ ...request, openai: { timeoutMs: 0 } }), /bounded range/);
  await assert.rejects(provider.generateLlmJson({ ...request, openai: { timeoutMs: 300_001 } }), /bounded range/);
  assert.equal(bodies.length, 2, "invalid timeouts cannot reach a provider");
});

test('Daily incomplete JSON retries only the failed operation once with the explicit bounded cap', async () => {
  const bodies=[];const events=[];
  const load=loader({env:{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'},fetcher:async(_url,init)=>{
    const q=JSON.parse(init.body);bodies.push(q);
    return Response.json(bodies.length===1?{status:'incomplete',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:100,output_tokens:12000},output:[]}:{status:'completed',usage:{input_tokens:100,output_tokens:7},output:[{type:'message',content:[{type:'output_text',text:'{"ok":true}'}]}]});
  }}),provider=load('@/lib/podcast/llm-provider'),telemetry=load('@/lib/podcast/provider-telemetry');
  const request={model:'openai-default',instructions:'Frozen fixture',input:'Same copy and evidence',schemaName:'fixture',schema:{},maxOutputTokens:12000,incompleteOutputLimit:20000};
  const result=await telemetry.withProviderTelemetry(async e=>{events.push(e);},()=>provider.generateLlmJson(request));
  assert.equal(result.data.ok,true);assert.deepEqual(bodies.map(b=>b.max_output_tokens),[12000,20000]);
  assert.equal(events.length,2);assert.equal(events[0].ok,false);assert.equal(events[0].outputTokens,12000);assert.equal(events[1].ok,true);
  assert.deepEqual({...bodies[0],max_output_tokens:0},{...bodies[1],max_output_tokens:0});
});

test('Daily incomplete recovery is bounded, budget-gated, and never retries credits, refusal or timeout inline', async () => {
  for(const mode of ['truncated','budget','credits','refusal','timeout']){
    let calls=0,admissions=0;
    const load=loader({env:{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-only'},fetcher:async()=>{
      calls++;
      if(mode==='credits')return Response.json({error:{code:'insufficient_quota'}},{status:429});
      if(mode==='timeout')throw new DOMException('Fixture timeout','TimeoutError');
      return Response.json({status:'incomplete',incomplete_details:{reason:mode==='refusal'?'content_filter':'max_output_tokens'},usage:{input_tokens:10,output_tokens:12000},output:[]});
    }}),provider=load('@/lib/podcast/llm-provider'),telemetry=load('@/lib/podcast/provider-telemetry');
    await assert.rejects(telemetry.withProviderTelemetry(async()=>{},()=>provider.generateLlmJson({model:'openai-default',instructions:'Fixture',input:'same',schemaName:'fixture',schema:{},maxOutputTokens:12000,incompleteOutputLimit:20000}),()=>{admissions++;if(mode==='budget'&&admissions===2)throw Error('Fixture budget denied');}));
    assert.equal(calls,mode==='truncated'?2:1,mode);assert.equal(admissions,mode==='truncated'||mode==='budget'?2:1,mode);
  }
});
