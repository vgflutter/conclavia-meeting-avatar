import { localKokoroSpeechResponse, LocalKokoroError } from "@conclavia/avatar-kit/lib/local-kokoro-tts";
import {elevenLabsSpeechResponse,ElevenLabsSpeechError} from '@conclavia/avatar-kit/speech/server';
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { inworldSpeechResponse, SpeechServiceError } from "@/lib/inworld-tts";
import { limitedSpeechResponse } from "@/lib/speech-request-limit";
import { playablePodcastTurns, podcastSpeechOptions, publicPodcastSpeechConfig } from "@/lib/podcast/speech";
import { podcastMutationIsSameOrigin, PodcastRequestError, readPodcastJson } from "@/lib/podcast/request-guard";
import { TalkRunModel } from "@/models/PodcastRun";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Explicit operator action only; never called by polling, page rendering or broadcasts. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!podcastMutationIsSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) return Response.json({ error: "Podcast run not found" }, { status: 404 });
  let sequence: number,revision:number|undefined;
  try {
    const input = await readPodcastJson(request, 200);
    if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key=>key!=="sequence"&&key!=="revision") ||
      ("revision" in input&&(!Number.isSafeInteger(input.revision)||Number(input.revision)<1)) ||
      !("sequence" in input) || !Number.isSafeInteger(input.sequence) || Number(input.sequence) < 1) {
      throw new PodcastRequestError("A stored AI turn sequence is required");
    }
    sequence = Number(input.sequence);
    if("revision" in input)revision=Number(input.revision);
  } catch (error) {
    return Response.json({ error: error instanceof PodcastRequestError ? error.message : "Invalid request" },
      { status: error instanceof PodcastRequestError ? error.status : 400 });
  }
  const config = await publicPodcastSpeechConfig();
  if (!config.ready) return Response.json({ error: "Podcast voice is disabled or unavailable" }, { status: 503 });
  try {
    await connectToDatabase();
    const run = await TalkRunModel.findById(id).select("status talkSnapshot messages editorialScript").lean();
    if(!run)return Response.json({error:"Podcast run not found"},{status:404});
    const messages=playablePodcastTurns(run,revision);
    if(!messages)return Response.json({error:"Serve la versione approvata del copione. Riapri lo studio."},{status:409});
    const speech=podcastSpeechOptions({talkSnapshot:run.talkSnapshot,messages},sequence);
    if (!speech) return Response.json({ error: "Stored AI turn not found or unsupported" }, { status: 404 });
    if (!config.providers?.[speech.provider]) return Response.json({ error: "Selected podcast voice is unavailable" }, { status: 503 });
    return await limitedSpeechResponse(`podcast:${id}`, () => speech.provider === "kokoro"
      ? localKokoroSpeechResponse({ ...speech, signal: request.signal })
      : speech.provider === 'elevenlabs' ? elevenLabsSpeechResponse({...speech,model:config.models.elevenlabs,signal:request.signal})
      : inworldSpeechResponse({ ...speech, model: config.model, signal: request.signal }));
  } catch (error) {
    return Response.json({ error: "Podcast voice unavailable" }, { status: error instanceof SpeechServiceError || error instanceof LocalKokoroError || error instanceof ElevenLabsSpeechError ? error.status : 503 });
  }
}
