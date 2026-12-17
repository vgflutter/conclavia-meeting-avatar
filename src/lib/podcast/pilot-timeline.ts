import {audioLipSyncAt,buildAudioLipSync,buildWordAnchoredLipSync,type AudioLipSync} from '@conclavia/avatar-kit/speech';
import type {StudioDirection,StudioFrame,StudioShot} from '@conclavia/avatar-kit/studio';
import {podcastPilot,type PodcastPilotTurn} from './pilot-bitcoin';
import type {PodcastProgramme} from './recorded-episode';
import {podcastPerformanceFrame,recordedPerformanceProgress} from './performance-playback';
import {podcastActingBeat,podcastCastPalette} from './studio-frame';

export interface PilotAudioTurn {
 id:string;speakerId:string;text:string;start:number;end:number;
 words?:{text:string;start:number;end:number}[];
}
export interface PilotAudioManifest {
 schema:1;sampleRate:number;seconds:number;audioUrl:string;turns:PilotAudioTurn[];
 episodeId?:string;episodeSha256?:string;programmeUrl?:string;
}
export type PilotSpeechTracks=Map<string,AudioLipSync>;

/** The Lab stores absolute word times. Convert once per bound turn so
 * scrubbing and export use the same local clock as live Studio playback. */
const recordedClocks=new WeakMap<PilotAudioTurn,{
 script:PodcastPilotTurn;words:NonNullable<PilotAudioTurn['words']>;texts:string[];
}>();
function recordedCue(turn:PilotAudioTurn,script:PodcastPilotTurn,seconds:number,sequence:number,participantIndex:number){
 if(script.performance?.source!=='ai'||participantIndex<0)return;
 let clock=recordedClocks.get(turn);
 if(!clock||clock.script!==script){
  clock={script,texts:script.performance.sentences.map(sentence=>sentence.text),
   words:(turn.words??[]).map(word=>({...word,start:word.start-turn.start,end:word.end-turn.start}))};
  recordedClocks.set(turn,clock);
 }
 const duration=turn.end-turn.start;
 const progress=recordedPerformanceProgress(clock.texts,clock.words,duration,seconds-turn.start);
 return podcastPerformanceFrame({origin:'ai',participantIndex,sequence,content:turn.text,
   performance:script.performance,estimatedAirtimeSeconds:duration},progress)?.cue;
}

