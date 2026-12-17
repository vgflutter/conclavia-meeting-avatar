"use client";

import type { Participant, TalkInput, TalkSettings } from "@/types/podcast";
import { PERSONALITY_PROFILES, personalityProfile, selectedPersonalityProfile } from "@/lib/podcast/personality-presets";
import { getLlmModel, LLM_MODELS, type LlmModelId, type LlmProvider } from "@/lib/podcast/llm-models";
import { Field, usePodcastCopy } from "./PodcastUi";
import styles from "./Podcast.module.css";
import character from "./PodcastPersonalityFields.module.css";
import {podcastModelChoice,type PodcastModelCapability} from '@/lib/podcast/model-choice';

export type PodcastAiCapability=PodcastModelCapability;

/** These presets use the existing director inputs and are saved with the episode. */
export const PODCAST_CONVERSATION_TONES=[
  {id:'calm',label:['Calmo','Calm'],description:['Spazio per ragionare e ascoltare.','Room to think and listen.'],pace:'deep',allowInterruptions:false,baselineTension:10,interruptiveness:10,patience:80},
  {id:'brisk',label:['Serrato','Brisk'],description:['Risposte brevi e repliche frequenti.','Brief answers and frequent replies.'],pace:'fast',allowInterruptions:true,baselineTension:25,interruptiveness:40,patience:60},
  {id:'heated',label:['Acceso','Heated'],description:['Posizioni decise, obiezioni e tensione.','Strong positions, objections, and tension.'],pace:'fast',allowInterruptions:true,baselineTension:60,interruptiveness:70,patience:30},
] as const;
export function selectedPodcastTone(talk:Pick<TalkInput,'settings'|'participants'>){
  const people=talk.participants.filter(person=>person.kind==='ai');
  return PODCAST_CONVERSATION_TONES.find(tone=>people.length>0&&talk.settings.pace===tone.pace&&talk.settings.allowInterruptions===tone.allowInterruptions
    &&people.every(person=>person.baselineTension===tone.baselineTension&&person.interruptiveness===tone.interruptiveness&&person.patience===tone.patience));
}

export function podcastAiLabel(model:LlmModelId){
  return podcastModelChoice(model).label;
}

