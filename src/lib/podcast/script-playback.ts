import { decodeSpeechPcm, readSpeechLines, SPEECH_SAMPLE_RATE, type SpeechFrame } from "@conclavia/avatar-kit/speech";
import { prefetchSpeechResponse, requestStreamingSpeech } from "@conclavia/avatar-kit/speech/browser";
import { MAX_SCRIPT_LINES, type PodcastScript } from "@/types/podcast-script";
import type { TalkRunMessageResponse, TalkRunResponse } from "@/types/podcast-run";
import { MAX_PERFORMANCE_TEXT_LENGTH } from "./performance";
import type { RehearsalPorts } from "./rehearsal-player";

type Take = { blob: Blob; samples: number };
// One working cut per tab, never localStorage. Keep successful takes when a
// later one fails, so a manual resume pays only for the missing lines.
let activeCut: { id: string; audio: Map<string, Take> } | undefined;
const preparing = new Set<string>();
const requests = new Map<string, number[]>();

// Match the server's per-session quota before issuing a request. Never retry
// an error or attempt parallel synthesis for the same session.
async function reserveVoice(id: string, signal: AbortSignal) {
  const now = Date.now();
  for (const [key, times] of requests) if (times.at(-1)! + 61_000 <= now) requests.delete(key);
  const times = (requests.get(id) ?? []).filter(t => t + 61_000 > now);
  if (times.length >= 12) {
    await new Promise<void>((resolve, reject) => {
      const abort = () => { clearTimeout(timer); reject(signal.reason); };
      const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, times[0] + 61_000 - now);
      signal.addEventListener("abort", abort, { once: true });
    });
    times.shift();
  }
  signal.throwIfAborted();
  requests.set(id, [...times, Date.now()]);
}

async function collect(response: Response, signal: AbortSignal): Promise<Take> {
  // Canonical per-utterance byte bound. Preserve the exact PCM packets,
  // alignment, phonemes and sentence clocks for the shared Web Audio player.
  const blob = await prefetchSpeechResponse(response, signal).blob();
  let done = false, samples = 0, lastCue = -1, lastEnd = 0;
  for await (const value of readSpeechLines(blob.stream())) {
    signal.throwIfAborted();
    const frame = value as SpeechFrame;
    if (done || !frame || typeof frame !== "object" || Array.isArray(frame) || frame.error !== undefined ||
        frame.done !== undefined && typeof frame.done !== "boolean" ||
        frame.audio !== undefined && typeof frame.audio !== "string" ||
        frame.phones !== undefined && (!Array.isArray(frame.phones) || frame.phones.some(p =>
          !p || !Number.isFinite(p.start) || !Number.isFinite(p.end) || p.start < 0 || p.end < p.start || typeof p.viseme !== "string")) ||
        frame.cues !== undefined && !Array.isArray(frame.cues)) throw new Error("Flusso vocale non valido.");
    for (const cue of frame.cues ?? []) {
      if (!Number.isInteger(cue.index) || cue.index <= lastCue || cue.index > 23 ||
          !Number.isFinite(cue.start) || !Number.isFinite(cue.end) || cue.start < 0 ||
          cue.start < lastEnd - .000001 || cue.end <= cue.start || cue.end > 300) throw new Error("Tempi vocali non validi.");
      lastCue = cue.index;
      lastEnd = cue.end;
    }
    if (frame.audio !== undefined) samples += decodeSpeechPcm(frame.audio).length;
    done = frame.done === true;
  }
  if (!done || !samples || samples > SPEECH_SAMPLE_RATE * 300) throw new Error("Audio incompleto o troppo lungo.");
  return { blob, samples };
}

