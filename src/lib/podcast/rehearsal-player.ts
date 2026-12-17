import { playStreamingSpeech, requestStreamingSpeech, prefetchSpeechResponse } from "@conclavia/avatar-kit/lib/streaming-voice-player";
import type { SpeechAudioMixer } from "@conclavia/avatar-kit/lib/speech-audio-mixer";
import { getLlmModel } from "@/lib/podcast/llm-models";
import type { SpeechPlaybackProgress } from "@conclavia/avatar-kit/lib/streaming-voice-player";
import type { TalkRunMessageResponse, TalkRunResponse } from "@/types/podcast-run";

export type RehearsalPhase = "generating" | "buffering" | "speaking" | "pause" | "complete";
export interface RehearsalOptions {
  runId: string;
  maxTurns: number;
  signal: AbortSignal;
  audioContext: AudioContext;
  pauseMs?: number;
  afterSequence?: number;
  onRun: (run: TalkRunResponse) => void;
  onSpeech: (message: TalkRunMessageResponse | null) => void;
  onFrame: (viseme: string, level: number) => void;
  onPhase: (phase: RehearsalPhase) => void;
  onProgress?: (progress: SpeechPlaybackProgress) => void;
  /** Shared measured AudioContext clock, relative to the first audible source. */
  onProgrammeTime?: (seconds: number) => void;
  onVoices?: (voices: RehearsalVoice[]) => void;
  onHeard?: (sequence: number) => void;
  mixer?: SpeechAudioMixer;
}
export interface RehearsalVoice { message: TalkRunMessageResponse; viseme: string; level: number; progress?: SpeechPlaybackProgress; programmeSeconds?: number }
/** Explicit Studio limits; the original rehearsal keeps its smaller fixed allowance. */
export interface ConversationOptions extends RehearsalOptions { maxDurationSeconds: number }
interface PlaybackCallbacks {
  destination?: AudioNode;
  signal: AbortSignal;
  audioContext: AudioContext;
  onFrame: RehearsalOptions["onFrame"];
  onStart: () => void;
  onProgress?: RehearsalOptions["onProgress"];
}
export interface RehearsalPorts {
  loadRun: (id: string, signal: AbortSignal) => Promise<TalkRunResponse>;
  advance: (id: string, signal: AbortSignal, onStored?: (run: TalkRunResponse) => void) => Promise<TalkRunResponse>;
  prepareSpeech: (run: TalkRunResponse, message: TalkRunMessageResponse, signal: AbortSignal) => Promise<Response>;
  playSpeech: (run: TalkRunResponse, message: TalkRunMessageResponse, response: Response, options: PlaybackCallbacks) => Promise<void>;
  wait: (ms: number, signal: AbortSignal) => Promise<void>;
  checkReady: (run: TalkRunResponse, signal: AbortSignal) => Promise<void>;
}

async function readRun(path: string, signal: AbortSignal, method = "GET") {
  const response = await fetch(path, { method, signal, cache: "no-store" });
  const data = await response.json();
  if (!response.ok || !data.run) throw new Error(typeof data.error === "string" ? data.error : "Podcast session unavailable");
  return data.run as TalkRunResponse;
}

