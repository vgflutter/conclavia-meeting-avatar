import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

const nativeRequire = createRequire(import.meta.url);
/** Real editorial policy and director; only the provider transport is replaced. */
function loader(generate) {
  const cache = new Map();
  function load(name) {
    if (name === "server-only") return {};
    if (name === "@/lib/podcast/llm-provider") return { generateLlmJson: generate };
    if (!name.startsWith("@/")) return nativeRequire(name);
    const file = resolve("src", name.slice(2) + ".ts");
    if (cache.has(file)) return cache.get(file).exports;
    const target = { exports: {} }; cache.set(file, target);
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    runInNewContext(compiled, { module: target, exports: target.exports,
      require(dependency) { return load(dependency.startsWith(".") ? name.slice(0, name.lastIndexOf("/") + 1) + dependency.replace(/^\.\//u, "") : dependency); },
    }, { filename: file });
    return target.exports;
  }
  return load;
}
function payload() {
  return { arcPhase: "positions", phaseObjective: "Clarify the question", currentFocus: "Evidence and conditions", corePositions: [], keyConflict: "", contestedClaims: [], evidenceAndTradeoffs: [], openQuestions: [], agreements: [], unresolvedConflicts: [], turningPoints: [], floorQueue: [], conclusionReadiness: "developing", conclusionReason: "The exchange remains open", conclusion: { kind: "open", answer: "The question remains open", agreements: [], disagreements: [], conditions: [], openQuestions: [] } };
}
function fixture(load) {
  const talk = { title: "Bitcoin", topic: "Bitcoin adoption", centralQuestion: "Who bears the custody risk?", language: "it", participants: [{ kind: "ai", name: "A", role: "Analyst", assertiveness: 50, baselineTension: 30, patience: 50, interruptiveness: 20 }, { kind: "ai", name: "B", role: "Sceptic", assertiveness: 50, baselineTension: 30, patience: 50, interruptiveness: 20 }], moderator: { kind: "none" }, settings: { defaultModel: "openai-default", maxTurns: 10, targetDurationMinutes: 5, pace: "balanced" } };
  const run = { phase: "discussion", participantTurnCount: 1, maxTurns: 10, targetDurationMinutes: 5, estimatedAirtimeSeconds: 12, messages: [], discussionState: load("@/lib/podcast/talk-director").createInitialDiscussionState(talk) };
  return { talk, run };
}

test("editorial review honors every saved explicit default and legacy configured alias", async () => {
  for (const model of ["gpt-6.2-astra", "gpt-6.2-sol", "claude-fable-5-2", "claude-opus-5-5", "gemini-4-carbon", "gemini-4-neon", "openai-default", "claude-default", "gemini-default"]) {
    const requests = [], load = loader(async request => { requests.push(request); return { data: payload(), generation: { model: request.model, provider: "test", providerModel: "actual-test-model", inputTokens: 120, outputTokens: 40 } }; });
    const { talk, run } = fixture(load); talk.settings.defaultModel = model;
    const controller = new AbortController();
    const result = await load("@/lib/podcast/talk-editorial-review").reviewEditorialArc(talk, run, controller.signal);
    assert.equal(requests.length, 1); assert.equal(requests[0].model, model);
    assert.equal(requests[0].signal, controller.signal); assert.equal(requests[0].schemaName, "conclavia_editorial_review");
    assert.equal(requests[0].maxOutputTokens, 2200, "the existing request cap is unchanged");
    assert.equal(result.generation.providerModel, "actual-test-model");
    assert.equal(result.state.editorialInputTokens, 120); assert.equal(result.state.editorialOutputTokens, 40);
  }
});

test("a Claude-only episode does not require or call Gemini for its editorial desk", async () => {
  let calls = 0;
  const load = loader(async request => {
    calls++; assert.equal(request.model, "claude-fable-5-2", "only the saved Claude model is configured in this boundary");
    return { data: payload(), generation: { model: request.model, provider: "claude", inputTokens: 10, outputTokens: 5 } };
  });
  const { talk, run } = fixture(load); talk.settings.defaultModel = "claude-fable-5-2";
  const result = await load("@/lib/podcast/talk-editorial-review").reviewEditorialArc(talk, run);
  assert.equal(calls, 1); assert.equal(result.state.editorialReviewCount, 1);
});

test("the precise central question survives review while topic remains context and absent questions fall back", async () => {
  for (const centralQuestion of ["Who bears the custody risk?", undefined, ""]) {
    let request;
    const load = loader(async value => { request = value; return { data: payload(), generation: { model: value.model, provider: "openai" } }; });
    const { talk, run } = fixture(load); talk.centralQuestion = centralQuestion;
    const result = await load("@/lib/podcast/talk-editorial-review").reviewEditorialArc(talk, run);
    const expected = centralQuestion || talk.topic;
    assert.ok(request.input.includes("Topic: " + talk.topic));
    assert.ok(request.input.includes("Central question: " + expected));
    assert.equal(result.state.centralQuestion, expected);
    assert.match(request.instructions, /Never invent evidence, agreement, change of mind, or closure/u);
  }
});

test("participant and moderator overrides do not replace the separately selected editorial default", async () => {
  let model;
  const load = loader(async request => { model = request.model; return { data: payload(), generation: { model: request.model, provider: "openai" } }; });
  const { talk, run } = fixture(load); talk.settings.defaultModel = "gpt-6.2-sol";
  talk.participants.forEach(participant => { participant.modelOverride = "claude-fable-5-2"; });
  talk.moderator.modelOverride = "gemini-4-carbon";
  await load("@/lib/podcast/talk-editorial-review").reviewEditorialArc(talk, run);
  assert.equal(model, "gpt-6.2-sol");
});
