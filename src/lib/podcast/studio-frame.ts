import type {StudioDirection,StudioFrame,StudioSpeaker} from '@conclavia/avatar-kit/studio';
import type {PerformanceBeat,PerformanceMood} from '@conclavia/avatar-kit/performance';
import type {TalkInput} from '@/types/podcast';
import type {RehearsalVoice} from './rehearsal-player';
import {podcastPerformanceFrame,type PodcastPerformance} from './performance-playback';
import {getStudioTheme,normalizeStudioCast,podcastStudioPortrait} from './studio-themes';
import {resolveVideoTopic} from './video-topic';
import {podcastHasVisualPerformance} from './performance-settings';
import type {TalkRunMessageResponse} from '@/types/podcast-run';
import {podcastParticipantModel} from './model-identity';

export type PodcastEmotion=PerformanceMood;
export type PodcastShot='all'|'guest'|'host-1'|'host-2'|'host-3';
export type PodcastLayout='studio'|'speaker'|'table'|'lounge';
export interface PodcastDirection {
 layout:PodcastLayout;focus:PodcastShot;emotion:PodcastEmotion;intensity:number;
 emotion2?:PodcastEmotion;intensity2?:number;emotion3?:PodcastEmotion;intensity3?:number;captions:boolean;automatic:boolean;
}
export interface PodcastStudioFrameInput {
 talk:Pick<TalkInput,'title'|'topic'|'participants'|'settings'>;
 direction:PodcastDirection;
 /** The host keeps the original guest/preflight visibility policy. */
 hasGuest?:boolean;
 speakingIndex?:number;audioLevel?:number;viseme?:string;
 performance?:PodcastPerformance;voices?:readonly RehearsalVoice[];
 spokenTopic?:string;
 /** Current public caption selected by the player's measured sentence clock. */
 caption?:string;
 /** Actual host playback seconds when speech uses the single-voice player. */
 playbackSeconds?:number;
 /** Measured shared programme clock; held by the host through empty-voice gaps. */
 programmeSeconds?:number;
 /** Successful saved turns, never live provider defaults. */
 recordedMessages?:readonly TalkRunMessageResponse[];
 /** Actual single-voice playback provenance when no voice list is supplied. */
 currentMessage?:TalkRunMessageResponse;
}
export interface PodcastStudioPresentation {frame:StudioFrame;time?:number}

const unit=(value:number|undefined,fallback=0)=>Number.isFinite(value)?Math.max(0,Math.min(1,value!)):fallback;
const seconds=(value:number|undefined)=>Number.isFinite(value)&&value!>=0?value:undefined;

/** Both stage families use the same sentence plan. An AI listener can react
 * to a line but never performs the speaker's hand movement or count. */
export function podcastActingBeat(cue:PodcastPerformance,index:number,speaking:boolean):PerformanceBeat{
 const own=cue.speakerIndex===index;
 const nuance=own?cue.nuance:cue.listenerNuance;
 return {cueId:cue.cueId,phase:cue.phase,progress:cue.progress,listening:!speaking,
  ...(nuance?{nuance}:{}),
  ...(own&&speaking&&cue.choreography?{choreography:cue.choreography,durationSeconds:cue.durationSeconds}:{}),
 };
}

/** One policy for the canvas, captions and guest UI. A legacy reservation must
 * never replace the third AI; an actual fourth person needs a supported format. */
export function podcastStudioEligibility(talk:Pick<TalkInput,'participants'|'settings'>, options:{hasGuestMedia?:boolean;reserveGuest?:boolean}={}){
 const aiCount=talk.participants.filter(person=>person.kind==='ai').length;
 const allAi=talk.participants.every(person=>person.kind==='ai');
 const trio=allAi&&talk.participants.length===3;
 const human=talk.participants.some(person=>person.kind==='human');
 const unsupported=aiCount>3||aiCount===3&&(human||Boolean(options.hasGuestMedia)||talk.participants.length>3);
 const guest=Boolean(options.hasGuestMedia)||!trio&&(options.reserveGuest===true||options.reserveGuest!==false&&talk.settings.studioGuest!=='hidden'&&(human||talk.settings.studioGuest==='reserve'));
 const enhanced=podcastHasVisualPerformance(talk.settings);
 return {canvas:!unsupported&&!guest&&allAi&&(trio||talk.participants.length===2&&enhanced),guest,unsupported};
}

