"use client";

import type { VideoTopicSettings } from "@/lib/podcast/video-topic";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import type { Participant, TalkInput, TalkResponse } from "@/types/podcast";
import { LLM_MODELS, type LlmProvider } from "@/lib/podcast/llm-models";
import { getStudioTheme, normalizeStudioCast, normalizeStudioGuest, type StudioCast, type StudioGuestMode, type StudioThemeId } from "@/lib/podcast/studio-themes";
import { getStudioScenario, normalizeStudioScenario, type StudioScenarioId } from "@/lib/podcast/studio-scenarios";
import { DEFAULT_DIRECTION, PodcastStageView } from "./PodcastStageView";
import { PodcastVisualSettings } from "./PodcastVisualSettings";
import { PodcastPersonalityFields, podcastAiLabel, PODCAST_CONVERSATION_TONES, selectedPodcastTone, type PodcastAiCapability } from "./PodcastPersonalityFields";
import { PodcastFormatPicker } from "./PodcastFormatPicker";
import {applyPodcastFormat} from '@/lib/podcast/studio-formats';
import { resizePodcastAiCast } from '@/lib/podcast/cast-configuration';
import { PodcastPerformanceSettings } from './PodcastPerformanceSettings';
import { PodcastAudioSelector, type PodcastSpeechCapability } from "./PodcastAudioSelector";
import {PodcastResearchPanel} from './PodcastResearchPanel';
import {prepareSavedPodcastResearch,DEFAULT_PODCAST_RESEARCH,podcastEditorPayload,podcastResearchDraftScope} from '@/lib/podcast/research-view';
import {podcastModelChoice} from '@/lib/podcast/model-choice';
import { defaultParticipant, defaultPodcast, newPodcast } from "./podcast-defaults";
import { Field, PodcastTabs, podcastRequest, readableError, usePodcastCopy } from "./PodcastUi";
import { podcastTiming } from "@/lib/podcast/talk-director";
import styles from "./Podcast.module.css";

const timeLabel = (seconds: number) => Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");

