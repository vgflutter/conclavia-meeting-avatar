import test from "node:test";
import assert from "node:assert/strict";
import type { TalkResponse } from "../../src/types/podcast";
import type { PodcastResearchDossier, PodcastResearchRecord, PodcastResearchSettings } from "../../src/lib/podcast/research-contract";
import { PODCAST_RESEARCH_MAX_AGE_MS } from "../../src/lib/podcast/research-contract";
import { generatePodcastResearch, researchProviderConfiguration, ResearchProviderError, validateResearchDossier } from "../../src/lib/podcast/research-provider";
import { preparePodcastResearch, readPodcastResearch, podcastResearchBlockCode, researchInputFingerprint, type PodcastResearchStore } from "../../src/lib/podcast/research-service";
import { bitcoinPodcastTemplate } from "../../src/lib/podcast/bitcoin-template";
import { validateTalkInput } from "../../src/lib/podcast/talk-validation";
import { serializeTalk } from "../../src/lib/podcast/serialize-talk";
import { TalkModel } from "../../src/models/PodcastTalk";
import { createInitialDiscussionState } from "../../src/lib/podcast/talk-director";
import { buildTurnPrompt } from "../../src/lib/podcast/talk-run-prompt";
import type { TalkRunResponse, TalkRunTurnPlan } from "../../src/types/podcast-run";
import { POST as researchPost, GET as researchGet } from "../../src/app/api/podcast/talks/[id]/research/route";

const env = { OPENAI_API_KEY: "synthetic-private-test-credential", PODCAST_AI_ENABLED: "true" };
const at = new Date("2026-12-11T14:00:00.000Z");
const settings: PodcastResearchSettings = { enabled: true, lookbackDays: 7, horizonMonths: 6 };
const sources = [{ id: "s1", title: "Primary data", url: "https://example.com/data" }, { id: "s2", title: "Independent review", url: "https://example.org/review" }];
function dossier(): PodcastResearchDossier {
  return { overview: "Two documented perspectives and explicitly conditional scenarios.", sources,
    facts: [1, 2, 3].map(n => ({ id: "f" + n, text: "A dated factual finding " + n, sourceIds: [n === 2 ? "s2" : "s1"] })),
    scenarios: (["bull", "base", "bear"] as const).map(kind => ({ kind, horizonMonths: 6, summary: "A conditional " + kind + " scenario", conditions: ["The stated adoption condition is met"], invalidation: ["The stated condition is contradicted"] })) };
}
function payload(data: unknown = dossier()) {
  return { id: "resp_synthetic", model: "gpt-6.2-astra", status: "completed", usage: { input_tokens: 500, output_tokens: 300, input_tokens_details: { cached_tokens: 100 } }, output: [
    { type: "web_search_call", status: "completed", action: { sources: sources.map(({ url, title }) => ({ url, title })) } },
    { type: "message", content: [{ type: "output_text", text: JSON.stringify(data), annotations: sources.map(({ url, title }) => ({ type: "url_citation", url, title })) }] },
  ] };
}
const topic = { title: "Bitcoin", topic: "Adoption and risk", centralQuestion: "What could change?", language: "it" };

function generalDossier(): PodcastResearchDossier {
  return { ...dossier(), overview: "Working time and productivity", scenarios: [],
    sources: [{ ...sources[0], kind: "primary" }, { ...sources[1], kind: "news" },
      { id: "s3", kind: "social", title: "Public discussion", url: "https://www.reddit.com/r/example/comments/abc123/time/", publishedAt: "2026-12-10" }],
    positions: [{argument: "Shorter working time", objection: "Training has a cost", sourceIds: ["s1", "s2"]}],
    socialSignals: [{text: "Who gets a shorter week?", sourceId: "s3"}] };
}

