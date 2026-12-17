// Recovered from vgflutter/conclavia @ 5d4746f900a106defe1377131bce7ebbc5b69ca3.
// Namespaced podcast feature; existing Meeting records and runtime stay separate.
import type { LlmModelId } from "@/lib/podcast/llm-models";
import type { StudioCast, StudioGuestMode, StudioThemeId } from "@/lib/podcast/studio-themes";
import type { PodcastLayout } from "@conclavia/avatar-kit/types/podcast";
import type {PodcastVoiceProvider} from '@conclavia/avatar-kit/lib/podcast-voice-catalog';
import type { PodcastResearchRecord, PodcastResearchSettings } from "@/lib/podcast/research-contract";

export type TalkStatus = "draft" | "ready";
export type PerspectiveMode = "custom" | "automatic" | "random";
export type ParticipantKind = "ai" | "human" | "unassigned";
export type ParticipantSex = "female" | "male";
export type VoiceDelivery = "natural" | "energetic" | "authoritative";
export type ModeratorKind = "none" | "ai" | "human";
export type ModeratorStyle = "neutral" | "challenging" | "facilitating";
export type TalkPace = "fast" | "balanced" | "deep";
export type VideoMode = "cartoon";
export type TalkMoodStyle = "subtle" | "natural" | "marked";

export interface Participant {
  kind: ParticipantKind;
  /** Explicit character art in new programme snapshots. Never inferred from a voice. */
  studioPortrait?: "alex-graphite";
  sex: ParticipantSex;
  name: string;
  role: string;
  perspectiveMode: PerspectiveMode;
  perspectivePrompt: string;
  personalityPrompt?: string;
  goals?: string;
  nonNegotiables?: string;
  speakingStylePrompt?: string;
  modelOverride?: LlmModelId;
  voiceId?: string;
  voiceDelivery?: VoiceDelivery;
  assertiveness: number;
  patience: number;
  interruptiveness: number;
  baselineTension: number;
}

export interface ModeratorConfiguration {
  kind: ModeratorKind;
  name?: string;
  role?: string;
  instructions?: string;
  style: ModeratorStyle;
  modelOverride?: LlmModelId;
  voiceId?: string;
  voiceDelivery?: VoiceDelivery;
  canInterrupt: boolean;
  manageTime: boolean;
  summarizeAtEnd: boolean;
}

export interface TalkSettings {
  /** Older snapshots without a mode keep the live controls. */
  productionMode?: "editorial" | "live";
  research?: PodcastResearchSettings;
  voiceProvider?: PodcastVoiceProvider;
  maxTurns: number;
  targetDurationMinutes: number;
  videoMode: VideoMode;
  studioTheme: StudioThemeId;
  studioLayout?: PodcastLayout;
  studioCast?: StudioCast;
  studioGuest?: StudioGuestMode;
  videoTopicMode?: import("@/lib/podcast/video-topic").VideoTopicMode;
  videoTopicText?: string;
  defaultModel: LlmModelId;
  allowInterruptions: boolean;
  /** Authored sentence direction; omitted retains the original restrained prompt. */
  moodStyle?: TalkMoodStyle;
  /** Shared studio controls: .5 preserves the original expression/reaction strength. */
  expressionStrength?: number;
  listenerReactivity?: number;
  /** Deliberate hand/body acting and automatic camera energy; .5 retains legacy staging. */
  gestureStrength?: number;
  cameraEnergy?: number;
  /** Actual audible tail overlap; 0 disables it, omitted retains 420 ms. */
  interruptionOverlapMs?: number;
  pace: TalkPace;
}

export interface TalkInput {
  title: string;
  topic: string;
  centralQuestion?: string;
  editorialInstructions?: string;
  description?: string;
  language: string;
  participants: Participant[];
  moderator: ModeratorConfiguration;
  status: TalkStatus;
  settings: TalkSettings;
}

export interface TalkRecord extends TalkInput {
  research?: PodcastResearchRecord;
  createdAt: Date;
  updatedAt: Date;
}

export interface TalkResponse extends Omit<TalkInput, "description"> {
  /** Server-prepared evidence; client talk saves cannot author or replace it. */
  readonly research?: PodcastResearchRecord;
  id: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export type PodcastInput = TalkInput;
export type PodcastResponse = TalkResponse;
