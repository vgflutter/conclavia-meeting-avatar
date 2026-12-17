"use client";

import {PODCAST_VOICES,PODCAST_VOICE_PROVIDERS,type PodcastVoiceProvider} from '@conclavia/avatar-kit/lib/podcast-voice-catalog';
import type {TalkInput} from '@/types/podcast';
import {Field,usePodcastCopy} from './PodcastUi';
import styles from './Podcast.module.css';

export interface PodcastSpeechCapability {
  enabled:boolean;ready:boolean;model?:string;
  providers?:Partial<Record<PodcastVoiceProvider,boolean>>;
  models?:Partial<Record<PodcastVoiceProvider,string|null>>;
}
export const podcastVoiceLabel=(provider:PodcastVoiceProvider)=>provider==='elevenlabs'?'ElevenLabs':provider==='kokoro'?'Kokoro locale':'Inworld';

/** Product controls over the shared catalog; synthesis remains an explicit Studio action. */
export function PodcastAudioSelector({talk,capability,onChange}:{talk:TalkInput;capability?:PodcastSpeechCapability;onChange:(talk:TalkInput)=>void}){
  const copy=usePodcastCopy(),provider=talk.settings.voiceProvider??'inworld';
  const ready=capability?capability.enabled&&(capability.providers?capability.providers[provider]===true:provider==='inworld'&&capability.ready):undefined;
  const supported=provider==='inworld'||talk.language==='it';
  const model=capability?.models?.[provider]??(provider==='inworld'?capability?.model:undefined);
  function chooseProvider(next:PodcastVoiceProvider){
    onChange({...talk,settings:{...talk.settings,voiceProvider:next},participants:talk.participants.map((person,index)=>{
      if(person.kind!=='ai')return person;
      const choices=PODCAST_VOICES.filter(voice=>voice.provider===next&&voice.language===talk.language&&voice.gender===person.sex);
      const ordinal=talk.participants.slice(0,index).filter(other=>other.kind==='ai'&&other.sex===person.sex).length;
      return {...person,voiceId:choices.find(voice=>voice.id===person.voiceId)?.id??(choices.length?choices[ordinal%choices.length].id:undefined)};
    })});
  }
  return <section className={styles.panel} data-testid="podcast-audio-selector">
    <h2>04 / {copy('Le voci','The voices')}</h2><p className={styles.panelIntro}>{copy('Scegli il servizio e la voce di ogni interlocutore. Personalità e modello AI sono nelle schede dei personaggi.','Choose the service and each speaker’s voice. Personality and AI model are in their character cards.')}</p>
    <div className={styles.audioProviderRow}><Field label={copy('Servizio delle voci','Voice service')}><select className={styles.input} data-testid="podcast-voice-provider" value={provider} onChange={event=>chooseProvider(event.target.value as PodcastVoiceProvider)}>{PODCAST_VOICE_PROVIDERS.map(option=><option key={option} value={option} disabled={option!=='inworld'&&talk.language!=='it'}>{podcastVoiceLabel(option)}</option>)}</select></Field><div className={styles.audioReadiness}>{ready!==undefined&&<span data-ready={ready}>{ready?copy('Configurato','Configured'):copy('Non attivo','Not enabled')}</span>}{model&&<small>{model}</small>}</div></div>
    {!supported&&<p className={styles.notice}>{copy('Questo servizio offre le voci del catalogo in italiano. Per una puntata in inglese scegli Inworld.','This service offers the catalog’s Italian voices. Choose Inworld for an English episode.')}</p>}
    <div className={styles.voiceCards}>{talk.participants.map((person,index)=>{
      if(person.kind!=='ai')return null;
      const choices=PODCAST_VOICES.filter(voice=>voice.provider===provider&&voice.language===talk.language&&voice.gender===person.sex);
      return <div key={index}><Field label={person.name}><select className={styles.input} data-testid={`podcast-voice-${index}`} value={person.voiceId??''} onChange={event=>onChange({...talk,participants:talk.participants.map((entry,i)=>i===index?{...entry,voiceId:event.target.value||undefined}:entry)})}><option value="">{copy('Automatica','Automatic')}{choices[0]?` · ${choices[0].name}`:''}</option>{choices.map(voice=><option value={voice.id} key={voice.id}>{voice.name}</option>)}</select></Field></div>;
    })}</div>
  </section>;
}