test("a single general-topic brief separates sourced positions, evidence and recent public discussions", async () => {
  const brief=generalDossier(), body=payload(brief);
  body.output[0].action!.sources.push({title:brief.sources[2].title,url:brief.sources[2].url});
  let calls=0;
  const result = await generatePodcastResearch({title:"Working time",topic:"Who benefits from AI?",language:"it"}, settings, at.toISOString(), {env,fetcher:async(_,options)=>{
    calls++;
    const request=JSON.parse(String(options?.body));
    assert.match(request.instructions,/Reddit/);
    assert.match(request.instructions,/independent news/);
    assert.match(request.instructions,/empty scenarios array/);
    assert.ok(request.text.format.schema.required.includes("positions"));
    assert.ok(request.text.format.schema.required.includes("socialSignals"));
    return Response.json(body);
  }});
  assert.equal(calls,1);
  assert.deepEqual(result.dossier,brief);
  assert.equal(result.citations?.length,3);
  const noPosts={...brief,socialSignals:[],sources:brief.sources.slice(0,2)};
  assert.deepEqual(validateResearchDossier(noPosts,noPosts.sources,settings,at.toISOString()),noPosts);
});

test("discussion links cannot back factual claims or scenarios and stale social links are omitted", () => {
  const brief=generalDossier();
  const validate=(d:PodcastResearchDossier)=>validateResearchDossier(d,d.sources,settings,at.toISOString());
  for(const publishedAt of [undefined,"2026-10-14","2027-01-20"]){
    const stale=generalDossier();stale.sources[2].publishedAt=publishedAt;
    assert.deepEqual(validate(stale).socialSignals,[]);
    assert.equal(validate(stale).sources.length,2);
  }
  const homepage=generalDossier();homepage.sources[2].url="https://www.reddit.com/r/example/";
  assert.deepEqual(validate(homepage).socialSignals,[]);
  assert.throws(()=>validateResearchDossier(brief,sources,settings,at.toISOString()),/Unverified source/);
  const invented=generalDossier();invented.socialSignals![0].sourceId="s1";assert.throws(()=>validate(invented),/Unverified discussion/);
  const mislabeled=generalDossier();mislabeled.sources[2].kind="primary";mislabeled.facts[0].sourceIds=["s3"];assert.throws(()=>validate(mislabeled),/Unsourced/);
  const argument=generalDossier();argument.positions![0].sourceIds=["s3"];assert.throws(()=>validate(argument),/Unsourced/);
  const target=generalDossier();target.scenarios=dossier().scenarios;target.scenarios[0].target={text:"forecast",sourceId:"s3"};assert.throws(()=>validate(target),/Unattributed/);
  assert.throws(()=>validate({...brief,sources:[brief.sources[0],brief.sources[2]]}),/Independent/);
});

test("research uses exactly one bounded live-search request and records actual model/usage/citations", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const request = JSON.parse(String(options?.body));
    assert.equal(request.model, "gpt-6.2-astra"); assert.equal(request.max_tool_calls, 6);
    assert.equal(request.store, false); assert.equal(request.stream, false); assert.equal(request.max_output_tokens, 7000);
    assert.deepEqual(request.tools, [{ type: "web_search", external_web_access: true }]);
    assert.equal(request.text.format.strict, true); assert.equal(request.tool_choice, "required");
    assert.match(request.instructions, /quoted data/); assert.match(request.instructions, /numerical probabilities/);
    assert.match(request.instructions, /observation time and quote currency/); assert.match(request.instructions, /at least two independent retrieved market sources/); assert.match(request.instructions, /omit the price numbers/);
    return Response.json(payload());
  };
  const result = await generatePodcastResearch(topic, settings, at.toISOString(), { fetcher, env });
  assert.equal(calls, 1); assert.equal(result.model, "gpt-6.2-astra"); assert.equal(result.responseId, "resp_synthetic");
  assert.deepEqual(result.usage, { inputTokens: 500, outputTokens: 300, cachedInputTokens: 100, webSearchCalls: 1 });
  assert.equal(result.citations?.length, 2); assert.equal(result.dossier.facts.length, 3);
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
});

