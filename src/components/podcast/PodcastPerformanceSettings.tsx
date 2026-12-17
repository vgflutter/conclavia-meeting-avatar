"use client";

import type { TalkSettings } from '@/types/podcast';
import { PODCAST_PERFORMANCE_PRESETS } from '@/lib/podcast/performance-settings';
import { Field, usePodcastCopy } from './PodcastUi';
import styles from './Podcast.module.css';

/** Product choices are saved with the episode and frozen into each new session. */
export function PodcastPerformanceSettings({ settings, onChange, visualControlsEnabled = true }: { settings: TalkSettings; onChange: (settings: TalkSettings) => void; visualControlsEnabled?: boolean }) {
  const copy = usePodcastCopy();
  const update = (values: Partial<TalkSettings>) => onChange({ ...settings, ...values });
  return <fieldset className={styles.performanceSettings} data-testid="podcast-performance-settings">
    <legend>{copy('Mood, reazioni e interruzioni', 'Moods, reactions and interruptions')}</legend>
    <p className={styles.panelIntro}>{copy('Il carattere guida il confronto; queste scelte ne regolano la resa. Il mood segue il significato di ogni frase.', 'Character guides the exchange; these choices shape its performance. Mood follows the meaning of each sentence.')}</p>
    <div className={styles.performancePresets} role="group" aria-label={copy('Regia della conversazione', 'Conversation direction')}>
      {([
        ['conversation', copy('Conversazione', 'Conversation'), copy('Gesti misurati, ritmo disteso', 'Measured gestures, relaxed pace')],
        ['debate', copy('Confronto', 'Debate'), copy('Obiezioni, reazioni e rilanci', 'Objections, reactions and replies')],
        ['sparks', copy('Scintille', 'Sparks'), copy('Picchi espressivi e rientri di calma', 'Expressive peaks and calmer moments')],
      ] as const).map(([id, title, description]) => {
        const preset = PODCAST_PERFORMANCE_PRESETS[id];
        const selected = Object.entries(preset).every(([key, value]) => settings[key as keyof TalkSettings] === value);
        return <button key={id} type="button" data-testid={`podcast-performance-preset-${id}`} className={`${styles.performancePreset} ${selected ? styles.performancePresetActive : ''}`} aria-pressed={selected} onClick={() => update(preset)}><strong>{title}</strong><span>{description}</span></button>;
      })}
    </div>
    <Field label={copy('Mood della conversazione', 'Conversation moods')} help={copy('Con ElevenLabs, la stessa regia per frase guida anche la voce. La resa dipende dalla voce scelta.', 'With ElevenLabs, the same sentence direction also guides vocal delivery. Results depend on the selected voice.')}>
      <select className={styles.input} data-testid="podcast-mood-style" value={settings.moodStyle ?? ''} onChange={event => update({ moodStyle: event.target.value ? event.target.value as TalkSettings['moodStyle'] : undefined })}>
        <option value="">{copy('Classici · impostazione originale', 'Classic · original direction')}</option>
        <option value="subtle">{copy('Sobri · reazioni contenute', 'Subtle · restrained reactions')}</option>
        <option value="natural">{copy('Naturali · conversazione vivace', 'Natural · lively conversation')}</option>
        <option value="marked">{copy('Marcati · contrasti ed emozioni visibili', 'Marked · visible contrasts and emotion')}</option>
      </select>
    </Field>
    {([
      ['expressionStrength', copy('Forza delle espressioni', 'Expression strength')],
      ['listenerReactivity', copy('Reazioni di chi ascolta', 'Listening reactions')],
      ['gestureStrength', copy('Gesti di mani e corpo', 'Hand and body gestures')],
      ['cameraEnergy', copy('Ritmo della regia automatica', 'Automatic camera energy')],
    ] as const).map(([key, label]) => <label className={styles.rangeRow} key={key}><span>{label}<b>{Math.round((settings[key] ?? .5) * 100)}%</b></span><input data-testid={`podcast-${key}`} type="range" min={0} max={100} step={5} disabled={!visualControlsEnabled} value={(settings[key] ?? .5) * 100} onChange={event => update({ [key]: Number(event.target.value) / 100 })} /></label>)}
    <p className={styles.cameraNotice}>{copy('I gesti seguono le frasi: un’obiezione può alzare le mani e una concessione farle rilassare. La regia automatica alterna chi parla, chi risponde e il gruppo; le inquadrature manuali restano disponibili.', 'Gestures follow the sentences: an objection can lift the hands and a concession can relax them. Automatic direction alternates speaker, addressee and group; manual framing remains available.')}</p>
    {!visualControlsEnabled && <p className={styles.cameraNotice}>{copy('Le regolazioni visive richiedono una scena con due o tre AI senza spazio ospite. Mood vocali e interruzioni restano configurabili.', 'Visual controls require two or three AIs without a guest space. Vocal moods and interruptions remain configurable.')}</p>}
    <label className={styles.switch}><input data-testid="podcast-allow-interruptions" type="checkbox" checked={settings.allowInterruptions} onChange={event => update({ allowInterruptions: event.target.checked })} /><span>{copy('Consenti repliche incalzanti e interruzioni', 'Allow pointed replies and interruptions')}</span></label>
    <label className={styles.rangeRow}><span>{copy('Sovrapposizione massima delle voci', 'Maximum voice overlap')}<b>{settings.interruptionOverlapMs ?? 420} ms</b></span><input data-testid="podcast-interruption-overlap" type="range" min={0} max={650} step={10} disabled={!settings.allowInterruptions} value={settings.interruptionOverlapMs ?? 420} onChange={event => update({ interruptionOverlapMs: Number(event.target.value) })} /></label>
    <p className={styles.cameraNotice}>{copy('A 0 ms le voci si alternano. Valori più alti permettono brevi sovrapposizioni quando il confronto lo giustifica: al massimo due voci insieme. Pazienza e tendenza a interrompere si regolano per ogni personaggio.', 'At 0 ms voices take turns. Higher values permit brief overlap when justified by the exchange: at most two voices together. Adjust patience and interruption tendency for each character.')}</p>
  </fieldset>;
}
