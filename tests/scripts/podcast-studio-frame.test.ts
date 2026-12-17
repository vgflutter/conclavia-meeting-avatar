import assert from 'node:assert/strict';
import {test} from 'node:test';
import {podcastStudioFrame,podcastStudioEligibility,type PodcastDirection} from '../../src/lib/podcast/studio-frame';
import type {RehearsalVoice} from '../../src/lib/podcast/rehearsal-player';
import type {TalkInput} from '../../src/types/podcast';
import type {TalkRunMessageResponse} from '../../src/types/podcast-run';
import {STUDIO_THEMES} from '../../src/lib/podcast/studio-themes';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';
import {validateTalkInput} from '../../src/lib/podcast/talk-validation';
import {TalkModel} from '../../src/models/PodcastTalk';
import {serializeTalk} from '../../src/lib/podcast/serialize-talk';
import {broadcastVoices,boundBroadcastVoices,readBroadcastVoices} from '../../src/lib/podcast/broadcast-voices';

const direction:PodcastDirection={layout:'studio',focus:'all',emotion:'attention',intensity:.6,
 emotion2:'curiosity',intensity2:.5,captions:true,automatic:true};
test('the marked AI host keeps Graphite through validation, storage, live playback and export',()=>{
 const draft=bitcoinPodcastTemplate();
 const checked=validateTalkInput(draft);
 assert.ok(checked.success);
 const now=new Date('2026-12-14T11:00:00Z');
 // Cast through the real strict subdocument schema without opening a database.
 const saved=serializeTalk(new TalkModel({...checked.data,createdAt:now,updatedAt:now}));
 const wardrobes=(talk:TalkInput)=>podcastStudioFrame({talk,direction})!.frame.speakers.map(s=>s.palette?.studioWardrobe);
 const performers=(talk:TalkInput)=>podcastStudioFrame({talk,direction})!.frame.speakers.map(s=>s.palette?.studioPerformer);
 for(const value of [draft,checked.data,saved]){
  assert.deepEqual(wardrobes(value),['graphite',undefined,undefined]);
  assert.deepEqual(performers(value),[undefined,'curls','fade']);
  assert.deepEqual(value.participants.map(p=>p.voiceId),draft.participants.map(p=>p.voiceId));
 }
 const [alex,lia,nico]=saved.participants;
 assert.deepEqual(wardrobes({...saved,participants:[lia,nico,alex]}),[undefined,undefined,'graphite']);
 assert.deepEqual(performers({...saved,participants:[lia,nico,alex]}),['curls','fade',undefined]);
 assert.deepEqual(performers({...saved,participants:[alex,{...lia,name:'Ada'},lia]}),[undefined,undefined,'curls']);
 assert.deepEqual(performers({...saved,participants:[alex,lia]}),[undefined,'curls']);
 assert.deepEqual(wardrobes({...saved,participants:[alex,lia]}),['graphite',undefined]);
 // Historical snapshots have exactly the same names and voice IDs.
 for(const change of [{studioPortrait:undefined},{name:'Alessio'},{sex:'female' as const}]){
  assert.ok(wardrobes({...saved,participants:[{...alex,...change},lia,nico]}).every(w=>!w));
  assert.ok(performers({...saved,participants:[{...alex,...change},lia,nico]}).every(w=>!w));
 }
 for(const change of [{studioTheme:'digital-neon' as const},{studioCast:'original' as const}]){
  assert.ok(wardrobes({...saved,settings:{...saved.settings,...change}}).every(w=>!w));
  assert.ok(performers({...saved,settings:{...saved.settings,...change}}).every(w=>!w));
 }
 assert.equal(validateTalkInput({...draft,participants:[{...alex,studioPortrait:'unknown'},lia,nico]}).success,false);
});
function talk():TalkInput{
 return {title:'Bitcoin: cosa compri davvero?',topic:'Utilità e prezzo',language:'it',status:'ready',
  participants:['Alex','Lia','Nico'].map((name,index)=>({kind:'ai',sex:index===1?'female':'male',name,role:'Prospettiva '+index,
   perspectiveMode:'custom',perspectivePrompt:'PRIVATE_PERSPECTIVE_'+index,personalityPrompt:'PRIVATE_PERSONALITY_'+index,
   assertiveness:50,patience:60,interruptiveness:20,baselineTension:30})),
  moderator:{kind:'none',style:'facilitating',canInterrupt:false,manageTime:true,summarizeAtEnd:true},
  settings:{maxTurns:12,targetDurationMinutes:10,videoMode:'cartoon',studioTheme:'original-editorial',
   studioCast:'contemporary',studioGuest:'hidden',defaultModel:'openai-default',allowInterruptions:false,pace:'balanced'}};
}
function message(index=2):TalkRunMessageResponse{
 return {sequence:7,speakerType:'participant',participantIndex:index,speakerName:'Nico',speakerRole:'Prospettiva critica',
  intent:'question',targetParticipantIndex:0,targetSpeakerName:'Alex',threadLabel:'Domanda effettivamente ascoltata',arcPhase:'examination',
  preparationMode:'reactive',referenceStyle:'idea_first',wordCount:12,estimatedAirtimeSeconds:8,origin:'ai',
  content:'Prima frase. Questa è la domanda già ascoltata?',createdAt:'2026-12-10T12:00:00Z',
  performance:{version:1,source:'ai',sentences:[
   {text:'Prima frase.',mood:'attention',intensity:.4,listenerMood:'curiosity',listenerIntensity:.3},
   {text:'Questa è la domanda già ascoltata?',mood:'doubt',intensity:.7,listenerMood:'attention',listenerIntensity:.45},
  ]}};
}
function voice(index=2):RehearsalVoice{
 return {message:message(index),viseme:'aa',level:.65,
  progress:{seconds:2.4,bufferedSeconds:5,complete:false,sentenceIndex:1,sentenceProgress:.4}};
}