test("unverified URLs, orphan facts, invented targets/probabilities and incomplete provider output are rejected without retry", async () => {
  const bad: unknown[] = [];
  const unknown = dossier(); unknown.sources = [...sources.slice(0, 1), { ...sources[1], url: "https://unvisited.example/claim" }]; bad.push(unknown);
  const orphan = dossier(); orphan.facts[0].sourceIds = ["unknown"]; bad.push(orphan);
  const target = dossier(); target.scenarios[0].target = { text: "Attributed forecast", sourceId: "unknown" }; bad.push(target);
  const price = dossier(); price.scenarios[0].summary = "Bitcoin will reach $200000"; bad.push(price);
  const probability = dossier(); probability.scenarios[0].summary = "Probability 80%"; bad.push(probability);
  for (const data of bad) {
    let calls = 0;
    await assert.rejects(generatePodcastResearch(topic, settings, at.toISOString(), { env, fetcher: async () => { calls++; return Response.json(payload(data)); } }), error => error instanceof ResearchProviderError && !error.uncertain && error.receipt.usage?.inputTokens === 500);
    assert.equal(calls, 1);
  }
  await assert.rejects(generatePodcastResearch(topic, settings, at.toISOString(), { env, fetcher: async () => Response.json({ ...payload(), status: "incomplete" }) }), ResearchProviderError);
  const attributed = dossier(); attributed.scenarios[0].target = { text: "The cited analyst's conditional price target", sourceId: "s1" };
  assert.equal(validateResearchDossier(attributed, sources, settings).scenarios[0].target?.sourceId, "s1");
});

test("research submits only its fingerprinted scope even when the caller supplies a full talk and old dossier", async () => {
  let calls = 0;
  const fullTalk = { ...topic, description: "Current background", editorialInstructions: "Compare the strongest opposing arguments", participants: [{ personalityPrompt: "PRIVATE_CHARACTER_" + "x".repeat(40_000), goals: "PRIVATE_GOALS" }], moderator: { instructions: "PRIVATE_MODERATOR" }, research: { dossier: { overview: "OLD_DOSSIER_" + "y".repeat(40_000) } }, id: "private-talk-id" };
  const result = await generatePodcastResearch(fullTalk, settings, at.toISOString(), { env, fetcher: async (_url, options) => {
    calls++; const request = JSON.parse(String(options?.body)), input = JSON.parse(request.input);
    assert.deepEqual(Object.keys(input).sort(), ["title", "topic", "centralQuestion", "description", "editorialInstructions", "language", "settings", "asOf"].sort());
    assert.equal(input.description, "Current background"); assert.equal(input.editorialInstructions, "Compare the strongest opposing arguments");
    assert.equal(input.asOf, at.toISOString()); assert.deepEqual(input.settings, settings);
    for (const privateValue of ["PRIVATE_CHARACTER", "PRIVATE_GOALS", "PRIVATE_MODERATOR", "OLD_DOSSIER", "private-talk-id"]) assert.equal(request.input.includes(privateValue), false);
    return Response.json(payload());
  } });
  assert.equal(calls, 1, "unrelated large saved fields do not exceed the research context limit");
  assert.equal(result.dossier.facts.length, 3);
});

test("lost responses are uncertain and configuration/HTTP errors never expose credentials or provider payloads", async () => {
  let calls = 0;
  await assert.rejects(generatePodcastResearch(topic, settings, at.toISOString(), { env, fetcher: async () => { calls++; throw Error(env.OPENAI_API_KEY); } }), error => error instanceof ResearchProviderError && error.uncertain && !error.message.includes(env.OPENAI_API_KEY));
  assert.equal(calls, 1);
  await assert.rejects(generatePodcastResearch(topic, settings, at.toISOString(), { env, fetcher: async () => Response.json({ error: { message: env.OPENAI_API_KEY } }, { status: 401 }) }), error => error instanceof ResearchProviderError && !error.uncertain && !JSON.stringify(error).includes(env.OPENAI_API_KEY));
  assert.deepEqual(researchProviderConfiguration({ OPENAI_API_KEY: "synthetic" }), { model: "gpt-6.2-astra", credentialConfigured: true, configured: false });
});

