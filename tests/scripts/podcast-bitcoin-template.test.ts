import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {validateTalkInput} from '../../src/lib/podcast/talk-validation';
import {personalityProfile,selectedPersonalityProfile} from '../../src/lib/podcast/personality-presets';
import {buildTurnPrompt} from '../../src/lib/podcast/talk-run-prompt';
import {createInitialDiscussionState,chooseNextTurn} from '../../src/lib/podcast/talk-director';
import type {TalkResponse} from '../../src/types/podcast';
import type {TalkRunResponse} from '../../src/types/podcast-run';

test('the editable Bitcoin template is a valid full episode with three distinct AI perspectives',()=>{
 const result=validateTalkInput(bitcoinPodcastTemplate());
 assert.ok(result.success,result.success?'':result.issues.join('; '));
 if(!result.success)return;
 const talk=result.data;
 assert.equal(talk.participants.length,3);assert.ok(talk.participants.every(person=>person.kind==='ai'));
 assert.deepEqual(talk.participants.map(person=>person.name),['Alex','Lia','Nico']);
 assert.equal(new Set(talk.participants.map(person=>person.voiceId)).size,3);
 assert.equal(talk.settings.voiceProvider,'elevenlabs');
 assert.deepEqual(talk.participants.map(person=>person.voiceId),['AoDiNCBmWOepj3vizqi1','ZzFXkjuO1rPntDj6At5C','W6wuIh5Oj9g0abkoHpfM']);
 assert.deepEqual(talk.participants.map(person=>person.modelOverride),['gpt-6.2-astra','claude-fable-5-2','gemini-4-carbon']);
 assert.ok(talk.participants.every(person=>person.goals&&person.nonNegotiables&&person.perspectivePrompt));
 assert.equal(new Set(talk.participants.map(person=>person.goals)).size,3);
 assert.ok(talk.settings.targetDurationMinutes>=8&&talk.settings.targetDurationMinutes<=12);
 assert.equal(talk.moderator.kind,'none');assert.equal(talk.settings.studioGuest,'hidden');
 assert.ok((talk.description?.length??0)<=6000);assert.ok((talk.editorialInstructions?.length??0)<=4000);
 assert.deepEqual(talk.settings.research,{enabled:true,lookbackDays:7,horizonMonths:12});
 assert.match(talk.description??'',/ricerca web aggiornata/u);
 assert.ok(!talk.description?.includes(podcastPilot.factCheckedAt),'a fresh GUI preset must not claim a historical pilot check as current');
 assert.match(talk.description??'',/scenario favorevole, centrale e avverso/u);
 assert.match(talk.editorialInstructions??'',/Nessun consiglio personalizzato/u);
 assert.match(talk.editorialInstructions??'',/Non inventate dati, citazioni o aggiornamenti/u);
 assert.match(talk.editorialInstructions??'',/domande reciproche/u);
 assert.doesNotMatch(talk.editorialInstructions??'',/fuori dalle quattro fonti|investimento, target di prezzo/u);
 assert.match(talk.editorialInstructions??'',/target di prezzo esterni soltanto con fonte, data, orizzonte/u);
 assert.match(talk.editorialInstructions??'',/nessuno rappresenta l’azienda/u);
 assert.equal(talk.settings.allowInterruptions,true);assert.equal(talk.settings.pace,'balanced');
 assert.ok(talk.participants[2].assertiveness+talk.participants[2].baselineTension>=125);
 assert.ok(talk.participants[2].interruptiveness>=65);assert.ok(talk.participants[2].patience<55);
 assert.equal(new Set(talk.participants.map(person=>person.baselineTension)).size,3);
});

test('combative character is selectable in both languages without replacing provider or episode convictions',()=>{
 for(const language of ['it','en']){
  const before=bitcoinPodcastTemplate().participants[0],person={...before,...personalityProfile('combative',language)};
  assert.equal(selectedPersonalityProfile(person),'combative');
  for(const key of ['name','modelOverride','voiceId','perspectivePrompt','goals','nonNegotiables'] as const)assert.equal(person[key],before[key]);
  assert.ok(person.assertiveness>80&&person.patience<40&&person.interruptiveness>=65&&person.baselineTension>50);
 }
});