test('the actual third voice gets all three seats, its PCM cue and camera despite legacy focus all',()=>{
 const source=talk(),snapshot=structuredClone(source);
 const output=podcastStudioFrame({talk:source,direction,voices:[voice()],audioLevel:1,viseme:'oh',
  performance:{speakerIndex:0,mood:'surprise',intensity:1,listenerMood:'doubt',listenerIntensity:.9}});
 assert.ok(output);
 assert.deepEqual(output.frame.speakers.map(speaker=>speaker.id),['0','1','2']);
 assert.equal(output.frame.activeSpeakerId,'2');assert.equal(output.frame.addresseeId,'0');assert.equal(output.frame.shot,'speaker');
 assert.equal(output.time,2.4);assert.equal(output.frame.progress,undefined);
 const third=output.frame.speakers[2];
 assert.equal(third.name,'Nico');assert.equal(third.role,source.participants[2].role);assert.equal(third.appearance,'male');
 assert.equal(third.speaking,true);assert.equal(third.viseme,'aa');assert.equal(third.audioLevel,.65);
 assert.equal(third.emotion,'doubt');assert.equal(third.performance?.cueId,'7:1');assert.equal(third.performance?.progress,.4);
 assert.equal(third.performance?.gaze,'partner');assert.equal(third.performance?.gazeDirection,-1);
 for(const listener of output.frame.speakers.slice(0,2)){
  assert.equal(listener.speaking,false);assert.equal(listener.viseme,'rest');assert.equal(listener.audioLevel,0);
  assert.equal(listener.performance?.listening,true);assert.equal(listener.emotion,'attention');
 }
 assert.deepEqual(source,snapshot);
 assert.ok(!JSON.stringify(output).includes('PRIVATE_'));
});

test('single-voice studio playback keeps the third AI and uses supplied measured seconds',()=>{
 const output=podcastStudioFrame({talk:talk(),direction,speakingIndex:2,audioLevel:.3,viseme:'ee',playbackSeconds:1.75,
  performance:{speakerIndex:2,mood:'curiosity',intensity:.7,listenerMood:'attention',listenerIntensity:.4,phase:'delivery',progress:.6}});
 assert.ok(output);assert.equal(output.time,1.75);assert.equal(output.frame.activeSpeakerId,'2');
 assert.deepEqual(output.frame.speakers.map(speaker=>speaker.speaking),[false,false,true]);
 assert.equal(output.frame.speakers[2].viseme,'ee');
});