function fixture() {
  let talk: TalkResponse = { id: "0123456789abcdef01234567", title: "Bitcoin", topic: "Adoption and risk", centralQuestion: "What could change?", language: "it", participants: [], moderator: { kind: "none", style: "neutral", canInterrupt: false, manageTime: true, summarizeAtEnd: true }, status: "draft", settings: { research: settings, maxTurns: 10, targetDurationMinutes: 5, videoMode: "cartoon", studioTheme: "clean-line", defaultModel: "openai-default", allowInterruptions: true, pace: "balanced" }, createdAt: at.toISOString(), updatedAt: at.toISOString() };
  const attempts = new Map<string, PodcastResearchRecord>(), events: string[] = [];
  let version = 0;
  const store: PodcastResearchStore = {
    async read() { return structuredClone(talk); },
    async claim(previous, receipt) {
      if (previous.updatedAt !== talk.updatedAt || previous.research?.attemptId !== talk.research?.attemptId || talk.research?.status === "preparing") return false;
      talk = { ...talk, research: structuredClone(receipt), updatedAt: new Date(at.getTime() + ++version).toISOString() }; events.push("claim"); return true;
    },
    async recordAttempt(_id, receipt) { attempts.set(receipt.attemptId, structuredClone(receipt)); events.push("ledger"); },
    async finish(_id, receipt) { attempts.set(receipt.attemptId, structuredClone(receipt)); if (talk.research?.attemptId === receipt.attemptId) talk = { ...talk, research: structuredClone(receipt) }; events.push("finish"); },
    async attempt(id) { return structuredClone(attempts.get(id)); },
  };
  return { store, attempts, events, read: () => talk, edit: (patch: Partial<TalkResponse>) => { talk = { ...talk, ...patch }; } };
}

test("attempt and lease persist before submission, duplicates cannot charge twice, ready results are idempotent", async () => {
  const f = fixture(); let calls = 0, release!: () => void;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const generate: typeof generatePodcastResearch = async () => { calls++; assert.deepEqual(f.events, ["claim", "ledger"]); await barrier; return { dossier: dossier(), asOf: at.toISOString() }; };
  const first = preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate });
  while (!calls) await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate }), { code: "research_preparing" });
  release(); assert.equal((await first).ready, true);
  assert.equal((await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate })).ready, true);
  assert.equal(calls, 1); assert.equal(f.attempts.size, 1);
});

test("uncertain outcomes survive reload and repeated POST without another provider submission", async () => {
  const f = fixture(); let calls = 0;
  const generate: typeof generatePodcastResearch = async () => { calls++; throw new ResearchProviderError(true); };
  const result = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate });
  assert.equal(result.research?.status, "uncertain"); assert.equal(result.ready, false);
  assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: at })).research?.status, "uncertain");
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate }), { code: "research_uncertain" });
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate, retryFailedAttemptId: result.research!.attemptId }), { code: "research_retry_conflict" });
  assert.equal(calls, 1); assert.equal(f.attempts.size, 1);
});

