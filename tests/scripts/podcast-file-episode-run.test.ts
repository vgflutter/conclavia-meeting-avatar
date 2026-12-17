import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {bitcoinPodcastTemplate} from '../../src/lib/podcast/bitcoin-template';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {validateRecordedEpisode} from '../../src/lib/podcast/recorded-episode';
import {episodeSha256,generateFileEpisode,prepareFileEpisode,readEpisodeJson,saveEpisodeJson,withEpisodeLock,withEpisodeProviderBudget,type EpisodePorts} from '../../src/lib/podcast/file-episode-run';
import {observeProvider} from '../../src/lib/podcast/provider-telemetry';
import {projectedRunAfterTurn,transitionAfterTurn} from '../../src/lib/podcast/talk-run-state';
import {chooseNextTurn,createInitialDiscussionState} from '../../src/lib/podcast/talk-director';
import type {TalkResponse} from '../../src/types/podcast';
import type {TalkRunResponse} from '../../src/types/podcast-run';

function offlineConfiguration(){
 const configuration=bitcoinPodcastTemplate();
 // Captured-source regression fixture, not a live research request.
 configuration.settings.research=undefined;
 return configuration;
}

async function fixture(){
 const directory=await mkdtemp(path.join(os.tmpdir(),'podcast-file-episode-'));
 await mkdir(path.join(directory,'sources'));
 const sources=[];
 for(const source of podcastPilot.sources){
  const bytes=Buffer.from('Offline verified-source fixture '+source.id),sourceFile='sources/'+source.id+'.txt';
  await writeFile(path.join(directory,sourceFile),bytes);
  sources.push({...source,sourceFile,bytes:bytes.length,sha256:episodeSha256(bytes)});
 }
 await saveEpisodeJson(path.join(directory,'source-pack.json'),{schema:1,editionDate:'2026-12-10',sources});
 await saveEpisodeJson(path.join(directory,'editorial-budget.json'),{schema:1,episodeId:'bitcoin-test',maxCalls:40,maxInputTokens:180000,maxOutputTokens:40000,model:'gpt-6.1-sol',rootReviewCallsReserved:2,scope:'Offline tests only'});
 return directory;
}
function fakePorts(counter:{turns:number;reviews:number},failAt?:number):EpisodePorts{
 return {generate:async request=>{
  counter.turns++;
  if(counter.turns===failAt)throw Error('simulated interruption after a durable request');
  assert.ok(!request.instructions.includes('ho comprato bitcoin davvero'));
  assert.equal(request.maxOutputTokens,1200);
  assert.ok(request.instructions.includes('listenerNuance'));
  return {data:{sentences:[{text:counter.turns===1?'Una funzione utile basta a giustificare qualsiasi prezzo?':'No: distinguerei la funzione documentata dalla domanda. Tu quale condizione vorresti verificare?',mood:'curiosity',intensity:0.4,listenerMood:'attention',listenerIntensity:0.2}]},
   generation:{content:'private JSON',provider:'openai',model:'openai-default',inputTokens:500,outputTokens:100}};
 },review:async(_talk,run)=>{
  counter.reviews++;
  return {state:{...run.discussionState,arcPhase:run.participantTurnCount>=run.maxTurns?'conclusion':'examination',
   editorialReviewCount:run.discussionState.editorialReviewCount+1,conclusionReadiness:run.participantTurnCount>=run.maxTurns?'forced':'developing'},
   generation:{content:'private review',provider:'openai',model:'openai-default',inputTokens:500,outputTokens:100}};
 }};
}