export function PodcastEditor({ id, preparationReview=false, initialTalk, initialTheme, initialLayout, initialCast, initialGuest, initialTopic = {} }: { id?: string; preparationReview?: boolean; initialTalk?: TalkInput; initialTheme?: StudioThemeId; initialLayout?: StudioScenarioId; initialCast?: StudioCast; initialGuest?: StudioGuestMode; initialTopic?: VideoTopicSettings }) {
  const copy = usePodcastCopy();
  const router = useRouter();
  const [talk, setTalk] = useState<TalkInput>(() => { const english=copy("it","en")==="en";
    const initial=initialTalk?structuredClone(initialTalk):initialGuest==='reserve'?defaultPodcast(english):newPodcast(english); return { ...initial, settings: { ...initial.settings, ...(!initialTalk&&initialGuest==="reserve"?{productionMode:"live" as const,research:{...DEFAULT_PODCAST_RESEARCH,enabled:true}}:{}), studioTheme: initialTheme ?? initial.settings.studioTheme, studioLayout: initialLayout ?? initial.settings.studioLayout, studioCast: initialCast ?? initial.settings.studioCast, studioGuest: initialGuest ?? initial.settings.studioGuest, ...initialTopic } }; });
  const [automaticLimit,setAutomaticLimit]=useState<boolean>();
  const minutes=talk.settings.targetDurationMinutes;
  const validDuration=Number.isInteger(minutes)&&minutes>=1&&minutes<=60;
  const timing=podcastTiming(minutes);
  const autoTurns=automaticLimit??(talk.settings.maxTurns===timing.suggestedTurns);
  function setDuration(value:number) {
    setAutomaticLimit(autoTurns);
    const followDuration=autoTurns&&Number.isInteger(value)&&value>=1&&value<=60;
    update("settings",{...talk.settings,targetDurationMinutes:value,
      maxTurns:followDuration?podcastTiming(value).suggestedTurns:talk.settings.maxTurns});
  }
  const [loadedId, setLoadedId] = useState<string>();
  const [loadFailure,setLoadFailure]=useState<{id:string;message:string}>();
  const [loadAttempt,setLoadAttempt]=useState(0);
  const loadError=loadFailure?.id===id?loadFailure?.message:undefined;
  const loading=Boolean(id&&loadedId!==id&&!loadError);
  const [submitting, setSaving] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const saving = submitting || navigating;
  const [error, setError] = useState(preparationReview?copy("Puntata salvata. Preparazione interrotta. Controlla lo stato della ricerca qui sotto prima di proseguire.","Episode saved. Preparation stopped. Check the research status below before continuing."):"");
  const [saved, setSaved] = useState(false);
  const [parkedAi, setParkedAi] = useState<Participant[]>([]);
  const [aiCapability,setAiCapability]=useState<PodcastAiCapability>();
  const [speechCapability,setSpeechCapability]=useState<PodcastSpeechCapability>();
  const [savedResearchScope,setSavedResearchScope]=useState<string|undefined>(()=>id&&initialTalk?podcastResearchDraftScope(initialTalk):undefined);
  const [researchRefresh,setResearchRefresh]=useState(0),[researchReady,setResearchReady]=useState(false);
  useEffect(()=>{const controller=new AbortController();
    void podcastRequest<{ai:PodcastAiCapability;speech:PodcastSpeechCapability}>("/api/podcast/config",{signal:controller.signal}).then(result=>{setAiCapability(result.ai);setSpeechCapability(result.speech);}).catch(()=>undefined);
    return()=>controller.abort();
  },[]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Discard a mount already cleaned up by React before starting its GET.
    queueMicrotask(async () => {
      if (signal.aborted) return;
      try {
        const { talk: record } = await podcastRequest<{ talk: TalkResponse }>(`/api/podcast/talks/${id}`, { signal });
        if (signal.aborted) return;
        const editable = podcastEditorPayload(record);
        setTalk({ ...editable, settings: {
          ...editable.settings,
          studioLayout: normalizeStudioScenario(editable.settings.studioLayout),
          studioCast: normalizeStudioCast(editable.settings.studioCast),
          studioGuest: normalizeStudioGuest(editable.settings.studioGuest),
        } });
        setSavedResearchScope(podcastResearchDraftScope(editable));
        setLoadedId(id);
      } catch (cause) {
        if (!signal.aborted) setLoadFailure({ id, message: readableError(cause) });
      }
    });
    return () => controller.abort();
  }, [id, loadAttempt]);
  const direction = { ...DEFAULT_DIRECTION, layout: normalizeStudioScenario(talk.settings.studioLayout) };
  const modelReadiness=aiCapability?Object.fromEntries(LLM_MODELS.map(model=>[model.provider,aiCapability.enabled&&Boolean(aiCapability.providers?.[model.provider]??(model.provider==='openai'&&aiCapability.ready))])) as Partial<Record<LlmProvider,boolean>>:undefined;
  const selectedScene=getStudioTheme(talk.settings.studioTheme),selectedComposition=getStudioScenario(direction.layout);
  const selectedTone=selectedPodcastTone(talk);
  const researchUnsaved=podcastResearchDraftScope(talk)!==savedResearchScope;
  const aiParticipants = talk.participants.filter(person => person.kind === 'ai');
  const hasHuman = talk.participants.some(person => person.kind === 'human');
  const editorial=talk.settings.productionMode==='editorial';
  const canEditScript=!hasHuman&&talk.moderator.kind==='none';
  const prepareResearch=!!talk.settings.research?.enabled&&(researchUnsaved||!researchReady);
  const [researchBlocked,setResearchBlocked]=useState(false);
  const [progress,setProgress]=useState("");
  const commonModel = aiParticipants.every(person => (person.modelOverride ?? talk.settings.defaultModel) === (aiParticipants[0]?.modelOverride ?? talk.settings.defaultModel)) ? aiParticipants[0]?.modelOverride ?? talk.settings.defaultModel : '';
  function resizeCast(count: 2 | 3) {
    const next = resizePodcastAiCast(talk, count, parkedAi);
    setTalk(next.talk); setParkedAi(next.parked); setSaved(false);
  }
  function setCastModel(model: TalkInput['settings']['defaultModel']) {
    setTalk(current => ({ ...current, settings: { ...current.settings, defaultModel: model }, participants: current.participants.map(person => person.kind === 'ai' ? { ...person, modelOverride: model } : person) }));
    setSaved(false);
  }
  function update<K extends keyof TalkInput>(key: K, value: TalkInput[K]) { setTalk((current) => ({ ...current, [key]: value })); setSaved(false); }
  function participant(index: number, values: Partial<Participant>) { setTalk((current) => ({ ...current, participants: current.participants.map((entry, i) => i === index ? { ...entry, ...values } : entry) })); setSaved(false); }
  async function save(event: FormEvent, openStudio = false) {
    event.preventDefault();
    if(saving||id&&loadedId!==id)return;
    if(openStudio&&!(event.currentTarget as HTMLButtonElement).form?.reportValidity())return;
    setSaving(true);setError("");setProgress(copy("Salvataggio…","Saving…"));
    let createdId:string|undefined;
    try {
      const {talk:result}=await podcastRequest<{talk:TalkResponse}>(id?`/api/podcast/talks/${id}`:"/api/podcast/talks",
        {method:id?"PATCH":"POST",body:JSON.stringify(podcastEditorPayload(talk))});
      if(!id)createdId=result.id;
      setSaved(true);setSavedResearchScope(podcastResearchDraftScope(result));
      if(openStudio){
        if(result.settings.research?.enabled){
          setProgress(copy("Preparo le fonti e le discussioni recenti…","Gathering sources and recent discussions…"));
          await prepareSavedPodcastResearch(result.id);
        }
        if(result.settings.productionMode){
          setProgress(copy("Apro lo studio…","Opening the studio…"));
          await podcastRequest(`/api/podcast/talks/${result.id}/runs`,{method:"POST"});
        }
        startNavigation(()=>router.push(`/podcast/${result.id}/studio`));
      }else if(!id)startNavigation(()=>router.push(`/podcast/${result.id}`));
      else setResearchRefresh(value=>value+1);
    }catch(cause){
      setError(readableError(cause));setResearchRefresh(value=>value+1);
      if(createdId)startNavigation(()=>router.replace(`/podcast/${createdId}?preparation=review`));
    }finally{setSaving(false);setProgress("");}
  }
  if (loading) return <div className={styles.workspace}><div className={styles.loading} role="status">{copy("Caricamento della puntata…", "Loading episode…")}</div></div>;
  if(loadError)return <div className={styles.workspace}><Link className={styles.back} href="/podcast">← {copy("Tutti i podcast","All podcasts")}</Link><section className={styles.panel} data-testid="podcast-editor-load-error"><h1>{copy("Impossibile caricare la puntata","Unable to load the episode")}</h1><p className={styles.error} role="alert">{loadError}</p><p className={styles.panelIntro}>{copy("Riprova il caricamento per ritrovare le impostazioni salvate.","Retry loading to recover the saved settings.")}</p><button type="button" className={styles.primary} onClick={()=>{setLoadFailure(undefined);setLoadAttempt(value=>value+1);}}>{copy("Riprova caricamento","Retry loading")}</button></section></div>;
  return <div className={styles.workspace}>
    <Link className={styles.back} href="/podcast">← {copy("Tutti i podcast", "All podcasts")}</Link>
    <header className={styles.topline}><div><div className={styles.eyebrow}>{copy("LA PREPARAZIONE", "THE PREPARATION")}</div><h1 className={styles.heading}>{id ? talk.title : copy("Diamo forma alla puntata.", "Shape your episode.")}</h1><p className={styles.intro}>{copy("Una buona conversazione parte da una domanda precisa e da personalità che hanno qualcosa da dirsi.", "A good conversation starts with a clear question and personalities that have something to say to each other.")}</p></div>{id && <Link className={styles.primary} href={`/podcast/${id}/studio`}>{copy("Entra nello studio", "Enter studio")} ↗</Link>}</header>
    {id && <PodcastTabs id={id} active="settings" />}
    <form onSubmit={(event) => void save(event)}>
      <fieldset disabled={saving} style={{minWidth:0,padding:0,margin:0,border:0}}>
      {error && <div className={styles.error} role="alert">{error}</div>}
      <section className={styles.panel} style={{marginBottom:18}}>
        <fieldset className={styles.castPicker}><legend>{copy("Modalità di produzione","Production mode")}</legend>
          <div className={styles.castChoices}>
            <button type="button" data-testid="podcast-mode-editorial" aria-pressed={editorial} disabled={!canEditScript||saving}
              onClick={()=>update("settings",{...talk.settings,productionMode:"editorial",studioGuest:"hidden"})}>
              <strong>{copy("Editoriale","Editorial")}</strong><span>{copy("Rivedi il dibattito battuta per battuta. Voci e video solo dopo l’approvazione.","Edit each line of the debate. Generate voices and video after approval.")}</span>
            </button>
            <button type="button" data-testid="podcast-mode-live" aria-pressed={!editorial} disabled={saving}
              onClick={()=>update("settings",{...talk.settings,productionMode:"live"})}>
              <strong>{copy("Diretta","Live")}</strong><span>{copy("Le AI rispondono a turno con voce e avatar. Puoi registrare il confronto.","Speakers take turns with voice and avatars. Record the discussion as it unfolds.")}</span>
            </button>
          </div>
          {!canEditScript&&<p>{copy("Per il copione scegli due o tre AI, senza ospite umano né moderatore aggiuntivo.","For a script, select two or three AI speakers without a guest or additional moderator.")}</p>}
        </fieldset>
        <fieldset className={styles.duration} data-testid="podcast-duration">
          <legend>{copy("Durata indicativa","Target length")}</legend>
          <div className={styles.durationLayout}>
            <div className={styles.durationPresets}>
              {[1,3,5,10,15].map(value =>
                <button key={value} type="button" aria-pressed={minutes===value}
                  onClick={()=>setDuration(value)}>{value} min</button>)}
              <label>
                <input type="number" min={1} max={60} required
                  value={minutes||""} aria-label={copy("Durata obiettivo · minuti","Target duration · minutes")}
                  onChange={event=>setDuration(Number(event.target.value))} />
                min
              </label>
            </div>
            {validDuration&&<div data-testid="podcast-duration-plan" aria-live="polite">
              <div className={styles.timeBar} aria-hidden="true">
                <i style={{flex:timing.opening}}/><i style={{flex:timing.discussionEnd-timing.opening}}/><i style={{flex:timing.closing}}/>
              </div>
              <div className={styles.timeLabels}>
                <span>{copy("Apertura","Opening")} <b>{timeLabel(timing.opening)}</b></span>
                <span>{copy("Confronto","Debate")} <b>{timeLabel(timing.discussionEnd-timing.opening)}</b></span>
                <span>{copy("Chiusura","Closing")} <b>{timeLabel(timing.closing)}</b></span>
              </div>
            </div>}
          </div>
          <p>{copy("La regia adatta le repliche al tempo rimasto. La durata effettiva dipende da voci, pause e ritmo.","The director adapts each reply to the time remaining. Actual duration depends on voices, pauses and pace.")}</p>
          {minutes>20&&<p role="status" className={styles.notice}>{copy("Lo Studio riproduce e registra fino a 20 minuti. Per un video unico scegli una durata più breve.","Studio playback and recording are limited to 20 minutes. Choose a shorter length for a single video.")}</p>}
          <details>
            <summary>{copy("Limite di interventi","Turn limit")} · <strong data-testid="podcast-turn-cap">{talk.settings.maxTurns}</strong> {autoTurns?copy("automatico","automatic"):copy("personalizzato","custom")}</summary>
            <div className={styles.turnSettings}>
              <Field label={copy("Massimo interventi","Maximum turns")}>
                <input className={styles.input} type="number" min={1} max={50} required value={talk.settings.maxTurns||""}
                  onChange={event=>{setAutomaticLimit(false);update("settings",{...talk.settings,maxTurns:Number(event.target.value)});}}/>
              </Field>
              <button type="button" disabled={autoTurns||!validDuration} className={styles.secondary}
                onClick={()=>{setAutomaticLimit(true);update("settings",{...talk.settings,maxTurns:timing.suggestedTurns});}}>
                {copy("Usa limite automatico","Use automatic limit")}
              </button>
            </div>
            <p>{copy("Il limite riguarda le repliche prima della chiusura. Un valore basso può abbreviare la puntata. Più interventi possono aumentare il costo delle chiamate AI.","The limit applies to turns before the closing answer. A low limit may shorten the episode. More turns can increase AI costs.")}</p>
          </details>
        </fieldset>
      </section>
      <div className={styles.formLayout}><div className={styles.formMain}>
        <section className={styles.panel} data-testid="podcast-editor-templates"><PodcastFormatPicker settings={talk.settings} talk={talk} previewTarget="podcast-editor-stage" onChange={format=>update("settings",applyPodcastFormat(talk,format))} /></section>
        <section className={styles.panel}><h2>01 / {copy("La puntata", "The episode")}</h2><p className={styles.panelIntro}>{copy("Definisci ciò di cui si parla e la domanda a cui vale la pena rispondere.", "Define the subject and the question worth answering.")}</p>
          <Field label={copy("Titolo del podcast", "Podcast title")}><input className={styles.input} required maxLength={180} value={talk.title} onChange={(event) => update("title", event.target.value)} /></Field>
          <Field label={copy("Argomento", "Topic")}><input className={styles.input} required maxLength={2000} value={talk.topic} onChange={(event) => update("topic", event.target.value)} /></Field>
          <Field label={copy("La domanda centrale", "The central question")} help={copy("Guida il confronto e la sintesi finale.", "Guides the debate and final synthesis.")}><textarea className={`${styles.input} ${styles.textarea}`} maxLength={2000} value={talk.centralQuestion || ""} onChange={(event) => update("centralQuestion", event.target.value)} /></Field>
          <Field label={copy("Contesto e spunti", "Context & starting points")} help={copy("Fatti, riferimenti e confini della discussione. Gli AI devono distinguere il contesto da ciò che dice l’ospite.", "Facts, references, and discussion boundaries. AI hosts must distinguish background from the guest’s statements.")}><textarea className={`${styles.input} ${styles.textarea}`} maxLength={6000} placeholder={copy("Da cosa parte questa puntata?", "What is the starting point for this episode?")} value={talk.description || ""} onChange={(event) => update("description", event.target.value)} /></Field>
          <div className={styles.row}><Field label={copy("Lingua della conversazione", "Conversation language")}><select className={styles.input} value={talk.language} onChange={(event) => update("language", event.target.value)}><option value="it">Italiano</option><option value="en">English</option></select></Field><Field label={copy("Ritmo", "Pace")}><select className={styles.input} value={talk.settings.pace} onChange={(event) => update("settings", { ...talk.settings, pace: event.target.value as TalkInput["settings"]["pace"] })}><option value="fast">{copy("Vivace · risposte brevi", "Lively · brief responses")}</option><option value="balanced">{copy("Equilibrato", "Balanced")}</option><option value="deep">{copy("Riflessivo · approfondito", "Reflective · in depth")}</option></select></Field></div>
        </section>
        <p className={styles.cameraNotice}>{copy("I personaggi hanno punti di vista propri: non rappresentano le posizioni delle aziende che forniscono i modelli.", "Characters have their own viewpoints; they do not represent the companies providing the models.")}</p>
        <section className={styles.panel}><h2>02 / {copy("Chi c’è al tavolo", "Who is at the table")}</h2><p className={styles.panelIntro}>{talk.participants.filter(person=>person.kind==='ai').length===3?copy("Tre voci complementari, ognuna con il proprio modo di ascoltare, reagire e fare domande.","Three complementary voices, each with their own way of listening, reacting, and asking questions."):copy("Due conduttori complementari, ognuno con il proprio modo di ascoltare, reagire e fare domande.", "Two complementary hosts, each with their own way of listening, reacting, and asking questions.")}</p>
          <fieldset className={styles.castPicker} data-testid="podcast-cast-size"><legend>{copy("Quanti interlocutori AI?", "How many AI speakers?")}</legend><div className={styles.castChoices}>
            <button type="button" aria-pressed={aiParticipants.length === 2} data-testid="podcast-cast-2" onClick={() => resizeCast(2)}><strong>{copy("Due interlocutori", "Two speakers")}</strong><span>{copy("Dialogo diretto, più spazio per ogni voce.", "Direct dialogue, more room for each voice.")}</span></button>
            <button type="button" aria-pressed={aiParticipants.length === 3} disabled={hasHuman} data-testid="podcast-cast-3" onClick={() => resizeCast(3)}><strong>{copy("Tre interlocutori", "Three speakers")}</strong><span>{copy("Più prospettive e domande incrociate.", "More perspectives and cross-questions.")}</span></button>
          </div><p>{hasHuman ? copy("Per scegliere tre AI, deseleziona prima l’ospite umano.", "To choose three AIs, deselect the human guest first.") : copy("Passando a due, il terzo personaggio resta da parte finché tieni aperto questo editor: ritrovi le sue impostazioni tornando a tre.", "When switching to two, the third character is kept aside while this editor stays open: switching back restores their settings.")}</p></fieldset>
          <Field label={copy("Provider API degli interlocutori", "Speakers’ API provider")} help={copy("Puoi ripetere lo stesso provider o combinarli liberamente. Ogni personaggio conserva personalità, punto di vista e voce propri.", "Use the same provider repeatedly or mix them freely. Each character keeps their own personality, viewpoint, and voice.")}>
            <select className={styles.input} data-testid="podcast-cast-provider" value={commonModel} onChange={event => { if (event.target.value) setCastModel(event.target.value as TalkInput['settings']['defaultModel']); }}>
              <option value="" disabled>{copy("Provider diversi · scegli nelle schede", "Mixed providers · choose in each card")}</option>
              {LLM_MODELS.map(model => <option key={model.id} value={model.id}>{copy("Tutti", "All")} · {podcastAiLabel(model.id)}</option>)}
            </select>
          </Field>
          <div className={styles.participants}>{talk.participants.filter((entry) => entry.kind !== "human").map((entry) => { const index = talk.participants.indexOf(entry); return <div className={styles.participant} data-testid={`personality-card-${index}`} key={index}>
            <div className={styles.participantHeader}><span className={styles.avatarLetter}>{entry.name.slice(0, 1) || "?"}</span><div><strong>{entry.name||copy("Interlocutore", "Speaker")}</strong><small>{copy("INTERLOCUTORE AI", "AI SPEAKER")} {index+1}</small></div></div>
            <div className={styles.row}><Field label={copy("Nome", "Name")}><input className={styles.input} required maxLength={80} value={entry.name} onChange={(event) => participant(index, { name: event.target.value })} /></Field><Field label={copy("Aspetto", "Appearance")}><select className={styles.input} value={entry.sex} onChange={(event) => participant(index, { sex: event.target.value as Participant["sex"], voiceId: undefined })}><option value="male">{copy("Maschile", "Male")}</option><option value="female">{copy("Femminile", "Female")}</option></select></Field></div>
            <PodcastPersonalityFields person={entry} index={index} language={talk.language} voiceProvider={talk.settings.voiceProvider} defaultModel={talk.settings.defaultModel} modelNames={aiCapability?.models} modelReadiness={modelReadiness} modelDetails={aiCapability?.details} modelSelections={aiCapability?.selections} aiEnabled={aiCapability?.enabled} onChange={values => participant(index, values)} />
          </div>; })}</div>
          <div className={styles.divider} />
          <label className={styles.switch}><input type="checkbox" disabled={aiParticipants.length >= 3 && !hasHuman} checked={hasHuman} onChange={event=>{
            if(!event.target.checked)return update("participants",talk.participants.filter(p=>p.kind!=="human"));
            setTalk({...talk,settings:{...talk.settings,productionMode:"live",studioGuest:"auto"},participants:[...talk.participants,defaultParticipant(2,talk.language==="en")]});
            setSaved(false);
          }} /><span>{copy("Prevedi un ospite umano · con due AI", "Include a human guest · with two AIs")}</span></label>
          {talk.participants.map((entry, index) => entry.kind === "human" && <div className={styles.row} key={index}><Field label={copy("Nome dell’ospite", "Guest name")}><input className={styles.input} required maxLength={80} value={entry.name} onChange={(event) => participant(index, { name: event.target.value })} /></Field><Field label={copy("Competenza / ruolo", "Expertise / role")}><input className={styles.input} required maxLength={200} value={entry.role} onChange={(event) => participant(index, { role: event.target.value })} /></Field></div>)}
          {hasHuman&&<p className={styles.cameraNotice}>{copy("Il contributo umano entra nella conversazione come testo. Lo studio include una prova della videocamera locale; il collegamento remoto dell’ospite sarà una fase successiva.", "Human contributions enter the conversation as text. The studio includes a local camera preview; remote guest connection is a later step.")}</p>}
        </section>
        <section className={styles.panel}><h2>03 / {copy("La regia editoriale", "Editorial direction")}</h2><p className={styles.panelIntro}>{copy("Il motore sceglie gli interventi, mantiene il filo e costruisce il confronto. Queste istruzioni ne guidano il lavoro.", "The engine plans turns, follows the thread, and develops the discussion. These instructions guide its work.")}</p>
          <fieldset className={styles.tonePicker} data-testid="podcast-tone-picker"><legend>{copy("Tono del confronto", "Conversation tone")}{!selectedTone&&<span>{copy("Personalizzato", "Custom")}</span>}</legend><p>{copy("Scegli il ritmo e l’intensità del confronto. Puoi poi rifinire ogni personalità.", "Choose the pace and intensity of the discussion, then refine each personality.")}</p><div className={styles.toneCards}>{PODCAST_CONVERSATION_TONES.map(tone=><button type="button" key={tone.id} data-testid={`podcast-tone-${tone.id}`} aria-pressed={selectedTone?.id===tone.id} onClick={()=>{
            setTalk(current=>({...current,settings:{...current.settings,pace:tone.pace,allowInterruptions:tone.allowInterruptions},participants:current.participants.map(person=>person.kind==='ai'?{...person,baselineTension:tone.baselineTension,interruptiveness:tone.interruptiveness,patience:tone.patience}:person)}));setSaved(false);
          }}><strong>{copy(tone.label[0],tone.label[1])}</strong><span>{copy(tone.description[0],tone.description[1])}</span></button>)}</div></fieldset>
          <Field label={copy("Come deve svolgersi la conversazione", "How the conversation should develop")}><textarea className={`${styles.input} ${styles.textarea}`} rows={4} maxLength={4000} value={talk.editorialInstructions || ""} onChange={(event) => update("editorialInstructions", event.target.value)} /></Field>
          <PodcastPerformanceSettings settings={talk.settings} visualControlsEnabled={talk.participants.every(person => person.kind === 'ai') && (aiParticipants.length === 3 || aiParticipants.length === 2 && talk.settings.studioGuest !== 'reserve')} onChange={settings => update('settings', settings)} />
          <details className={styles.details}><summary>{copy("Moderazione e modello", "Moderation & model")}</summary><Field label={copy("Moderatore aggiuntivo", "Additional moderator")} help={copy("Per il format a due conduttori, lascia Nessuno: la regia resta fuori scena.", "For the two-host format, leave None: editorial direction stays off screen.")}><select className={styles.input} disabled={editorial} value={talk.moderator.kind} onChange={(event) => update("moderator", { ...talk.moderator, kind: event.target.value as TalkInput["moderator"]["kind"], name: talk.moderator.name || "Regia", role: talk.moderator.role || "Moderatore editoriale" })}><option value="none">{copy("Nessuno", "None")}</option><option value="ai">{copy("Moderatore AI", "AI moderator")}</option><option value="human">{copy("Moderatore umano", "Human moderator")}</option></select></Field>
            {talk.moderator.kind !== "none" && <><Field label={copy("Nome del moderatore", "Moderator name")}><input className={styles.input} required value={talk.moderator.name || ""} onChange={(event) => update("moderator", { ...talk.moderator, name: event.target.value })} /></Field><Field label={copy("Istruzioni per il moderatore", "Moderator instructions")}><textarea className={`${styles.input} ${styles.textarea}`} value={talk.moderator.instructions || ""} onChange={(event) => update("moderator", { ...talk.moderator, instructions: event.target.value })} /></Field></>}
            <Field label={copy("Servizio di generazione", "Generation service")}><select className={styles.input} value={talk.settings.defaultModel} onChange={(event) => update("settings", { ...talk.settings, defaultModel: event.target.value as TalkInput["settings"]["defaultModel"] })}>{LLM_MODELS.map((model) => <option key={model.id} value={model.id}>{podcastAiLabel(model.id)}</option>)}</select></Field></details>
        </section>
        <PodcastResearchPanel key={`${id??'new'}:${researchRefresh}`} id={id} settings={talk.settings.research??DEFAULT_PODCAST_RESEARCH} unsaved={researchUnsaved} refreshKey={researchRefresh} onChange={research=>update('settings',{...talk.settings,research})} onReadyChange={setResearchReady} onBlockedChange={setResearchBlocked}/>
        <PodcastAudioSelector talk={talk} capability={speechCapability} onChange={next=>{setTalk(next);setSaved(false);}} />
      </div><aside className={`${styles.panel} ${styles.sticky}`}><div className={styles.sceneSummary} data-testid="podcast-selected-scene"><span>{copy("SCENA SCELTA", "SELECTED SCENE")}</span><strong>{copy(selectedScene.label.it,selectedScene.label.en)}</strong><small>{copy(selectedComposition.label.it,selectedComposition.label.en)} · {talk.participants.filter(person=>person.kind==='ai').length} AI</small></div><div id="podcast-editor-stage" className={styles.preview} data-testid="podcast-editor-stage"><PodcastStageView talk={talk} direction={direction} /></div><h2 className={styles.sidebarTitle}>{copy("L’identità dello studio", "Your studio’s identity")}</h2><p className={styles.sidebarText}>{copy("Tre scelte per dare forma al video: stile, personaggi e composizione.", "Three choices shape the video: style, characters, and composition.")}</p>
        <ul className={styles.aiCastSummary} aria-label={copy("AI al tavolo", "AI at the table")}>{talk.participants.filter(person=>person.kind==='ai').map((person,index)=>{const model=person.modelOverride??talk.settings.defaultModel,choice=podcastModelChoice(model,aiCapability);return <li key={index}><strong>{person.name}</strong><span>{choice.label}{choice.model&&<small>{choice.model}</small>}</span></li>;})}</ul>
        <div className={styles.divider} /><PodcastVisualSettings talk={talk} direction={direction} disabled={saving} onChange={settings => update("settings", settings)} />
        <Field label={copy("Stato della puntata", "Episode status")}><select className={styles.input} value={talk.status} onChange={(event) => update("status", event.target.value as TalkInput["status"])}><option value="draft">{copy("Bozza", "Draft")}</option><option value="ready">{copy("Pronta per lo studio", "Ready for studio")}</option></select></Field>
        <div className={styles.notice}>{copy("Salva puntata conserva la configurazione. Prepara puntata avvia la ricerca se abilitata e necessaria. Il dialogo parte dallo studio.", "Save episode stores the setup. Prepare episode runs research when enabled and needed. Start the debate from the studio.")}</div>
        <div className={styles.statRow}><span>{copy("Conduttori AI", "AI hosts")}</span><strong>{talk.participants.filter((entry) => entry.kind === "ai").length}</strong></div><div className={styles.statRow}><span>{copy("Durata obiettivo", "Target duration")}</span><strong>{talk.settings.targetDurationMinutes} min</strong></div><div className={styles.statRow}><span>{copy("Ospite", "Guest")}</span><strong>{talk.participants.some((entry) => entry.kind === "human") ? copy("Previsto", "Included") : "—"}</strong></div>
      </aside></div>
      <div className={styles.formFooter} style={{ marginTop: 24 }}><small role="status">{navigating ? copy("Apertura in corso…","Opening…") : progress || (saved ? copy("Modifiche salvate.", "Changes saved.") : copy("Le modifiche saranno applicate alle nuove sessioni.", "Changes apply to new sessions."))}</small><div className={styles.actions}><button className={styles.secondary} type="submit" disabled={saving}>{saving ? copy("Salvataggio…", "Saving…") : copy("Salva puntata", "Save episode")}</button><button className={styles.primary} data-testid="podcast-prepare" type="button" disabled={saving||talk.status!=="ready"||researchBlocked} onClick={(event) => void save(event, true)}>{prepareResearch?copy("Prepara puntata · ricerca web","Prepare episode · web search"):copy("Salva e apri studio","Save & open studio")} →</button></div></div>
      </fieldset>
    </form>
  </div>;
}
