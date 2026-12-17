import assert from 'node:assert/strict';
import test from 'node:test';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';
import {podcastEditorPayload,podcastResearchDraftScope,podcastResearchExpiresAt,podcastResearchSourceUrl,podcastResearchView,prepareSavedPodcastResearch,type PodcastResearchReply} from '../../src/lib/podcast/research-view';
import {PODCAST_RESEARCH_MAX_AGE_MS} from '../../src/lib/podcast/research-contract';
import {podcastModelChoice,type PodcastModelCapability} from '../../src/lib/podcast/model-choice';
import type {PodcastResearchRecord} from '../../src/lib/podcast/research-contract';

const settings={enabled:true,lookbackDays:7,horizonMonths:12} as const;
const record:PodcastResearchRecord={attemptId:'fixture-attempt',fingerprint:'a'.repeat(64),status:'ready',startedAt:'2026-12-11T08:00:00Z',leaseUntil:'2026-12-11T08:03:00Z',asOf:'2026-12-11T08:01:00Z',provider:'openai',model:'gpt-6.2-astra',
 dossier:{overview:'Synthetic research only.',facts:[],sources:[],scenarios:[]}};
const reply:PodcastResearchReply={ready:true,enabled:true,configured:true,credentialConfigured:true,model:'gpt-6.2-astra',stale:false,scopeMatches:true,research:record};
const now=Date.parse(record.asOf!);
test('preparing from the saved episode sends one empty request and never retries an uncertain or stale receipt',async t=>{
 const attempts:string[]=[];
 const responses=[Response.json(reply),Response.json({...reply,stale:true}),Response.json({code:'research_uncertain',error:'Check the receipt'},{status:409}),Response.json(reply)];
 t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
  assert.equal(url,'/api/podcast/talks/test/research');assert.equal(init.method,'POST');
  attempts.push(String(init.body));return responses.shift();
 });
 assert.deepEqual(await prepareSavedPodcastResearch('test'),reply);
 await assert.rejects(prepareSavedPodcastResearch('test'),/Dossier/);
 await assert.rejects(prepareSavedPodcastResearch('test'),/Check the receipt/);
 await prepareSavedPodcastResearch('test',undefined,'explicit-retry');
 assert.deepEqual(attempts,['{}','{}','{}','{"retryFailedAttemptId":"explicit-retry"}']);
});
const current=(value:PodcastResearchReply|undefined,unsaved=false)=>podcastResearchView(settings,value,unsaved,false,{now});

test('saved research readiness remains separate from unsaved, stale and uncertain states',()=>{
 assert.deepEqual(current(reply),{ready:true,status:'ready',canPrepare:false});
 assert.deepEqual(current(reply,true),{ready:false,status:'unsaved',canPrepare:false});
 assert.deepEqual(current({...reply,ready:false,stale:true}),{ready:false,status:'stale',canPrepare:true});
 for(const status of ['preparing','uncertain'] as const){
  const state=current({...reply,ready:false,stale:true,research:{...record,status}});
  assert.equal(state.status,status);assert.equal(state.ready,false);assert.equal(state.canPrepare,false);
 }
 const failed=current({...reply,ready:false,stale:true,research:{...record,status:'failed'}});
 assert.equal(failed.status,'failed');assert.equal(failed.canPrepare,true,'a definitive failure exposes an explicit attempt button, never an automatic call');
 for(const status of ['failed','uncertain'] as const){
  const changed=current({...reply,ready:false,stale:true,scopeMatches:false,research:{...record,status}});
  assert.equal(changed.status,'stale');assert.equal(changed.canPrepare,true,'a different saved question is a new research scope, not a retry of the archived request');
 }
 assert.equal(current({...reply,ready:false,stale:true,scopeMatches:false,research:{...record,status:'preparing'}}).canPrepare,false,'an in-flight request keeps ownership even after an edit');
 assert.equal(current({...reply,ready:false,research:undefined,configured:false}).status,'unavailable');
 assert.equal(podcastResearchView({...settings,enabled:false},reply,false,false,{now}).canPrepare,false);
});

test('rechecking or failing to read a saved receipt cannot retain old readiness or expose another paid attempt',()=>{
 assert.deepEqual(podcastResearchView(settings,reply,false,false,{now,checking:true}),{ready:false,status:'loading',canPrepare:false});
 assert.deepEqual(podcastResearchView(settings,reply,false,false,{now,loadError:true}),{ready:false,status:'error',canPrepare:false});
 assert.deepEqual(podcastResearchView(settings,{...reply,ready:false,research:{...record,status:'failed'}},false,false,{now,loadError:true}),{ready:false,status:'error',canPrepare:false});
 assert.equal(current(reply).ready,true,'only a successful read can restore the still-current receipt');
});

