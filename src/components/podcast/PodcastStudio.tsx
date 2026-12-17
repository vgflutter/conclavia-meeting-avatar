"use client";
import { PodcastScriptEditor } from "./PodcastScriptEditor";
import { PodcastDossier } from "./PodcastResearchPanel";
import { prepareScriptPlayback } from "@/lib/podcast/script-playback";
import type { PodcastScript } from "@/types/podcast-script";
import { podcastStudioEligibility } from "@/lib/podcast/studio-frame";

import type { VideoTopicSettings } from "@/lib/podcast/video-topic";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TalkResponse } from "@/types/podcast";
import type { TalkRunMessageResponse, TalkRunResponse } from "@/types/podcast-run";
import { getStudioTheme, studioSelectionQuery, type StudioCast, type StudioGuestMode, type StudioThemeId } from "@/lib/podcast/studio-themes";
import {podcastModelChoice} from '@/lib/podcast/model-choice';
import { playStreamingSpeech } from "@/lib/streaming-voice-player";
import { PodcastStageView, DEFAULT_DIRECTION, resolvePodcastDirection, type PodcastDirection, type PodcastEmotion, type PodcastShot } from "./PodcastStageView";
import { defaultPodcast } from "./podcast-defaults";
import { Field, PodcastTabs, podcastRequest, readableError, usePodcastCopy } from "./PodcastUi";
import styles from "./Podcast.module.css";
import { PodcastVisualSettings } from "./PodcastVisualSettings";
import { getStudioScenario, normalizeStudioScenario, STUDIO_SCENARIOS, type StudioScenarioId } from "@/lib/podcast/studio-scenarios";
import { selectedPodcastTone, type PodcastAiCapability } from "./PodcastPersonalityFields";
import {podcastVoiceLabel,type PodcastSpeechCapability} from './PodcastAudioSelector';
import { podcastPerformanceFrame } from "@/lib/podcast/performance-playback";
import { broadcastVoices } from "@/lib/podcast/broadcast-voices";
import type { SpeechPlaybackProgress } from "@conclavia/avatar-kit/lib/streaming-voice-player";
import { PodcastPerformanceText } from "./PodcastPerformanceText";
import { PodcastMoodReadout } from "./PodcastMoodReadout";
import { PodcastGuestPreflight } from "./PodcastGuestPreflight";
import { usePodcastGuestPreflight } from "./usePodcastGuestPreflight";
import { createStudioAudioMix, startStudioRecording, StudioRecordingError, type StudioAudioMix, type StudioRecording } from "@/lib/podcast/studio-recording";
import { runPodcastConversation, type RehearsalPhase, type RehearsalVoice } from "@/lib/podcast/rehearsal-player";
import { createSpeechAudioMixer } from "@conclavia/avatar-kit/speech/browser";
import {podcastConfiguredModel,podcastParticipantModel,podcastProviderNames} from '@/lib/podcast/model-identity';

interface Capability { ai: PodcastAiCapability; speech: PodcastSpeechCapability }
const NO_CAPABILITY: Capability = { ai: { enabled: false, ready: false }, speech: { enabled: false, ready: false } };
const emotions: Array<[PodcastEmotion, string, string]> = [["attention", "Attenzione", "Attention"], ["curiosity", "Curiosità", "Curiosity"], ["doubt", "Dubbio", "Doubt"], ["agreement", "Accordo", "Agreement"], ["amusement", "Ironia", "Amusement"], ["empathy", "Empatia", "Empathy"], ["disagreement", "Disaccordo", "Disagreement"], ["surprise", "Sorpresa", "Surprise"]];
const phaseLabels: Record<string, [string, string]> = { positions: ["Punti di vista", "Positions"], conflict: ["Confronto", "Debate"], examination: ["Approfondimento", "Examination"], synthesis: ["Sintesi", "Synthesis"], conclusion: ["Conclusione", "Conclusion"] };


