import "server-only";
import { TalkModel } from "@/models/PodcastTalk";
import { PodcastResearchAttemptModel } from "@/models/PodcastResearchAttempt";
import { serializeTalk } from "./serialize-talk";
import type { PodcastResearchStore } from "./research-service";

export const podcastResearchStore: PodcastResearchStore = {
  async read(id) { const talk = await TalkModel.findById(id).exec(); return talk ? serializeTalk(talk) : undefined; },
  async claim(talk, receipt) {
    const claimed = await TalkModel.findOneAndUpdate({ _id: talk.id, updatedAt: new Date(talk.updatedAt), "research.status": { $ne: "preparing" }, "research.attemptId": talk.research?.attemptId ?? { $exists: false } }, { $set: { research: receipt } }, { new: true }).exec();
    return Boolean(claimed);
  },
  async recordAttempt(talkId, receipt) {
    await PodcastResearchAttemptModel.updateOne({ _id: receipt.attemptId, talkId }, { $setOnInsert: { fingerprint: receipt.fingerprint, initialReceipt: receipt, receipt, transitions: [{ status: receipt.status, at: receipt.startedAt }] } }, { upsert: true }).exec();
  },
  async finish(talkId, receipt) {
    // Archive first: a crash before the Talk pointer update is reconciled by GET.
    await PodcastResearchAttemptModel.updateOne({ _id: receipt.attemptId, talkId, ...(receipt.status === "uncertain" ? { "receipt.status": { $ne: "ready" } } : {}) }, { $set: { receipt }, $push: { transitions: { status: receipt.status, at: receipt.completedAt ?? receipt.startedAt } } }).exec();
    const saved = await PodcastResearchAttemptModel.findById(receipt.attemptId).lean().exec();
    if (!saved || saved.talkId !== talkId) throw Error("Research attempt ledger is unavailable; receipt not committed");
    await TalkModel.updateOne({ _id: talkId, "research.attemptId": receipt.attemptId }, { $set: { research: saved?.receipt ?? receipt } }).exec();
  },
  async attempt(attemptId) { return (await PodcastResearchAttemptModel.findById(attemptId).lean().exec())?.receipt; },
};
