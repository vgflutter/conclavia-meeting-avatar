import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { connectToDatabase } from "../../src/lib/mongodb";
import { bitcoinPodcastTemplate } from "../../src/lib/podcast/bitcoin-template";
import { TalkModel } from "../../src/models/PodcastTalk";
import { TalkRunModel } from "../../src/models/PodcastRun";
import type { TalkResponse } from "../../src/types/podcast";
import type { TalkRunResponse } from "../../src/types/podcast-run";
import type { PodcastScript } from "../../src/types/podcast-script";

test("the editorial cut is revisioned, approved separately and never overwrites the original debate", async ({ request, baseURL }) => {
  if (baseURL !== "http://127.0.0.1:3101" || process.env.MONGODB_URI !== "mongodb://127.0.0.1:27018" ||
      !process.env.MONGODB_DB_NAME?.startsWith("conclavia_e2e_") ||
      process.env.PODCAST_AI_ENABLED !== "false" || process.env.PODCAST_SPEECH_ENABLED !== "false") {
    throw new Error("Only the isolated E2E server and temporary MongoDB with AI and speech disabled are allowed");
  }
  const mongo = await connectToDatabase();
  expect(mongo.connection.name).toBe(process.env.MONGODB_DB_NAME);
  const flags = await (await request.get("/api/podcast/config")).json();
  expect(flags.ai.enabled).toBe(false);
  expect(flags.speech.enabled).toBe(false);

  const data = bitcoinPodcastTemplate();
  data.title = "E2E Editorial Script " + randomUUID();
  data.settings.productionMode = "editorial";
  data.settings.research = { enabled: false, lookbackDays: 7, horizonMonths: 6 };
  const created = await request.post("/api/podcast/talks", { data });
  expect(created.status(), await created.text()).toBe(201);
  const talk: TalkResponse = (await created.json()).talk;
  try {
    expect(talk.settings.productionMode).toBe("editorial");
    const started = await request.post(`/api/podcast/talks/${talk.id}/runs`);
    expect(started.status(), await started.text()).toBe(201);
    const run: TalkRunResponse = (await started.json()).run;
    const path = `/api/podcast/runs/${run.id}`;
    const scriptUrl = path + "/script";
    expect((await request.get(scriptUrl)).status()).toBe(409);

    // Seed only the finished dialogue. All script mutations go through HTTP.
    const original = ["Prima domanda.", "Risposta da tagliare.", "Conclusione originale."];
    const seeded = await TalkRunModel.updateOne({ _id: run.id, talkId: talk.id, status: "idle" }, {
      $set: { status: "completed", phase: "completed", completedAt: new Date(), participantTurnCount: original.length,
        messages: original.map((content, index) => ({
          sequence: index + 1, participantIndex: index, speakerType: "participant", origin: "ai",
          speakerName: talk.participants[index].name, speakerRole: talk.participants[index].role,
          content, threadLabel: "Dibattito", createdAt: new Date(),
          performance: { version: 1, source: "ai", sentences: [
            { text: content, mood: "curiosity", intensity: .5, listenerMood: "attention", listenerIntensity: .3 },
          ] },
        })) },
    }, { runValidators: true });
    expect(seeded.matchedCount).toBe(1);
    const readRun = async (output = false): Promise<TalkRunResponse> => {
      const response = await request.get(path + (output ? "?output=1" : ""));
      expect(response.status(), await response.text()).toBe(200);
      return (await response.json()).run;
    };
    const readScript = async (): Promise<PodcastScript> => {
      const response = await request.get(scriptUrl);
      expect(response.status(), await response.text()).toBe(200);
      return (await response.json()).script;
    };
    const history = (await readRun()).messages;
    expect(history.map(row => row.content)).toEqual(original);
    expect(await readScript()).toMatchObject({ revision: 0, approved: false, messages: history });
    expect((await readRun(true)).messages).toEqual([]);

    const draft = { action: "save", revision: 0, lines: [
      { sequence: 1, participantIndex: 0, content: original[0] },
      { participantIndex: 1, content: "Una nuova obiezione.", mood: "doubt" },
      { sequence: 3, participantIndex: 2, content: "Sintesi definitiva." },
    ] };
    const saved = await request.post(scriptUrl, { data: draft });
    expect(saved.status(), await saved.text()).toBe(200);
    const cut = await readScript();
    expect(cut).toMatchObject({ revision: 1, approved: false });
    expect(cut.messages.map(row => row.content)).toEqual(draft.lines.map(row => row.content));
    expect(cut.messages[0].performance).toEqual(history[0].performance);
    expect(cut.messages[1].performance?.sentences[0].mood).toBe("doubt");
    expect((await readRun(true)).messages).toEqual([]);
    expect((await request.post(scriptUrl, { data: draft })).status()).toBe(409);

    const lines = cut.messages.map(({ sequence, content, participantIndex }) => ({ sequence, content, participantIndex }));
    const approved = await request.post(scriptUrl, { data: { action: "approve", revision: 1, lines } });
    expect(approved.status(), await approved.text()).toBe(200);
    expect(await readScript()).toMatchObject({ revision: 2, approved: true, messages: cut.messages });
    expect((await readRun(true)).messages).toEqual(cut.messages);
    expect((await readRun()).messages).toEqual(history);
    expect((await request.post(scriptUrl, { data: { action: "save", revision: 2, lines } })).status()).toBe(200);
    expect((await readRun(true)).messages).toEqual([]);
    expect((await readRun()).messages).toEqual(history);
  } finally {
    await TalkRunModel.deleteMany({ talkId: talk.id, "talkSnapshot.title": data.title });
    await TalkModel.deleteOne({ _id: talk.id, title: data.title });
  }
});