export function PodcastStudio({ id, preview = false, initialTheme, initialLayout = "studio", initialCast = "original", initialGuest = "auto", initialTopic = {} }: { id: string; preview?: boolean; initialTheme?: StudioThemeId; initialLayout?: StudioScenarioId; initialCast?: StudioCast; initialGuest?: StudioGuestMode; initialTopic?: VideoTopicSettings }) {
  const copy = usePodcastCopy();
  const [talk, setTalk] = useState<TalkResponse | null>(() => { if (!preview) return null; const initial = defaultPodcast(copy("it", "en") === "en"); return { ...initial, settings: { ...initial.settings, studioTheme: initialTheme ?? initial.settings.studioTheme, studioLayout: initialLayout, studioCast: initialCast, studioGuest: initialGuest, ...initialTopic }, id: "preview", createdAt: "", updatedAt: "" }; });
  const [run, setRun] = useState<TalkRunResponse | null>(null);
  const [runs, setRuns] = useState<TalkRunResponse[]>([]);
  const [capability, setCapability] = useState<Capability>(NO_CAPABILITY);
  const [loading, setLoading] = useState(!preview);
  const [approved,setApproved]=useState<{id:string;script:PodcastScript}|null>(null);
  const [scriptBusy,setScriptBusy]=useState(false);
  const [audioProgress,setAudioProgress]=useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [humanText, setHumanText] = useState("");
  const [direction, setDirection] = useState<PodcastDirection>({ ...DEFAULT_DIRECTION, layout: initialLayout });
  const guestPreparation = usePodcastGuestPreflight();
  const [programOnly, setProgramOnly] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);
  const [conversationPhase, setConversationPhase] = useState<RehearsalPhase>();
  const [voices, setVoices] = useState<RehearsalVoice[]>([]);
  const conversationAbort = useRef<AbortController | null>(null);
  const heardSequences = useRef(new Map<string, number>());
  const [speakingIndex, setSpeakingIndex] = useState<number | undefined>();
  const [audioLevel, setAudioLevel] = useState(0);
  const [viseme, setViseme] = useState("rest");
  const [spokenMessage, setSpokenMessage] = useState<TalkRunMessageResponse>();
  const [speechProgress, setSpeechProgress] = useState<SpeechPlaybackProgress>();
  const [programmeSeconds, setProgrammeSeconds] = useState<number>();
  const [demoIndex, setDemoIndex] = useState(-1);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingStopping, setRecordingStopping] = useState(false);
  const [recordingSceneChanged, setRecordingSceneChanged] = useState(false);
  const recordingStarting = useRef(false);
  const [recordingUrl, setRecordingUrl] = useState("");
  const [recordingEdition,setRecordingEdition]=useState("");
  const [recordingExtension, setRecordingExtension] = useState("webm");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<StudioRecording | null>(null);
  const audioMix = useRef<StudioAudioMix | null>(null);
  const mountedRef = useRef(true);
  const onCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    if (canvasRef.current && canvasRef.current !== canvas && recorderRef.current) {
      if (mountedRef.current) setRecordingSceneChanged(true);
      recorderRef.current.stop();
    }
    canvasRef.current = canvas;
  }, []);
  const speechAbort = useRef<AbortController | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const runId = run?.id;
  const messageCount = run?.messages.length ?? 0;
  const performanceFrame = useMemo(() => spokenMessage ? podcastPerformanceFrame(spokenMessage, speechProgress) : undefined, [spokenMessage, speechProgress]);
  const actingCue = useMemo(() => performanceFrame ? { ...performanceFrame.cue, ...(!playing ? { phase: "settle" as const, progress: 1 } : {}) } : undefined, [performanceFrame, playing]);

  useEffect(() => {
    if (preview) return;
    let active = true;
    Promise.all([podcastRequest<{ talk: TalkResponse }>(`/api/podcast/talks/${id}`), podcastRequest<{ runs: TalkRunResponse[]; run: TalkRunResponse | null }>(`/api/podcast/talks/${id}/runs`), podcastRequest<Capability>("/api/podcast/config").catch(() => NO_CAPABILITY)])
      .then(([project, history, services]) => { if (active) { setTalk(project.talk); setRuns(history.runs); setRun(history.run); setCapability(services); setDirection(current => ({ ...current, layout: history.run?.talkSnapshot?.settings.studioLayout ?? project.talk.settings.studioLayout ?? "studio" })); } }).catch((cause) => { if (active) setError(readableError(cause)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, preview]);
  useEffect(() => {
    if (preview || !runId || scriptBusy || conversationActive) return;
    const controller = new AbortController();
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") podcastRequest<{ run: TalkRunResponse }>(`/api/podcast/runs/${runId}`, { signal: controller.signal }).then((data) => setRun(data.run)).catch(() => undefined); }, 5000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [runId, preview, scriptBusy, conversationActive]);
  useEffect(() => {
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(`conclavia-podcast-${id}`); broadcastRef.current = channel;
    const clear = () => channel?.postMessage({ performance: null, voices: null, programmeSeconds: null, playbackSeconds: null });
    window.addEventListener("pagehide", clear);
    return () => { window.removeEventListener("pagehide", clear); clear(); channel?.close(); broadcastRef.current = null; };
  }, [id]);
  useEffect(() => {
    const payload = { direction, runId: runId ?? null };
    broadcastRef.current?.postMessage(payload);
    try { localStorage.setItem(`conclavia-podcast-direction-${id}`, JSON.stringify(payload)); } catch { /* Private browsing may disable storage. */ }
  }, [direction, id, runId]);
  useEffect(() => {
    const current = conversationActive ? voices : playing && spokenMessage && spokenMessage.participantIndex === speakingIndex
      ? [{ message: spokenMessage, level: audioLevel, viseme, progress: speechProgress }] : [];
    // The output window reconstructs the actual sentence plan from its saved
    // score. Keep the previous cue as a lightweight fallback for pauses.
    const cue = actingCue && { cueId: actingCue.cueId, speakerIndex: actingCue.speakerIndex, phase: actingCue.phase, progress: actingCue.progress,
      mood: actingCue.mood, intensity: actingCue.intensity, listenerMood: actingCue.listenerMood, listenerIntensity: actingCue.listenerIntensity };
    broadcastRef.current?.postMessage({ direction, runId: runId ?? null, performance: cue ?? null, voices: broadcastVoices(current),
      programmeSeconds: programmeSeconds ?? null, playbackSeconds: speechProgress?.seconds ?? null });
  }, [direction, runId, actingCue, programmeSeconds, speechProgress, conversationActive, voices, playing, spokenMessage, speakingIndex, viseme, audioLevel]);
  useEffect(() => { mountedRef.current = true; return () => {
    mountedRef.current = false;
    speechAbort.current?.abort();
    conversationAbort.current?.abort();
    recorderRef.current?.dispose();
    audioMix.current?.dispose();
    void audioContext.current?.close().catch(() => undefined);
  }; }, []);
  useEffect(() => () => { if (recordingUrl) URL.revokeObjectURL(recordingUrl); }, [recordingUrl]);
  useEffect(() => { if (!programOnly) return; const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setProgramOnly(false); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [programOnly]);
  useEffect(() => { if (!demoPlaying) return; const timer = window.setInterval(() => setDemoIndex((current) => { if (current >= 4) { setDemoPlaying(false); return current; } return current + 1; }), 4500); return () => window.clearInterval(timer); }, [demoPlaying]);
  useEffect(() => { const transcript = transcriptRef.current; if (transcript) transcript.scrollTop = transcript.scrollHeight; }, [messageCount, demoIndex]);

  const demoTexts = [copy("Benvenuti a Due punti di vista. Oggi partiamo da una domanda: che cosa vale la pena affidare all’AI?", "Welcome to Two Points of View. Today’s question: what is worth delegating to AI?"), copy("Dipende da quanto comprendiamo il lavoro che stiamo delegando. All’ospite chiederei un esempio concreto.", "It depends on how well we understand the work we delegate. I’d ask our guest for a concrete example."), copy("Nel mio lavoro mi aiuta a preparare una prima bozza. Ma la scelta finale e il rapporto con le persone rimangono miei.", "In my work, it helps me prepare a first draft. But the final decision and relationships remain mine."), copy("Quindi il valore non sta solo nel tempo risparmiato. Sta anche nel poter dedicare più attenzione alle persone?", "So the value is not only time saved. Is it also being able to pay more attention to people?"), copy("Mi interessa quel confine: come ci accorgiamo quando stiamo delegando anche il nostro giudizio?", "I’m interested in that boundary: how do we notice when we’re delegating our own judgment too?")];
  const demoSpeakers = [0, 1, 2, 0, 1];
  const editorial=!preview&&(run?.talkSnapshot??talk)?.settings.productionMode==="editorial";
  const approvedCut=editorial&&approved?.id===run?.id?approved?.script:null;
  const editionKey=editorial?(approvedCut?runId+":"+approvedCut.revision:""):runId??"preview";
  const currentRecording=recordingEdition===editionKey&&recordingUrl&&!recording;
  const displayedMessages=editorial?approvedCut?.messages:run?.messages;
  const latestMessage = editorial?undefined:displayedMessages?.at(-1);
  const latestAI = run?.messages.findLast((message) => message.origin === "ai");
  const viewTalk = run?.talkSnapshot ?? talk;
  const hasHuman = viewTalk?.participants.some((person) => person.kind === "human");
  const stageEligibility = viewTalk ? podcastStudioEligibility(viewTalk, { hasGuestMedia: Boolean(guestPreparation.published) }) : undefined;
  const guestSpace = stageEligibility?.guest ?? false;
  const effectiveDirection: PodcastDirection = preview && direction.automatic ? { ...direction,
    focus: demoIndex >= 0 ? demoSpeakers[demoIndex] === 2 ? "guest" : demoSpeakers[demoIndex] === 0 ? "host-1" : "host-2" : "all",
    emotion: demoIndex >= 0 ? ["attention", "curiosity", "empathy", "agreement", "doubt"][demoIndex] as PodcastEmotion : "attention",
    emotion2: demoIndex >= 0 ? ["curiosity", "attention", "curiosity", "amusement", "attention"][demoIndex] as PodcastEmotion : "curiosity" }
    : viewTalk ? resolvePodcastDirection(direction, viewTalk, spokenMessage ?? latestMessage, actingCue) : direction;
  const aiReady = capability.ai.enabled && Boolean(viewTalk) && [...(viewTalk?.participants.filter(person => person.kind === "ai").map(person => person.modelOverride ?? viewTalk.settings.defaultModel) ?? []), ...(viewTalk?.moderator.kind === "ai" ? [viewTalk.moderator.modelOverride ?? viewTalk.settings.defaultModel] : [])].every(model=>podcastModelChoice(model,capability.ai).ready===true);
  const voiceProvider = viewTalk?.settings.voiceProvider ?? "inworld";
  const speechReady = capability.speech.enabled && (capability.speech.providers?capability.speech.providers[voiceProvider]===true:voiceProvider==='inworld'&&capability.speech.ready);
  const canAdvance = Boolean(run && !["generating", "waiting_for_human", "completed", "failed"].includes(run.status) && aiReady && !pending && !playing && !conversationActive);
  const conversationCast = Boolean(viewTalk && viewTalk.participants.length >= 2 && viewTalk.participants.length <= 3 && viewTalk.participants.every(person => person.kind === "ai") && viewTalk.moderator.kind === "none");
  const canConverse = editorial?Boolean(approvedCut&&speechReady&&!scriptBusy&&!pending&&!playing&&!recording):Boolean(run && conversationCast && !["generating", "waiting_for_human", "failed"].includes(run.status) && aiReady && speechReady && !pending && !playing);

  function acceptRun(value:TalkRunResponse){
    if(value.id!==runId){setApproved(null);setSpokenMessage(undefined);setSpeechProgress(undefined);setProgrammeSeconds(undefined);}
    setRun(value);setRuns(history=>[value,...history.filter(entry=>entry.id!==value.id)]);
  }
  async function runAction(endpoint: string, body?: unknown) {
    setPending(true); setError("");
    try { const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" }); const result = await response.json(); if (result.run) { if (result.run.id !== run?.id || result.run.messages.length !== run?.messages.length) { setSpokenMessage(undefined); setSpeechProgress(undefined); } acceptRun(result.run); } if (!response.ok) throw new Error(result.error || copy("Operazione non riuscita", "Operation failed")); if (endpoint.endsWith("human-turn")) setHumanText(""); }
    catch (cause) { setError(readableError(cause)); } finally { setPending(false); }
  }
  async function speakLatest() {
    if (conversationAbort.current) return;
    if (speechAbort.current) { speechAbort.current.abort(); return; }
    if (!latestAI || !run || !speechReady) return;
    const controller = new AbortController(); speechAbort.current = controller;
    setError(""); setPlaying(true);
    try {
      const mix = await prepareAudio();
      controller.signal.throwIfAborted(); setSpokenMessage(latestAI); setSpeechProgress(undefined);
      let programmeOrigin:number|undefined;
      const sampleProgramme=()=>{const now=audioContext.current?.currentTime;if(programmeOrigin!==undefined&&now!==undefined&&Number.isFinite(now)&&!controller.signal.aborted)setProgrammeSeconds(Math.max(0,now-programmeOrigin));};
      await playStreamingSpeech({ endpoint: `/api/podcast/runs/${run.id}/speech`, payload: { sequence: latestAI.sequence }, signal: controller.signal, audioContext: audioContext.current!, destination: mix.destination,
        onFrame: (shape, level) => { if (!controller.signal.aborted) { sampleProgramme(); setViseme(shape); setAudioLevel(level); } },
        onProgress: progress => { if (!controller.signal.aborted) { sampleProgramme();setSpeechProgress(progress); } },
        onStart: () => {programmeOrigin=audioContext.current!.currentTime;sampleProgramme();setSpeakingIndex(latestAI.participantIndex);} });
      controller.signal.throwIfAborted();
      heardSequences.current.set(run.id, Math.max(heardSequences.current.get(run.id) ?? 0, latestAI.sequence));
    } catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(readableError(cause)); }
    finally { setPlaying(false); setSpeakingIndex(undefined); setAudioLevel(0); setViseme("rest"); speechAbort.current = null; }
  }
  function updateDirection(values: Partial<PodcastDirection>) { setDirection((current) => ({ ...current, ...values })); }
  function useDemo() { if (demoPlaying) setDemoPlaying(false); else { if (demoIndex >= 4) setDemoIndex(-1); setDemoPlaying(true); } }
  function downloadTranscript() { if (!run || !viewTalk) return; const text = `# ${viewTalk.title}\n\n${viewTalk.topic}\n\n` + run.messages.map((message) => `${message.speakerName}\n${message.content}`).join("\n\n"); const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `podcast-${id}-transcript.txt`; anchor.click(); URL.revokeObjectURL(url); }
  async function prepareAudio() {
    if (!audioContext.current || audioContext.current.state === "closed") {
      audioMix.current?.dispose();
      audioContext.current = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
      audioMix.current = createStudioAudioMix(audioContext.current);
    }
    await audioContext.current.resume();
    return audioMix.current!;
  }
  async function toggleConversation(video=false) {
    if (conversationAbort.current) { conversationAbort.current.abort(); return; }
    if (!run || !viewTalk || !canConverse) return;
    const controller = new AbortController();
    conversationAbort.current = controller;
    setConversationActive(true); setError(""); setSpeechProgress(undefined);
    let captured=false,finished=false;
    let mixer: ReturnType<typeof createSpeechAudioMixer> | undefined;
    try {
      const mix = await prepareAudio(); controller.signal.throwIfAborted();
      const ports=approvedCut?await prepareScriptPlayback(run,approvedCut,controller.signal,(done,total)=>{
        if(mountedRef.current)setAudioProgress(copy("Preparazione voci","Preparing audio")+" · "+done+"/"+total);
      }):undefined;
      controller.signal.throwIfAborted();
      setAudioProgress("");
      if(video&&approvedCut){
        await toggleRecording();
        captured=!!recorderRef.current;
        if(!captured)return;
        controller.signal.throwIfAborted();
      }
      mixer = createSpeechAudioMixer(audioContext.current!, { channels: viewTalk.participants.length as 2 | 3, destination: mix.destination });
      await runPodcastConversation({
        runId: run.id, signal: controller.signal, audioContext: audioContext.current!, mixer,
        // The director counts discussion turns separately from the closing turn.
        // Leave the spoken target to the run and keep the player's hard ceiling.
        maxTurns: approvedCut?.messages.length ?? Math.min(60, run.maxTurns + 1),
        maxDurationSeconds: 1200,
        afterSequence: approvedCut?0:heardSequences.current.get(run.id) ?? 0,
        onRun: value => { if (!approvedCut && !controller.signal.aborted && mountedRef.current) { setRun(value); setRuns(current => [value, ...current.filter(entry => entry.id !== value.id)]); } },
        onSpeech: message => { if (!controller.signal.aborted && mountedRef.current) { if (message) { setSpokenMessage(message); setSpeechProgress(undefined); } else setSpeakingIndex(undefined); } },
        onFrame: (shape, level) => { if (!controller.signal.aborted && mountedRef.current) { setViseme(shape); setAudioLevel(level); } },
        onProgress: progress => { if (!controller.signal.aborted && mountedRef.current) setSpeechProgress(progress); },
        onProgrammeTime: seconds => { if (!controller.signal.aborted && mountedRef.current) setProgrammeSeconds(seconds); },
        onVoices: active => { if (!controller.signal.aborted && mountedRef.current) { setVoices(active); setSpeakingIndex(active.at(-1)?.message.participantIndex); } },
        onHeard: approvedCut?undefined:sequence => heardSequences.current.set(run.id, Math.max(heardSequences.current.get(run.id) ?? 0, sequence)),
        onPhase: phase => { if (!controller.signal.aborted && mountedRef.current) { setConversationPhase(phase); setPlaying(phase === "speaking"); } },
      },ports);
      finished=!controller.signal.aborted;
    } catch (cause) { if (!controller.signal.aborted && mountedRef.current) setError(readableError(cause)); }
    finally {
      if(captured){
        if(finished)recorderRef.current?.stop();
        else {recorderRef.current?.dispose();recorderRef.current=null;if(mountedRef.current){setRecording(false);setRecordingStopping(false);}}
      }
      if(mountedRef.current){setAudioProgress("");if(approvedCut){setSpokenMessage(undefined);setSpeechProgress(undefined);setProgrammeSeconds(undefined);}}
      mixer?.dispose();
      controller.abort(); conversationAbort.current = null;
      if (mountedRef.current) { setConversationActive(false); setPlaying(false); setSpeakingIndex(undefined); setAudioLevel(0); setViseme("rest"); setVoices([]); }
    }
  }
  function recordingError(cause: unknown) {
    if (!(cause instanceof StudioRecordingError)) return readableError(cause);
    if (cause.code === "unsupported") return copy("Questo browser non supporta la registrazione della scena e delle voci AI.", "This browser does not support recording the scene and AI voices.");
    if (cause.code === "codec") return copy("Questo browser non offre un formato di registrazione con audio e video compatibili.", "This browser has no compatible audio-and-video recording format.");
    if (cause.code === "size") return copy("Registrazione interrotta: il file supera il limite di 500 MB e non può essere salvato.", "Recording stopped: the file exceeds 500 MB and cannot be saved.");
    if (cause.code === "empty") return copy("Il browser non ha prodotto dati video. Controlla che l’anteprima sia visibile e avvia una nuova registrazione.", "The browser produced no video data. Check that the preview is visible and start a new recording.");
    if (cause.code === "timeout") return copy("Il browser non ha completato il file video. La registrazione è stata chiusa; puoi riprovare senza interrompere l’ascolto.", "The browser did not finish the video file. Capture has been closed; you can retry while playback continues.");
    return copy("Il browser ha interrotto la registrazione. Avvia una nuova registrazione per riprovare.", "The browser interrupted recording. Start a new recording to try again.");
  }
  async function toggleRecording() {
    if (recorderRef.current) { recorderRef.current.stop(); return; }
    if (recordingStarting.current) return;
    recordingStarting.current = true;
    setError(""); setRecordingSceneChanged(false);
    try {
      const canvas = canvasRef.current;
      if (!canvas) throw new StudioRecordingError("unsupported");
      const mix = await prepareAudio();
      if (!mountedRef.current) return;
      if (canvasRef.current !== canvas) throw new StudioRecordingError("stream");
      recorderRef.current = startStudioRecording({ canvas, mix,
        onStopping: () => { if (mountedRef.current) setRecordingStopping(true); },
        onStopped: () => { recorderRef.current = null; if (mountedRef.current) { setRecording(false); setRecordingStopping(false); } },
        onComplete: ({ blob, extension }) => { if (mountedRef.current) { setRecordingEdition(editionKey); setRecordingExtension(extension); setRecordingUrl(URL.createObjectURL(blob)); } },
        onError: cause => { if (mountedRef.current) setError(recordingError(cause)); },
      });
      // Keep the last completed file until a replacement finishes successfully.
      // A failed new capture must not revoke the user's only download.
      setRecordingStopping(false); setRecording(true);
    } catch (cause) { recorderRef.current?.dispose(); recorderRef.current = null; setRecording(false); setRecordingStopping(false); setError(recordingError(cause)); }
    finally { recordingStarting.current = false; }
  }

  if (loading) return <div className={styles.workspace}><div className={styles.loading}>{copy("Preparazione dello studio…", "Preparing the studio…")}</div></div>;
  if (!talk || !viewTalk) return <div className={styles.workspace}><Link className={styles.back} href="/podcast">← Podcast</Link><div className={styles.error} role="alert">{error || copy("Puntata non disponibile.", "Episode unavailable.")}</div><Link className={styles.primary} href="/podcast/preview">{copy("Esplora lo studio dimostrativo", "Explore the demo studio")} →</Link></div>;
  const selectedScene=getStudioTheme(viewTalk.settings.studioTheme),selectedComposition=getStudioScenario(effectiveDirection.layout),tone=selectedPodcastTone(viewTalk);
  const shotOptions:Array<[PodcastShot,string]>=[["all",copy("Tutti","All")]];
  if(guestSpace)shotOptions.push(["guest",copy("Ospite","Guest")]);
  viewTalk.participants.filter(person=>person.kind==='ai').slice(0,3).forEach((person,index)=>shotOptions.push([`host-${index+1}` as PodcastShot,person.name]));
  const caption = preview ? demoIndex >= 0 ? demoTexts[demoIndex] : "" : performanceFrame?.sentence.text ?? latestMessage?.content ?? "";
  const canvasCaptions = stageEligibility?.canvas ?? false;
  const stage = <PodcastStageView caption={caption} spokenTopic={spokenMessage?.threadLabel} talk={viewTalk} direction={effectiveDirection} performance={direction.automatic ? actingCue : undefined} guestStream={guestPreparation.publishedStream} guestPresentation={guestPreparation.published?.presentation} guestAvatar={guestPreparation.publishedAvatar} speakingIndex={speakingIndex} audioLevel={audioLevel} viseme={viseme} voices={conversationActive ? voices : undefined} playbackSeconds={speechProgress?.seconds} programmeSeconds={programmeSeconds} recordedMessages={displayedMessages} currentMessage={spokenMessage??latestMessage} onCanvasReady={onCanvasReady} />;
  if (programOnly) return <div className={styles.output}><button className={styles.outputExit} onClick={() => setProgramOnly(false)}>← {copy("Torna alla regia", "Back to control room")} · Esc</button><div className={styles.outputStage}>{stage}{preview && <div className={styles.outputBadge}>{copy("ANTEPRIMA GRAFICA · TESTI DIMOSTRATIVI", "VISUAL PREVIEW · SAMPLE SCRIPT")}</div>}{!canvasCaptions && !stageEligibility?.unsupported && direction.captions && caption && <div className={styles.outputCaption}>{caption.length > 260 ? caption.slice(0, 260).trimEnd() + "…" : caption}</div>}</div></div>;

  return <div className={styles.workspace}>
    <Link className={styles.back} href="/podcast">← {copy("Tutti i podcast", "All podcasts")}</Link>
    <header className={styles.topline}><div><div className={styles.eyebrow}>{preview ? copy("STUDIO DIMOSTRATIVO", "DEMO STUDIO") : copy("LA REGIA", "THE CONTROL ROOM")}</div><h1 className={styles.heading}>{talk.title}</h1><p className={styles.intro}>{talk.centralQuestion || talk.topic}</p></div><div className={styles.actions}>{preview ? <Link className={styles.secondary} data-testid="podcast-preview-use-new" href={`/podcast/new?${studioSelectionQuery({ ...talk.settings, studioLayout: direction.layout })}`}>{copy("Prepara la tua puntata", "Prepare your episode")}</Link> : <Link className={styles.secondary} href={`/podcast/${id}`}>{copy("Modifica puntata", "Edit episode")}</Link>}<button className={styles.primary} disabled={recording||scriptBusy||editorial&&conversationActive} onClick={() => setProgramOnly(true)}>{copy("Vista programma", "Program view")} ↗</button></div></header>
    {!preview && <PodcastTabs id={id} active="studio" />}
    {preview && <div className={styles.notice}>{copy("Anteprima locale senza chiamate AI, sintesi vocale o salvataggi. La sequenza usa testi dimostrativi; puoi provare stili, emozioni, inquadrature e la tua videocamera.", "Local preview with no AI calls, speech synthesis, or saves. The sequence uses a sample script; try styles, emotions, camera shots, and your camera.")}</div>}
    {error && <div className={styles.error} role="alert">{error}</div>}
    {!preview && run?.talkSnapshot && talk.updatedAt !== run.talkSnapshot.updatedAt && <div className={styles.notice}>{copy("Questa sessione usa la configurazione salvata al suo avvio. Per applicare le modifiche alla puntata, concludi la sessione e creane una nuova.", "This session uses the configuration saved when it started. End this session and create a new one to apply episode changes.")}</div>}
    {!preview&&viewTalk.research?.dossier&&viewTalk.settings.research?.enabled&&
      <details className={styles.panel} style={{marginBottom:16}}>
        <summary style={{cursor:"pointer"}}>{copy("Dossier condiviso","Shared research")} · {viewTalk.research.asOf&&new Date(viewTalk.research.asOf).toLocaleString(copy("it-IT","en-GB"))}</summary>
        <PodcastDossier dossier={viewTalk.research.dossier}/>
      </details>}
    {editorial&&run&&<>
      <PodcastScriptEditor key={run.id} run={run} onRun={acceptRun} aiReady={aiReady} onBusy={setScriptBusy}
        disabled={pending||conversationActive||recording||recordingStopping} onApproved={script=>setApproved(script?{id:run.id,script}:null)}/>
      {approvedCut&&<section className={styles.panel} style={{marginBlock:16}}>
        <h2>{copy("Produci la puntata","Produce episode")}</h2>
        <p className={styles.panelIntro}>{copy("Verranno lette solo le battute approvate. La prima sintesi usa i crediti del servizio vocale. Riascolta o registra nella stessa scheda per riutilizzare le voci.","Only approved lines will be read. Initial speech synthesis uses voice credits. Replay or record in this tab to reuse the audio.")}</p>
        <div className={styles.actions}>
          {conversationActive?<button className={styles.danger} onClick={()=>conversationAbort.current?.abort()}>{copy("Ferma","Stop")}</button>:<>
            <button data-testid="podcast-script-video" className={styles.primary} disabled={!canConverse||recordingStopping} onClick={()=>void toggleConversation(true)}>{copy("Genera video","Generate video")}</button>
            <button data-testid="podcast-script-audio" className={styles.secondary} disabled={!canConverse||recordingStopping} onClick={()=>void toggleConversation()}>{copy("Ascolta puntata","Play episode")}</button>
          </>}
          {currentRecording&&<a className={styles.linkButton} href={recordingUrl} download={`conclavia-podcast-${id}.${recordingExtension}`}>{copy("Scarica video","Download video")} ↓</a>}
          <span role="status">{audioProgress || (recordingStopping?copy("Chiusura video…","Finishing…"):recording?copy("Registrazione in corso","Recording"):conversationActive?copy("In ascolto","Playing"):"")}</span>
        </div>
        {!speechReady&&<p className={styles.notice}>{copy("Servizio vocale non disponibile","Voice service unavailable")} · {podcastVoiceLabel(voiceProvider)}</p>}
      </section>}
    </>}
    <div className={styles.studioLayout}><div><div className={styles.sceneSummary} data-testid="podcast-selected-scene"><span>{copy("SCENA SCELTA","SELECTED SCENE")}</span><strong>{copy(selectedScene.label.it,selectedScene.label.en)}</strong><small>{copy(selectedComposition.label.it,selectedComposition.label.en)}{tone?` · ${copy(tone.label[0],tone.label[1])}`:''}</small></div><div className={styles.stageContainer} data-testid="podcast-stage"><div className={styles.stageStatus}><i className={styles.dot} />{preview ? copy("ANTEPRIMA", "PREVIEW") : playing ? copy("RIPRODUZIONE VOCE", "VOICE PLAYBACK") : copy("STUDIO", "STUDIO")}</div>{stage}</div>
      {playing && direction.automatic && spokenMessage && performanceFrame && <PodcastMoodReadout message={spokenMessage} frame={performanceFrame} />}<div className={styles.stageToolbar}><div className={styles.shotGroup}>{shotOptions.filter(([shot]) => shot !== "guest" || guestSpace).map(([shot, label]) => <button key={shot} data-testid={`podcast-shot-${shot}`} className={`${styles.shot} ${effectiveDirection.focus === shot ? styles.activeShot : ""}`} aria-pressed={effectiveDirection.focus === shot} onClick={() => updateDirection({ focus: shot, automatic: false })}>{label}</button>)}</div><label className={styles.switch} style={{ margin: 0 }}><input type="checkbox" checked={direction.automatic} onChange={(event) => updateDirection({ automatic: event.target.checked })} />{copy("Regia automatica", "Automatic direction")}</label></div>
      {preview && <div className={styles.actions} style={{ marginBottom: 18 }}><button className={styles.primary} onClick={useDemo}>{demoPlaying ? copy("Pausa sequenza", "Pause sequence") : copy("Prova la sequenza", "Play sample sequence")}</button><button className={styles.secondary} onClick={() => { setDemoPlaying(false); setDemoIndex(-1); }}>{copy("Ricomincia", "Reset")}</button><span className={styles.statusText}>{copy("Sequenza visiva silenziosa · 23 secondi", "Silent visual sequence · 23 seconds")}</span></div>}
      {!editorial&&<section className={styles.panel}><div className={styles.sectionHeading} style={{ margin: "0 0 18px" }}><h2>{copy("La conversazione", "The conversation")}</h2>{run && <button className={styles.linkButton} onClick={downloadTranscript}>{copy("Esporta testo", "Export text")} ↓</button>}</div><div className={styles.transcript} ref={transcriptRef} aria-live="polite" aria-relevant="additions text">
        {preview ? demoIndex >= 0 ? demoTexts.slice(0, demoIndex + 1).map((text, index) => <article className={`${styles.message} ${demoSpeakers[index] === 2 ? styles.messageHuman : ""}`} key={index}><div className={styles.messageName}>{viewTalk.participants[demoSpeakers[index]]?.name}<small>{copy("TESTO DIMOSTRATIVO", "SAMPLE SCRIPT")}</small></div><p>{text}</p></article>) : <p className={styles.messageEmpty}>{copy("Avvia la sequenza o esplora liberamente la regia. I testi sono esempi preparati, non risposte AI.", "Play the sequence or explore the controls. The script is a prepared example, not AI-generated responses.")}</p> : run?.messages.length ? run.messages.map((message) => <article className={`${styles.message} ${message.origin === "human" ? styles.messageHuman : ""}`} key={message.sequence}><div className={styles.messageName}>{message.speakerName}<small>{message.origin === "human" ? copy("OSPITE · TESTO", "GUEST · TEXT") : "AI"} · {message.sequence}</small></div><PodcastPerformanceText message={message} /></article>) : <p className={styles.messageEmpty}>{copy("Qui compariranno gli interventi della sessione. Crea una sessione, poi genera un intervento alla volta.", "Session turns will appear here. Create a session, then generate one turn at a time.")}</p>}
      </div></section>}
      <div className={styles.studioBottom}>{!editorial&&<section className={styles.panel}><h2>{copy("La pre-diretta dell’ospite", "Guest preflight")}</h2><p className={styles.panelIntro}>{copy("Prepara l’ingresso fuori onda: scegli il video reale o un avatar che segue il tuo volto. Porta l’ospite in scena soltanto quando sei pronto.", "Prepare off air: choose real video or an avatar that follows your face. Bring the guest on air only when ready.")}</p>{!stageEligibility?.unsupported && (hasHuman || stageEligibility?.guest) ? <><div className={styles.actions}><button className={styles.primary} data-testid="podcast-open-preflight" onClick={guestPreparation.openPreparation}>{copy("Prepara ingresso ospite", "Prepare guest entrance")}</button>{guestPreparation.stream && <button className={styles.secondary} onClick={guestPreparation.stopCamera}>{copy("Spegni videocamera", "Stop camera")}</button>}</div><p className={styles.cameraNotice} data-testid="podcast-guest-on-air" style={{ marginTop: 12 }}>{guestPreparation.published ? guestPreparation.published.presentation === "avatar" ? copy("In scena: avatar dell’ospite. La videocamera reale resta privata.", "On air: guest avatar. The real camera stays private.") : copy("In scena: video reale dell’ospite.", "On air: real guest video.") : copy("Ospite fuori onda. Aprire la preparazione non attiva videocamera o microfono.", "Guest off air. Opening preparation does not enable the camera or microphone.")}</p></> : <p className={styles.detailsBlock}>{viewTalk.participants.filter(person=>person.kind==='ai').length>=3 ? copy("Per aggiungere un ospite scegli due AI nella configurazione della puntata.", "Choose two AIs in the episode settings to add a guest.") : copy("Aggiungi un ospite o riserva uno spazio nella configurazione per provare l’ingresso.", "Add a guest or reserve a space in the configuration to try the entrance.")}</p>}</section>}
      <section className={styles.panel}><h2>{copy("L’uscita del programma", "Program output")}</h2><p className={styles.panelIntro}>{copy("Vista programma mostra solo la scena, la videocamera e i sottotitoli in questa finestra, pronta da acquisire con la tua regia esterna.", "Program view shows only the scene, camera, and captions in this window, ready to capture with your external production tools.")}</p><button className={styles.secondary} disabled={recording} onClick={() => setProgramOnly(true)}>{copy("Apri vista programma", "Open program view")} ↗</button><div className={styles.divider} /><div className={styles.actions}>{!editorial&&<button data-testid="podcast-record" className={recording ? styles.danger : styles.secondary} disabled={recordingStopping} onClick={() => void toggleRecording()}>{recordingStopping ? copy("Chiusura video…", "Finishing video…") : recording ? "■ " + copy("Ferma registrazione", "Stop recording") : "● " + copy("Registra scena e voci AI", "Record scene and AI voices")}</button>}{currentRecording && <a data-testid="podcast-record-download" className={styles.linkButton} href={recordingUrl} download={`conclavia-podcast-${id}.${recordingExtension}`}>{copy("Scarica ultimo video completato", "Download last completed video")} ↓</a>}</div>{recordingSceneChanged && <p className={styles.notice} role="status">{copy("Registrazione fermata al cambio della scena.", "Recording stopped when the scene changed.")}</p>}<p className={styles.cameraNotice} style={{ marginTop: 10 }}>{recording ? copy("Registrazione di scena e voci AI in corso, con pause e attese reali. Arresto automatico entro 20 minuti o 500 MB.", "Recording the scene and AI voices, including actual pauses and waits. Stops within 20 minutes or 500 MB.") : copy("Registra la scena e le voci AI che scegli di ascoltare in questa finestra, comprese pause e attese. Avvia e ferma manualmente, poi scarica il file: massimo 20 minuti o 500 MB. Include i sottotitoli, se attivi, nelle scene a tre AI e nelle scene a due AI con regia espressiva configurata. Non avvia generazione, sintesi, microfono o audio dell’ospite.", "Records the scene and AI voices you choose to play in this window, including pauses and waits. Start and stop manually, then download: up to 20 minutes or 500 MB. Captions are included when enabled in three-AI scenes and in two-AI scenes with expressive direction configured. Does not start generation, synthesis, a microphone, or guest audio.")}</p>{!preview && <p className={styles.cameraNotice} style={{ marginTop: 12 }}><Link className={styles.linkButton} href={`/podcast/${id}/broadcast`} target="_blank" rel="noopener noreferrer">{copy("Apri anche l’uscita separata", "Open separate output")} ↗</Link><br />{copy("L’uscita separata segue regia e testo; videocamera e audio restano nella finestra corrente.", "Separate output follows direction and text; camera and audio stay in this window.")}</p>}</section></div>
    </div><aside className={styles.studioSidebar}>
      <section className={styles.panel} data-testid="podcast-studio-cast"><div className={styles.miniHeading}>{copy("LE AI AL TAVOLO","THE AI AT THE TABLE")}</div><ul className={styles.aiCastSummary}>{viewTalk.participants.map((person,index)=>({person,index})).filter(({person})=>person.kind==='ai').map(({person,index})=>{
        const model=person.modelOverride??viewTalk.settings.defaultModel,choice=podcastModelChoice(model,capability.ai),provider=choice.provider;
        const recorded=run?.messages.findLast(message=>message.origin==='ai'&&message.speakerType==='participant'&&message.participantIndex===index);
        const played=conversationActive?voices.find(voice=>voice.message.participantIndex===index)?.message:spokenMessage;
        const actual=podcastParticipantModel(index,run?.messages,played),configured=podcastConfiguredModel(provider,choice.model);
        const started=Boolean(run?.messages.length),recordedProvider=recorded?.provider&&Object.hasOwn(podcastProviderNames,recorded.provider)?podcastProviderNames[recorded.provider]:undefined;
        return <li key={index}><strong>{person.name}</strong><span>{started?actual?.provider??recordedProvider??podcastProviderNames[provider]:podcastProviderNames[provider]}<small title={started?actual?.model:configured?.model}>{started?actual?`${copy('Usato','Used')}: ${actual.model}`:recorded?copy('Modello non registrato','Model not recorded'):copy('Ancora nessun intervento','No turn yet'):configured?`${copy('Configurato','Configured')}: ${configured.model}`:copy('Modello da configurare','Model to configure')}</small></span></li>;
      })}</ul>{!preview&&<Link className={styles.linkButton} href={`/podcast/${id}`}>{copy("Modifica modelli e personalità","Edit models and personalities")} →</Link>}</section>
      <section className={styles.panel}><div className={styles.miniHeading}>{preview ? copy("ASPETTO DEL PODCAST", "PODCAST APPEARANCE") : copy("SESSIONE", "SESSION")}</div>{preview ? <PodcastVisualSettings talk={{ ...talk, settings: { ...talk.settings, studioLayout: direction.layout } }} direction={direction} onChange={settings => { setTalk({ ...talk, settings }); updateDirection({ layout: normalizeStudioScenario(settings.studioLayout) }); }} /> : <>
        {!run ? <p className={styles.detailsBlock}>{copy("Crea una sessione con una copia della configurazione. Nessuna risposta AI viene generata alla creazione.", "Create a session with a snapshot of the configuration. Creating a session does not generate AI responses.")}</p> : <><div className={styles.statRow}><span>{copy("Stato", "Status")}</span><strong>{run.status === "waiting_for_human" ? copy("Parola all’ospite", "Guest’s turn") : run.status === "completed" ? copy("Conclusa", "Completed") : run.status === "generating" ? copy("Generazione…", "Generating…") : run.status === "failed" ? copy("Da verificare", "Needs attention") : copy("Pronta", "Ready")}</strong></div><div className={styles.statRow}><span>{copy("Interventi", "Turns")}</span><strong>{run.participantTurnCount} / {run.maxTurns}</strong></div><div className={styles.progress}><i style={{ width: `${Math.min(100, run.participantTurnCount / run.maxTurns * 100)}%` }} /></div><div className={styles.statRow}><span>{copy("Durata stimata", "Estimated airtime")}</span><strong>{Math.floor(run.estimatedAirtimeSeconds / 60)}:{String(Math.round(run.estimatedAirtimeSeconds % 60)).padStart(2, "0")}{!editorial && ` / ${run.targetDurationMinutes} min`}</strong></div></>}
        {!editorial&&conversationCast && run && <div className={styles.actions} style={{ margin: "14px 0" }}><button data-testid="podcast-conversation" className={conversationActive ? styles.danger : styles.primary} disabled={!conversationActive && !canConverse} onClick={() => void toggleConversation()}>{conversationActive ? "■ " + copy("Ferma conversazione", "Stop conversation") : "▷ " + copy("Avvia conversazione", "Start conversation")}</button>{conversationActive && <span data-testid="podcast-conversation-phase" className={styles.statusText} role="status">{conversationPhase === "generating" ? copy("Generazione del prossimo intervento…", "Generating next turn…") : conversationPhase === "buffering" ? copy("Preparazione della voce…", "Preparing voice…") : conversationPhase === "speaking" ? copy("Conversazione in corso", "Conversation in progress") : copy("Pausa", "Pause")}</span>}</div>}
        {!editorial&&conversationCast && <p className={styles.cameraNotice}>{copy("La regia adatta il confronto al tempo di parlato scelto. Le attese possono allungare la diretta, che si ferma dopo 20 minuti. Quando riprendi, salti gli interventi già ascoltati. Avvia la registrazione separatamente.", "The director adapts the debate to the target speaking time. Waiting can extend the live session, which stops after 20 minutes. Resuming skips turns you’ve already heard. Start recording separately.")}</p>}
        <div className={styles.runControls}>{!run || run.status === "completed" || run.status === "failed" ? <button data-testid="podcast-new-run" className={styles.primary} onClick={() => void runAction(`/api/podcast/talks/${id}/runs`)} disabled={scriptBusy || pending || conversationActive || talk.status !== "ready"}>{pending ? copy("Preparazione…", "Preparing…") : run ? copy("Nuova sessione", "New session") : copy("Crea sessione", "Create session")}</button> : !editorial&&<button data-testid="podcast-next-turn" className={styles.primary} disabled={!canAdvance} onClick={() => void runAction(`/api/podcast/runs/${run.id}/next`)}>{pending ? copy("Generazione…", "Generating…") : copy("Genera prossimo intervento", "Generate next turn")}</button>}
          {!editorial&&<button data-testid="podcast-voice-play" className={styles.secondary} disabled={conversationActive || !latestAI || pending || !speechReady} onClick={() => void speakLatest()}>{playing && !conversationActive ? "■ " + copy("Ferma voce", "Stop voice") : "▷ " + copy("Ascolta ultimo intervento AI", "Play latest AI turn")}</button>}{run && !["completed", "failed"].includes(run.status) && <button className={styles.quiet} disabled={scriptBusy || conversationActive || pending || playing || run.status === "generating"} onClick={() => void runAction(`/api/podcast/runs/${run.id}/stop`)}>{copy("Concludi sessione", "End session")}</button>}</div>
        {talk.status !== "ready" && <div className={styles.notice}>{copy("Imposta la puntata come Pronta per creare una sessione.", "Set the episode to Ready before creating a session.")}</div>}
        {!aiReady && <div className={styles.notice}>{copy("Generazione AI non attiva per questo modello. La preparazione e l’anteprima grafica sono disponibili.", "AI generation is not active for this model. Preparation and visual preview remain available.")}</div>}
        {!editorial&&<p className={styles.cameraNotice} style={{ marginTop: 12 }}>{copy(`Genera usa l’AI scelta per ogni personaggio. Ascolta usa ${podcastVoiceLabel(voiceProvider)} e la voce assegnata all’interlocutore.`, `Generate uses each character’s selected AI. Play uses ${podcastVoiceLabel(voiceProvider)} and the speaker’s assigned voice.`)}</p>}
        {runs.length > 1 && <><div className={styles.divider} /><Field label={copy("Sessioni salvate", "Saved sessions")}><select className={styles.input} disabled={scriptBusy || conversationActive || pending || playing} value={run?.id || ""} onChange={(event) => { const selected = runs.find((entry) => entry.id === event.target.value); if (selected) {setRun(selected);setApproved(null);setSpokenMessage(undefined);setSpeechProgress(undefined);} }}>{runs.map((entry, index) => <option value={entry.id} key={entry.id}>{copy("Sessione", "Session")} {runs.length - index} · {entry.messages.length} {copy("interventi", "turns")}</option>)}</select></Field></>}
      </>}</section>
      {!preview && hasHuman && <section className={styles.panel}><div className={styles.miniHeading}>{copy("INTERVENTO UMANO", "HUMAN CONTRIBUTION")}</div><p className={styles.cameraNotice}>{run?.status === "waiting_for_human" ? copy("La regia ha dato la parola a", "The floor is open for") + " " + (run.activeTurn?.speakerName || copy("l’ospite", "the guest")) + "." : copy("Il campo si attiva quando la regia dà la parola all’ospite.", "This field becomes active when direction gives the guest the floor.")}</p><form onSubmit={(event) => { event.preventDefault(); if (run) void runAction(`/api/podcast/runs/${run.id}/human-turn`, { content: humanText }); }}><textarea data-testid="podcast-human-input" className={`${styles.input} ${styles.textarea}`} style={{ margin: "12px 0" }} aria-label={copy("Contributo dell’ospite", "Guest contribution")} maxLength={8000} rows={4} disabled={run?.status !== "waiting_for_human" || pending} value={humanText} onChange={(event) => setHumanText(event.target.value)} placeholder={copy("Scrivi la risposta dell’ospite…", "Write the guest’s response…")} /><button data-testid="podcast-human-submit" className={`${styles.primary} ${styles.fullWidth}`} type="submit" disabled={run?.status !== "waiting_for_human" || pending || !humanText.trim()}>{copy("Inserisci nella conversazione", "Add to conversation")} →</button></form></section>}
      <section className={styles.panel}><div className={styles.miniHeading}>{preview ? copy("TESTO IN VIDEO", "ON-SCREEN TEXT") : copy("COMPOSIZIONE", "COMPOSITION")}</div>{!preview && <Field label={copy("Composizione", "Composition")}><select data-testid="podcast-layout" className={styles.input} value={direction.layout} onChange={(event) => updateDirection({ layout: event.target.value as PodcastDirection["layout"] })}>{STUDIO_SCENARIOS.map(scenario => <option value={scenario.id} key={scenario.id}>{copy(scenario.label.it, scenario.label.en)}</option>)}</select></Field>}<label className={styles.switch}><input type="checkbox" checked={direction.captions} onChange={(event) => updateDirection({ captions: event.target.checked })} />{copy("Testo nella vista programma", "Text in program view")}</label></section>
      <section className={styles.panel}><div className={styles.miniHeading}>{copy("ESPRESSIONI IN ASCOLTO", "LISTENING EXPRESSIONS")}</div>{viewTalk.participants.filter((person) => person.kind === "ai").slice(0, 3).map((person, index) => <div key={index} style={{ marginBottom: 15 }}><Field label={person.name}><select data-testid={`podcast-expression-${index}`} className={styles.input} value={index===0?effectiveDirection.emotion:index===1?effectiveDirection.emotion2||"attention":effectiveDirection.emotion3||"attention"} onChange={(event) => updateDirection({[(["emotion","emotion2","emotion3"] as const)[index]]:event.target.value as PodcastEmotion,automatic:false})}>{emotions.map(([emotion, it, en]) => <option value={emotion} key={emotion}>{copy(it, en)}</option>)}</select></Field><label className={styles.rangeRow}><span>{copy("Intensità", "Intensity")}<b>{Math.round((index===0?effectiveDirection.intensity:index===1?effectiveDirection.intensity2??.55:effectiveDirection.intensity3??.55)*100)}%</b></span><input data-testid={`podcast-intensity-${index}`} type="range" min={0} max={100} value={(index===0?effectiveDirection.intensity:index===1?effectiveDirection.intensity2??.55:effectiveDirection.intensity3??.55)*100} onChange={(event) => updateDirection({[(["intensity","intensity2","intensity3"] as const)[index]]:Number(event.target.value)/100,automatic:false})} /></label></div>)}<p className={styles.cameraNotice}>{copy("La regia segue il mood associato a ogni frase AI e coordina una reazione distinta di chi ascolta. Le emozioni dell’ospite non vengono dedotte.", "Direction follows each AI sentence’s mood and coordinates a separate listening reaction. The guest’s emotions are not inferred.")}</p></section>
    </aside></div>
    {run?.discussionState && <section className={styles.panel} style={{ marginTop: 22 }}><div className={styles.eyebrow}>{copy("IL FILO DEL DISCORSO", "THE DISCUSSION THREAD")}</div><h2 style={{ marginTop: 8 }}>{copy(...(phaseLabels[run.discussionState.arcPhase] || phaseLabels.positions))}</h2><div className={styles.phase}>{Object.keys(phaseLabels).map((phase, index) => <span key={phase} className={index <= Object.keys(phaseLabels).indexOf(run.discussionState.arcPhase) ? styles.phaseActive : ""} />)}</div><div className={styles.row}><div className={styles.detailsBlock}><strong>{copy("Obiettivo della fase", "Phase objective")}</strong><p>{run.discussionState.phaseObjective || "—"}</p><strong>{copy("Punto da approfondire", "Current focus")}</strong><p>{run.discussionState.currentFocus || run.discussionState.centralQuestion}</p></div><div className={styles.detailsBlock}><strong>{copy("Domande ancora aperte", "Open questions")}</strong><ul className={styles.summaryList}>{run.discussionState.openQuestions.map((question, index) => <li key={index}>{question}</li>)}</ul>{run.discussionState.conclusion && <><strong>{copy("Conclusione", "Conclusion")}</strong><p>{run.discussionState.conclusion.answer}</p></>}</div></div></section>}
    <PodcastGuestPreflight controller={guestPreparation} talk={viewTalk} direction={effectiveDirection} />
  </div>;
}