export function validatePilotAudio(value:unknown,programme:PodcastProgramme=podcastPilot,assetBase='/podcast/pilot-bitcoin',episodeSha256?:string):PilotAudioManifest{
 const data=value as PilotAudioManifest;
 if(!/^\/podcast\/(?:pilot-bitcoin|episodes\/[a-z0-9-]+)$/u.test(assetBase)
  ||data?.schema!==1||!Number.isFinite(data.seconds)||data.seconds<=0||data.seconds>(programme.mode==='scripted-pilot'?180:1200)
  ||!Number.isFinite(data.sampleRate)||data.sampleRate<16000||!data.audioUrl?.startsWith(assetBase+'/')
  ||data.audioUrl.includes('..')||/[?#\\]/u.test(data.audioUrl)||!Array.isArray(data.turns)||data.turns.length!==programme.turns.length
  ||programme.mode==='generated-dialogue'&&(data.episodeId!==programme.id||!episodeSha256||data.episodeSha256!==episodeSha256))
  throw Error('La traccia audio del pilota non è valida.');
 data.turns.forEach((turn,index)=>{
  const expected=programme.turns[index];
  if(turn.id!==expected.id||turn.speakerId!==expected.speakerId||turn.text!==expected.text
   ||!Number.isFinite(turn.start)||!Number.isFinite(turn.end)||turn.start<0||turn.end<=turn.start
   ||turn.end>data.seconds+.02||index>0&&turn.start<data.turns[index-1].end-.001)
   throw Error('Audio e dialogo del pilota non corrispondono.');
  if(turn.words!==undefined&&(!Array.isArray(turn.words)||turn.words.some((word,i)=>
   !word.text?.trim()||!Number.isFinite(word.start)||!Number.isFinite(word.end)||word.end<=word.start
   ||word.start<turn.start-.03||word.end>turn.end+.03||i>0&&word.start<turn.words![i-1].end-.03)))
   throw Error('I tempi delle parole non corrispondono alla registrazione.');
 });
 return data;
}

export function buildPilotSpeechTracks(manifest:PilotAudioManifest,samples:Float32Array,sampleRate:number):PilotSpeechTracks{
 const result:PilotSpeechTracks=new Map();
 for(const turn of manifest.turns){
  const pcm=samples.subarray(Math.floor(turn.start*sampleRate),Math.floor(turn.end*sampleRate));
  const words=turn.words?.map(word=>({...word,start:word.start-turn.start,end:word.end-turn.start}));
  let track:AudioLipSync;
  try{track=words?.length?buildWordAnchoredLipSync(turn.text,pcm,sampleRate,words):buildAudioLipSync(turn.text,pcm,sampleRate);}
  catch{track=buildAudioLipSync(turn.text,pcm,sampleRate);}
  result.set(turn.id,track);
 }
 return result;
}

export function pilotTurnAt(manifest:PilotAudioManifest|undefined,seconds:number){
 return manifest?.turns.find(turn=>seconds>=turn.start&&seconds<turn.end);
}

export function pilotCaptionAt(turn:PilotAudioTurn|undefined,seconds:number){
 if(!turn)return '';
 const words=turn.words;
 if(!words?.length)return turn.text;
 const index=words.findIndex(word=>word.end>=seconds);
 const position=index<0?words.length-1:index,from=Math.floor(position/11)*11;
 return words.slice(from,from+11).map(word=>word.text).join(' ');
}

export function pilotStudioFrame(seconds:number,options:{manifest?:PilotAudioManifest;tracks?:PilotSpeechTracks;
 direction:StudioDirection;shot?:StudioShot;captions?:boolean;single?:boolean;programme?:PodcastProgramme}):StudioFrame{
 const {manifest,tracks,direction,shot}=options,turn=pilotTurnAt(manifest,seconds);
 const programme:PodcastProgramme=options.programme??podcastPilot;
 const script:PodcastPilotTurn|undefined=programme.turns.find(item=>item.id===turn?.id);
 const previous=manifest?.turns.filter(item=>item.start<=seconds).at(-1);
 const directionScript:PodcastPilotTurn|undefined=script??programme.turns.find(item=>item.id===previous?.id);
 const ordinal=programme.turns.findIndex(item=>item.id===(turn?.id??previous?.id));
 const active=turn?.speakerId??previous?.speakerId??'alex';
 const cue=turn&&script?recordedCue(turn,script,seconds,ordinal+1,programme.speakers.findIndex(person=>person.id===active)):undefined;
 const voice=turn&&tracks?.get(turn.id)?audioLipSyncAt(tracks.get(turn.id)!,seconds-turn.start):{viseme:'rest',level:0};
 // Hold one editorial shot for the whole turn; a syllable or sentence mood
 // must never make the camera jump away and back during the same answer.
 const directedShot:StudioShot=!directionScript||directionScript.intent==='opening'||directionScript.intent==='closing'?'wide'
  :directionScript.intent==='question'||directionScript.intent==='challenge'?'duo':'speaker';
 const ensemble=direction==='salon'&&programme.speakers.some(speaker=>speaker.studioPortrait==='alex-graphite');
 const speakers=programme.speakers.filter(speaker=>!options.single||speaker.id==='alex').map(speaker=>{
  const index=programme.speakers.indexOf(speaker);
  // Keep a scored gesture moving across an intra-sentence breath. The
  // decoded voice still owns the mouth; no track means no permission.
  const speaking=Boolean(turn&&speaker.id===turn.speakerId&&(voice.level>.015||cue&&tracks?.has(turn.id)));
  const acting=cue&&podcastActingBeat(cue,index,speaking);
  return {id:speaker.id,name:speaker.name,role:speaker.role,appearance:speaker.appearance,
   ...podcastCastPalette(ensemble,speaker.studioPortrait==='alex-graphite',speaker.name,speaker.appearance),
   emotion:cue?(index===cue.speakerIndex?cue.mood:cue.listenerMood):speaking?script?.mood??'attention' as const:speaker.id===script?.addresseeId?'curiosity' as const:'attention' as const,
   intensity:cue?(index===cue.speakerIndex?cue.intensity:cue.listenerIntensity):speaking?script?.intensity??.5:.24,
   speaking,audioLevel:speaking?voice.level:0,viseme:speaking&&voice.level>.015?voice.viseme:'rest',
   performance:{...(acting??{cueId:turn?.id??'studio-idle',phase:'delivery' as const,progress:turn?(seconds-turn.start)/(turn.end-turn.start):0}),
    listening:!speaking,gaze:'partner' as const}};
 });
 const chapter=programme.chapters?.filter(item=>programme.turns.findIndex(candidate=>candidate.id===item.firstTurnId)<=ordinal).at(-1);
 return {brand:'CONCLAVIA',eyebrow:programme.mode==='scripted-pilot'?'PODCAST · EPISODIO PILOTA':'PODCAST · BITCOIN',title:programme.title,
  topic:chapter?.title??(programme.mode==='scripted-pilot'?(ordinal<4?'Utilità e prezzo sono la stessa cosa?':ordinal<8?'Chiavi proprie, responsabilità proprie.':'Il valore di un disaccordo.'):programme.subtitle),
  direction,shot:shot??directedShot,speakers,activeSpeakerId:options.single?'alex':active,addresseeId:directionScript?.addresseeId,
  caption:options.captions===false?'':pilotCaptionAt(turn,seconds),progress:manifest?seconds/manifest.seconds:0,shotStartedAt:turn?.start??previous?.start??0};
}
