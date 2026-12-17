import { Schema, model, models, type Model } from "mongoose";
import type { PodcastResearchRecord } from "@/lib/podcast/research-contract";

interface ResearchAttempt {
  _id: string;
  talkId: string;
  fingerprint: string;
  initialReceipt: PodcastResearchRecord;
  receipt: PodcastResearchRecord;
  transitions: { status: PodcastResearchRecord["status"]; at: string }[];
}
const schema = new Schema<ResearchAttempt>({
  _id: { type: String, required: true },
  talkId: { type: String, required: true, index: true },
  fingerprint: { type: String, required: true },
  initialReceipt: { type: Schema.Types.Mixed, required: true, immutable: true },
  receipt: { type: Schema.Types.Mixed, required: true },
  transitions: { type: [new Schema({ status: { type: String, required: true }, at: { type: String, required: true } }, { _id: false })], default: [] },
}, { timestamps: true });
export const PodcastResearchAttemptModel = (models.PodcastResearchAttempt as Model<ResearchAttempt> | undefined)
  ?? model<ResearchAttempt>("PodcastResearchAttempt", schema, "podcast_research_attempts");