test('measured programme time stays continuous across an overlapping voice reset while turn time stays local for camera coverage',()=>{
 const outgoing={...voice(1),programmeSeconds:67.066,progress:{...voice(1).progress!,seconds:9.716}};
 const before=podcastStudioFrame({talk:talk(),direction,voices:[outgoing],speakingIndex:1});
 const incoming={...voice(0),programmeSeconds:67.1,progress:{...voice(0).progress!,seconds:.01}};
 const after=podcastStudioFrame({talk:talk(),direction,voices:[{...outgoing,programmeSeconds:67.1},incoming],speakingIndex:0});
 assert.equal(before?.time,67.066);assert.equal(after?.time,67.1);
 assert.equal(after?.frame.turnElapsedSeconds,.01);
 assert.equal(after?.frame.speakers[0].speaking,true);assert.equal(after?.frame.speakers[1].speaking,true);
 assert.equal(after?.frame.speakers[2].speaking,false);assert.equal(after?.frame.speakers[2].viseme,'rest');
 assert.equal(after?.frame.speakers[1].performance?.progress,outgoing.progress.sentenceProgress);
});

test('the held programme clock and last local turn time survive a gap without granting a listener speech',()=>{
 const output=podcastStudioFrame({talk:talk(),direction,voices:[],programmeSeconds:68.2,playbackSeconds:1.12,
  performance:{speakerIndex:0,mood:'agreement',intensity:.6,listenerMood:'attention',listenerIntensity:.4,phase:'settle',progress:1}});
 assert.equal(output?.time,68.2);assert.equal(output?.frame.turnElapsedSeconds,1.12);
 assert.ok(output?.frame.speakers.every(speaker=>!speaker.speaking&&speaker.audioLevel===0&&speaker.viseme==='rest'));
 const invalid=podcastStudioFrame({talk:talk(),direction,voices:[voice()],programmeSeconds:NaN});
 assert.equal(invalid?.time,2.4);assert.equal(invalid?.frame.turnElapsedSeconds,undefined,'legacy inputs retain their previous time contract');
 const explicit=podcastStudioFrame({talk:talk(),direction,voices:[{...voice(),programmeSeconds:68.2}],programmeSeconds:68.4});
 assert.equal(explicit?.time,68.4);
});

test('a remembered performance can aim the camera but never make silent listeners speak',()=>{
 const output=podcastStudioFrame({talk:talk(),direction,voices:[],speakingIndex:2,audioLevel:1,viseme:'aa',
  performance:{speakerIndex:2,mood:'agreement',intensity:.6,listenerMood:'attention',listenerIntensity:.4,phase:'settle',progress:1}});
 assert.ok(output);assert.equal(output.frame.activeSpeakerId,'2');assert.equal(output.time,undefined);
 for(const person of output.frame.speakers){assert.equal(person.speaking,false);assert.equal(person.viseme,'rest');assert.equal(person.audioLevel,0);}
});

test('two-host, human guest, reserved guest and incomplete casts stay on the existing stage',()=>{
 const source=talk();
 assert.equal(podcastStudioFrame({talk:{...source,participants:source.participants.slice(0,2)},direction}),undefined);
 assert.equal(podcastStudioFrame({talk:{...source,participants:source.participants.map((person,index)=>index===2?{...person,kind:'human'}:person)},direction}),undefined);
 assert.equal(podcastStudioFrame({talk:source,direction,hasGuest:true}),undefined);
 assert.equal(podcastStudioFrame({talk:{...source,participants:[...source.participants,{...source.participants[0],kind:'unassigned'}]},direction}),undefined);
});

test('manual framing and mood cannot give a non-talker an audible mouth',()=>{
 const output=podcastStudioFrame({talk:talk(),direction:{...direction,automatic:false,focus:'host-1',emotion:'empathy'},
  voices:[voice()],performance:{speakerIndex:2,mood:'surprise',intensity:1,listenerMood:'doubt',listenerIntensity:1}});
 assert.ok(output);assert.equal(output.frame.activeSpeakerId,'0');assert.equal(output.frame.speakers[0].speaking,false);
 assert.equal(output.frame.speakers[0].emotion,'empathy');assert.equal(output.frame.speakers[2].speaking,true);
 assert.equal(output.frame.speakers[2].viseme,'aa');
});

test('the new frame preserves the saved cast and topic policy across visual families',()=>{
 const source=talk();
 for(const [theme,expected] of [['original-editorial','salon'],['clean-line','editorial'],['soft-editorial','editorial'],['paper-theatre','editorial'],['digital-neon','signal']] as const){
  const output=podcastStudioFrame({talk:{...source,settings:{...source.settings,studioTheme:theme}},direction});
  assert.ok(output);assert.equal(output.frame.direction,expected);
  assert.deepEqual(output.frame.speakers.map(speaker=>speaker.cast),['contemporary','contemporary','expressive']);
  assert.deepEqual(output.frame.speakers.map(speaker=>speaker.name),source.participants.map(person=>person.name));
 }
 const hidden=podcastStudioFrame({talk:{...source,settings:{...source.settings,videoTopicMode:'hidden'}},direction,spokenTopic:'Un futuro turno non deve apparire'});
 assert.equal(hidden?.frame.topic,'');
 const conversation=podcastStudioFrame({talk:{...source,settings:{...source.settings,videoTopicMode:'conversation'}},direction,spokenTopic:'Il tema ascoltato'});
 assert.equal(conversation?.frame.topic,'Il tema ascoltato');
});

