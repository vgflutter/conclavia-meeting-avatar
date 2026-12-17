import assert from 'node:assert/strict';
import test from 'node:test';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {validateRecordedEpisode,type RecordedPodcastEpisode} from '../../src/lib/podcast/recorded-episode';
import {pilotStudioFrame,validatePilotAudio,type PilotAudioManifest} from '../../src/lib/podcast/pilot-timeline';

const digest='a'.repeat(64),base='/podcast/episodes/bitcoin-test';
function episode():RecordedPodcastEpisode{
 return {...structuredClone(podcastPilot),schema:1,id:'bitcoin-test',mode:'generated-dialogue',
  chapters:[{id:'utility',title:'Una rete verificabile',firstTurnId:'t01'},{id:'custody',title:'Chiavi e responsabilità',firstTurnId:'t05'}]};
}
function audio():PilotAudioManifest{
 return {schema:1,sampleRate:24000,seconds:480,audioUrl:base+'/audio.wav',episodeId:'bitcoin-test',episodeSha256:digest,
  turns:podcastPilot.turns.map((turn,index)=>({id:turn.id,speakerId:turn.speakerId,text:turn.text,start:index*40,end:index*40+30}))};
}
test('a recorded episode binds the real cast, source references and ordered chapter starts',()=>{
 assert.equal(validateRecordedEpisode(episode()).turns.length,12);
 for(const mutate of [
  (e:RecordedPodcastEpisode)=>{e.turns=[{...e.turns[0],speakerId:'unknown' as 'alex'}];},
  (e:RecordedPodcastEpisode)=>{e.turns=[{...e.turns[0],sourceIds:['invented-source']}];},
  (e:RecordedPodcastEpisode)=>{e.chapters=[{id:'bad',title:'Missing',firstTurnId:'missing'}];},
  (e:RecordedPodcastEpisode)=>{e.chapters=[e.chapters![1],e.chapters![0]];},
  (e:RecordedPodcastEpisode)=>{e.id='../private';},
 ]){const e=episode();mutate(e);assert.throws(()=>validateRecordedEpisode(e));}
});
test('long measured recordings require the exact episode identity, text and asset namespace',()=>{
 assert.equal(validatePilotAudio(audio(),episode(),base,digest).seconds,480);
 assert.throws(()=>validatePilotAudio(audio(),episode(),base,'b'.repeat(64)));
 for(const mutate of [
  (a:PilotAudioManifest)=>{a.episodeId='other';},
  (a:PilotAudioManifest)=>{a.audioUrl='/podcast/episodes/other/audio.wav';},
  (a:PilotAudioManifest)=>{a.audioUrl=base+'/../private.wav';},
  (a:PilotAudioManifest)=>{a.audioUrl=base+'/audio.wav?version=other';},
  (a:PilotAudioManifest)=>{a.turns[2].text='Testo di un altro montaggio.';},
  (a:PilotAudioManifest)=>{a.turns[2].words=[{text:'parola',start:60,end:61}];},
 ]){const a=audio();mutate(a);assert.throws(()=>validatePilotAudio(a,episode(),base,digest));}
});
test('programme chapters follow actual turns and hold through their measured pauses',()=>{
 const programme=episode(),manifest=audio();
 const spoken=pilotStudioFrame(165,{manifest,direction:'salon',programme});
 assert.equal(spoken.topic,'Chiavi e responsabilità');
 assert.equal(spoken.activeSpeakerId,'nico');
 const pause=pilotStudioFrame(195,{manifest,direction:'salon',programme});
 assert.equal(pause.topic,spoken.topic);assert.equal(pause.activeSpeakerId,spoken.activeSpeakerId);
 assert.equal(pause.shotStartedAt,160);assert.equal(pause.caption,'');
 assert.ok(pause.speakers.every(speaker=>!speaker.speaking&&speaker.viseme==='rest'));
});