export function PodcastPersonalityFields({ person, index, language, voiceProvider, defaultModel = "openai-default", modelNames, modelReadiness, modelDetails, modelSelections, aiEnabled, onChange }: {
  person: Participant; index: number; language: string; voiceProvider?: TalkSettings["voiceProvider"]; defaultModel?: LlmModelId;
  modelNames?:Partial<Record<LlmProvider,string|null>>; modelReadiness?:Partial<Record<LlmProvider,boolean>>;
  modelDetails?:PodcastAiCapability['details'];
  modelSelections?:PodcastAiCapability['selections'];aiEnabled?:boolean;
  onChange: (values: Partial<Participant>) => void;
}) {
  const copy = usePodcastCopy();
  const selectedModel=person.modelOverride??defaultModel,provider=getLlmModel(selectedModel).provider;
  const selected=podcastModelChoice(selectedModel,aiEnabled===undefined?undefined:{enabled:aiEnabled,ready:Boolean(modelReadiness?.openai),providers:modelReadiness,models:modelNames,details:modelDetails,selections:modelSelections});
  const legacy=selectedModel.endsWith('-default');
  const ready=selected.ready??(legacy?modelReadiness?.[provider]:undefined),modelName=selected.model??(legacy?modelNames?.[provider]:undefined);
  const missing=selected.missing.length?selected.missing:legacy?modelDetails?.[provider]?.missing:[];
  return <div className={character.fields}>
    <div className={character.model} data-testid={`personality-ai-${index}`}>
      <div className={character.modelSummary}><strong>{podcastAiLabel(selectedModel)}</strong>{ready!==undefined&&<span data-ready={ready}>{ready?copy("Configurato","Configured"):copy("Non attivo","Not enabled")}</span>}</div>
      <Field label={copy("AI che interpreta questo personaggio", "AI playing this character")} help={copy("Risponde con questa personalità, ascoltando gli interventi degli altri.", "Responds with this personality while following the other speakers’ turns.")}>
        <select className={styles.input} data-testid={`personality-model-${index}`} value={person.modelOverride||""} onChange={event=>onChange({modelOverride:event.target.value?event.target.value as LlmModelId:undefined})}>
          <option value="">{copy("Come la puntata", "Same as episode")} · {podcastAiLabel(defaultModel)}</option>
          {LLM_MODELS.map(model=><option key={model.id} value={model.id}>{podcastAiLabel(model.id)}</option>)}
        </select>
      </Field>
      {modelName&&<p className={character.modelVersion}>{copy("Modello", "Model")} <strong>{modelName}</strong></p>}
      {missing?.includes('credential') && <p className={styles.notice}>{copy("Manca la chiave API di questo provider nella configurazione del server.", "This provider’s API key is missing from the server configuration.")}</p>}
      {missing?.includes('model') && <p className={styles.notice}>{copy("Il modello di questo provider non è ancora configurato sul server.", "This provider’s model is not configured on the server yet.")}</p>}
    </div>
    <Field label={copy("Personalità", "Personality")} help={copy("Scegli un punto di partenza, poi adattalo come vuoi.", "Choose a starting point, then make it your own.")}>
      <select className={styles.input} data-testid={`personality-profile-${index}`} value={selectedPersonalityProfile(person)} onChange={event => {
        const profile = personalityProfile(event.target.value, language);
        if (profile) onChange(profile);
      }}>
        {PERSONALITY_PROFILES.map(profile => <option value={profile.id} key={profile.id}>{copy(profile.label[0], profile.label[1])}</option>)}
        <option value="custom" disabled>{copy("Personalizzata", "Custom")}</option>
      </select>
    </Field>
    <Field label={copy("Descrizione del carattere", "Personality description")}>
      <textarea className={`${styles.input} ${character.description}`} rows={3} maxLength={2000} value={person.personalityPrompt || ""} placeholder={copy("Come ascolta, reagisce e si relaziona con gli altri?", "How do they listen, react, and relate to others?")} onChange={event => onChange({ personalityPrompt: event.target.value })} />
    </Field>
    <Field label={copy("Punto di vista nella puntata", "Viewpoint for this episode")} help={copy("Facoltativo. Se lo lasci vuoto, si forma un'opinione durante il confronto.", "Optional. Leave it empty to let their opinion develop during the conversation.")}>
      <textarea className={`${styles.input} ${character.viewpoint}`} rows={2} maxLength={8000} value={person.perspectivePrompt} placeholder={copy("Una convinzione o un dubbio da cui partire…", "A belief or question to start from…")} onChange={event => onChange({ perspectivePrompt: event.target.value, perspectiveMode: event.target.value.trim() ? "custom" : "automatic" })} />
    </Field>
    <details className={`${styles.details} ${character.advanced}`} data-testid={`personality-advanced-${index}`}>
      <summary>{copy("Opzioni avanzate del personaggio", "Advanced character options")}</summary>
      <Field label={copy("Ruolo", "Role")}><input className={styles.input} required maxLength={200} value={person.role} onChange={event => onChange({ role: event.target.value })} /></Field>
      <Field label={copy("Modo di parlare", "Speaking style")}><textarea className={`${styles.input} ${character.description}`} rows={3} maxLength={8000} value={person.speakingStylePrompt || ""} onChange={event => onChange({ speakingStylePrompt: event.target.value })} /></Field>
      <Field label={copy("Cosa vuole ottenere", "What they want to achieve")}><textarea className={`${styles.input} ${character.viewpoint}`} rows={2} maxLength={8000} value={person.goals || ""} onChange={event => onChange({ goals: event.target.value })} /></Field>
      <Field label={copy("Punti su cui non cede", "Non-negotiables")}><textarea className={`${styles.input} ${character.viewpoint}`} rows={2} maxLength={8000} value={person.nonNegotiables || ""} onChange={event => onChange({ nonNegotiables: event.target.value })} /></Field>
      {([
        ["assertiveness", copy("Assertività", "Assertiveness")], ["patience", copy("Pazienza", "Patience")],
        ["interruptiveness", copy("Tendenza a interrompere", "Tendency to interrupt")], ["baselineTension", copy("Tensione di partenza", "Baseline tension")],
      ] as const).map(([key, label]) => <label className={styles.rangeRow} key={key}><span>{label}<b>{person[key]}%</b></span><input type="range" min={0} max={100} value={person[key]} onChange={event => onChange({ [key]: Number(event.target.value) })} /></label>)}
      {voiceProvider !== "kokoro" && <Field label={copy("Interpretazione vocale", "Voice delivery")}><select className={styles.input} value={person.voiceDelivery || "natural"} onChange={event => onChange({ voiceDelivery: event.target.value as Participant["voiceDelivery"] })}><option value="natural">{copy("Naturale", "Natural")}</option><option value="energetic">{copy("Vivace", "Energetic")}</option><option value="authoritative">{copy("Autorevole", "Authoritative")}</option></select></Field>}
    </details>
  </div>;
}