test('the mixed-provider preset enters the existing director and each speaker receives only their own private temperament',()=>{
 const now='2026-12-10T00:00:00.000Z',talk:TalkResponse={...bitcoinPodcastTemplate(),id:'mixed-provider',createdAt:now,updatedAt:now};
 const run:TalkRunResponse={id:'mixed',talkId:talk.id,status:'idle',phase:'discussion',participantTurnCount:0,maxTurns:talk.settings.maxTurns,
  targetDurationMinutes:10,estimatedAirtimeSeconds:0,nextParticipantIndex:0,hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),messages:[],startedAt:now,createdAt:now,updatedAt:now};
 const initial=chooseNextTurn(talk,run)!;
 for(let index=0;index<3;index++){
  const speaker=talk.participants[index],plan={...initial,participantIndex:index,speakerName:speaker.name,speakerRole:speaker.role};
  const prompt=buildTurnPrompt(talk,run,plan);
  assert.ok(prompt.instructions.includes(speaker.personalityPrompt!));
  for(let other=0;other<3;other++)if(other!==index){
   assert.ok(!prompt.instructions.includes(talk.participants[other].personalityPrompt!));
   assert.ok(!prompt.instructions.includes(talk.participants[other].goals!));
  }
  assert.match(prompt.instructions,/occasional interruptions are allowed/u);
 }
 assert.match(talk.editorialInstructions??'',/non inventate consenso o opposizione/u);
});

test('opening another template cannot inherit edits to a prior unsaved episode',()=>{
 const first=bitcoinPodcastTemplate();first.participants[0].name='Modificato';first.settings.targetDurationMinutes=2;
 const next=bitcoinPodcastTemplate();
 assert.equal(next.participants[0].name,'Alex');assert.equal(next.settings.targetDurationMinutes,10);
 assert.ok(!('id' in next));assert.ok(!('run' in next));
});

test('selected mood styles replace the legacy restraint instruction and marked direction distinguishes opposition and listener reactions',()=>{
 const now='2026-12-10T00:00:00.000Z';
 for(const moodStyle of [undefined,'subtle','natural','marked'] as const){
  const talk:TalkResponse={...bitcoinPodcastTemplate(),id:'acting-style',createdAt:now,updatedAt:now};
  talk.settings.moodStyle=moodStyle;
  const run:TalkRunResponse={id:'acting-style-run',talkId:talk.id,status:'idle',phase:'discussion',participantTurnCount:0,maxTurns:talk.settings.maxTurns,
   targetDurationMinutes:10,estimatedAirtimeSeconds:0,nextParticipantIndex:0,hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),messages:[],startedAt:now,createdAt:now,updatedAt:now};
  const plan=chooseNextTurn(talk,run)!;
  const {instructions}=buildTurnPrompt(talk,run,plan);
  if(moodStyle){
   assert.doesNotMatch(instructions,/Keep intensity restrained by default|Listener reactions should be subtle/u,'an explicit style must not receive contradictory classic restraint');
   assert.match(instructions,new RegExp(`Performance style: ${moodStyle}`,'u'));
  }else{
   assert.match(instructions,/Keep intensity restrained by default \(0.3–0.65\)/u);
   assert.match(instructions,/Listener reactions should be subtle/u);
  }
  if(moodStyle==='marked'){
   assert.match(instructions,/choose disagreement rather than treating opposition as hesitant doubt/u);
   assert.match(instructions,/main fictional AI addressee may react with disagreement/u);
   assert.match(instructions,/not use listener attention as a catch-all/u);
   assert.match(instructions,/not impose an emotion quota, a fight, reconciliation/u);
   assert.match(instructions,/Never infer or prescribe the real human guest's emotions/u);
  }
 }
});
