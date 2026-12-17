import test from 'node:test';
import assert from 'node:assert/strict';
import type {TalkRunMessageResponse} from '../../src/types/podcast-run';
import {podcastRecordedModel,podcastConfiguredModel,podcastParticipantModel} from '../../src/lib/podcast/model-identity';

const message=(provider:'openai'|'claude'|'gemini',providerModel?:string,index=0):TalkRunMessageResponse & {providerModel?:string}=>({
 sequence:1,speakerType:'participant',participantIndex:index,speakerName:'Actor',intent:'argument',threadLabel:'Bitcoin',arcPhase:'examination',
 preparationMode:'reactive',referenceStyle:'idea_first',wordCount:3,estimatedAirtimeSeconds:2,origin:'ai',provider,providerModel,
 model:provider==='openai'?'openai-default':provider==='claude'?'claude-default':'gemini-default',content:'Un fatto verificato.',createdAt:'2026-12-11T12:00:00Z',
});

test('actual provider model provenance stays separate from the selector and configuration',()=>{
 for(const [provider,id,name] of [['openai','gpt-6.2-pro','OpenAI'],['claude','claude-opus-4-6','Claude'],['gemini','gemini-3.1-pro-preview','Gemini']] as const){
  assert.deepEqual(podcastRecordedModel(message(provider,id)),{provider:name,model:id});
  assert.equal(podcastRecordedModel(message(provider)),undefined);
 }
 assert.equal(podcastRecordedModel({...message('openai','gpt-6.2-pro'),origin:'human'}),undefined);
 assert.equal(podcastRecordedModel({...message('openai','gpt-6.2-pro'),speakerType:'moderator'}),undefined);
 assert.deepEqual(podcastConfiguredModel('openai','gpt-6.2-pro'),{provider:'OpenAI',model:'gpt-6.2-pro'});
});

test('selectors, unknown IDs, wrong families and unsafe provider output never become video labels',()=>{
 for(const id of ['', 'unknown','undefined','openai-default','claude-opus-4-6','sk-private-value','gpt-6.2\nAuthorization: secret','https://example.com/model','gpt-'+ 'x'.repeat(130)])
  assert.equal(podcastRecordedModel(message('openai',id)),undefined);
 assert.equal(podcastRecordedModel(message('gemini','gpt-6.2-pro')),undefined);
 assert.equal(podcastRecordedModel(message('claude','gemini-3.1-pro')),undefined);
});

test('a historical unrecorded model never borrows a current model or another turn',()=>{
 const old=message('openai'),newer={...message('openai','gpt-6.2-pro'),sequence:2};
 assert.equal(podcastParticipantModel(0,[old]),undefined);
 assert.equal(podcastParticipantModel(0,[old,newer],old),undefined,'actual played turn wins even when its provenance is incomplete');
 assert.deepEqual(podcastParticipantModel(0,[old,newer]),{provider:'OpenAI',model:'gpt-6.2-pro'});
 assert.equal(podcastParticipantModel(1,[newer]),undefined);
});

test('switching saved runs cannot carry the old played model into the selected run',()=>{
 const prior=message('openai','gpt-6.2-pro'),selected={...message('claude','claude-opus-4-6'),createdAt:'2026-12-11T13:00:00Z'};
 assert.deepEqual(podcastParticipantModel(0,[selected],prior),{provider:'Claude',model:'claude-opus-4-6'});
});
