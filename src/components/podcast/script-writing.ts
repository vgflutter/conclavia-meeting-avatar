import type { TalkRunResponse } from "@/types/podcast-run";
import type { PodcastScript } from "@/types/podcast-script";

/** Only request a turn once the previous text is committed. Pausing allows
 * the current paid request to finish and prevents starting the next one. */
export async function writeScriptTurns(
  run: TalkRunResponse,
  request: () => Promise<TalkRunResponse>,
  commit: (updated: TalkRunResponse) => void,
  paused: () => boolean,
) {
  let current = run;
  while (!paused() && (current.status === "idle" || current.status === "failed")) {
    const updated = await request();
    if (updated.id !== run.id || (updated.status === "idle" && (
      updated.messages.length !== current.messages.length + 1 ||
      updated.messages.length >= run.maxTurns + 2 // opening, debate, closing
    ))) {
      throw new Error("Sequenza della sessione cambiata / Session sequence changed");
    }
    commit(updated);
    // A failure never triggers an automatic retry, even when retrying an
    // earlier failure was explicitly selected at the start of this loop.
    if (updated.status !== "idle") return;
    current = updated;
  }
}

/** Editing an answer only touches that line unless the user explicitly
 * requested the following replies too. Every step uses the saved revision. */
export async function rewriteScriptTurns(
  script: PodcastScript,
  start: number,
  count: number,
  request: (revision: number, sequence: number) => Promise<PodcastScript>,
  commit: (updated: PodcastScript) => void,
  paused: () => boolean,
) {
  if (script.approved || start < 0 || count < 1 || start + count > script.messages.length || count > script.remainingRegenerations) {
    throw new Error("Controlla gli interventi e il limite di rigenerazioni / Check turns and regeneration limit");
  }
  let current = script;
  for (let i = start; i < start + count && !paused(); i++) {
    const updated = await request(current.revision, current.messages[i].sequence);
    if (updated.revision <= current.revision || updated.approved || updated.messages.length !== current.messages.length) {
      throw new Error("La revisione è cambiata / Script revision changed");
    }
    commit(updated);
    current = updated;
  }
}
