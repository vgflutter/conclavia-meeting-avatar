import type { TalkResponse } from "@/types/podcast";
import type { TalkRunMessageResponse, TalkRunResponse, TalkRunTurnPlan } from "@/types/podcast-run";
import { MAX_SCRIPT_LINES, type PodcastScript, type PodcastScriptChange, type PodcastScriptLine } from "@/types/podcast-script";
import { MAX_PERFORMANCE_TEXT_LENGTH, parseGeneratedPerformance, PODCAST_MOODS, splitPerformanceSentences } from "./performance";
import { PodcastRequestError } from "./request-guard";
import { createInitialDiscussionState, estimateAirtimeSeconds, updateDiscussionState } from "./talk-director";
import { phaseObjective } from "./talk-editorial-review";
import { MAX_RUN_TURNS } from "./talk-run-compatibility";

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const positive = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
const invalid = (reason: string): never => { throw new PodcastRequestError(reason); };

export function parseScriptChange(input: unknown): PodcastScriptChange {
  if (!record(input) || Object.keys(input).length !== 3 || !Number.isSafeInteger(input.revision) || Number(input.revision) < 0)
    return invalid("Revisione del copione non valida.");
  const { action, lines, sequence } = input;
  const revision = Number(input.revision);
  if (action === "regenerate" && positive(sequence)) return { action, sequence, revision };
  if ((action !== "save" && action !== "approve") || !Array.isArray(lines) || !lines.length || lines.length > MAX_SCRIPT_LINES)
    return invalid(`Il copione richiede da 1 a ${MAX_SCRIPT_LINES} interventi.`);
  const seen = new Set<number>();
  const rows = lines.map((line, index): PodcastScriptLine => {
    if (!record(line) || Object.keys(line).some(key => !["sequence", "participantIndex", "content", "mood"].includes(key)) ||
        (line.sequence !== undefined && (!positive(line.sequence) || seen.has(line.sequence))) ||
        !Number.isSafeInteger(line.participantIndex) || Number(line.participantIndex) < 0 ||
        (line.mood !== undefined && !PODCAST_MOODS.some(mood => mood === line.mood)) ||
        typeof line.content !== "string" || !line.content.trim() || line.content.length > MAX_PERFORMANCE_TEXT_LENGTH)
      return invalid(`Intervento ${index + 1} non valido. Controlla personaggio, tono e testo (massimo 2.000 caratteri).`);
    if (line.sequence !== undefined) seen.add(line.sequence);
    return { sequence: line.sequence, participantIndex: Number(line.participantIndex), content: line.content.trim(),
      mood: PODCAST_MOODS.find(mood => mood === line.mood) };
  });
  return { action, revision, lines: rows };
}

/** One additional pass through the planned debate, including opening and closing.
 * Count every claimed regeneration, including interrupted or uncertain submissions. */
export function scriptAllowance(maxTurns: number, attempts: number) {
  return Math.max(0, Math.min(MAX_RUN_TURNS, maxTurns) + 2 - attempts);
}

function scoredLine(line: PodcastScriptLine, previous: TalkRunMessageResponse | undefined, index: number) {
  const old = previous?.performance?.sentences ?? [];
  try {
    const sentences = splitPerformanceSentences(line.content).map((text, position) => {
      const same = old[position]?.text === text ? old[position] : old.find(s => s.text === text);
      if (same && (!line.mood || line.mood === same.mood)) return same;
      // Do not carry a gesture anchor, count or vocal nuance onto newly written words.
      const mood = line.mood ?? old[position]?.mood ?? "attention";
      return { text, mood, intensity: line.mood ? .65 : old[position]?.intensity ?? .45,
        listenerMood: same?.listenerMood ?? "attention", listenerIntensity: same?.listenerIntensity ?? .3 };
    });
    return parseGeneratedPerformance({ sentences });
  } catch {
    return invalid(`Intervento ${index + 1} non valido. Usa fino a 24 frasi e 1.600 caratteri per frase.`);
  }
}