test("failed attempts require an explicit matching retry ID; duplicate empty or stale retry requests cannot charge again", async () => {
  const f = fixture(); let calls = 0;
  const failure: typeof generatePodcastResearch = async () => { calls++; throw new ResearchProviderError(false, { usage: { inputTokens: 50, outputTokens: 30, webSearchCalls: 1 } }); };
  const failed = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: failure });
  assert.equal(failed.research?.status, "failed"); const failedId = failed.research!.attemptId;
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: failure }), { code: "research_failed" });
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: failure, retryFailedAttemptId: "another-attempt" }), { code: "research_retry_conflict" });
  let release!: () => void; const barrier = new Promise<void>(resolve => { release = resolve; });
  const retry = preparePodcastResearch(f.read().id, f.store, { env, now: () => at, retryFailedAttemptId: failedId, generate: async () => { calls++; await barrier; return { dossier: dossier(), asOf: at.toISOString() }; } });
  while (calls < 2) await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: failure, retryFailedAttemptId: failedId }), { code: "research_retry_conflict" });
  release(); assert.equal((await retry).ready, true);
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: failure, retryFailedAttemptId: failedId }), { code: "research_retry_conflict" });
  assert.equal(calls, 2); assert.equal(f.attempts.size, 2);
  assert.equal(f.attempts.get(failedId)?.usage?.inputTokens, 50, "prior consumption remains archived");
});

test("lease expiry preserves an uncertain attempt; durable ready receipt reconciles without a provider", async () => {
  const f = fixture(), pending: PodcastResearchRecord = { attemptId: "saved-attempt", fingerprint: researchInputFingerprint(f.read()), status: "preparing", startedAt: at.toISOString(), leaseUntil: new Date(at.getTime() + 1000).toISOString(), provider: "openai", model: "gpt-6.2-astra" };
  f.edit({ research: pending }); f.attempts.set(pending.attemptId, pending);
  const result = await readPodcastResearch(f.read().id, f.store, { env, now: new Date(at.getTime() + 2000) });
  assert.equal(result.research?.status, "uncertain");
  const ready: PodcastResearchRecord = { ...pending, status: "ready", asOf: at.toISOString(), dossier: dossier() };
  f.edit({ research: pending }); f.attempts.set(pending.attemptId, ready);
  assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: at })).ready, true);
});

test("research gates only enabled new runs; scope changes and stale dates invalidate admission, refresh archives the prior attempt", async () => {
  const f = fixture(); let calls = 0;
  const generate: typeof generatePodcastResearch = async (_talk, _settings, asOf) => { calls++; return { dossier: dossier(), asOf }; };
  assert.equal(podcastResearchBlockCode(f.read(), at), "research_missing");
  await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate });
  assert.equal(podcastResearchBlockCode(f.read(), at), undefined);
  const frozen = structuredClone(f.read());
  f.edit({ topic: "A materially different topic" });
  assert.equal(podcastResearchBlockCode(f.read(), at), "research_stale");
  assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: at })).scopeMatches, false);
  assert.equal(podcastResearchBlockCode(frozen, at), undefined, "a frozen run is independent of later edits");
  f.edit({ topic: frozen.topic });
  const later = new Date(at.getTime() + PODCAST_RESEARCH_MAX_AGE_MS);
  assert.equal(podcastResearchBlockCode(f.read(), later), "research_stale");
  await preparePodcastResearch(f.read().id, f.store, { env, now: () => later, generate });
  assert.equal(calls, 2); assert.equal(f.attempts.size, 2);
  f.edit({ settings: { ...f.read().settings, research: undefined } });
  assert.equal(podcastResearchBlockCode(f.read(), later), undefined);
});

test("a changed saved question exposes a new research scope without retrying its archived failed or uncertain request", async () => {
  for (const uncertain of [false, true]) {
    const f = fixture();
    const result = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { throw new ResearchProviderError(uncertain); } });
    const previous = structuredClone(result.research!);
    assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: at })).scopeMatches, true);
    f.edit({ centralQuestion: "A different saved research question" });
    const changed = await readPodcastResearch(f.read().id, f.store, { env, now: at });
    assert.equal(changed.scopeMatches, false); assert.equal(changed.blockCode, "research_stale");
    await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, retryFailedAttemptId: previous.attemptId }), { code: "research_retry_conflict" });
    let calls = 0;
    const prepared = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { calls++; return { dossier: dossier(), asOf: at.toISOString() }; } });
    assert.equal(prepared.ready, true); assert.equal(prepared.scopeMatches, true); assert.equal(calls, 1);
    assert.notEqual(prepared.research?.attemptId, previous.attemptId);
    assert.deepEqual(f.attempts.get(previous.attemptId), previous, "the old charge/uncertainty record is retained verbatim");
  }
});

