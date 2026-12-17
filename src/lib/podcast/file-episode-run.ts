/** Private, file-only production adapter around the existing podcast conversation engine. */
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,rename,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {bitcoinPodcastTemplate} from './bitcoin-template';
import {podcastPilot} from './pilot-bitcoin';
import {podcastStudioPortrait} from './studio-themes';
import {chooseNextTurn,createInitialDiscussionState,shouldReviewAfterTurn} from './talk-director';
import {buildTurnPrompt} from './talk-run-prompt';
import {projectedRunAfterTurn,transitionAfterTurn} from './talk-run-state';
import {parseGeneratedPerformance,TURN_PERFORMANCE_SCHEMA} from './performance';
import {withProviderTelemetry,type ProviderObservation} from './provider-telemetry';
import {validateTalkInput} from './talk-validation';
import {validateRecordedEpisode,type RecordedPodcastEpisode} from './recorded-episode';
import {podcastResearchBlockCode} from './research-service';
import type {GenerationRequest,GenerationResult} from './llm-provider';
import type {EditorialReviewResult} from './talk-editorial-review';
import type {TalkInput,TalkResponse} from '@/types/podcast';
import type {TalkRunResponse,TalkRunTurnPlan} from '@/types/podcast-run';

export type EpisodeBudget={schema:1;episodeId:string;maxCalls:number;maxInputTokens:number;maxOutputTokens:number;model:string;rootReviewCallsReserved:number;scope:string};
type BudgetMeta=Parameters<NonNullable<Parameters<typeof withProviderTelemetry>[2]>>[0];
type Attempt=BudgetMeta&Partial<ProviderObservation>&{callId:string;startedAt:string;role:'generation'|'root-review';reservedInputTokens:number;reservedOutputTokens:number};
type Journal={schema:1;episodeId:string;attempts:Attempt[]};
type SourceReference=RecordedPodcastEpisode['sources'][number]&{sourceFile:string;bytes:number;sha256:string};
type SourcePack={schema:1;editionDate:string;sources:SourceReference[];kind?:'private-topic';
 programme?:Pick<RecordedPodcastEpisode,'title'|'subtitle'|'description'|'speakers'>};
