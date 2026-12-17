"use client";

import { STUDIO_FORMATS, applyPodcastFormat, matchesStudioFormat, type StudioFormat } from "@/lib/podcast/studio-formats";
import type { TalkInput } from "@/types/podcast";
import {getStudioTheme} from '@/lib/podcast/studio-themes';
import {getStudioScenario} from '@/lib/podcast/studio-scenarios';
import { defaultPodcast } from "./podcast-defaults";
import { PodcastThumbnail } from "./PodcastThumbnail";
import { DEFAULT_DIRECTION } from "./PodcastStageView";
import { usePodcastCopy } from "./PodcastUi";
import design from "./PodcastStyles.module.css";

export function PodcastFormatPicker({ settings, onChange, talk, previewTarget }: { settings: TalkInput["settings"]; onChange: (format: StudioFormat) => void; talk?: Pick<TalkInput, "title" | "topic" | "participants" | "settings">; previewTarget?:string }) {
  const copy = usePodcastCopy();
  const preview = talk ?? defaultPodcast(copy("it", "en") === "en");
  const scene=getStudioTheme(settings.studioTheme),composition=getStudioScenario(settings.studioLayout??'studio');
  return <fieldset className={design.formatPicker} data-testid="podcast-format-picker">
    <legend className={design.legend}>{copy("Template dello studio", "Studio templates")}</legend>
    <p className={design.description}>{copy("Scegli ambiente, personaggi e composizione da cui partire. Ogni template aggiorna l’anteprima della tua puntata.", "Choose a starting environment, cast, and composition. Each template updates your episode preview.")}</p>
    <div className={design.formatCurrent} data-testid="podcast-template-scene"><span>{copy('Scena scelta','Selected scene')}</span><strong>{copy(scene.label.it,scene.label.en)}</strong><span>{copy(composition.label.it,composition.label.en)}</span>{previewTarget&&<a href={`#${previewTarget}`}>{copy('Vedi anteprima','View preview')} ↗</a>}</div>
    <div className={design.formatCards}>{STUDIO_FORMATS.map(format => {
      const selected = matchesStudioFormat(settings, format,preview.participants);
      return <button type="button" key={format.id} className={design.formatCard} aria-pressed={selected} data-testid={`podcast-format-${format.id}`} onClick={() => onChange(format)}>
        <span className={design.formatPreview}><PodcastThumbnail key={JSON.stringify([format.id, preview.title, preview.topic,settings.studioGuest,settings.videoTopicMode,settings.videoTopicText,preview.participants.map(person => [person.name, person.sex, person.kind, person.studioPortrait])])} talk={{ ...preview, settings: applyPodcastFormat({...preview,settings},format) }} direction={{ ...DEFAULT_DIRECTION, layout: format.selection.studioLayout }} />{selected && <span className={design.formatSelected} aria-hidden="true">✓</span>}</span>
        <span className={design.formatCopy}><strong>{copy(format.label.it, format.label.en)}</strong><span>{copy(format.description.it, format.description.en)}</span></span>
      </button>;
    })}</div>
  </fieldset>;
}