test("persistence failure prevents submission", async () => {
  const f = fixture(); let calls = 0;
  f.store.recordAttempt = async () => { throw Error("storage unavailable"); };
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { calls++; return { dossier: dossier() }; } }), /storage unavailable/u);
  assert.equal(calls, 0); assert.equal(f.read().research?.status, "preparing");
});

test("a late completed request cannot overwrite or report readiness for a newer research owner", async () => {
  const f = fixture(); let clock = at, calls = 0, release!: () => void;
  const barrier = new Promise<void>(resolve => { release = resolve; });
  const first = preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async (_topic, _settings, asOf) => { calls++; await barrier; return { dossier: dossier(), asOf }; } });
  while (!calls) await new Promise(resolve => setImmediate(resolve));
  const firstId = f.read().research!.attemptId;
  clock = new Date(at.getTime() + 5 * 60_000);
  assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: clock })).research?.status, "uncertain");
  f.edit({ topic: "A newly saved research scope" });
  const second = await preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async (_topic, _settings, asOf) => ({ dossier: dossier(), asOf }) });
  const secondId = second.research!.attemptId; assert.notEqual(firstId, secondId);
  release(); const late = await first;
  assert.equal(late.research?.attemptId, secondId);
  assert.equal(f.read().research?.attemptId, secondId);
  assert.equal(f.attempts.get(firstId)?.status, "ready", "the actual late receipt remains in its own attempt ledger");
  assert.equal(f.attempts.size, 2);
});

test("a crash between claim and attempt insertion reconstructs the marker without submitting", async () => {
  const f = fixture(), pending: PodcastResearchRecord = { attemptId: "before-ledger-crash", fingerprint: researchInputFingerprint(f.read()), status: "preparing", provider: "openai", model: "gpt-6.2-astra", startedAt: at.toISOString(), leaseUntil: at.toISOString() };
  f.edit({ research: pending });
  const result = await readPodcastResearch(f.read().id, f.store, { env, now: at });
  assert.equal(result.research?.status, "uncertain"); assert.equal(f.attempts.get(pending.attemptId)?.status, "uncertain");
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => assert.fail("must not submit an uncertain attempt") }), { code: "research_uncertain" });
});

test("a topic saved during ledger persistence stops the old request before provider submission and releases its lease", async () => {
  const f = fixture(), record = f.store.recordAttempt.bind(f.store); let calls = 0;
  f.store.recordAttempt = async (id, receipt) => { await record(id, receipt); f.edit({ topic: "A newly saved question" }); };
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { calls++; return { dossier: dossier(), asOf: at.toISOString() }; } }), { code: "research_submission_changed" });
  assert.equal(calls, 0); assert.equal(f.read().research?.status, "failed");
  assert.equal((await readPodcastResearch(f.read().id, f.store, { env, now: at })).scopeMatches, false);
  f.store.recordAttempt = record;
  const fresh = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { calls++; return { dossier: dossier(), asOf: at.toISOString() }; } });
  assert.equal(fresh.ready, true); assert.equal(calls, 1); assert.equal(f.attempts.size, 2);
});

test("saving unrelated cast/model settings during persistence keeps the same research request", async () => {
  const f = fixture(), record = f.store.recordAttempt.bind(f.store); let calls = 0;
  f.store.recordAttempt = async (id, receipt) => {
    await record(id, receipt);
    f.edit({ settings: { ...f.read().settings, defaultModel: "gemini-4-carbon" }, updatedAt: new Date(at.getTime() + 1).toISOString() });
  };
  const result = await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => { calls++; return { dossier: dossier(), asOf: at.toISOString() }; } });
  assert.equal(result.ready, true); assert.equal(calls, 1); assert.equal(f.attempts.size, 1);
});