const defaults: RehearsalPorts = {
  loadRun: (id, signal) => readRun(`/api/podcast/runs/${id}`, signal),
  advance: advanceRehearsalTurn,
  async prepareSpeech(run, message, signal) {
    return prefetchSpeechResponse(await requestStreamingSpeech({ endpoint: `/api/podcast/runs/${run.id}/speech`, payload: { sequence: message.sequence }, signal }), signal);
  },
  async playSpeech(run, message, response, options) {
    await playStreamingSpeech({ endpoint: `/api/podcast/runs/${run.id}/speech`, payload: { sequence: message.sequence }, response, initialBufferMs: 60, ...options });
  },
  wait(ms, signal) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(signal.reason ?? new DOMException("Aborted", "AbortError")); };
      const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
      signal.addEventListener("abort", abort, { once: true });
    });
  },
  async checkReady(run, signal) {
    const response = await fetch("/api/podcast/config", { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Podcast services unavailable");
    const config = await response.json();
    const snapshot = run.talkSnapshot;
    const models = snapshot ? [...snapshot.participants.filter(person => person.kind === "ai").map(person => person.modelOverride ?? snapshot.settings.defaultModel), ...(snapshot.moderator.kind === "ai" ? [snapshot.moderator.modelOverride ?? snapshot.settings.defaultModel] : [])] : ["openai-default" as const];
    const aiReady = models.every(model => config.ai?.selections?.[model]?.ready ?? (config.ai?.providers?.[getLlmModel(model).provider] ?? (model === "openai-default" && config.ai?.ready)));
    const speechProvider = (run.talkSnapshot?.settings as { voiceProvider?: string } | undefined)?.voiceProvider ?? "inworld";
    if (!config.ai?.enabled || !aiReady ||
        !config.speech?.enabled || !(config.speech.providers?.[speechProvider] ?? config.speech.ready)) {
      throw new Error("Activate the selected AI and voice services before starting the rehearsal");
    }
  },
};

/** An early event is emitted only after validated text+moods are durably stored. */
export async function advanceRehearsalTurn(id: string, signal: AbortSignal, onStored?: (run: TalkRunResponse) => void): Promise<TalkRunResponse> {
  const response = await fetch(`/api/podcast/runs/${id}/next/stream`, { method: "POST", signal, cache: "no-store" });
  if (!response.ok || !response.body) throw new Error("Podcast generation unavailable");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let buffer = "", bytes = 0, result: TalkRunResponse | undefined;
  try {
    while (true) {
      const chunk = await reader.read(); signal.throwIfAborted();
      bytes += chunk.value?.byteLength ?? 0;
      if (bytes > 1024 * 1024) throw new Error("Podcast event stream too long");
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      let separator: RegExpExecArray | null;
      while ((separator = /\r?\n\r?\n/u.exec(buffer))) {
        const block = buffer.slice(0, separator.index); buffer = buffer.slice(separator.index + separator[0].length);
        const data = block.split(/\r?\n/u).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        const event = JSON.parse(data) as { type: string; run?: TalkRunResponse; error?: string };
        if (event.type === "error") throw new Error(event.error || "Podcast generation failed");
        if (event.run && event.run.id !== id) throw new Error("Unexpected podcast session");
        if (event.type === "speech_stored" && event.run) onStored?.(event.run);
        if (event.type === "complete" && event.run) result = event.run;
      }
      if (chunk.done) break;
    }
    if (!result) throw new Error("Incomplete podcast generation stream");
    return result;
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

type RunResult = { run: TalkRunResponse } | { error: unknown };
type PreparedTurn = { run: TalkRunResponse; message?: TalkRunMessageResponse; response?: Response; settled?: Promise<RunResult> };
type PendingTurn = Promise<{ value: PreparedTurn } | { error: unknown }>;

/** Mood/intent can permit a short handoff; never overlap a human, a closing or the same voice. */
export function overlapAllowed(current: TalkRunMessageResponse, next: TalkRunMessageResponse, progress: SpeechPlaybackProgress, settings?: { allowInterruptions?: boolean; interruptionOverlapMs?: number }): boolean {
  const overlapMs = settings?.interruptionOverlapMs ?? 420;
  const remaining = progress.bufferedSeconds - progress.seconds;
  if (!settings?.allowInterruptions || !Number.isFinite(overlapMs) || overlapMs <= 0 || overlapMs > 650 ||
      !progress.complete || !Number.isFinite(progress.seconds) || !Number.isFinite(progress.bufferedSeconds) || progress.seconds < 0 ||
      progress.bufferedSeconds < 1.5 || remaining > overlapMs / 1000 || remaining <= .025 ||
      current.origin !== "ai" || next.origin !== "ai" || current.participantIndex === undefined || next.participantIndex === undefined || current.participantIndex === next.participantIndex ||
      current.intent === "closing" || next.intent === "closing") return false;
  const outgoing = current.performance?.sentences[progress.sentenceIndex ?? ((current.performance?.sentences.length ?? 1) - 1)];
  const incoming = next.performance?.sentences[0];
  const heated = (mood?: string, intensity = 0) => intensity >= .55 && (mood === "disagreement" || mood === "doubt");
  // Explicit overlap settings also let a forceful challenger take the floor from
  // a calm speaker. Omitted settings retain the original two-sided heat rule.
  const incomingChallenge = settings.interruptionOverlapMs !== undefined && next.intent === "challenge" && heated(incoming?.mood, incoming?.intensity);
  return next.intent === "interruption" || incomingChallenge || heated(outgoing?.mood, outgoing?.intensity) && (next.intent === "challenge" || heated(incoming?.mood, incoming?.intensity));
}

function conversationalPause(run: TalkRunResponse, message: TalkRunMessageResponse): number {
  const pace = run.talkSnapshot?.settings.pace;
  const base = pace === "deep" ? 340 : pace === "fast" ? 90 : 170;
  return message.intent === "question" || message.intent === "challenge" ? Math.max(60, base - 60) : base;
}

/** Text can advance while PCM arrives; the same run's next TTS waits for its HTTP body to finish. */
function afterSpeechBody(complete: Promise<void>, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener("abort", abort); reject(signal.reason ?? new DOMException("Aborted", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    void complete.then(() => { signal.removeEventListener("abort", abort); resolve(); });
  });
}

/** One shared loop: rehearsal is a bounded entry into the same conversation player. */
export function runPodcastRehearsal(options: RehearsalOptions, overrides: Partial<RehearsalPorts> = {}): Promise<TalkRunResponse> {
  return runPodcastSession({ ...options, maxDurationSeconds: 120 }, overrides, false);
}

/** Original Studio transport with two or three AI participants, never an extra moderator voice. */
export function runPodcastConversation(options: ConversationOptions, overrides: Partial<RehearsalPorts> = {}): Promise<TalkRunResponse> {
  return runPodcastSession(options, overrides, true);
}

/** One response ahead; at most two audible voices, with bounded optional overlap. */
async function runPodcastSession(options: ConversationOptions, overrides: Partial<RehearsalPorts>, conversation: boolean): Promise<TalkRunResponse> {
  if (!Number.isInteger(options.maxTurns) || options.maxTurns < 1 || options.maxTurns > (conversation ? 60 : 8) ||
      !Number.isFinite(options.maxDurationSeconds) || options.maxDurationSeconds < 30 || options.maxDurationSeconds > 1200 ||
      !Number.isSafeInteger(options.afterSequence ?? 0) || (options.afterSequence ?? 0) < 0 ||
      options.pauseMs !== undefined && (!Number.isFinite(options.pauseMs) || options.pauseMs < 0 || options.pauseMs > 1500) || !/^[a-f\d]{24}$/i.test(options.runId)) throw new Error(conversation ? "Invalid conversation limits" : "Invalid rehearsal limits");
  options.signal.throwIfAborted();
  const ports = { ...defaults, ...overrides }, lifetime = new AbortController();
  const signal = AbortSignal.any([options.signal, lifetime.signal, AbortSignal.timeout(conversation ? 1_200_000 : 240_000)]);
  let current!: TalkRunResponse;
  let cursor = options.afterSequence ?? 0, played = 0, foreground = 0, lastOverlap = -1;
  let pending: PendingTurn | undefined, aheadValue: PreparedTurn | undefined, tail: Promise<RunResult> | undefined;
  const voices = new Map<number, RehearsalVoice>();
  // A short incoming interjection can finish before the outgoing PCM tail. The
  // resume cursor may only cross a prefix whose every voice has actually ended.
  const playbackOrder: number[] = [], finishedVoices = new Set<number>();
  let closed = false;
  const active = () => !closed && !signal.aborted;
  const heard = (sequence: number) => {
    finishedVoices.add(sequence);
    while (active() && playbackOrder.length && finishedVoices.has(playbackOrder[0])) {
      const next = playbackOrder.shift()!;
      finishedVoices.delete(next); options.onHeard?.(next);
    }
  };
  let programmeOrigin:number|undefined,programmeSeconds:number|undefined;
  const publish = (final = false) => {
    if (!final && !active()) return;
    const now=options.audioContext.currentTime;
    if(programmeOrigin!==undefined&&Number.isFinite(now)){
      programmeSeconds=Math.max(programmeSeconds??0,now-programmeOrigin,0);
      options.onProgrammeTime?.(programmeSeconds);
    }
    options.onVoices?.([...voices.values()].map(voice=>programmeSeconds===undefined?voice:{...voice,programmeSeconds}));
  };
  const cleanup = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", cleanup);
    lifetime.abort(); voices.clear();
    try { options.onSpeech(null); options.onFrame("rest", 0); publish(true); }
    finally {
      options.mixer?.dispose();
      if (pending) void pending.then(result => { if ("value" in result) void result.value.response?.body?.cancel().catch(() => undefined); });
    }
  };
  const completed = () => { options.onPhase("complete"); return current; };
  const nextStored = (run: TalkRunResponse, after: number) => run.messages.find(message => message.sequence > after && message.origin === "ai");
  const withinBudget = (run: TalkRunResponse) => {
    const room = run.messages.filter(message => message.origin === "ai").length < options.maxTurns &&
      run.estimatedAirtimeSeconds < options.maxDurationSeconds;
    if (!room || !conversation) return room;
    // At the speech target only the closing turn scheduled by the director
    // may advance. It still needs room under both explicit transport limits.
    const reachedTarget = run.estimatedAirtimeSeconds >= run.targetDurationMinutes * 60;
    return !reachedTarget || run.phase === "closing";
  };
  async function settled(prepared: PreparedTurn): Promise<TalkRunResponse> {
    if (!prepared.settled) return prepared.run;
    const result = await prepared.settled; if ("error" in result) throw result.error; return result.run;
  }
  async function prepare(run: TalkRunResponse, after: number, previousSpeechBody?: Promise<void>): Promise<PreparedTurn> {
    signal.throwIfAborted();
    let message = nextStored(run, after), finalRun: Promise<RunResult> | undefined;
    if (!message) {
      if (["completed", "waiting_for_human"].includes(run.status) || !withinBudget(run)) return { run };
      if (run.status === "failed" || run.status === "generating") throw new Error("Podcast session is not ready to advance");
      let stored!: (value: TalkRunResponse) => void;
      const early = new Promise<TalkRunResponse>(resolve => { stored = resolve; });
      finalRun = ports.advance(run.id, signal, stored).then(value => { if (active()) options.onRun(value); return { run: value }; }, error => ({ error }));
      run = await Promise.race([early, finalRun.then(result => { if ("error" in result) throw result.error; return result.run; })]);
      signal.throwIfAborted();
      if (run.id !== options.runId) throw new Error("Unexpected podcast session");
      options.onRun(run); message = nextStored(run, after);
      if (!message) {
        if (["completed", "waiting_for_human"].includes(run.status)) return { run, settled: finalRun };
        throw new Error("No new AI intervention was saved");
      }
    }
    if (message.sequence <= after || !message.content.trim()) throw new Error("Invalid AI intervention");
    if (previousSpeechBody) await afterSpeechBody(previousSpeechBody, signal);
    signal.throwIfAborted();
    const response = await ports.prepareSpeech(run, message, signal);
    if (signal.aborted) { await response.body?.cancel().catch(() => undefined); signal.throwIfAborted(); }
    return { run, message, response, settled: finalRun };
  }
  // Stop owns cleanup immediately; an uncooperative late port must never reset
  // the next session when its old await eventually enters finally.
  signal.addEventListener("abort", cleanup, { once: true });
  try {
    current = await ports.loadRun(options.runId, signal);
    signal.throwIfAborted();
    if (current.id !== options.runId) throw new Error("Unexpected podcast session");
    options.onRun(current);
    const snapshot = current.talkSnapshot;
    if (conversation) {
      if (!snapshot || snapshot.participants.length < 2 || snapshot.participants.length > 3 || snapshot.participants.some(person => person.kind !== "ai") || snapshot.moderator.kind !== "none") throw new Error("Automatic conversation requires two or three AI participants and no additional moderator");
    }
    if (current.status === "waiting_for_human" && !nextStored(current, cursor)) return completed();
    if (!conversation && snapshot && (snapshot.participants.length !== 2 || snapshot.participants.some(person => person.kind !== "ai") || snapshot.moderator.kind !== "none")) throw new Error("This rehearsal requires exactly two AI hosts");
    await ports.checkReady(current, signal);
    while (played < options.maxTurns) {
      signal.throwIfAborted(); options.onPhase("generating");
      let prepared: PreparedTurn;
      if (pending) {
        const result = await pending; pending = undefined; aheadValue = undefined;
        if ("error" in result) throw result.error;
        prepared = result.value;
      } else prepared = await prepare(current, cursor);
      signal.throwIfAborted();
      current = prepared.run;
      if (!prepared.message || !prepared.response) return completed();
      const message = prepared.message, slot = message.participantIndex ?? 0;
      foreground = message.sequence;
      let requestedAhead = false, latestProgress: SpeechPlaybackProgress | undefined, yielded = false;
      let speechBodyComplete!: () => void;
      const speechBody = new Promise<void>(resolve => { speechBodyComplete = resolve; });
      let handoff!: () => void;
      const handoffReady = new Promise<"overlap">(resolve => { handoff = () => resolve("overlap"); });
      function maybeHandoff() {
        if (!active() || yielded || lastOverlap === message.sequence - 1 || voices.size !== 1 || !latestProgress || !aheadValue?.message || !aheadValue.response) return;
        if (overlapAllowed(message, aheadValue.message, latestProgress, current.talkSnapshot?.settings)) { yielded = true; handoff(); }
      }
      options.onPhase("buffering"); options.onSpeech(message); options.mixer?.start(slot);
      playbackOrder.push(message.sequence);
      const playback = ports.playSpeech(current, message, prepared.response, {
        signal, audioContext: options.audioContext, destination: options.mixer?.input(slot),
        onFrame(shape, level) {
          if (!active()) return;
          if (foreground === message.sequence) options.onFrame(shape, level);
          const voice = voices.get(message.sequence); if (voice) { voices.set(message.sequence, { ...voice, viseme: shape, level }); publish(); }
        },
        onProgress(progress) {
          if (!active()) return;
          latestProgress = progress;
          if (progress.complete) speechBodyComplete();
          if (foreground === message.sequence) options.onProgress?.(progress);
          const voice = voices.get(message.sequence); if (voice) { voices.set(message.sequence, { ...voice, progress }); publish(); }
          maybeHandoff();
        },
        onStart() {
          if (!active()) return;
          if(programmeOrigin===undefined&&Number.isFinite(options.audioContext.currentTime))programmeOrigin=options.audioContext.currentTime;
          voices.set(message.sequence, { message, viseme: "rest", level: 0 }); publish();
          if (foreground === message.sequence) options.onPhase("speaking");
          if (requestedAhead || played + 1 >= options.maxTurns) return;
          requestedAhead = true;
          pending = settled(prepared).then(run => {
            signal.throwIfAborted();
            if (nextStored(run, message.sequence) || (!['completed', 'waiting_for_human'].includes(run.status) && withinBudget(run))) return prepare(run, message.sequence, speechBody);
            return { run };
          }).then(value => { if (active()) { aheadValue = value; maybeHandoff(); } return { value }; }, error => ({ error }));
        },
      }).then(async () => {
        speechBodyComplete();
        signal.throwIfAborted(); heard(message.sequence);
        return { run: await settled(prepared) } as RunResult;
      }, error => ({ error } as RunResult)).catch(error => ({ error } as RunResult)).finally(() => {
        speechBodyComplete();
        voices.delete(message.sequence); publish(); options.mixer?.end(slot);
      });
      const outcome = await Promise.race([playback, handoffReady]);
      cursor = message.sequence; played++;
      if (outcome === "overlap") { tail = playback; lastOverlap = message.sequence; continue; }
      if ("error" in outcome) throw outcome.error;
      current = outcome.run;
      if (tail) { const previous = await tail; tail = undefined; if ("error" in previous) throw previous.error; }
      signal.throwIfAborted(); options.onSpeech(null);
      if (played >= options.maxTurns || (!pending && !nextStored(current, cursor) && (['completed', 'waiting_for_human'].includes(current.status) || !withinBudget(current)))) return completed();
      options.onPhase("pause"); await ports.wait(options.pauseMs ?? conversationalPause(current, message), signal);
    }
    if (tail) { const previous = await tail; if ("error" in previous) throw previous.error; }
    return completed();
  } finally {
    cleanup();
  }
}