test('all canonical artwork and four layouts reach the shared renderer without collapsing selections',()=>{
 const source=talk();
 for(const theme of STUDIO_THEMES){
  for(const layout of ['studio','speaker','table','lounge'] as const){
   const output=podcastStudioFrame({talk:{...source,settings:{...source.settings,studioTheme:theme.id}},direction:{...direction,layout}});
   assert.ok(output);
   assert.equal(output.frame.visualStyle,theme.visualStyle);
   assert.equal(output.frame.layout,layout);
  }
 }
});

test('manual third camera and emotion remain independent from the actual audible speaker',()=>{
 const output=podcastStudioFrame({talk:talk(),direction:{...direction,automatic:false,focus:'host-3',emotion3:'doubt',intensity3:.8},voices:[voice(0)]});
 assert.ok(output);assert.equal(output.frame.activeSpeakerId,'2');
 assert.deepEqual(output.frame.speakers.map(speaker=>speaker.speaking),[true,false,false]);
 assert.equal(output.frame.speakers[2].emotion,'doubt');
 assert.equal(output.frame.speakers[2].intensity,.8);
 assert.equal(output.frame.speakers[2].viseme,'rest');assert.equal(output.frame.speakers[2].audioLevel,0);
});

test('the measured public sentence enters the video canvas whole and respects the caption switch',()=>{
 const caption='Custodire le chiavi riduce alcuni intermediari, ma non elimina il rischio di perderle.';
 const input={talk:talk(),direction,voices:[voice()],caption};
 assert.equal(podcastStudioFrame(input)?.frame.caption,caption);
 assert.equal(podcastStudioFrame({...input,direction:{...direction,captions:false}})?.frame.caption,undefined);
});

test('GUI canvas receives recorded actual models per speaker and leaves old model-less runs unlabeled',()=>{
 const source=talk();source.settings.cameraEnergy=.85;
 const first={...message(0),provider:'openai' as const,model:'openai-default' as const,providerModel:'gpt-6.2-pro'};
 const second={...message(1),provider:'claude' as const,model:'claude-default' as const,providerModel:'claude-opus-4-6'};
 const third={...message(2),provider:'gemini' as const,model:'gemini-default' as const,providerModel:'gemini-3.1-pro-preview'};
 const voices=[{...voice(0),message:first},{...voice(1),message:second}];
 const output=podcastStudioFrame({talk:source,direction,voices,recordedMessages:[first,second,third]});
 assert.deepEqual(output?.frame.speakers.map(person=>person.modelIdentity),[
  {provider:'OpenAI',model:'gpt-6.2-pro'},{provider:'Claude',model:'claude-opus-4-6'},{provider:'Gemini',model:'gemini-3.1-pro-preview'},
 ]);
 const old=podcastStudioFrame({talk:source,direction,voices:[voice(0)],recordedMessages:[message(0)]});
 assert.ok(old?.frame.speakers.every(person=>person.modelIdentity===undefined));
 assert.deepEqual(output?.frame.speakers.map(person=>person.speaking),[true,true,false]);
 assert.ok(!JSON.stringify(output).includes('PRIVATE_'));
});

test('two AI can opt into expressive studio controls and canvas captions without replacing legacy two-host output', () => {
 const source=talk();source.participants=source.participants.slice(0,2);
 assert.equal(podcastStudioFrame({talk:source,direction}),undefined);
 Object.assign(source.settings,{expressionStrength:.85,listenerReactivity:.8});
 const output=podcastStudioFrame({talk:source,direction,voices:[voice(1)],caption:'La domanda in corso.'});
 assert.ok(output);assert.equal(output.frame.speakers.length,2);
 assert.deepEqual(output.frame.performance,{expressionStrength:.85,listenerReactivity:.8});
 assert.equal(output.frame.caption,'La domanda in corso.');
 assert.deepEqual(output.frame.speakers.map(person=>person.speaking),[false,true]);
 assert.ok(!JSON.stringify(output).includes('PRIVATE_'));
});