export function editScript(talk: TalkResponse, script: PodcastScript, lines: PodcastScriptLine[]) {
  const messages: TalkRunMessageResponse[] = [];
  for (const [index, line] of lines.entries()) {
    const person = talk.participants[line.participantIndex];
    const source = line.sequence === undefined ? undefined : script.messages[line.sequence - 1];
    if (person?.kind !== "ai" || (line.sequence !== undefined && source?.sequence !== line.sequence))
      return invalid(`Personaggio o riga non disponibile per l'intervento ${index + 1}.`);
    if (talk.settings.voiceProvider === "elevenlabs" && /[<>\[\]]/u.test(line.content))
      return invalid(`Intervento ${index + 1}. Rimuovi le parentesi quadre o angolari prima della sintesi ElevenLabs.`);
    const previous = source?.participantIndex === line.participantIndex ? source : undefined;
    const sequence = index + 1;
    if (previous?.content === line.content && line.mood === undefined) {
      messages.push({ ...previous, sequence });
      continue;
    }
    const { content, performance } = scoredLine(line, previous, index);
    if (previous?.content === content) {
      messages.push({ ...previous, sequence, performance });
      continue;
    }
    const preceding = messages.at(-1);
    const target = preceding?.participantIndex === line.participantIndex ? undefined : preceding;
    const wordCount = content.split(/\s+/u).length;
    // The AI character will speak the editorial text. Never credit a provider with
    // words the operator inserted or changed. The original receipts stay on the run.
    messages.push({
      sequence, speakerType: "participant", participantIndex: line.participantIndex,
      speakerName: person.name, speakerRole: person.role, origin: "ai", content, performance,
      targetParticipantIndex: target?.participantIndex, targetSpeakerName: target?.speakerName,
      threadLabel: previous?.threadLabel || talk.topic,
      intent: previous?.intent ?? (index === 0 ? "opening" : "reply"),
      arcPhase: previous?.arcPhase ?? preceding?.arcPhase ?? "positions",
      preparationMode: "reactive", referenceStyle: "idea_first", wordCount,
      estimatedAirtimeSeconds: estimateAirtimeSeconds(wordCount, "participant"), createdAt: new Date().toISOString(),
    });
  }
  return messages;
}

/** Match the edited slot's speaker and approximate length. Rebuild memory from the
 * preceding cut only. A later reply, the original conclusion or a discarded take
 * must never leak into an earlier regeneration. */
export function regenerationContext(talk: TalkResponse, run: TalkRunResponse, messages: TalkRunMessageResponse[], sequence: number) {
  const source = messages[sequence - 1];
  if (!source || source.sequence !== sequence || source.origin !== "ai" || source.participantIndex === undefined ||
      talk.participants[source.participantIndex]?.kind !== "ai")
    return invalid("Intervento da rigenerare non disponibile.");
  const initial = createInitialDiscussionState(talk);
  const planFor = (message: TalkRunMessageResponse): TalkRunTurnPlan => {
    const words = Math.min(80, Math.max(8, message.wordCount));
    const previous = messages[message.sequence - 2];
    // After a move, deletion or insertion, the old addressee, on-screen label
    // and closing position can describe a completely different conversation.
    const closing = message.sequence > 1 && message.sequence === messages.length;
    const target = closing || previous?.participantIndex === message.participantIndex ? undefined : previous;
    const intent = closing ? "closing" : !target ? "argument"
      : message.intent === "closing" || message.intent === "opening" ? "reply" : message.intent;
    const arcPhase = closing ? "conclusion" : !previous ? "positions"
      : message.arcPhase === "conclusion" ? "synthesis" : message.arcPhase;
    return {
      speakerType: "participant", participantIndex: message.participantIndex, speakerName: message.speakerName,
      speakerRole: message.speakerRole, targetParticipantIndex: target?.participantIndex, targetSpeakerName: target?.speakerName,
      intent, threadLabel: initial.currentFocus || talk.topic, arcPhase,
      preparationMode: "reactive", referenceStyle: message.referenceStyle,
      minWords: Math.floor(words * .8), maxWords: Math.ceil(words * 1.2),
    };
  };
  const plan = planFor(source);
  let memory = initial;
  const prefix = messages.slice(0, sequence - 1).map(row => {
    const turn = planFor(row);
    memory = updateDiscussionState({ ...memory, arcPhase: turn.arcPhase }, turn, row.content, row.sequence);
    return { ...row, targetParticipantIndex: turn.targetParticipantIndex, targetSpeakerName: turn.targetSpeakerName };
  });
  const closing = plan.intent === "closing";
  const italian = /^it/iu.test(talk.language);
  const context: TalkRunResponse = {
    ...run, messages: prefix, discussionState: {
      ...memory, arcPhase: plan.arcPhase, currentFocus: plan.threadLabel,
      phaseObjective: phaseObjective(plan.arcPhase, italian),
      conclusionReadiness: closing ? "ready" : prefix.length ? "developing" : "not_ready",
      conclusionReason: closing
        ? (italian ? "Chiudi sulla base degli interventi precedenti." : "Close based on the preceding contributions.")
        : (italian ? "Il dibattito prosegue." : "The debate continues."),
    },
    status: "idle", phase: closing ? "closing" : "discussion",
    participantTurnCount: prefix.length, estimatedAirtimeSeconds: prefix.reduce((sum, row) => sum + row.estimatedAirtimeSeconds, 0),
    activeTurn: undefined, audienceCue: undefined, completedAt: undefined, hasPreparedTurn: false,
  };
  return { plan, context };
}
