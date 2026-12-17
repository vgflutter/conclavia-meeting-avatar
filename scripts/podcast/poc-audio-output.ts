/** Legacy pilot compatibility: assembly lives in the file-only episode path. */
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {writeEpisodeAudio,type EpisodeRecording} from './episode-audio-output';
export type {EpisodeRecording as PocRecording} from './episode-audio-output';
export function writePocAudio(recordings:Map<string,EpisodeRecording>,options:{privateRoot:string;output:string;provider:string;model:string;calls:number;characters:number;creditsCap:number}){
 return writeEpisodeAudio(podcastPilot,recordings,{...options,assetBase:'/podcast/pilot-bitcoin',legacy:true});
}
