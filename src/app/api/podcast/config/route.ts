import { publicPodcastSpeechConfig } from "@/lib/podcast/speech";
import {podcastAiConfiguration} from '@/lib/podcast/provider-config';

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Readiness flags only: no credentials, model requests or database access. */
export async function GET() {
  return Response.json({
    ai: podcastAiConfiguration(),
    speech: await publicPodcastSpeechConfig(),
  }, { headers: { "Cache-Control": "no-store" } });
}
