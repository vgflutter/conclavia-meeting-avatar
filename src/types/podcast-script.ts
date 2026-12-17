import type { PodcastEmotion } from "@conclavia/avatar-kit/performance";
import type { TalkRunMessageResponse } from "@/types/podcast-run";

/** Keep edited episodes within the conversation player's maximum turn count. */
export const MAX_SCRIPT_LINES = 60;

/** A sequence identifies the source row in this revision only. Omit it to insert. */
export interface PodcastScriptLine {
  sequence?: number;
  participantIndex: number;
  content: string;
  mood?: PodcastEmotion;
}

export interface PodcastScript {
  revision: number;
  approved: boolean;
  remainingRegenerations: number;
  messages: TalkRunMessageResponse[];
}

export type PodcastScriptChange =
  | { action: "save" | "approve"; revision: number; lines: PodcastScriptLine[] }
  | { action: "regenerate"; revision: number; sequence: number };
