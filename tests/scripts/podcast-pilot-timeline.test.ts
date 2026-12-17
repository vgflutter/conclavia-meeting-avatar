import assert from 'node:assert/strict';
import {test} from 'node:test';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {pilotStudioFrame,validatePilotAudio,type PilotAudioManifest} from '../../src/lib/podcast/pilot-timeline';
import type {PodcastProgramme} from '../../src/lib/podcast/recorded-episode';

const manifest:PilotAudioManifest={schema:1,sampleRate:24000,seconds:30,audioUrl:'/podcast/pilot-bitcoin/audio.wav',
 turns:podcastPilot.turns.map((turn,index)=>({id:turn.id,speakerId:turn.speakerId,text:turn.text,start:.1+index*2.4,end:2.4+index*2.4}))};

test('only programmes with the saved salon portrait use Graphite and other directions stay intact',()=>{
 const programme:PodcastProgramme={...podcastPilot,speakers:podcastPilot.speakers.map(s=>s.id==='alex'?{...s,studioPortrait:'alex-graphite'}:s)};
 const cast=(direction:'salon'|'signal'|'editorial',recording:PodcastProgramme=programme)=>
  pilotStudioFrame(8,{direction,programme:recording,manifest}).speakers.map(s=>s.palette?.studioWardrobe);
 assert.deepEqual(cast('salon'),['graphite',undefined,undefined]);
 const coHosts=(direction:'salon'|'signal'|'editorial',recording:PodcastProgramme=programme)=>
  pilotStudioFrame(8,{direction,programme:recording,manifest}).speakers.map(s=>s.palette?.studioPerformer);
 assert.deepEqual(coHosts('salon'),[undefined,'curls','fade']);
 assert.ok(coHosts('salon',podcastPilot).every(w=>!w));
 assert.ok(coHosts('signal').every(w=>!w));
 assert.ok(coHosts('editorial').every(w=>!w));
 assert.ok(cast('salon',podcastPilot).every(w=>!w));
 assert.ok(cast('signal').every(w=>!w));
 assert.ok(cast('editorial').every(w=>!w));
});

test('an audio manifest must bind the complete unchanged conversation, voices and ordered intervals',()=>{
 assert.equal(validatePilotAudio(manifest),manifest);
 for(const change of [
  {...manifest,turns:manifest.turns.slice(1)},
  {...manifest,turns:manifest.turns.map((turn,index)=>index===2?{...turn,speakerId:'alex'}:turn)},
  {...manifest,turns:manifest.turns.map((turn,index)=>index===2?{...turn,text:'Different words.'}:turn)},
  {...manifest,turns:manifest.turns.map((turn,index)=>index===2?{...turn,start:0}:turn)},
 ])assert.throws(()=>validatePilotAudio(change),/non corrispondono|non è valida/u);
});

test('the actual third voice owns its camera; all listeners and inter-turn silence keep their mouths closed',()=>{
 const turn=manifest.turns[2],track={durationSeconds:2.3,frameSeconds:.01,frames:Array.from({length:230},()=>({level:.7,viseme:'a' as const}))};
 const tracks=new Map([[turn.id,track]]),frame=pilotStudioFrame(turn.start+1,{manifest,tracks,direction:'salon'});
 assert.deepEqual(frame.speakers.map(speaker=>speaker.id),['alex','lia','nico']);
 assert.equal(frame.activeSpeakerId,'nico');
 assert.deepEqual(frame.speakers.filter(speaker=>speaker.speaking).map(speaker=>speaker.id),['nico']);
 for(const speaker of frame.speakers.filter(speaker=>speaker.id!=='nico')){
  assert.equal(speaker.audioLevel,0);assert.equal(speaker.viseme,'rest');
 }
 const gap=pilotStudioFrame(turn.end+.04,{manifest,tracks,direction:'salon'});
 assert.ok(gap.speakers.every(speaker=>!speaker.speaking&&speaker.audioLevel===0&&speaker.viseme==='rest'));
});

test('automatic shots and addressees hold through a turn and its pause, with no two-frame wide flash',()=>{
 for(const turn of manifest.turns.slice(0,-1)){
  const frames=[turn.start+.1,(turn.start+turn.end)/2,turn.end-.01,turn.end+.04]
   .map(seconds=>pilotStudioFrame(seconds,{manifest,direction:'salon'}));
  assert.ok(frames.every(frame=>frame.shot===frames[0].shot),turn.id+' shot changed during the same turn or pause');
  assert.ok(frames.every(frame=>frame.addresseeId===frames[0].addresseeId),turn.id+' partner changed in a pause');
 }
 assert.equal(pilotStudioFrame(8,{manifest,direction:'salon',shot:'wide'}).shot,'wide');
});

test('recorded Lab replays scored sentences at native word time, including seeks and programme offsets',()=>{
 const first='Questo è il primo punto.',second='Ma quanto cambia davvero il risultato per noi?';
 const text=first+' '+second;
 const programme:PodcastProgramme={...podcastPilot,turns:[{...podcastPilot.turns[2],text,performance:{version:1,source:'ai',sentences:[
  {text:first,mood:'attention',intensity:.55,listenerMood:'curiosity',listenerIntensity:.45,nuance:'focused',intent:'explain'},
  {text:second,mood:'doubt',intensity:.65,listenerMood:'surprise',listenerIntensity:.5,nuance:'inquiring',listenerNuance:'reflective',intent:'question',gestureWord:'davvero'},
 ]}}]};
 const start=14,end=23;
 const turn={...manifest.turns[2],start,end,text,words:text.split(' ').map((word,i)=>({text:word,
  start:start+i*.65,end:start+i*.65+.48}))};
 const timeline={...manifest,turns:[turn]};
 const tracks=new Map([[turn.id,{frameSeconds:.01,durationSeconds:end-start,frames:Array.from({length:900},()=>({level:.5,viseme:'a' as const}))}]]);
 const at=(offset:number)=>pilotStudioFrame(start+offset,{manifest:timeline,tracks,programme,direction:'salon'});
 const later=at(5.2),speaker=later.speakers[2];
 assert.equal(speaker.emotion,'doubt');
 assert.equal(speaker.performance?.nuance,'inquiring');
 assert.equal(speaker.performance?.choreography?.style,'expressive');
 assert.equal(speaker.performance?.listening,false);
 for(const listener of later.speakers.slice(0,2)){
  assert.equal(listener.performance?.nuance,'reflective');
  assert.equal(listener.performance?.choreography,undefined);
  assert.equal(listener.emotion,'surprise');
  assert.equal(listener.viseme,'rest');
 }
 assert.equal(at(1).speakers[2].performance?.nuance,'focused');
 assert.deepEqual(at(5.2),later);
 assert.ok(at(10).speakers.every(person=>person.viseme==='rest'&&!person.speaking&&!person.performance?.choreography));
});
