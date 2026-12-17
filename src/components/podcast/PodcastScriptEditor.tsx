import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { TalkRunResponse } from "@/types/podcast-run";
import { MAX_SCRIPT_LINES, type PodcastScript, type PodcastScriptChange, type PodcastScriptLine } from "@/types/podcast-script";
import { estimateAirtimeSeconds, PARTICIPANT_WORDS_PER_MINUTE } from "@/lib/podcast/talk-director";
import { MAX_PERFORMANCE_TEXT_LENGTH } from "@/lib/podcast/performance";
import { getPodcastMood, PODCAST_MOOD_OPTIONS } from "@/lib/podcast/mood-demo";
import { podcastRequest, readableError, usePodcastCopy } from "./PodcastUi";
import { PodcastPerformanceText } from "./PodcastPerformanceText";
import { rewriteScriptTurns, writeScriptTurns } from "./script-writing";
import ui from "./Podcast.module.css";
import css from "./PodcastScriptEditor.module.css";

type Props = {
  run: TalkRunResponse;
  onRun: (run: TalkRunResponse) => void;
  aiReady: boolean;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onApproved: (script: PodcastScript | null) => void;
};
type Row = PodcastScriptLine & { key: string };
type Action = "generate" | "save" | "approve" | "regenerate" | "reopen";
type ScriptResponse = { script: PodcastScript };
const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

function rowsFrom(script: PodcastScript): Row[] {
  // Omit mood unless the editor deliberately overrides the sentence score.
  return script.messages.map(({ sequence, participantIndex, content }) => ({
    sequence, participantIndex: participantIndex!, content, key: String(sequence),
  }));
}