test('an actual overlap frames both audible AI while an explicit manual camera remains authoritative', () => {
 const output=podcastStudioFrame({talk:talk(),direction,voices:[voice(0),voice(2)],speakingIndex:2});
 assert.ok(output);assert.equal(output.frame.shot,'duo');assert.equal(output.frame.activeSpeakerId,'2');assert.equal(output.frame.addresseeId,'0');
 assert.deepEqual(output.frame.speakers.map(person=>person.speaking),[true,false,true]);
 const manual=podcastStudioFrame({talk:talk(),direction:{...direction,automatic:false,focus:'host-2'},voices:[voice(0),voice(2)],speakingIndex:2});
 assert.equal(manual?.frame.shot,'speaker');assert.equal(manual?.frame.activeSpeakerId,'1');
 assert.equal(manual?.frame.speakers[1].viseme,'rest');
});

test('gesture-only settings opt a pair into canonical acting and energetic automatic framing stays with the shared director', () => {
 const source=talk();source.participants=source.participants.slice(0,2);
 source.settings.gestureStrength=.85;
 assert.equal(podcastStudioEligibility(source).canvas,true);
 source.settings.cameraEnergy=.8;
 const input={talk:source,direction,voices:[voice(1)]};
 const automatic=podcastStudioFrame(input);
 assert.equal(automatic?.frame.performance?.gestureStrength,.85);
 assert.equal(automatic?.frame.performance?.cameraEnergy,.8);
 assert.equal(automatic?.frame.shot,undefined,'shared director chooses shots for the opt-in cinematic camera');
 assert.equal(automatic?.frame.shotStartedAt,0);
 const manual=podcastStudioFrame({...input,direction:{...direction,automatic:false,focus:'host-1' as const}});
 assert.equal(manual?.frame.shot,'speaker');
 assert.equal(manual?.frame.activeSpeakerId,'0');
 assert.equal(manual?.frame.speakers[0].speaking,false);
 assert.equal(manual?.frame.speakers[0].viseme,'rest');
 const overlap=podcastStudioFrame({...input,voices:[voice(0),voice(1)]});
 assert.equal(overlap?.frame.shot,'duo');
 const lowCamera=podcastStudioFrame({...input,talk:{...source,settings:{...source.settings,cameraEnergy:.5}}});
 assert.equal(lowCamera?.frame.shot,'speaker','midpoint preserves the original framing');
});

test('Studio and broadcast share the actual canvas-caption eligibility for enhanced pairs and legacy guest scenes',()=>{
 const two=talk();two.participants=two.participants.slice(0,2);
 assert.deepEqual(podcastStudioEligibility(two),{canvas:false,guest:false,unsupported:false});
 two.settings.expressionStrength=.85;
 assert.deepEqual(podcastStudioEligibility(two),{canvas:true,guest:false,unsupported:false});
 assert.equal(podcastStudioEligibility(two).canvas,Boolean(podcastStudioFrame({talk:two,direction,caption:'Una sola frase nel canvas.'})));
 two.settings.studioGuest='reserve';
 assert.deepEqual(podcastStudioEligibility(two),{canvas:false,guest:true,unsupported:false});
 assert.equal(podcastStudioFrame({talk:two,direction,caption:'Testo esterno.'}),undefined);
 two.participants.push({...two.participants[0],name:'Ospite reale',kind:'human'});
 assert.deepEqual(podcastStudioEligibility(two),{canvas:false,guest:true,unsupported:false});
});

test('a historical three-AI guest reservation cannot remove the third person or offer a fourth camera seat',()=>{
 const source=talk();source.settings.studioGuest='reserve';
 const original=structuredClone(source);
 const eligible=podcastStudioEligibility(source);
 assert.deepEqual(eligible,{canvas:true,guest:false,unsupported:false});
 const output=podcastStudioFrame({talk:source,direction,voices:[voice(2)]});
 assert.deepEqual(output?.frame.speakers.map(person=>person.name),['Alex','Lia','Nico']);
 assert.equal(output?.frame.speakers[2].speaking,true);
 assert.deepEqual(source,original,'read-time compatibility must not edit the saved record');
});

