import "server-only";
import { createHash, randomUUID } from "node:crypto";
import type { TalkResponse } from "@/types/podcast";
import { podcastResearchSettings, researchRecordIsCurrent, PODCAST_RESEARCH_MODEL, type PodcastResearchRecord, type PodcastResearchResponse } from "./research-contract";
import { generatePodcastResearch, researchProviderConfiguration, ResearchProviderError, RESEARCH_TIMEOUT_MS } from "./research-provider";

export interface PodcastResearchStore {
  read(id: string): Promise<TalkResponse | undefined>;
  /** CAS on the saved talk version; concurrent requests cannot both submit. */
  claim(talk: TalkResponse, receipt: PodcastResearchRecord): Promise<boolean>;
  /** Must durably succeed before any provider submission. */
  recordAttempt(talkId: string, receipt: PodcastResearchRecord): Promise<void>;
  finish(talkId: string, receipt: PodcastResearchRecord): Promise<void>;
  attempt(attemptId: string): Promise<PodcastResearchRecord | undefined>;
}
export class PodcastResearchError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) {
    super(message); this.name = "PodcastResearchError";
  }
}
export function researchInputFingerprint(talk: TalkResponse): string {
  return createHash("sha256").update(JSON.stringify({ title: talk.title, topic: talk.topic, centralQuestion: talk.centralQuestion ?? "", description: talk.description ?? "", editorialInstructions: talk.editorialInstructions ?? "", language: talk.language, research: podcastResearchSettings(talk.settings.research) })).digest("hex");
}
export function podcastResearchBlockCode(talk: TalkResponse, now = new Date()): string | undefined {
  if (!talk.settings.research?.enabled) return undefined;
  if (researchRecordIsCurrent(talk.research, researchInputFingerprint(talk), now.getTime())) return undefined;
  if (!talk.research) return "research_missing";
  if (talk.research.status === "preparing") return "research_preparing";
  if (talk.research.fingerprint !== researchInputFingerprint(talk)) return "research_stale";
  if (talk.research.status === "uncertain") return "research_uncertain";
  if (talk.research.status === "failed") return "research_failed";
  return "research_stale";
}
function responseFor(talk: TalkResponse, now: Date, env: Record<string, string | undefined>): PodcastResearchResponse {
  const configuration = researchProviderConfiguration(env), blockCode = podcastResearchBlockCode(talk, now);
  const ready = researchRecordIsCurrent(talk.research, researchInputFingerprint(talk), now.getTime());
  const scopeMatches = talk.research?.fingerprint === researchInputFingerprint(talk);
  return { ...configuration, enabled: talk.settings.research?.enabled === true, ready, research: talk.research, scopeMatches, stale: Boolean(talk.research && !ready), ...(blockCode ? { blockCode } : {}) };
}

/** Read/reconcile receipts only. Loading, saving and replaying never call a provider. */
export async function readPodcastResearch(id: string, store: PodcastResearchStore, { now = new Date(), env = process.env }: { now?: Date; env?: Record<string, string | undefined> } = {}): Promise<PodcastResearchResponse> {
  let talk = await store.read(id);
  if (!talk) throw new PodcastResearchError("Talk not found", 404, "not_found");
  if (talk.research?.status === "preparing") {
    const completed = await store.attempt(talk.research.attemptId);
    if (completed && completed.status !== "preparing") {
      await store.finish(id, completed); talk = { ...talk, research: completed };
    } else if (Date.parse(talk.research.leaseUntil) <= now.getTime()) {
      // A crash between the Talk CAS and attempt insertion still cannot cause a
      // new submission. Reconstruct its durable marker before marking uncertain.
      if (!completed) await store.recordAttempt(id, talk.research);
      const uncertain: PodcastResearchRecord = { ...talk.research, status: "uncertain", completedAt: now.toISOString(), issue: "The research worker ended without a confirmed receipt; no automatic retry is permitted" };
      await store.finish(id, uncertain); talk = { ...talk, research: uncertain };
    }
    // A late real receipt or a newer owner wins over this reader's stale copy.
    talk = await store.read(id) ?? talk;
  }
  return responseFor(talk, now, env);
}