export function PodcastScriptEditor({ run, onRun, aiReady, disabled, onBusy, onApproved }: Props) {
  const copy = usePodcastCopy();
  const [script, setScript] = useState<PodcastScript | null>(null);
  const [edits, setEdits] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [action, setAction] = useState<Action | null>(null);
  const [pausing, setPausing] = useState(false);
  const [rewriteAt, setRewriteAt] = useState<number>();
  const [reviewFrom, setReviewFrom] = useState<number>();
  const request = useRef<AbortController | null>(null);
  const pause = useRef(false);
  const inserted = useRef(0);
  const url = "/api/podcast/runs/" + run.id;
  const participants = run.talkSnapshot?.participants ?? [];
  const complete = run.status === "completed";
  const rows = edits ?? (script ? rowsFrom(script) : []);
  const dirty = edits !== null;
  const busy = !!action || dirty;
  const locked = disabled || !!action;
  const approved = script?.approved && !dirty ? script : null;

  const notifyBusy = useEffectEvent(() => onBusy(busy));
  const notifyApproved = useEffectEvent(() => onApproved(approved));
  useEffect(() => { notifyBusy(); }, [busy]);
  useEffect(() => { notifyApproved(); }, [approved]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!complete || script) return;
    const controller = new AbortController();
    podcastRequest<ScriptResponse>(url + "/script", { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setScript(data.script); })
      .catch(cause => { if (!controller.signal.aborted) setError(readableError(cause)); });
    return () => controller.abort();
  }, [complete, url, script, reload]);

  async function perform(task: Action, work: (signal: AbortSignal) => Promise<void>) {
    if (request.current || disabled) return;
    const controller = new AbortController();
    request.current = controller;
    pause.current = false;
    setError(""); setAction(task); setPausing(false); setRewriteAt(undefined);
    try {
      await work(controller.signal);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(cause instanceof TypeError
        ? copy("Risposta non ricevuta. Controlla la versione salvata prima di riprovare.", "No response received. Check the saved version before retrying.")
        : readableError(cause));
      // A failed regeneration can still consume an attempt. Reread only
      // the persisted version and remaining allowance, never repeat the POST.
      if (task === "regenerate" || task === "reopen") setScript(null);
    } finally {
      if (!controller.signal.aborted) { request.current = null; setAction(null); setPausing(false); }
    }
  }

  function generate() {
    void perform("generate", async signal => {
      await writeScriptTurns(run, async () => {
        const { run: updated } = await podcastRequest<{run: TalkRunResponse}>(url + "/next", { method: "POST", signal });
        signal.throwIfAborted();
        return updated;
      }, onRun, () => pause.current || signal.aborted);
    });
  }
  async function post(body: PodcastScriptChange, signal: AbortSignal) {
    const { script: updated } = await podcastRequest<ScriptResponse>(url + "/script", {
      method: "POST", body: JSON.stringify(body), signal,
    });
    signal.throwIfAborted();
    return updated;
  }
  function save(task: "save" | "approve" | "reopen") {
    if (!script) return;
    void perform(task, async signal => {
      const lines = rows.map(({ content, sequence, participantIndex, mood }) => ({ content, sequence, participantIndex, mood }));
      const updated = await post({ action: task === "approve" ? "approve" : "save", revision: script.revision, lines }, signal);
      setScript(updated); setEdits(null);
      if (updated.approved) setReviewFrom(undefined);
    });
  }
  function rewrite(start: number, count: number) {
    if (!script || dirty || !aiReady) return;
    void perform("regenerate", async signal => {
      let at = start;
      await rewriteScriptTurns(script, start, count,
        (revision, sequence) => post({ action: "regenerate", revision, sequence }, signal),
        updated => {
          setScript(updated);
          at++;
          setReviewFrom(current => current !== undefined && current < start ? current : at);
        }, () => pause.current || signal.aborted);
    });
  }
  function edit(next: Row[], affected?: number) {
    setError(""); setEdits(next); setRewriteAt(undefined);
    if (affected !== undefined) setReviewFrom(current => Math.min(current ?? Infinity, affected));
  }
  function update(index: number, patch: Partial<PodcastScriptLine>) {
    edit(rows.map((row, i) => i === index ? { ...row, ...patch } : row), "mood" in patch ? undefined : index + 1);
  }
  function insert(index: number) {
    const participantIndex = ((rows[index]?.participantIndex ?? -1) + 1) % participants.length;
    const next = rows.slice();
    next.splice(index + 1, 0, { key: "new-" + ++inserted.current, participantIndex, content: "" });
    edit(next, index + 2);
  }
  function move(index: number, to: number) {
    const next = rows.slice();
    [next[index], next[to]] = [next[to], next[index]];
    edit(next, Math.min(index, to));
  }
  function download() {
    const text = [run.talkSnapshot?.title, ...rows.map(row => participants[row.participantIndex]?.name + "\n" + row.content)].join("\n\n");
    const href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = "podcast-" + run.id + "-script.txt";
    anchor.click();
    URL.revokeObjectURL(href);
  }

  const wordCounts = rows.map(row => row.content.split(/\s+/u).filter(Boolean).length);
  const words = wordCounts.reduce((sum, count) => sum + count, 0);
  const turnSeconds = wordCounts.map(count => count ? estimateAirtimeSeconds(count, "participant") : 0);
  const seconds = script ? turnSeconds.reduce((sum, duration) => sum + duration, 0) : run.estimatedAirtimeSeconds;
  const targetSeconds = run.targetDurationMinutes * 60;
  const difference = seconds - targetSeconds;
  const gap = Math.abs(difference);
  // Keep the suggestion approximate. Short pauses can absorb a few seconds.
  const wordChange = Math.round(gap * PARTICIPANT_WORDS_PER_MINUTE / 60 / 5) * 5;
  const invalid = rows.some(row => !row.content.trim() || row.content.length > MAX_PERFORMANCE_TEXT_LENGTH);
  const writing = action === "generate" || action === "regenerate";
  const step = approved ? "approved" : script ? "draft" : writing || run.status === "generating" ? "writing" : "ready";
  const status = approved ? copy("Approvato", "Approved") : dirty ? copy("Modifiche da salvare", "Unsaved changes")
    : script ? (script.revision ? copy("Bozza salvata", "Draft saved") : copy("Prima stesura", "First draft"))
    : complete ? copy("Caricamento", "Loading") : step === "writing" ? copy("In scrittura", "Writing")
    : run.messages.length ? copy("In pausa", "Paused") : copy("Da scrivere", "Ready to write");

  return <section className={ui.panel + " " + css.editor} data-testid="podcast-script-editor" data-state={step}>
    <div className={css.top}>
      <div><div className={ui.eyebrow}>{copy("Editoriale", "Editorial")} · <span role="status">{status}</span></div>
        <h2>{copy("Copione della puntata", "Episode script")}</h2>
        <p className={css.meta}>{script ? rows.length : run.messages.length} {copy("interventi", "turns")} · {clock(seconds)} {copy("stimati", "estimated")} / {run.targetDurationMinutes} min
          {script && <> · {words} {words === 1 ? copy("parola", "word") : copy("parole", "words")}</>}</p>
      </div>
      <div className={ui.actions}>
        {writing && <button className={ui.secondary} type="button" data-testid="podcast-script-pause" disabled={pausing}
          onClick={() => { pause.current = true; setPausing(true); }}>
          {pausing ? copy("Pausa dopo questa risposta…", "Pausing after this reply…") : copy("Pausa", "Pause")}
        </button>}
        {!script && !complete && !writing && <button type="button" className={ui.primary} data-testid="podcast-script-generate"
          disabled={locked || !aiReady || !["idle","failed"].includes(run.status)} onClick={generate}>
          {run.status === "failed" ? copy("Riprova a generare", "Retry generation")
            : run.messages.length ? copy("Continua a scrivere", "Resume writing") : copy("Genera copione", "Generate script")}
        </button>}
        {script && <button type="button" className={ui.quiet} data-testid="podcast-script-download" onClick={download}>{copy("Scarica testo", "Download text")}</button>}
        {approved ? <button type="button" disabled={locked} className={ui.secondary} data-testid="podcast-script-reopen" onClick={() => save("reopen")}>
          {copy("Riapri bozza", "Reopen draft")}</button> : script && <>
          {dirty && <button type="button" disabled={locked} className={ui.quiet} onClick={() => { setEdits(null); setError(""); setReviewFrom(undefined); }}>{copy("Annulla modifiche", "Discard edits")}</button>}
          <button type="button" disabled={locked || invalid || (!dirty && script.revision > 0)} className={ui.secondary}
            data-testid="podcast-script-save" onClick={() => save("save")}>{copy("Salva bozza", "Save draft")}</button>
          <button type="button" disabled={locked || invalid} className={ui.primary} data-testid="podcast-script-approve"
            onClick={() => save("approve")}>{copy("Approva copione", "Approve script")}</button>
        </>}
      </div>
    </div>
    {error && <div className={ui.error} role="alert">{error}
      {complete && <button type="button" disabled={locked} className={ui.secondary} onClick={() => {
        setError(""); setScript(null); setEdits(null); setReviewFrom(undefined); setReload(r => r + 1);
      }}>{dirty ? copy("Scarta modifiche e ricarica", "Discard edits and reload") : copy("Ricarica testo", "Reload text")}</button>}
    </div>}
    {(!complete || script) && <progress className={css.progress} max={targetSeconds} value={Math.min(seconds, targetSeconds)}
      data-over={difference > 0} aria-label={copy("Durata stimata rispetto all’obiettivo", "Estimated time vs target")}
      aria-valuetext={clock(seconds) + copy(" su ", " of ") + clock(targetSeconds)} />}
    {script && <p className={css.timing} data-testid="podcast-script-duration" data-over={difference > 0} aria-live="polite" aria-atomic="true">
      <strong>{difference === 0 ? copy("Durata in linea con l’obiettivo", "On target")
        : clock(gap) + (difference > 0 ? copy(" oltre l’obiettivo", " over target") : copy(" sotto l’obiettivo", " under target"))}</strong>
      {!approved && gap >= 5 && (difference < 0
        ? copy(` · Spazio per circa ${wordChange} parole`, ` · Room for about ${wordChange} words`)
        : wordChange < words
          ? copy(` · Circa ${wordChange} parole da tagliare`, ` · Trim about ${wordChange} words`)
          : copy(" · Puoi accorpare le battute più brevi", " · Consider combining short turns"))}
    </p>}
    {!complete && !script && <>
      <p className={css.hint}>{copy("Ogni intervento usa l’AI del personaggio. La regia può richiedere altre chiamate. Le voci partono solo dopo l’approvazione e il comando di riproduzione.",
        "Each turn uses that speaker’s AI. Editorial reviews may use additional calls. Voices start only after approval and a playback command.")}</p>
      {!aiReady && <div className={ui.notice}>{copy("Verifica i modelli dei partecipanti nelle impostazioni della puntata.", "Check the speakers’ models in episode settings.")}</div>}
      {run.status === "failed" && !error && <div className={ui.error} role="alert">{run.error ?? copy("Generazione interrotta.", "Generation interrupted.")}</div>}
      {run.messages.slice(-2).map(message => <article className={css.read} key={message.sequence}>
        <strong>{message.sequence} · {message.speakerName}</strong>
        <PodcastPerformanceText message={message} />
      </article>)}
    </>}
    {approved && <details className={css.details}>
      <summary>{copy("Leggi il copione approvato", "Read the approved script")}</summary>
      <div className={css.list}>{approved.messages.map(message => <article className={css.read} key={message.sequence}>
        <strong>{message.sequence} · {message.speakerName}</strong>
        <PodcastPerformanceText message={message} />
      </article>)}</div>
    </details>}
    {script && !approved && <>
      <p className={css.hint}>{copy("Modifica i testi e l’ordine delle battute. La scelta di un mood vale per tutto l’intervento. Approvare salva il copione senza produrre l’audio.",
        "Edit the text and order of turns. Selecting a mood applies it to the whole turn. Approval saves your script without generating audio.")}</p>
      {invalid && <div role="alert" className={ui.notice}>{copy("Ogni intervento deve avere un testo da 1 a 2.000 caratteri.", "Use 1 to 2,000 characters in every turn.")}</div>}
      {reviewFrom !== undefined && reviewFrom < rows.length && <div className={ui.notice}>
        {copy("Il contesto è cambiato. Ricontrolla le risposte dall’intervento ", "The context changed. Review replies starting at turn ")}{reviewFrom + 1}.
      </div>}
      {action === "regenerate" && <p className={css.meta} role="status">{copy("Rigenerazione in corso", "Rewriting")} · {script.remainingRegenerations} {copy("richieste disponibili", "requests remaining")}</p>}
      <div className={css.list} role="group" aria-label={copy("Interventi del copione", "Script turns")}>
        {rows.map((row, i) => {
          const line = i + 1;
          const previous = row.sequence ? script.messages.find(m => m.sequence === row.sequence) : undefined;
          const scores = previous?.participantIndex === row.participantIndex
            ? [...new Set(previous.performance?.sentences.map(s => getPodcastMood(s.mood).label))] : [];
          const score = scores.map(s => copy(s.it, s.en)).join(" · ");
          const later = rows.length - line;
          const canRewrite = !locked && !dirty && aiReady;
          return <article className={css.row} key={row.key} data-testid="podcast-script-line">
            <div className={css.byline}>
              <b className={css.number}>{line.toString().padStart(2, "0")}
                <small title={copy("Durata stimata dell’intervento", "Estimated turn duration")}>{clock(turnSeconds[i])}</small>
              </b>
              <select className={ui.input} aria-label={copy("Voce", "Speaker") + " " + line} disabled={locked}
                value={row.participantIndex} onChange={e => update(i, { participantIndex: Number(e.target.value) })}>
                {participants.map((p,index) => <option key={index} value={index}>{p.name}</option>)}
              </select>
              <select className={ui.input} aria-label={"Mood " + line} disabled={locked} value={row.mood ?? ""}
                onChange={e => update(i, { mood: (e.target.value || undefined) as PodcastScriptLine["mood"] })}>
                <option value="">{copy("Attuale", "Current")} · {score || copy("Attenzione", "Attention")}</option>
                {PODCAST_MOOD_OPTIONS.map(m => <option key={m.id} value={m.id}>{copy(m.label.it, m.label.en)}</option>)}
              </select>
              <div className={css.moves}>
                <button type="button" disabled={locked || !i} aria-label={copy("Sposta su", "Move up") + " " + line} onClick={() => move(i, i-1)}>↑</button>
                <button type="button" disabled={locked || !later} aria-label={copy("Sposta giù", "Move down") + " " + line} onClick={() => move(i, i+1)}>↓</button>
              </div>
            </div>
            <textarea className={ui.input} rows={3} maxLength={MAX_PERFORMANCE_TEXT_LENGTH} aria-label={copy("Testo intervento", "Turn text") + " " + line}
              placeholder={copy("Scrivi la battuta…", "Write the line…")} readOnly={locked}
              value={row.content} onChange={e => update(i, { content: e.target.value })} />
            <div className={css.tools}>
              <button type="button" disabled={locked || rows.length >= MAX_SCRIPT_LINES} onClick={() => insert(i)}>{copy("+ Inserisci dopo", "+ Insert after")}</button>
              <button type="button" disabled={locked} aria-expanded={rewriteAt === i} onClick={() => setRewriteAt(rewriteAt === i ? undefined : i)}>{copy("Rigenera…", "Rewrite…")}</button>
              <button type="button" className={css.remove} disabled={locked || rows.length < 2}
                onClick={() => edit(rows.filter((_, j) => j !== i), i)}>{copy("Elimina", "Remove")}</button>
            </div>
            {rewriteAt === i && <div className={css.options}>
              <p>{!aiReady ? copy("I modelli AI selezionati non sono disponibili.", "The selected AI models are unavailable.")
                : dirty ? copy("Salva la bozza per rigenerare a partire dalle modifiche.", "Save the draft before rewriting from your edits.")
                : copy("Ogni risposta sostituita usa una richiesta AI a pagamento e viene salvata subito.", "Each replaced reply uses one paid AI request and is immediately saved.")}
                {" "}{copy("Richieste rimaste", "Requests left")} · {script.remainingRegenerations}</p>
              <div className={ui.actions}>
                <button type="button" className={ui.secondary} disabled={!canRewrite || script.remainingRegenerations < 1}
                  onClick={() => rewrite(i, 1)}>{copy("Solo questa · 1 richiesta", "This line only · 1 request")}</button>
                {later > 0 && <button type="button" className={ui.secondary} disabled={!canRewrite || later > script.remainingRegenerations}
                  onClick={() => rewrite(i + 1, later)}>{copy("Solo le successive", "Following replies only")} · {later} {later === 1 ? copy("richiesta", "request") : copy("richieste", "requests")}</button>}
              </div>
            </div>}
          </article>;
        })}
      </div>
    </>}
  </section>;
}
