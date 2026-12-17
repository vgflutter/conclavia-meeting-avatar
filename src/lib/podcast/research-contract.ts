/** Browser-safe podcast research contract. No credentials, persistence or provider adapters. */
export const PODCAST_RESEARCH_MODEL = "gpt-6.2-astra";
export const PODCAST_RESEARCH_MAX_AGE_MS = 6 * 60 * 60 * 1000;
export const PODCAST_RESEARCH_LOOKBACK_DAYS = [1, 7, 30] as const;
export const PODCAST_RESEARCH_HORIZON_MONTHS = [1, 6, 12] as const;

export interface PodcastResearchSettings {
  enabled: boolean;
  lookbackDays: 1 | 7 | 30;
  horizonMonths: 1 | 6 | 12;
}
export type PodcastSourceKind = "primary" | "news" | "analysis" | "social";
export interface PodcastResearchDossier {
  overview: string;
  facts: { id: string; text: string; sourceIds: string[] }[];
  sources: { id: string; title: string; url: string; publishedAt?: string; kind?: PodcastSourceKind }[];
  /** Optional for saved dossiers produced before the debate format. */
  positions?: { argument: string; objection: string; sourceIds: string[] }[];
  socialSignals?: { text: string; sourceId: string }[];
  scenarios: {
    kind: "bull" | "base" | "bear";
    horizonMonths: 1 | 6 | 12;
    summary: string;
    conditions: string[];
    invalidation: string[];
    target?: { text: string; sourceId: string };
  }[];
}
export interface PodcastResearchUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  webSearchCalls: number;
}
export interface PodcastResearchRecord {
  attemptId: string;
  fingerprint: string;
  status: "preparing" | "ready" | "failed" | "uncertain";
  startedAt: string;
  leaseUntil: string;
  submittedAt?: string;
  asOf?: string;
  completedAt?: string;
  provider: "openai";
  model: string;
  responseId?: string;
  usage?: PodcastResearchUsage;
  citations?: { url: string; title: string }[];
  dossier?: PodcastResearchDossier;
  issue?: string;
}
export interface PodcastResearchResponse {
  ready: boolean;
  enabled: boolean;
  configured: boolean;
  credentialConfigured: boolean;
  model: string;
  research?: PodcastResearchRecord;
  stale: boolean;
  scopeMatches: boolean;
  blockCode?: string;
}

export function podcastResearchSettings(value?: Partial<PodcastResearchSettings>): PodcastResearchSettings {
  return {
    enabled: value?.enabled === true,
    lookbackDays: PODCAST_RESEARCH_LOOKBACK_DAYS.includes(value?.lookbackDays as 1 | 7 | 30) ? value!.lookbackDays! : 7,
    horizonMonths: PODCAST_RESEARCH_HORIZON_MONTHS.includes(value?.horizonMonths as 1 | 6 | 12) ? value!.horizonMonths! : 6,
  };
}

export function researchRecordIsCurrent(record: PodcastResearchRecord | undefined, fingerprint: string, now = Date.now()): boolean {
  const at = Date.parse(record?.asOf ?? "");
  return record?.status === "ready" && Boolean(record.dossier) && record.fingerprint === fingerprint
    && Number.isFinite(at) && at <= now + 60_000 && now - at < PODCAST_RESEARCH_MAX_AGE_MS;
}