test('a private real-engine run resumes completed turns, keeps three personas separate and exports no private prompts',async()=>{
 const directory=await fixture();
 try{
  const configuration=offlineConfiguration();configuration.settings.maxTurns=6;
  const counter={turns:0,reviews:0},ports=fakePorts(counter);
  const first=await generateFileEpisode(directory,ports,{configuration,stopAfterTurns:2});
  assert.equal(first.run.messages.length,2);assert.ok(first.run.discussionState.openQuestions.length);
  assert.equal(first.run.discussionState.participantMemories.length,3);
  const savedText=first.run.messages.map(message=>message.content);
  const resumed=await generateFileEpisode(directory,ports,{configuration});
  assert.equal(resumed.run.phase,'completed');assert.equal(resumed.run.messages.length,7);
  assert.deepEqual(resumed.run.messages.slice(0,2).map(message=>message.content),savedText);
  assert.equal(new Set(resumed.run.messages.map(message=>message.participantIndex)).size,3);
  assert.ok(resumed.run.messages.some(message=>message.targetParticipantIndex!==undefined));
  assert.equal(resumed.run.messages.at(-1)?.intent,'closing');assert.equal(resumed.draft.mode,'generated-dialogue');
  assert.deepEqual(resumed.draft.speakers.map(s=>s.studioPortrait),['alex-graphite',undefined,undefined]);
  assert.ok(resumed.draft.turns.every(turn=>!Object.hasOwn(turn,'performance')),'historical drafts keep their identity');
  assert.ok(!JSON.stringify(resumed.draft).includes(configuration.participants[0].personalityPrompt!));
  assert.ok(!JSON.stringify(resumed.draft).includes('participantMemories'));
  const paid={...counter},draft=await readFile(path.join(directory,'programme.draft.json'),'utf8');
  await generateFileEpisode(directory,ports,{configuration});
  assert.deepEqual(counter,paid);assert.equal(await readFile(path.join(directory,'programme.draft.json'),'utf8'),draft);
  const snapshot=await readEpisodeJson<{configuration:{editorialInstructions:string}}>(path.join(directory,'generation-input.json'));
  assert.match(snapshot!.configuration.editorialInstructions,/nessuna esperienza personale reale inventata/u);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('the episode preserves every sentence, separate listener direction and bound emphasis across resume',async()=>{
 const directory=await fixture();
 try{
  const counter={turns:0,reviews:0},ports=fakePorts(counter),generate=ports.generate;
  ports.generate=async request=>{
   const result=await generate(request);
   return {...result,data:{sentences:[
    {text:'Che cosa proponi?',mood:'curiosity',listenerMood:'attention',intensity:.6,listenerIntensity:.25,
     intent:'question',nuance:'inquiring',listenerNuance:'composed',gestureWord:'',itemCount:0},
    {text:'Distinguerei due aspetti di questa scelta.',mood:'attention',listenerMood:'doubt',intensity:.5,listenerIntensity:.4,
     intent:'contrast',nuance:'focused',listenerNuance:'reflective',gestureWord:'due aspetti',itemCount:2},
   ]}};
  };
  const options={configuration:offlineConfiguration(),stopAfterTurns:1};
  const generated=await generateFileEpisode(directory,ports,options);
  const turn=generated.draft.turns[0];
  assert.deepEqual(turn.performance,generated.run.messages[0].performance);
  assert.equal(turn.performance!.sentences[1].itemCount,2);
  assert.equal(turn.performance!.sentences[1].listenerNuance,'reflective');
  assert.equal(turn.performance!.sentences.map(s=>s.text).join(' '),turn.text);
  const bad=structuredClone(generated.draft);
  bad.turns[0].performance!.sentences[1].text='Una frase fuori dal copione.';
  assert.throws(()=>validateRecordedEpisode(bad));
  const replay=await generateFileEpisode(directory,ports,options);
  assert.equal(counter.turns,1);
  assert.deepEqual(replay.draft.turns[0],turn);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('an uncertain turn is preserved and never resubmitted during resume',async()=>{
 const directory=await fixture();
 try{
  const counter={turns:0,reviews:0},ports=fakePorts(counter,2);
  await assert.rejects(generateFileEpisode(directory,ports),/simulated interruption/u);
  assert.equal(counter.turns,2);
  await assert.rejects(generateFileEpisode(directory,ports),/unfinished operation/u);
  assert.equal(counter.turns,2);
  const checkpoint=await readEpisodeJson<{run:TalkRunResponse}>(path.join(directory,'run.private.json'));
  assert.equal(checkpoint!.run.messages.length,1);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('budget receipts count actual requests cumulatively, reserve root calls and retain uncertain charges',async()=>{
 const directory=await fixture();
 try{
  const budget=await readEpisodeJson<Record<string,unknown>>(path.join(directory,'editorial-budget.json'));
  await saveEpisodeJson(path.join(directory,'editorial-budget.json'),{...budget,maxCalls:3,rootReviewCallsReserved:2});
  const send=()=>observeProvider({operation:'offline_turn',model:'gpt-6.1-sol',maxOutputTokens:1200,requestBytes:{instructions:10,input:10,schema:10}},
   async()=>({inputTokens:20,outputTokens:10}),value=>value);
  await withEpisodeProviderBudget(directory,'generation',send);
  await assert.rejects(withEpisodeProviderBudget(directory,'generation',send),/budget exhausted/u);
  await withEpisodeProviderBudget(directory,'root-review',send);
  const journal=await readEpisodeJson<{attempts:unknown[]}>(path.join(directory,'editorial-requests.json'));
  assert.equal(journal!.attempts.length,2);
  await saveEpisodeJson(path.join(directory,'editorial-requests.json'),{schema:1,episodeId:'bitcoin-test',attempts:[{callId:'uncertain',startedAt:new Date().toISOString(),reservedInputTokens:20,reservedOutputTokens:1200}]});
  await assert.rejects(withEpisodeProviderBudget(directory,'generation',send),/uncertain provider/u);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('source tampering, changed private configuration and concurrent episode ownership fail before generation',async()=>{
 const directory=await fixture();
 try{
  await prepareFileEpisode(directory);
  const changed=offlineConfiguration();changed.participants[1].perspectivePrompt+=' altered';
  await assert.rejects(prepareFileEpisode(directory,changed),/input changed/u);
  await withEpisodeLock(directory,async()=>{await assert.rejects(withEpisodeLock(directory,async()=>undefined),/EEXIST/u);});
  await writeFile(path.join(directory,'sources/whitepaper.txt'),'changed');
  await assert.rejects(prepareFileEpisode(directory),/integrity failed/u);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('an explicit private topic uses its own sources and programme while preserving the configured duration and checkpoints',async()=>{
 const directory=await fixture();
 try{
  const bytes=Buffer.from('Offline primary-source capture about AI and work'),sourceFile='sources/ai-work.txt';
  await writeFile(path.join(directory,sourceFile),bytes);
  const programme={title:'AI e lavoro: chi riceve il beneficio?',subtitle:'Tre prospettive su un caso ipotetico.',description:'Una prova privata su tempo, costi e responsabilità.',
   speakers:podcastPilot.speakers.map(speaker=>({...speaker,role:'Una prospettiva sul lavoro',perspective:'Distingue ipotesi e prove.'}))};
  const pack={schema:1,kind:'private-topic',editionDate:'2026-12-10',programme,sources:[{id:'ai-work',title:'Fonte primaria AI e lavoro',url:'https://www.ilo.org/publications/ai-work',claims:['Esposizione potenziale non equivale a posti già eliminati.'],sourceFile,bytes:bytes.length,sha256:episodeSha256(bytes)}]};
  await saveEpisodeJson(path.join(directory,'source-pack.json'),pack);
  const configuration=offlineConfiguration();configuration.title=programme.title;configuration.topic='Chi riceve il beneficio del tempo risparmiato?';
  configuration.description='Un caso ipotetico sul lavoro e sulle condizioni della distribuzione del beneficio.';
  configuration.editorialInstructions='Mantieni la distinzione tra ipotesi e fatti.';configuration.settings.maxTurns=6;configuration.settings.targetDurationMinutes=3;
  const prepared=await prepareFileEpisode(directory,configuration);
  assert.equal(prepared.input.settings.targetDurationMinutes,3);
  assert.match(prepared.input.editorialInstructions!,/esposizione potenziale/u);
  assert.doesNotMatch(prepared.input.editorialInstructions!,/notizia di sicurezza/u);
  const counter={turns:0,reviews:0},ports=fakePorts(counter);
  const result=await generateFileEpisode(directory,ports,{configuration,stopAfterTurns:2});
  assert.equal(result.run.targetDurationMinutes,3);assert.equal(result.draft.title,programme.title);
  assert.equal(result.draft.speakers[1].perspective,'Distingue ipotesi e prove.');
  assert.equal(result.draft.sources[0].id,'ai-work');
  await generateFileEpisode(directory,ports,{configuration,stopAfterTurns:2});
  assert.equal(counter.turns,2);
  await saveEpisodeJson(path.join(directory,'source-pack.json'),{...pack,programme:{...programme,title:'Titolo alterato'}});
  await assert.rejects(prepareFileEpisode(directory,configuration),/input changed/u);
  assert.equal(counter.turns,2);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('a legacy Bitcoin pack cannot silently substitute new provenance or bypass topic metadata validation',async()=>{
 const directory=await fixture();
 try{
  const pack=await readEpisodeJson<{schema:number;editionDate:string;sources:Record<string,unknown>[]}>(path.join(directory,'source-pack.json'));
  pack!.sources[0].url='https://www.ilo.org/publications/ai-work';
  await saveEpisodeJson(path.join(directory,'source-pack.json'),pack);
  await assert.rejects(prepareFileEpisode(directory),/provenance differs/u);
  await saveEpisodeJson(path.join(directory,'source-pack.json'),{...pack,kind:'private-topic'});
  await assert.rejects(prepareFileEpisode(directory),/complete frozen programme metadata/u);
  assert.equal(await readEpisodeJson(path.join(directory,'editorial-requests.json')),undefined);
 }finally{await rm(directory,{recursive:true,force:true});}
});

test('shared transitions preserve native response targeting, hard limits and the closing turn',()=>{
 const now='2026-12-10T12:00:00.000Z',talk:TalkResponse={...bitcoinPodcastTemplate(),id:'pure',createdAt:now,updatedAt:now};
 const run:TalkRunResponse={id:'pure',talkId:'pure',status:'idle',phase:'discussion',participantTurnCount:0,maxTurns:1,targetDurationMinutes:10,
  estimatedAirtimeSeconds:0,nextParticipantIndex:0,hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),messages:[],startedAt:now,createdAt:now,updatedAt:now};
 const plan=chooseNextTurn(talk,run)!;
 const projected=projectedRunAfterTurn(talk,run,plan,'La scarsità obbliga qualcuno a comprare?',{provider:'openai',model:'openai-default'});
 assert.equal(projected.phase,'closing');assert.equal(projected.messages.length,1);assert.equal(projected.participantTurnCount,1);
 assert.equal(projected.messages[0].participantIndex,plan.participantIndex);
 const transition=transitionAfterTurn(talk,projected,{...plan,intent:'closing'},projected.discussionState,10);
 assert.equal(transition.phase,'completed');assert.equal(transition.completed,true);
});

test('new research-enabled file runs cannot bypass admission, while a frozen existing checkpoint replays without a refresh',async()=>{
 const directory=await fixture();
 try{
  const configuration=offlineConfiguration();configuration.settings.research={enabled:true,lookbackDays:7,horizonMonths:6};
  delete configuration.participants[0].studioPortrait;
  const counter={turns:0,reviews:0},ports=fakePorts(counter);
  await assert.rejects(generateFileEpisode(directory,ports,{configuration,stopAfterTurns:1}),/requires verified research.*research_missing/u);
  assert.deepEqual(counter,{turns:0,reviews:0});
  assert.equal(await readEpisodeJson(path.join(directory,'run.private.json')),undefined);
  const prepared=await prepareFileEpisode(directory,configuration),now='2026-12-10T12:00:00.000Z';
  const talk:TalkResponse={...prepared.input,id:'bitcoin-test',createdAt:now,updatedAt:now};
  const initial:TalkRunResponse={id:'bitcoin-test',talkId:'bitcoin-test',status:'idle',phase:'discussion',participantTurnCount:0,maxTurns:1,targetDurationMinutes:10,estimatedAirtimeSeconds:0,nextParticipantIndex:0,hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),talkSnapshot:talk,messages:[],startedAt:now,createdAt:now,updatedAt:now};
  const stored=projectedRunAfterTurn(talk,initial,chooseNextTurn(talk,initial)!,'Un intervento già conservato.',{provider:'openai',model:'openai-default'});
  const run:TalkRunResponse={...stored,status:'completed',phase:'completed',completedAt:now};
  await saveEpisodeJson(path.join(directory,'run.private.json'),{schema:1,inputSha256:prepared.inputSha256,run});
  const replay=await generateFileEpisode(directory,ports);
  assert.equal(replay.run.phase,'completed');assert.deepEqual(counter,{turns:0,reviews:0});
  assert.equal(replay.run.talkSnapshot?.settings.research?.enabled,true);
  assert.ok(replay.draft.speakers.every(person=>!Object.hasOwn(person,'studioPortrait')));
  const saved=await readEpisodeJson<{inputSha256:string}>(path.join(directory,'generation-input.json'));
  assert.equal(saved?.inputSha256,prepared.inputSha256,'global template changes never rewrite the frozen input');
 }finally{await rm(directory,{recursive:true,force:true});}
});
