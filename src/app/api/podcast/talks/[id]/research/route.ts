import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { podcastMutationIsSameOrigin, readPodcastJson, PodcastRequestError } from "@/lib/podcast/request-guard";
import { readPodcastResearch, preparePodcastResearch, PodcastResearchError } from "@/lib/podcast/research-service";
import { podcastResearchStore } from "@/lib/podcast/research-store";

export const runtime = "nodejs";
interface Context { params: Promise<{ id: string }> }
function failure(error: unknown) {
  if (error instanceof PodcastRequestError) return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof PodcastResearchError) return Response.json({ error: error.message, code: error.code }, { status: error.status });
  // Provider payloads and configuration never enter public error responses/logs.
  return Response.json({ error: "Unable to persist or load the research receipt; no automatic submission retry", code: "research_storage" }, { status: 500 });
}
export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) return Response.json({ error: "Talk not found" }, { status: 404 });
  try { await connectToDatabase(); return Response.json(await readPodcastResearch(id, podcastResearchStore), { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return failure(error); }
}
export async function POST(request: Request, context: Context) {
  if (!podcastMutationIsSameOrigin(request)) return Response.json({ error: "Cross-origin podcast mutations are blocked" }, { status: 403 });
  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) return Response.json({ error: "Talk not found" }, { status: 404 });
  try {
    const body = await readPodcastJson(request, 1024);
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).some(key => key !== "retryFailedAttemptId")) throw new PodcastRequestError("Save the talk first, then submit an empty request or identify the failed attempt to retry");
    const retryFailedAttemptId = "retryFailedAttemptId" in body ? body.retryFailedAttemptId : undefined;
    if (retryFailedAttemptId !== undefined && (typeof retryFailedAttemptId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(retryFailedAttemptId))) throw new PodcastRequestError("Invalid failed research attempt ID");
    await connectToDatabase();
    const result = await preparePodcastResearch(id, podcastResearchStore, { retryFailedAttemptId });
    return Response.json(result, { status: result.research?.status === "uncertain" ? 409 : result.ready ? 200 : 422, headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}