export async function preparePodcastResearch(id: string, store: PodcastResearchStore, {
  now = () => new Date(), env = process.env, generate = generatePodcastResearch, retryFailedAttemptId,
}: { now?: () => Date; env?: Record<string, string | undefined>; generate?: typeof generatePodcastResearch; retryFailedAttemptId?: string } = {}): Promise<PodcastResearchResponse> {
  const at = now();
  await readPodcastResearch(id, store, { now: at, env });
  const talk = await store.read(id);
  if (!talk) throw new PodcastResearchError("Talk not found", 404, "not_found");
  const settings = podcastResearchSettings(talk.settings.research), fingerprint = researchInputFingerprint(talk);
  if (!settings.enabled) throw new PodcastResearchError("Enable research and save the talk first", 409, "research_disabled");
  if (retryFailedAttemptId !== undefined && (talk.research?.status !== "failed" || talk.research.attemptId !== retryFailedAttemptId || talk.research.fingerprint !== fingerprint)) throw new PodcastResearchError("The failed research attempt changed; reload its receipt before an explicit retry", 409, "research_retry_conflict");
  if (researchRecordIsCurrent(talk.research, fingerprint, at.getTime())) return responseFor(talk, at, env);
  if (talk.research?.status === "preparing") throw new PodcastResearchError("Research is already being prepared", 409, "research_preparing");
  if (talk.research?.fingerprint === fingerprint && (talk.research.status === "uncertain" || talk.research.status === "failed" && !retryFailedAttemptId)) throw new PodcastResearchError("This research attempt is preserved and will not be submitted again automatically", 409, "research_" + talk.research.status);
  if (!researchProviderConfiguration(env).configured) throw new PodcastResearchError("Research requires the configured OpenAI provider and podcast AI to be enabled", 503, "research_unconfigured");
  const pending: PodcastResearchRecord = { attemptId: randomUUID(), fingerprint, provider: "openai", model: PODCAST_RESEARCH_MODEL, status: "preparing", startedAt: at.toISOString(), submittedAt: at.toISOString(), leaseUntil: new Date(at.getTime() + RESEARCH_TIMEOUT_MS + 60_000).toISOString() };
  if (!await store.claim(talk, pending)) throw new PodcastResearchError("The saved talk changed or another research request started; reload its current receipt", 409, "research_conflict");
  await store.recordAttempt(id, pending);
  // Ledger I/O can outlive this lease or a saved topic edit. Revalidate after
  // that await, immediately before submitting any paid request. A late worker
  // must neither revive an uncertain marker nor act for a newer owner.
  const beforeSubmission = await readPodcastResearch(id, store, { now: now(), env });
  if (beforeSubmission.ready && beforeSubmission.research?.attemptId === pending.attemptId) return beforeSubmission;
  const submissionTime = now();
  const stillOwnsPending = beforeSubmission.research?.attemptId === pending.attemptId && beforeSubmission.research.status === "preparing";
  const leaseUntil = Date.parse(beforeSubmission.research?.leaseUntil ?? "");
  const leaseExpired = leaseUntil <= submissionTime.getTime();
  const leaseCoversRequest = leaseUntil > submissionTime.getTime() + RESEARCH_TIMEOUT_MS;
  if (!stillOwnsPending || !beforeSubmission.scopeMatches || !beforeSubmission.enabled || !beforeSubmission.configured || !leaseCoversRequest) {
    if (stillOwnsPending) {
      if (leaseExpired) await readPodcastResearch(id, store, { now: submissionTime, env });
      else await store.finish(id, { ...pending, status: "failed", completedAt: submissionTime.toISOString(), issue: "The saved scope, provider or remaining research lease changed before submission; no provider request was sent" });
    }
    throw new PodcastResearchError("Research ownership, saved scope or readiness changed before submission; reload its preserved receipt", 409, "research_submission_changed");
  }
  let result: PodcastResearchRecord;
  try {
    const generated = await generate(talk, settings, at.toISOString(), { env });
    result = { ...pending, ...generated, status: "ready", completedAt: now().toISOString() };
  } catch (error) {
    const known = error instanceof ResearchProviderError ? error : new ResearchProviderError(true);
    result = { ...pending, ...known.receipt, status: known.uncertain ? "uncertain" : "failed", completedAt: now().toISOString(), issue: known.message };
  }
  // A failed persistence leaves the pre-submission marker; it cannot trigger a paid retry.
  await store.finish(id, result);
  const current = await store.read(id);
  if (!current) throw new PodcastResearchError("Talk not found; its research attempt receipt is preserved", 404, "not_found");
  return responseFor(current, now(), env);
}