test("a lease that expires while its ledger is suspended never submits or revives the uncertain attempt", async () => {
  const f = fixture(), record = f.store.recordAttempt.bind(f.store); let calls = 0, clock = at;
  f.store.recordAttempt = async (id, receipt) => { await record(id, receipt); clock = new Date(at.getTime() + 5 * 60_000); };
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async () => { calls++; return { dossier: dossier(), asOf: clock.toISOString() }; } }), { code: "research_submission_changed" });
  assert.equal(calls, 0); assert.equal(f.read().research?.status, "uncertain");
  const original = f.read().research!;
  assert.equal(f.attempts.get(original.attemptId)?.status, "uncertain");
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, retryFailedAttemptId: original.attemptId, generate: async () => assert.fail("uncertain requests cannot be retried") }), { code: "research_retry_conflict" });
});

test("a delayed ledger must leave enough lease for the whole provider timeout before any request is sent", async () => {
  const f = fixture(), record = f.store.recordAttempt.bind(f.store); let calls = 0, clock = at;
  f.store.recordAttempt = async (id, receipt) => { await record(id, receipt); clock = new Date(at.getTime() + 2 * 60_000); };
  await assert.rejects(preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async () => { calls++; return { dossier: dossier(), asOf: clock.toISOString() }; } }), { code: "research_submission_changed" });
  assert.equal(calls, 0); assert.equal(f.read().research?.status, "failed", "known pre-submission refusal does not pretend a charge is uncertain");
  assert.match(f.read().research!.issue!, /no provider request was sent/u);
  const refusedId = f.read().research!.attemptId; f.store.recordAttempt = record;
  const retry = await preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, retryFailedAttemptId: refusedId, generate: async () => { calls++; return { dossier: dossier(), asOf: clock.toISOString() }; } });
  assert.equal(retry.ready, true); assert.equal(calls, 1); assert.equal(f.attempts.size, 2);
});

test("an old worker resumed after a newer owner was claimed cannot submit or replace that owner's receipt", async () => {
  const f = fixture(), record = f.store.recordAttempt.bind(f.store); let oldCalls = 0, clock = at, entered!: () => void, resume!: () => void;
  const suspended = new Promise<void>(resolve => { entered = resolve; }), barrier = new Promise<void>(resolve => { resume = resolve; });
  let first = true;
  f.store.recordAttempt = async (id, receipt) => { await record(id, receipt); if (first) { first = false; entered(); await barrier; } };
  const old = preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async () => { oldCalls++; return { dossier: dossier(), asOf: clock.toISOString() }; } });
  await suspended;
  const oldId = f.read().research!.attemptId;
  clock = new Date(at.getTime() + 5 * 60_000);
  await readPodcastResearch(f.read().id, f.store, { env, now: clock });
  f.edit({ topic: "The new owner's saved scope" });
  const fresh = await preparePodcastResearch(f.read().id, f.store, { env, now: () => clock, generate: async () => ({ dossier: dossier(), asOf: clock.toISOString() }) });
  const newId = fresh.research!.attemptId;
  const rejected = assert.rejects(old, { code: "research_submission_changed" }); resume(); await rejected;
  assert.equal(oldCalls, 0); assert.notEqual(oldId, newId);
  assert.equal(f.read().research?.attemptId, newId); assert.equal(f.read().research?.status, "ready");
  assert.equal(f.attempts.get(oldId)?.status, "uncertain"); assert.equal(f.attempts.size, 2);
});