test('an actual fourth human or media feed is explicitly unsupported rather than silently falling back to two AI',()=>{
 const source=talk();
 assert.deepEqual(podcastStudioEligibility(source,{hasGuestMedia:true}),{canvas:false,guest:true,unsupported:true});
 const human={...source.participants[0],name:'Ospite reale',kind:'human' as const};
 const fourth={...source,participants:[...source.participants,human]};
 assert.equal(podcastStudioEligibility(fourth).unsupported,true);
 assert.equal(podcastStudioFrame({talk:fourth,direction}),undefined);
 assert.equal(podcastStudioEligibility({...source,participants:[...source.participants,{...source.participants[0],name:'Quarta AI'}]}).unsupported,true);
});

function scoredVoice(index:number):RehearsalVoice{
 const entry=voice(index);entry.message.sequence=index+1;
 Object.assign(entry.message.performance!.sentences[1],{intent:'question',nuance:index===1?'inquiring':'concerned',listenerNuance:'reflective',gestureWord:'domanda'});
 entry.progress={seconds:3.6,bufferedSeconds:6,complete:true,sentenceIndex:1,sentenceProgress:.4,
  sentenceCues:[{index:0,start:0,end:2},{index:1,start:2,end:6}],
  words:entry.message.content.split(' ').map((text,i)=>({text,start:i<2?i:2+(i-2)*.6,end:i<2?i+.6:2.4+(i-2)*.6}))};
 entry.viseme='a';
 return entry;
}

test('the speaker owns each shared plan, overlaps keep separate clocks and manual/idle listeners cannot inherit a gesture',()=>{
 const input={talk:talk(),direction,voices:[scoredVoice(1),scoredVoice(2)],speakingIndex:2};
 const actors=podcastStudioFrame(input)!.frame.speakers;
 assert.deepEqual(actors.map(person=>person.performance?.nuance),['reflective','inquiring','concerned']);
 assert.deepEqual(actors.map(person=>person.performance?.choreography?.style),[undefined,'expressive','expressive']);
 assert.notEqual(actors[1].performance?.choreography?.key,actors[2].performance?.choreography?.key);
 const manual=podcastStudioFrame({...input,direction:{...direction,automatic:false}})!;
 assert.ok(manual.frame.speakers.every(s=>!s.performance?.choreography&&!s.performance?.nuance));
 const {choreography,nuance,durationSeconds}=actors[2].performance!;
 const idle=podcastStudioFrame({...input,voices:[],performance:{speakerIndex:2,mood:'doubt',intensity:.7,
  listenerMood:'attention',listenerIntensity:.4,choreography,nuance,durationSeconds}})!;
 assert.ok(idle.frame.speakers.every(s=>!s.speaking&&!s.performance?.choreography));
});

test('broadcast reconstructs the same overlap from measured clocks and saved AI turns only',()=>{
 const originals=[scoredVoice(1),scoredVoice(2)],id='a'.repeat(24);
 const run={id,messages:originals.map(voice=>voice.message)};
 const wire=structuredClone(broadcastVoices(originals));
 assert.ok(!JSON.stringify(wire).includes('speakerName')&&!JSON.stringify(wire).includes('choreography'));
 const data=readBroadcastVoices(id,wire),voices=boundBroadcastVoices(data,run);
 const next=readBroadcastVoices(id,structuredClone(wire),data)!;
 assert.equal(next.voices[0].progress?.words,data?.voices[0].progress?.words);
 assert.equal(next.voices[0].progress?.sentenceCues,data?.voices[0].progress?.sentenceCues);
 const revised=structuredClone(wire);
 revised[0].progress!.words![0].end+=.02;
 const updated=readBroadcastVoices(id,revised,next)!;
 assert.notEqual(next.voices[0].progress?.words,updated.voices[0].progress?.words);
 assert.equal(next.voices[1].progress?.words,updated.voices[1].progress?.words);
 const input={talk:talk(),direction};
 assert.deepEqual(podcastStudioFrame({...input,voices}),podcastStudioFrame({...input,voices:originals}));
 assert.equal(boundBroadcastVoices(data,{...run,id:'f'.repeat(24)}),undefined);
 assert.deepEqual(boundBroadcastVoices(data,{...run,messages:run.messages.map(turn=>({...turn,origin:'human' as const}))}),[]);
 for(const invalid of [[...wire,wire[0]],[wire[0],wire[0]],[{...wire[0],level:Infinity}],[{...wire[0],progress:{...wire[0].progress,words:[{text:4}]}}]]){
  assert.equal(readBroadcastVoices(id,invalid),undefined);
 }
});
