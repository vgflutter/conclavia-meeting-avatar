import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { generatePerformedTurn, modelForPlan } from "@/lib/podcast/advance-talk-run";
import { editScript, parseScriptChange, regenerationContext, scriptAllowance } from "@/lib/podcast/editorial-script";
import { getLlmModel } from "@/lib/podcast/llm-models";
import { isProviderConfigured } from "@/lib/podcast/llm-provider";
import { classifyProviderFailure } from "@/lib/podcast/provider-failure";
import { withProviderTelemetry, type ProviderObservation } from "@/lib/podcast/provider-telemetry";
import { podcastMutationIsSameOrigin, PodcastRequestError, readPodcastJson } from "@/lib/podcast/request-guard";
import { serializeTalkRun } from "@/lib/podcast/serialize-talk-run";
import { projectedRunAfterTurn } from "@/lib/podcast/talk-run-state";
import { buildTurnPrompt } from "@/lib/podcast/talk-run-prompt";
import { TalkRunModel } from "@/models/PodcastRun";
import type { PodcastScript } from "@/types/podcast-script";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const conflict = () => new PodcastRequestError("Copione aggiornato o in elaborazione. Ricarica prima di riprovare.", 409);

async function loadScript(context: Context) {
  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) throw new PodcastRequestError("Sessione non trovata.", 404);
  await connectToDatabase();
  const record = await TalkRunModel.findById(id).exec();
  if (!record) throw new PodcastRequestError("Sessione non trovata.", 404);
  const run = serializeTalkRun(record);
  const talk = run.talkSnapshot;
  if (run.status !== "completed" || talk?.settings.productionMode !== "editorial" ||
      talk.moderator.kind !== "none" || ![2, 3].includes(talk.participants.length) ||
      !talk.participants.every(person => person.kind === "ai"))
    throw new PodcastRequestError("Concludi prima il dibattito in modalità editoriale.", 409);
  const current = record.editorialScript;
  const attempts = record.scriptAttempts?.length ?? 0;
  const script: PodcastScript = {
    revision: current?.revision ?? 0,
    approved: current?.approved === true,
    messages: current ? JSON.parse(JSON.stringify(current.messages)) : run.messages,
    remainingRegenerations: scriptAllowance(run.maxTurns, attempts),
  };
  return { id, run, talk, script, attempts };
}

function failure(error: unknown) {
  if (error instanceof PodcastRequestError) return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof Error && error.name === "AbortError")
    return Response.json({ error: "Operazione annullata." }, { status: 499 });
  return Response.json({ error: "Operazione non completata. Controlla la revisione salvata prima di riprovare." }, { status: 503 });
}

export async function GET(_request: Request, context: Context) {
  try {
    const { script } = await loadScript(context);
    return Response.json({ script }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request, context: Context) {
  if (!podcastMutationIsSameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });
  try {
    const change = parseScriptChange(await readPodcastJson(request, 512_000));
    const { id, run, talk, script, attempts } = await loadScript(context);
    if (change.revision !== script.revision) throw conflict();
    const base = {
      _id: id, status: "completed",
      "editorialScript.revision": script.revision || { $exists: false },
    };
    // A recording can have an old, interrupted attempt. Reserve its cost forever,
    // but allow a new, explicit operator action after the provider timeout.
    const unlocked = {
      ...base,
      [`scriptAttempts.${attempts}`]: { $exists: false },
      scriptAttempts: { $not: { $elemMatch: {
        finishedAt: { $exists: false }, startedAt: { $gt: new Date(Date.now() - 130_000) },
      } } },
    };
    const approved = change.action === "approve";
    let messages = script.messages;
    let lease: Record<string, unknown> | undefined;
    let receipt: Record<string, unknown> = {};
    if (change.action === "regenerate") {
      if (script.approved) throw new PodcastRequestError("Riapri il copione prima di rigenerare una risposta.", 409);
      if (script.remainingRegenerations <= 0)
        throw new PodcastRequestError("Rigenerazioni esaurite. Puoi ancora modificare il testo e approvarlo.", 429);
      const { plan, context: prefix } = regenerationContext(talk, run, script.messages, change.sequence);
      const model = modelForPlan(talk, plan);
      if (!isProviderConfigured(getLlmModel(model).provider, model))
        throw new PodcastRequestError("Modello AI del personaggio non disponibile.", 503);
      const prompt = buildTurnPrompt(talk, prefix, plan);
      const token = randomUUID();
      request.signal.throwIfAborted();
      const claim = await TalkRunModel.updateOne(unlocked, {
        $push: { scriptAttempts: { token, model, revision: script.revision, sequence: change.sequence,
          startedAt: new Date(), outcome: "uncertain" } },
      }, { runValidators: true });
      if (!claim.matchedCount) throw conflict();
      const key = `scriptAttempts.${attempts}`;
      lease = { ...base, [`${key}.token`]: token, [`scriptAttempts.${attempts + 1}`]: { $exists: false } };
      let usage: ProviderObservation | undefined;
      const finish = (outcome: "completed" | "failed" | "uncertain") => ({
        [`${key}.finishedAt`]: new Date(), [`${key}.outcome`]: outcome,
        [`${key}.inputTokens`]: usage?.inputTokens, [`${key}.outputTokens`]: usage?.outputTokens,
      });
      try {
        const generation = await withProviderTelemetry(async event => { usage = event; },
          () => generatePerformedTurn({ ...prompt, model, signal: request.signal, maxOutputTokens: 1200 }));
        const row = projectedRunAfterTurn(talk, prefix, plan, generation.content, generation).messages.at(-1)!;
        messages = script.messages.map(m => m.sequence === change.sequence
          ? { ...row, inputTokens: generation.inputTokens, outputTokens: generation.outputTokens } : m);
        receipt = finish("completed");
      } catch (error) {
        const kind = classifyProviderFailure(error).kind;
        const uncertain = !usage?.ok && !["permanent", "credits_exhausted", "rate_limit"].includes(kind);
        await TalkRunModel.updateOne(lease, { $set: finish(uncertain ? "uncertain" : "failed") });
        throw new PodcastRequestError(uncertain
          ? "Esito del provider incerto. La richiesta è conteggiata e non viene ripetuta automaticamente."
          : "Il modello non ha prodotto un intervento valido. Il testo precedente è intatto.", request.signal.aborted ? 499 : 502);
      }
    } else {
      messages = editScript(talk, script, change.lines);
    }
    const revision = script.revision + 1;
    const saved = await TalkRunModel.updateOne(lease ?? unlocked, {
      $set: {
        ...receipt,
        editorialScript: { revision, approved, ...(approved ? { approvedAt: new Date() } : {}), messages },
      },
    }, { runValidators: true });
    if (!saved.matchedCount) throw conflict();
    return Response.json({ script: { revision, approved, messages,
      remainingRegenerations: script.remainingRegenerations - (lease ? 1 : 0) } satisfies PodcastScript });
  } catch (error) { return failure(error); }
}