function artDirection(theme:TalkInput['settings']['studioTheme']):StudioDirection{
 if(theme==='digital-neon')return 'signal';
 if(['clean-line','soft-editorial','paper-theatre'].includes(theme))return 'editorial';
 return 'salon';
}

/** The saved studio look selects a coordinated cast in both live and recorded
 * programmes. A change of seat or camera never changes anyone's identity. */
export function podcastCastPalette(ensemble:boolean,host:boolean,name:string,appearance:StudioSpeaker['appearance']):Pick<StudioSpeaker,'palette'>{
 if(!ensemble)return {};
 if(host)return {palette:{studioWardrobe:'graphite'}};
 // A custom co-host must keep their own illustration, even when the
 // programme already has someone of the same appearance.
 if(name.trim()==='Lia'&&appearance==='female')return {palette:{studioPerformer:'curls'}};
 if(name.trim()==='Nico'&&appearance==='male')return {palette:{studioPerformer:'fade'}};
 return {};
}

/** A thin product adapter for the new three-AI composition. The existing stage
 * remains responsible for two hosts, human guests and reserved guest panels. */
export function podcastStudioFrame(input:PodcastStudioFrameInput):PodcastStudioPresentation|undefined{
 const {talk,direction}=input;
 const enhanced=podcastHasVisualPerformance(talk.settings);
 if(!podcastStudioEligibility(talk,{hasGuestMedia:input.hasGuest}).canvas)return;
 const cast=normalizeStudioCast(talk.settings.studioCast);
 const validIndex=(index:number|undefined)=>Number.isInteger(index)&&index!>=0&&index!<talk.participants.length?index:undefined;
 const voices=input.voices?.filter(voice=>voice.message.origin==='ai'&&validIndex(voice.message.participantIndex)!==undefined);
 const spoken=voices?.find(voice=>voice.message.participantIndex===input.speakingIndex)??voices?.at(-1);
 const heardIndex=input.voices!==undefined?spoken?.message.participantIndex:validIndex(input.speakingIndex);
 const heardFrame=spoken&&direction.automatic?podcastPerformanceFrame(spoken.message,spoken.progress):undefined;
 const automaticCue=direction.automatic?heardFrame?.cue??input.performance:undefined;
 const manualIndex=!direction.automatic?direction.focus==='host-1'?0:direction.focus==='host-2'?1:direction.focus==='host-3'?2:undefined:undefined;
 const cameraIndex=manualIndex??heardIndex??(direction.automatic?validIndex(input.performance?.speakerIndex):undefined);
 const overlapping=direction.automatic&&voices&&voices.length===2?voices.find(voice=>voice.message.participantIndex!==cameraIndex)?.message.participantIndex:undefined;
 const target=validIndex(overlapping??spoken?.message.targetParticipantIndex);
 const addressee=target!==undefined&&target!==cameraIndex?target:undefined;
 const turnAt=seconds(spoken?.progress?.seconds)??seconds(input.playbackSeconds);
 const programmeAt=seconds(input.programmeSeconds)??voices?.reduce<number|undefined>((latest,voice)=>{
  const value=seconds(voice.programmeSeconds);return value===undefined?latest:Math.max(latest??0,value);
 },undefined);
 const at=programmeAt??turnAt;
 const progress=spoken?.progress?.complete&&spoken.progress.bufferedSeconds>0?
  unit(spoken.progress.seconds/spoken.progress.bufferedSeconds):undefined;
 const portraits=talk.participants.map(participant=>podcastStudioPortrait(participant,talk.settings));
 const ensemble=portraits.includes('alex-graphite');
 const speakers:StudioSpeaker[]=talk.participants.map((participant,index)=>{
  const voice=voices?.find(entry=>entry.message.participantIndex===index);
  // Membership in the audible voice list is authoritative; a camera target or
  // remembered acting cue must never grant a listener permission to speak.
  const speaking=input.voices!==undefined?Boolean(voice):heardIndex===index;
  const ownCue=voice&&direction.automatic?(voice===spoken?heardFrame:podcastPerformanceFrame(voice.message,voice.progress))?.cue:undefined;
  const cue=ownCue??automaticCue;
  const emotion=cue?cue.speakerIndex===index?cue.mood:cue.listenerMood:index===0?direction.emotion:index===1?direction.emotion2??'attention':direction.emotion3??'attention';
  const intensity=cue?cue.speakerIndex===index?cue.intensity:cue.listenerIntensity:index===0?direction.intensity:index===1?direction.intensity2??.5:direction.intensity3??.5;
  const lookingAt=index===cameraIndex?addressee:cameraIndex;
  // A cast is an identity family, not permission to clone the second man or woman.
  const familyOrder=['original','contemporary','expressive'] as const;
  const sameAppearance=talk.participants.slice(0,index).filter(other=>other.sex===participant.sex).length;
  const identity=familyOrder[(familyOrder.indexOf(cast)+sameAppearance)%familyOrder.length];
  const modelIdentity=podcastParticipantModel(index,input.recordedMessages,voice?.message??input.currentMessage);
  return {id:String(index),name:participant.name,role:participant.role,appearance:participant.sex,cast:identity,
   ...podcastCastPalette(ensemble,portraits[index]==='alex-graphite',participant.name,participant.sex),
   ...(modelIdentity?{modelIdentity}:{}),
   emotion,intensity:unit(intensity,.5),speaking,
   audioLevel:speaking?unit(voice?.level??input.audioLevel):0,
   viseme:speaking?voice?.viseme??input.viseme??'rest':'rest',
   performance:{...(cue?podcastActingBeat(cue,index,speaking):{}),
    listening:!speaking,gaze:lookingAt!==undefined&&lookingAt!==index?'partner':'camera',
    ...(lookingAt!==undefined&&lookingAt!==index?{gazeDirection:lookingAt>index?1 as const:-1 as const}:{}),
   }};
 });
 return {time:at,frame:{direction:artDirection(talk.settings.studioTheme),
  ...(programmeAt===undefined||turnAt===undefined?{}:{turnElapsedSeconds:turnAt}),
  visualStyle:getStudioTheme(talk.settings.studioTheme).visualStyle,layout:direction.layout,
  ...(enhanced?{performance:{expressionStrength:talk.settings.expressionStrength,listenerReactivity:talk.settings.listenerReactivity,
   ...(talk.settings.gestureStrength===undefined?{}:{gestureStrength:talk.settings.gestureStrength}),
   ...(talk.settings.cameraEnergy===undefined?{}:{cameraEnergy:talk.settings.cameraEnergy})},...(heardIndex===undefined?{}:{shotStartedAt:0})}:{}),
  brand:'CONCLAVIA PODCAST',eyebrow:talk.participants.length===2?'Due voci virtuali':'Tre voci virtuali',
  title:talk.title,topic:resolveVideoTopic(talk,input.spokenTopic),speakers,
  caption:direction.captions?input.caption:undefined,
  activeSpeakerId:cameraIndex===undefined?undefined:String(cameraIndex),addresseeId:addressee===undefined?undefined:String(addressee),
  ...(cameraIndex===undefined||!direction.automatic&&direction.focus==='all'?{shot:'wide' as const}:
   overlapping!==undefined||direction.layout==='table'&&addressee!==undefined?{shot:'duo' as const}:
   direction.automatic&&(talk.settings.cameraEnergy??.5)>.5&&(direction.layout==='studio'||direction.layout==='lounge')?{}:{shot:'speaker' as const}),
  progress,
 }};
}