test('local readiness expires at the same TTL boundary as the server and never promotes a negative server result',()=>{
 const expiresAt=now+PODCAST_RESEARCH_MAX_AGE_MS;
 assert.equal(podcastResearchExpiresAt(reply),expiresAt);
 assert.equal(podcastResearchView(settings,reply,false,false,{now:expiresAt-1}).ready,true);
 assert.deepEqual(podcastResearchView(settings,reply,false,false,{now:expiresAt}),{ready:false,status:'stale',canPrepare:true});
 assert.equal(podcastResearchView(settings,{...reply,ready:false},false,false,{now}).ready,false);
 assert.equal(podcastResearchView(settings,{...reply,research:{...record,asOf:'invalid'}},false,false,{now}).ready,false);
 assert.equal(podcastResearchExpiresAt({...reply,research:{...record,status:'uncertain'}}),undefined);
 assert.equal(podcastResearchView(settings,{...reply,research:{...record,status:'uncertain'}},false,false,{now:expiresAt}).canPrepare,false);
});

test('editing research scope invalidates readiness while voice/camera/personality edits do not create another search',()=>{
 const talk=bitcoinPodcastTemplate(),scope=podcastResearchDraftScope(talk);
 for(const change of [
  {...talk,title:'Another episode'}, {...talk,centralQuestion:'Another question'}, {...talk,description:'Changed context'},
  {...talk,editorialInstructions:'Changed direction'}, {...talk,language:'en'},
  {...talk,settings:{...talk.settings,research:{...settings,lookbackDays:30 as const}}},
 ])assert.notEqual(podcastResearchDraftScope(change),scope);
 const visual={...talk,settings:{...talk.settings,cameraEnergy:.2,voiceProvider:'kokoro' as const},participants:talk.participants.map(person=>({...person,personalityPrompt:'New character'}))};
 assert.equal(podcastResearchDraftScope(visual),scope);
});

test('an editor payload cannot promote a client-modified server dossier or metadata',()=>{
 const input={...bitcoinPodcastTemplate(),id:'server-id',research:{...record,dossier:{overview:'Forged client facts'}},createdAt:'2026-12-11'};
 const payload=podcastEditorPayload(input);
 assert.ok(!('research' in payload));assert.ok(!('id' in payload));assert.ok(!('createdAt' in payload));
 assert.deepEqual(payload.settings.research,settings);
 assert.equal(input.research.dossier.overview,'Forged client facts','building the request does not mutate the loaded record');
});

test('source links accept credential-free HTTPS and reject executable, local or untrusted schemes',()=>{
 assert.equal(podcastResearchSourceUrl('https://example.org/report'),'https://example.org/report');
 for(const url of ['javascript:alert(1)','data:text/html,hello','http://example.org/report','https://user:secret@example.org/report','/api/private','not a URL'])
  assert.equal(podcastResearchSourceUrl(url),undefined);
});

test('pinned model choices use their exact capability rather than a missing or different provider alias',()=>{
 const capability:PodcastModelCapability={enabled:true,ready:true,providers:{openai:true,claude:false,gemini:true},models:{openai:'old-openai',claude:null,gemini:'old-gemini'},details:{claude:{missing:['model']}},selections:{
  'claude-fable-5-2':{provider:'claude',configured:true,ready:true,model:'claude-fable-5-2',missing:[]},
  'gemini-4-carbon':{provider:'gemini',configured:true,ready:true,model:'gemini-4-carbon',missing:[]},
  'gemini-4-neon':{provider:'gemini',configured:true,ready:true,model:'gemini-4-neon',missing:[]},
 }};
 assert.equal(podcastModelChoice('claude-fable-5-2',capability).ready,true);
 assert.deepEqual(podcastModelChoice('claude-fable-5-2',capability).missing,[]);
 assert.equal(podcastModelChoice('gemini-4-carbon',capability).model,'gemini-4-carbon');
 assert.equal(podcastModelChoice('gemini-4-neon',capability).model,'gemini-4-neon');
 assert.equal(podcastModelChoice('gpt-6.2-astra',capability).ready,undefined,'an unreported pinned choice does not borrow another OpenAI model readiness');
 assert.equal(podcastModelChoice('openai-default',capability).model,'old-openai');
 assert.equal(podcastModelChoice('openai-default',capability).ready,true);
 assert.equal(podcastModelChoice('claude-fable-5-2',{...capability,enabled:false}).ready,false);
});