type PendingTurn={before:TalkRunResponse;plan:TalkRunTurnPlan;projected:TalkRunResponse;review:boolean};
type Checkpoint={schema:1;inputSha256:string;run:TalkRunResponse;pending?:PendingTurn};
export interface EpisodePorts {
 generate:(request:GenerationRequest&{schemaName:string;schema:Record<string,unknown>})=>Promise<{data:unknown;generation:GenerationResult}>;
 review:(talk:TalkResponse,run:TalkRunResponse,signal?:AbortSignal)=>Promise<EditorialReviewResult>;
}
export const episodeSha256=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export async function readEpisodeJson<T>(file:string):Promise<T|undefined>{
 try{return JSON.parse(await readFile(file,'utf8')) as T;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}
export async function saveEpisodeJson(file:string,value:unknown){
 const temporary=file+'.'+randomUUID()+'.partial';
 await writeFile(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(temporary,file);
}
export async function readEpisodeBudget(directory:string):Promise<EpisodeBudget>{
 const budget=await readEpisodeJson<EpisodeBudget>(path.join(directory,'editorial-budget.json'));
 if(!budget||budget.schema!==1||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(budget.episodeId)
  ||![budget.maxCalls,budget.maxInputTokens,budget.maxOutputTokens,budget.rootReviewCallsReserved].every(n=>Number.isInteger(n)&&n>0)
  ||budget.rootReviewCallsReserved>=budget.maxCalls||budget.model!=='gpt-6.1-sol')throw Error('A valid existing episode budget is required; it is never created or enlarged by the runner');
 return budget;
}
/** Call under the episode lock. Root final reviews use this exact journal and guard. */
export async function withEpisodeProviderBudget<T>(directory:string,role:'generation'|'root-review',run:()=>Promise<T>):Promise<T>{
 const budget=await readEpisodeBudget(directory);
 const file=path.join(directory,'editorial-requests.json');
 const journal=await readEpisodeJson<Journal>(file)??{schema:1,episodeId:budget.episodeId,attempts:[]};
 if(journal.schema!==1||journal.episodeId!==budget.episodeId||!Array.isArray(journal.attempts))throw Error('Episode request journal differs from its budget');
 if(journal.attempts.some(item=>!item.finishedAt))throw Error('An uncertain provider attempt is preserved; no automatic repeat');
 return withProviderTelemetry(async event=>{
  const item=journal.attempts.find(attempt=>attempt.callId===event.callId);
  if(!item)throw Error('Provider receipt has no durable request');
  Object.assign(item,event);await saveEpisodeJson(file,journal);
 },run,async meta=>{
  if(meta.model!==budget.model)throw Error('Provider model differs from the frozen episode budget');
  if(journal.attempts.some(item=>!item.finishedAt))throw Error('An earlier provider attempt remains uncertain');
  const callLimit=budget.maxCalls-(role==='generation'?budget.rootReviewCallsReserved:0);
  const inputKnown=journal.attempts.reduce((n,item)=>n+(item.inputTokens??item.reservedInputTokens),0);
  const outputKnown=journal.attempts.reduce((n,item)=>n+(item.outputTokens??item.reservedOutputTokens),0);
  const reservedInputTokens=Object.values(meta.requestBytes??{}).reduce((n,value)=>n+value,0)+1024;
  const reservedOutputTokens=meta.maxOutputTokens??0;
  if(!meta.callId||!meta.requestBytes||!reservedOutputTokens||journal.attempts.length>=callLimit
   ||inputKnown+reservedInputTokens>budget.maxInputTokens||outputKnown+reservedOutputTokens>budget.maxOutputTokens)
   throw Error('Episode request/token budget exhausted before provider submission');
  journal.attempts.push({...meta,callId:meta.callId,role,startedAt:new Date().toISOString(),reservedInputTokens,reservedOutputTokens});
  await saveEpisodeJson(file,journal);
 });
}
export async function withEpisodeLock<T>(directory:string,run:()=>Promise<T>):Promise<T>{
 await mkdir(directory,{recursive:true,mode:0o700});
 const lock=path.join(directory,'editorial.lock');await writeFile(lock,String(process.pid),{flag:'wx',mode:0o600});
 try{return await run();}finally{await unlink(lock);}
}
async function durableOperation<T>(directory:string,id:string,input:unknown,run:()=>Promise<T>):Promise<T>{
 const requestSha256=episodeSha256(JSON.stringify(input));
 const file=path.join(directory,'steps',id+'.json');
 const saved=await readEpisodeJson<{requestSha256:string;startedAt:string;result?:T}>(file);
 if(saved){
  if(saved.requestSha256!==requestSha256)throw Error('A stored operation has different input: '+id);
  if(saved.result===undefined)throw Error('An unfinished operation is retained; no blind repeat: '+id);
  return saved.result;
 }
 const operation={requestSha256,startedAt:new Date().toISOString(),input};
 await saveEpisodeJson(file,operation);
 const result=await run();
 await saveEpisodeJson(file,{...operation,finishedAt:new Date().toISOString(),result});
 return result;
}
export async function prepareFileEpisode(directory:string,configuration?:TalkInput){
 const budget=await readEpisodeBudget(directory),pack=await readEpisodeJson<SourcePack>(path.join(directory,'source-pack.json'));
 if(!pack||pack.schema!==1||!Array.isArray(pack.sources)
  ||(pack.kind===undefined?pack.sources.length!==4:pack.kind!=='private-topic'||pack.sources.length<1||pack.sources.length>8))throw Error('The verified source pack is required');
 const custom=pack.kind==='private-topic';
 if(custom){
  const programme=pack.programme;
  if(!programme||!programme.title?.trim()||programme.title.length>150||!programme.subtitle?.trim()||programme.subtitle.length>250
   ||!programme.description?.trim()||programme.description.length>1500||!Array.isArray(programme.speakers)||programme.speakers.length!==3
   ||programme.speakers.some((speaker,index)=>speaker.id!==podcastPilot.speakers[index].id||speaker.name!==podcastPilot.speakers[index].name
    ||!speaker.role?.trim()||speaker.role.length>100||!speaker.perspective?.trim()||speaker.perspective.length>1200
    ||!/^#[0-9a-f]{6}$/iu.test(speaker.accent)||!['male','female'].includes(speaker.appearance)))throw Error('A private topic requires complete frozen programme metadata');
 }
 const sourceIds=new Set<string>();
 for(const source of pack.sources){
  const reference=podcastPilot.sources.find(item=>item.id===source.id);
  const file=path.resolve(directory,source.sourceFile);
  let url:URL;try{url=new URL(source.url);}catch{throw Error('Source URL is invalid');}
  if(!file.startsWith(path.resolve(directory)+path.sep)||!custom&&(!reference||reference.url!==source.url)
   ||!source.id?.trim()||sourceIds.has(source.id)||!source.title?.trim()||source.title.length>250||url.protocol!=='https:'||url.username||url.password
   ||!Array.isArray(source.claims)||!source.claims.length||source.claims.some(claim=>typeof claim!=='string'||!claim.trim()||claim.length>1800))throw Error('Source provenance differs from the verified source pack');
  sourceIds.add(source.id);
  const bytes=await readFile(file);
  if(bytes.length!==source.bytes||episodeSha256(bytes)!==source.sha256)throw Error('Source file integrity failed: '+source.id);
 }
 const previous=await readEpisodeJson<{inputSha256:string;configuration?:TalkInput}>(path.join(directory,'generation-input.json'));
 const frozenSeed=configuration===undefined?previous?.configuration:undefined;
 const seed=configuration??frozenSeed??bitcoinPodcastTemplate();
 // This legacy file adapter is bound to captured source packs, unlike the GUI's
 // current-research workflow. Never silently downgrade an explicit configuration.
 if(configuration===undefined&&!frozenSeed)seed.settings={...seed.settings,research:undefined};
 const normalized=validateTalkInput(seed);
 if(!normalized.success)throw Error(normalized.issues.join('; '));
 const input=normalized.data;
 if(input.participants.length!==3||input.participants.some((speaker,index)=>speaker.kind!=='ai'||speaker.name!==podcastPilot.speakers[index].name)
  ||input.moderator.kind!=='none'||input.settings.defaultModel!=='openai-default')throw Error('This episode requires the reviewed Alex/Lia/Nico AI cast and existing OpenAI selector');
 if(!frozenSeed)input.editorialInstructions=(input.editorialInstructions??'')+(custom
  ?' Per questa puntata: nessuna esperienza personale reale inventata. Gli esempi devono essere esplicitamente ipotetici. Usate soltanto i claim documentati nelle fonti fornite, mantenendo data, popolazione e limiti della ricerca. Non trasformate ipotesi, esposizione potenziale o percezioni in fatti misurati. Le proposte sulla distribuzione dei benefici sono opinioni da argomentare, non diritti o leggi già vigenti. Conversazione naturale con concessioni motivate e nomi diretti usati con parsimonia.'
  :' Per questa puntata: nessuna esperienza personale reale inventata ("ho comprato", "ho perso", "un amico"). Gli esempi devono essere esplicitamente ipotetici. Nessun dato o prezzo attuale e nessuna notizia di sicurezza fuori dalle quattro fonti fornite. Usate soltanto i claim documentati, non inventate fatti ulteriori. Conversazione naturale con concessioni, una vera obiezione e nomi diretti usati con parsimonia.');
 // Bounded episode adaptation, not a second director: preserve native short questions and answers.
 input.settings.maxTurns=Math.min(input.settings.maxTurns,24);
 if(!custom)input.settings.targetDurationMinutes=10;
 const sourceIdentity=pack.sources.map(({id,url,claims,bytes,sha256})=>({id,url,claims,bytes,sha256}));
 const frozen={schema:1,episodeId:budget.episodeId,budget,configuration:input,sources:sourceIdentity,
  ...(custom?{sourcePackKind:pack.kind,editionDate:pack.editionDate,programme:pack.programme}:{})};
 const inputSha256=episodeSha256(JSON.stringify(frozen));
 if(previous&&previous.inputSha256!==inputSha256)throw Error('Episode input changed; preserve the existing run and receipts');
 if(!previous)await saveEpisodeJson(path.join(directory,'generation-input.json'),{...frozen,inputSha256});
 return {budget,pack,input,inputSha256};
}
function programmeFor(run:TalkRunResponse,pack:SourcePack,budget:EpisodeBudget):RecordedPodcastEpisode{
 const programme=pack.kind==='private-topic'?pack.programme:undefined;
 const snapshot=run.talkSnapshot;
 const speakers=(programme?.speakers??podcastPilot.speakers).map((speaker,index)=>{
  const participant=snapshot?.participants[index];
  const studioPortrait=participant&&snapshot&&podcastStudioPortrait(participant,snapshot.settings);
  return studioPortrait&&speaker.id==='alex'&&speaker.appearance==='male'?{...speaker,studioPortrait}:speaker;
 });
 return validateRecordedEpisode({schema:1,id:budget.episodeId,title:programme?.title??podcastPilot.title,
  subtitle:programme?.subtitle??'Tre AI discutono di utilità, scarsità, custodia e prezzo.',
  description:programme?.description??'Una conversazione generata fra Alex, Lia e Nico. Bozza privata da sottoporre a verifica editoriale prima della registrazione e della pubblicazione.',
  language:'it',mode:'generated-dialogue',factCheckedAt:pack.editionDate,
  speakers,sources:pack.sources.map(({id,title,url,claims})=>({id,title,url,claims})),
  turns:run.messages.map(message=>({id:'t'+String(message.sequence).padStart(2,'0'),speakerId:podcastPilot.speakers[message.participantIndex??0].id,
   ...(message.targetParticipantIndex===undefined?{}:{addresseeId:podcastPilot.speakers[message.targetParticipantIndex].id}),
   text:message.content,intent:message.intent,mood:message.performance?.sentences[0]?.mood??'attention',
   intensity:message.performance?.sentences[0]?.intensity??0.3,sourceIds:[],
   // Old checkpoints retain their original draft, hash and paid voice identity.
   ...(message.performance?.source==='ai'&&message.performance.sentences.some(s=>s.intent||s.nuance||s.listenerNuance||s.gestureWord)
    ?{performance:message.performance}:{})})),
 });
}
/** No DB models, speech, media, publication, speculative calls or provider retries. */
export async function generateFileEpisode(directory:string,ports:EpisodePorts,options:{configuration?:TalkInput;stopAfterTurns?:number}={}){
 const {budget,pack,input,inputSha256}=await prepareFileEpisode(directory,options.configuration);
 await mkdir(path.join(directory,'steps'),{recursive:true,mode:0o700});
 const checkpointFile=path.join(directory,'run.private.json');
 let checkpoint=await readEpisodeJson<Checkpoint>(checkpointFile);
 if(checkpoint&&checkpoint.inputSha256!==inputSha256)throw Error('Checkpoint input identity differs');
 const now=new Date().toISOString();
 const talk:TalkResponse={...input,id:budget.episodeId,createdAt:now,updatedAt:now};
 if(!checkpoint){
  const researchBlock=podcastResearchBlockCode(talk);
  if(researchBlock)throw Error('New private episode requires verified research; use the saved GUI research workflow: '+researchBlock);
  checkpoint={schema:1,inputSha256,run:{id:budget.episodeId,talkId:budget.episodeId,status:'idle',phase:'discussion',participantTurnCount:0,
   maxTurns:input.settings.maxTurns,targetDurationMinutes:input.settings.targetDurationMinutes,estimatedAirtimeSeconds:0,nextParticipantIndex:0,
   hasPreparedTurn:false,discussionState:createInitialDiscussionState(talk),talkSnapshot:talk,messages:[],startedAt:now,createdAt:now,updatedAt:now}};
  await saveEpisodeJson(checkpointFile,checkpoint);
 }
 const snapshot=checkpoint.run.talkSnapshot!;
 while(checkpoint.run.phase!=='completed'){
  if(!checkpoint.pending){
   if(options.stopAfterTurns!==undefined&&checkpoint.run.messages.length>=options.stopAfterTurns)break;
   const selected=chooseNextTurn(snapshot,checkpoint.run);
   if(!selected){checkpoint.run={...checkpoint.run,status:'completed',phase:'completed',completedAt:new Date().toISOString()};await saveEpisodeJson(checkpointFile,checkpoint);break;}
   const plan={...selected,maxWords:Math.min(selected.maxWords,70),minWords:Math.min(selected.minWords,70)};
   const prompt=buildTurnPrompt(snapshot,checkpoint.run,plan);
   const request={model:input.settings.defaultModel,...prompt,maxOutputTokens:1200,schemaName:'podcast_turn_performance',schema:TURN_PERFORMANCE_SCHEMA};
   const sequence=checkpoint.run.messages.length+1;
   const response=await durableOperation(directory,String(sequence).padStart(3,'0')+'.turn',{plan,request},
    ()=>ports.generate({...request,signal:AbortSignal.timeout(110_000)}));
   // Capture the paid response before local acting validation; malformed data is inspectable without another call.
   const generated={...response.generation,...parseGeneratedPerformance(response.data)};
   const projected=projectedRunAfterTurn(snapshot,checkpoint.run,plan,generated.content,generated);
   Object.assign(projected.messages.at(-1)!,{inputTokens:generated.inputTokens,outputTokens:generated.outputTokens});
   checkpoint.pending={before:checkpoint.run,plan,projected,review:shouldReviewAfterTurn(checkpoint.run,plan)};
   await saveEpisodeJson(checkpointFile,checkpoint);
  }
  const pending:PendingTurn=checkpoint.pending;
  let state=pending.projected.discussionState;
  if(pending.review){
   const result=await durableOperation(directory,String(pending.projected.messages.length).padStart(3,'0')+'.review',
    {run:pending.projected},()=>ports.review(snapshot,pending.projected,AbortSignal.timeout(110_000)));
   state=result.state;
  }
  const transition=transitionAfterTurn(snapshot,pending.before,pending.plan,state,pending.projected.estimatedAirtimeSeconds-pending.before.estimatedAirtimeSeconds);
  checkpoint={schema:1,inputSha256,run:{...pending.projected,...transition,status:transition.completed?'completed':'idle',discussionState:state,
   completedAt:transition.completed?new Date().toISOString():undefined,updatedAt:new Date().toISOString()}};
  await saveEpisodeJson(checkpointFile,checkpoint);
  await saveEpisodeJson(path.join(directory,'progress.json'),{schema:1,episodeId:budget.episodeId,phase:checkpoint.run.phase,
   turns:checkpoint.run.messages.length,estimatedAirtimeSeconds:checkpoint.run.estimatedAirtimeSeconds,updatedAt:checkpoint.run.updatedAt,publication:false});
 }
 const draft=programmeFor(checkpoint.run,pack,budget);
 await saveEpisodeJson(path.join(directory,'programme.draft.json'),draft);
 return {run:checkpoint.run,draft,inputSha256};
}