test("research settings survive validation and serialization while clients cannot author the dossier", () => {
  const input = bitcoinPodcastTemplate(); input.settings.research = settings;
  const forged = { ...input, research: { status: "ready", dossier: dossier() } };
  const validated = validateTalkInput(forged); assert.ok(validated.success);
  assert.equal("research" in validated.data, false);
  const document = new TalkModel({ ...validated.data, createdAt: at, updatedAt: at });
  assert.equal(document.validateSync(), undefined);
  assert.deepEqual(serializeTalk(document).settings.research, settings);
  for (const bad of [{ enabled: "yes", lookbackDays: 7, horizonMonths: 6 }, { enabled: true, lookbackDays: 2, horizonMonths: 6 }, { enabled: true, lookbackDays: 7, horizonMonths: 2 }]) {
    assert.equal(validateTalkInput({ ...input, settings: { ...input.settings, research: bad } }).success, false);
  }
  const legacy = { ...input, settings: { ...input.settings, research: undefined } };
  const parsed = validateTalkInput(legacy); assert.ok(parsed.success); assert.equal(parsed.data.settings.research, undefined);
});

test("turn prompts reuse the frozen dossier, date and conditional distinctions", async () => {
  const f = fixture();
  await preparePodcastResearch(f.read().id, f.store, { env, now: () => at, generate: async () => ({ dossier: dossier(), asOf: at.toISOString() }) });
  const talk = f.read(), run: TalkRunResponse = { id: "run", talkId: talk.id, status: "idle", phase: "discussion", participantTurnCount: 0, maxTurns: 10, targetDurationMinutes: 5, estimatedAirtimeSeconds: 0, nextParticipantIndex: 0, hasPreparedTurn: false, discussionState: createInitialDiscussionState(talk), talkSnapshot: structuredClone(talk), messages: [], startedAt: at.toISOString(), createdAt: at.toISOString(), updatedAt: at.toISOString() };
  const plan: TalkRunTurnPlan = { speakerType: "moderator", speakerName: "Host", intent: "question", threadLabel: "Bitcoin", arcPhase: "examination", preparationMode: "reactive", referenceStyle: "idea_first", minWords: 10, maxWords: 30 };
  const prompt = buildTurnPrompt(run.talkSnapshot!, run, plan);
  assert.match(prompt.input, /Frozen research dossier/); assert.match(prompt.input, /2026-12-11T14:00:00/);
  assert.match(prompt.input, /not predictions/); assert.match(prompt.input, /https:\/\/example.com\/data/);
  assert.doesNotMatch(buildTurnPrompt({ ...run.talkSnapshot!, settings: { ...run.talkSnapshot!.settings, research: { ...settings, enabled: false } } }, run, plan).input, /Frozen research dossier/);
  f.edit({ topic: "New topic", research: undefined });
  assert.equal(buildTurnPrompt(run.talkSnapshot!, run, plan).input, prompt.input);
});

test("research route rejects foreign origins, non-JSON/oversized bodies and forged dossiers before database access", async () => {
  const url = "http://localhost:3107/api/podcast/talks/0123456789abcdef01234567/research", context = { params: Promise.resolve({ id: "0123456789abcdef01234567" }) };
  const request = (body: string, extra: Record<string, string> = {}) => new Request(url, { method: "POST", headers: { "content-type": "application/json", ...extra }, body });
  assert.equal((await researchPost(request("{}", { origin: "https://foreign.example" }), context)).status, 403);
  assert.equal((await researchPost(request(JSON.stringify({ research: { status: "ready" } })), context)).status, 400);
  assert.equal((await researchPost(request(JSON.stringify({ retryFailedAttemptId: "not-a-valid-id" })), context)).status, 400);
  assert.equal((await researchPost(request(" ".repeat(1025)), context)).status, 413);
  assert.equal((await researchPost(new Request(url, { method: "POST", body: "{}" }), context)).status, 400);
  assert.equal((await researchGet(new Request(url), { params: Promise.resolve({ id: "invalid" }) })).status, 404);
});
