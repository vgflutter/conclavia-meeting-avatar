/** Canvas-only sibling of the app lab, using its exact clock adapter and shared renderer. */
import {StudioRenderer,type StudioDirection,type StudioShot} from '@conclavia/avatar-kit/studio';
import {validatePilotAudio,buildPilotSpeechTracks,pilotStudioFrame,type PilotAudioManifest,type PilotSpeechTracks} from '../../src/lib/podcast/pilot-timeline';

const parameters=new URLSearchParams(location.search),direction=(parameters.get('direction')??'salon') as StudioDirection;
const shot=parameters.get('shot'),portrait=parameters.get('format')==='portrait';
if(!['salon','editorial','signal'].includes(direction)||shot&&!['auto','wide','speaker','duo'].includes(shot))throw Error('Unknown programme direction');
const canvas=document.querySelector('canvas')!;canvas.width=portrait?1080:1920;canvas.height=portrait?1920:1080;
const renderer=new StudioRenderer(canvas);let manifest:PilotAudioManifest|undefined,tracks:PilotSpeechTracks|undefined,last=-Infinity;
const api={ready:false,duration:0,
 seek(seconds:number){
  const at=Math.max(0,Math.min(manifest?.seconds??0,seconds));if(at<last||at-last>.15)renderer.reset();
  const frame=pilotStudioFrame(at,{manifest,tracks,direction,shot:shot==='auto'||!shot?undefined:shot as StudioShot});
  renderer.render(at,frame);last=at;
 },
 canvas:()=>canvas,
 diagnostics:()=>({clock:last,ready:api.ready,duration:api.duration,snapshot:renderer.sample(),source:'shared-studio-renderer/app-pilot-timeline',
  build:(window as unknown as {__PODCAST_POC_BUILD__?:unknown}).__PODCAST_POC_BUILD__}),
};
(window as unknown as {__PODCAST_POC__:typeof api}).__PODCAST_POC__=api;
async function main(){
 const [metadata,wave]=await Promise.all([fetch('/podcast/pilot-bitcoin/audio.json',{cache:'no-store'}),fetch('/podcast/pilot-bitcoin/audio.wav',{cache:'no-store'})]);
 if(!metadata.ok||!wave.ok)throw Error('Measured podcast assets unavailable');
 manifest=validatePilotAudio(await metadata.json());const context=new OfflineAudioContext(1,1,24000),buffer=await context.decodeAudioData(await wave.arrayBuffer());
 tracks=buildPilotSpeechTracks(manifest,buffer.getChannelData(0),buffer.sampleRate);
 api.duration=manifest.seconds;await document.fonts.ready;api.seek(0);api.ready=true;
}
void main().catch(error=>{document.body.dataset.error=error instanceof Error?error.name:'Error';console.error('Local programme assets could not be prepared');});