export async function prepareScriptPlayback(
  run: TalkRunResponse, script: PodcastScript, signal: AbortSignal,
  onProgress: (done: number, total: number) => void,
): Promise<Partial<RehearsalPorts>> {
  signal.throwIfAborted();
  const { id, talkSnapshot: talk } = run;
  if (!/^[a-f\d]{24}$/i.test(id) || run.status !== "completed" || talk?.settings.productionMode !== "editorial" ||
      !script.approved || !Number.isSafeInteger(script.revision) || script.revision < 1 ||
      talk.moderator.kind !== "none" || ![2,3].includes(talk.participants.length) || talk.participants.some(s => s.kind !== "ai")) {
    throw new Error("Completa e approva il copione prima di preparare le voci.");
  }
  if (preparing.has(id)) throw new Error("Preparazione delle voci già in corso.");
  preparing.add(id);
  try {
    const url = "/api/podcast/runs/" + id;
    const checked = await fetch(url + "/script", { signal, cache: "no-store" });
    const fresh: PodcastScript | undefined = checked.ok ? (await checked.json()).script : undefined;
    signal.throwIfAborted();
    // POST and later GET can have different property ordering. Match only
    // the ordered synthesis inputs. Listener gestures never change speech.
    const keyFor = (line: TalkRunMessageResponse) => {
      const speaker = talk.participants[line.participantIndex!];
      return JSON.stringify([talk.language, talk.settings.voiceProvider, talk.settings.moodStyle,
        line.participantIndex, speaker?.sex, speaker?.voiceId, speaker?.voiceDelivery, line.content, line.performance?.source,
        line.performance?.sentences.map(s => [s.text, s.mood, s.intensity, s.nuance])]);
    };
    if (!fresh?.approved || fresh.revision !== script.revision || !Array.isArray(fresh.messages) ||
        !fresh.messages.length || fresh.messages.length > MAX_SCRIPT_LINES || fresh.messages.length !== script.messages.length ||
        fresh.messages.some((m, i) => m.sequence !== i+1 || m.origin !== "ai" || m.speakerType !== "participant" ||
          !Number.isInteger(m.participantIndex) || !talk.participants[m.participantIndex!] ||
          !m.content.trim() || m.content.length > MAX_PERFORMANCE_TEXT_LENGTH || keyFor(m) !== keyFor(script.messages[i]))) {
      throw new Error("Il copione approvato è cambiato o non è disponibile. Ricaricalo prima della riproduzione.");
    }
    const keys = fresh.messages.map(keyFor);
    const audio = activeCut?.id === id ? activeCut.audio : new Map<string, Take>();
    activeCut = { id, audio };
    for (const key of audio.keys()) if (!keys.includes(key)) audio.delete(key);
    const clips: Blob[] = [];
    let samples = 0, bytes = 0;
    onProgress(0, keys.length);
    for (const [i, key] of keys.entries()) {
      signal.throwIfAborted();
      let take = audio.get(key);
      if (!take) {
        await reserveVoice(id, signal);
        const response = await requestStreamingSpeech({
          endpoint: url + "/speech", payload: { sequence: i + 1, revision: fresh.revision }, signal,
        });
        take = await collect(response, signal);
      }
      signal.throwIfAborted();
      samples += take.samples;
      bytes += take.blob.size;
      if (samples >= 1200 * SPEECH_SAMPLE_RATE || bytes > 128 * 1024 * 1024) {
        throw new Error("Audio oltre i limiti dello studio. Riduci il copione prima della registrazione.");
      }
      audio.set(key, take);
      clips.push(take.blob);
      onProgress(i + 1, keys.length);
    }
    signal.throwIfAborted();
    const playback = { ...run, messages: fresh.messages, estimatedAirtimeSeconds: samples / SPEECH_SAMPLE_RATE };
    return {
      async loadRun(runId, current) {
        current.throwIfAborted();
        if (runId !== id) throw new Error("Sessione diversa dal copione approvato.");
        return playback;
      },
      async advance() { throw new Error("Il copione approvato non ammette nuovi interventi."); },
      async checkReady() {},
      async prepareSpeech(session, line, current) {
        current.throwIfAborted();
        const i = line.sequence - 1;
        if (session.id !== id || !clips[i] || keys[i] !== keyFor(line)) throw new Error("Intervento diverso dal copione approvato.");
        return new Response(clips[i], { headers: { "Content-Type": "application/x-ndjson" } });
      },
    };
  } finally { preparing.delete(id); }
}
