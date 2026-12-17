import assert from 'node:assert/strict';
import test from 'node:test';
import {configuredPodcastModel,podcastAiConfiguration} from '../../src/lib/podcast/provider-config';

test('readiness reports each real provider independently without switching a missing participant',()=>{
 const config=podcastAiConfiguration({PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-openai',GEMINI_API_KEY:'synthetic-google',PODCAST_GEMINI_MODEL:'gemini-test'});
 assert.deepEqual(config.providers,{openai:true,claude:false,gemini:true});
 assert.deepEqual(config.details.claude.missing,['credential','model']);
 assert.equal(config.models.gemini,'gemini-test');assert.equal(config.models.openai,'gpt-5.4-mini');
 assert.equal(JSON.stringify(config).includes('synthetic-'),false);
});
test('all three configured identities stay visible when global generation is disabled',()=>{
 const environment={OPENAI_API_KEY:'synthetic-openai',ANTHROPIC_API_KEY:'synthetic-anthropic',GEMINI_API_KEY:'synthetic-google',PODCAST_OPENAI_MODEL:'openai-test',PODCAST_CLAUDE_MODEL:'claude-test',PODCAST_GEMINI_MODEL:'gemini-test'};
 const config=podcastAiConfiguration(environment);
 assert.deepEqual(config.models,{openai:'openai-test',claude:'claude-test',gemini:'gemini-test'});
 assert.ok(Object.values(config.details).every(detail=>detail.configured&&!detail.ready));
 assert.ok(Object.values(config.providers).every(ready=>!ready));
 assert.equal(configuredPodcastModel('openai',{OPENAI_MEETING_MODEL:'meeting-test'}),'meeting-test');
 assert.equal(configuredPodcastModel('claude',{CLAUDE_API_KEY:'unused-alias'}),undefined);
});

test('explicit flagship choices are pinned, independent of legacy aliases and require their own provider key',()=>{
 const config=podcastAiConfiguration({PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-openai',ANTHROPIC_API_KEY:'synthetic-claude',GEMINI_API_KEY:'synthetic-google',PODCAST_OPENAI_MODEL:'older-openai',PODCAST_GEMINI_MODEL:'older-gemini'});
 for(const selection of ['gpt-6.2-astra','claude-fable-5-2','gemini-4-carbon'] as const){
  assert.equal(config.selections[selection].model,selection);
  assert.equal(config.selections[selection].ready,true);
 }
 assert.equal(config.details.claude.ready,false,'legacy alias still requires its own explicit model');
 const missing=podcastAiConfiguration({PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-openai'});
 assert.equal(missing.selections['claude-fable-5-2'].ready,false);
 assert.deepEqual(missing.selections['claude-fable-5-2'].missing,['credential']);
 assert.equal(missing.selections['gemini-4-carbon'].ready,false);
 assert.equal(JSON.stringify(config).includes('synthetic-'),false);
});
