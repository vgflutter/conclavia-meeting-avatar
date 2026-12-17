import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,writeFile,readFile,mkdir,readdir,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {validateRecordedEpisode} from '../../src/lib/podcast/recorded-episode';
import {audioDigest as sha,planEpisodeAudio,validateEpisodeRequestJournal,type EpisodeVoiceBudget,type EpisodeRequestMarker} from './episode-audio-plan';

function fixture(id='synthetic-audio-test'){
 return validateRecordedEpisode({schema:1,id,title:'Una prova',subtitle:'Voci sintetiche',description:'Documento sintetico per test offline.',
  language:'it',mode:'generated-dialogue',factCheckedAt:'2026-12-10',
  speakers:[{id:'alex',name:'Alex',role:'Domande',perspective:'Chiede un esempio.',accent:'#71c9c8',appearance:'male'},
   {id:'lia',name:'Lia',role:'Risposte',perspective:'Risponde alla domanda.',accent:'#e5b371',appearance:'female'}],
  turns:[{id:'t1',speakerId:'alex',addresseeId:'lia',text:'Una domanda breve.',intent:'question',mood:'curiosity',intensity:.5,sourceIds:[]},
   {id:'t2',speakerId:'lia',addresseeId:'alex',text:'Una risposta chiara.',intent:'answer',mood:'attention',intensity:.5,sourceIds:['synthetic']}],
  sources:[{id:'synthetic',title:'Fonte sintetica',url:'https://example.com/source',claims:['Nessuna rete viene contattata.']}]});
}
const catalog={status:200,payload:{voices:[{voice_id:'fixture-alex'},{voice_id:'fixture-lia'}]}};
const models={status:200,payload:[{model_id:'eleven_v4',token_cost_factor:1}]};
const budget=(episodeId:string):EpisodeVoiceBudget=>({schema:1,episodeId,model:'eleven_v4',voices:{alex:'fixture-alex',lia:'fixture-lia'},maxCalls:2,maxCharacters:1000,maxCredits:1000,verifiedVoicesFile:'voices.json',verifiedModelsFile:'models.json'});

test('episode plan counts the actual tagged source characters and separate call/credit limits',()=>{
 const episode=fixture(),plan=planEpisodeAudio(episode,sha('exact file bytes'),budget(episode.id),catalog,models);
 assert.equal(plan.plannedCalls,2);
 assert.equal(plan.submittedCharacters,plan.turns.reduce((n,turn)=>n+turn.identity.text.length+turn.identity.audioTags[0].tag.length+3,0));
 assert.equal(plan.reservedCredits,plan.submittedCharacters);
 for(const limits of [{maxCalls:1},{maxCharacters:1},{maxCredits:1}])assert.throws(()=>planEpisodeAudio(episode,sha('exact file bytes'),{...budget(episode.id),...limits},catalog,models),/exceeds/u);
 assert.throws(()=>planEpisodeAudio(episode,sha('file'),budget(episode.id),catalog,{...models,payload:[{model_id:'eleven_v4',token_cost_factor:2}]}),/verified/u);
 assert.notEqual(plan.scopeSha256,planEpisodeAudio(episode,sha('exact file bytes\n'),budget(episode.id),catalog,models).scopeSha256);
});

test('a sentence score directs one TTS take with all tags metered, preserving earlier voice identities',()=>{
 const episode=fixture(),limits=budget(episode.id),old=planEpisodeAudio(episode,sha('old file'),limits,catalog,models);
 const first=episode.turns[0];
 first.text='Una domanda breve. Una risposta chiara.';
 first.performance={version:1,source:'ai',sentences:[
  {text:'Una domanda breve.',mood:'curiosity',intensity:.5,listenerMood:'attention',listenerIntensity:.2,
   nuance:'inquiring',listenerNuance:'concerned',intent:'question',gestureWord:'domanda'},
  {text:'Una risposta chiara.',mood:'attention',intensity:.6,listenerMood:'agreement',listenerIntensity:.2,
   nuance:'focused',listenerNuance:'hopeful',intent:'explain',gestureWord:'risposta'},
 ]};
 const plan=planEpisodeAudio(validateRecordedEpisode(episode),sha('new file'),limits,catalog,models);
 assert.equal(plan.plannedCalls,2);
 assert.equal(plan.turns[0].identity.text,first.text);
 assert.deepEqual(plan.turns[0].identity.audioTags,[
  {offset:0,tag:'curious, inquiring'},{offset:'Una domanda breve. '.length,tag:'engaged, focused'},
 ]);
 assert.equal(plan.turns[0].characters,first.text.length+'[curious, inquiring] [engaged, focused] '.length);
 assert.equal(plan.turns[1].key,old.turns[1].key);
 assert.throws(()=>planEpisodeAudio(episode,sha('new file'),{...limits,maxCredits:plan.submittedCharacters-1},catalog,models),/exceeds/u);
});

test('uncertain markers consume allowance and neither a missing nor altered ledger resets it',()=>{
 const episode=fixture(),plan=planEpisodeAudio(episode,sha('bytes'),budget(episode.id),catalog,models),source=plan.turns[0];
 const marker:EpisodeRequestMarker={key:source.key,characters:source.characters,reservedCredits:source.characters,at:'2026-12-10T00:00:00Z',episodeSha256:plan.episodeSha256,uncertainCharge:true};
 assert.equal(validateEpisodeRequestJournal(plan,[marker],{requests:[marker]}).calls,1);
 assert.throws(()=>validateEpisodeRequestJournal(plan,[marker]),/journal/u);
 assert.throws(()=>validateEpisodeRequestJournal(plan,[],{requests:[marker]}),/journal/u);
 assert.throws(()=>validateEpisodeRequestJournal(plan,[{...marker,characters:0}],{requests:[marker]}),/altered/u);
});

test('real CLI recovers captured HTTP200 without receipts or credentials, preserving foreign markers and TTS charges',async t=>{
 const temp=await mkdtemp(path.join(tmpdir(),'conclavia-episode-audio-')),episode=fixture('synthetic-audio-'+randomUUID());
 const directory=path.resolve('.local/podcast-episodes',episode.id),output=path.join(temp,'output');
 t.after(async()=>{await rm(temp,{recursive:true,force:true});await rm(directory,{recursive:true,force:true});});
 const episodeFile=path.join(temp,'episode.json'),budgetFile=path.join(temp,'budget.json'),bytes=Buffer.from(JSON.stringify(episode,null,2)+'\n');
 const limits={...budget(episode.id),verifiedVoicesFile:path.join(temp,'voices.json'),verifiedModelsFile:path.join(temp,'models.json')};
 await Promise.all([writeFile(episodeFile,bytes),writeFile(budgetFile,JSON.stringify(limits)),writeFile(limits.verifiedVoicesFile,JSON.stringify(catalog)),writeFile(limits.verifiedModelsFile,JSON.stringify(models))]);
 const run=(args:string[])=>spawnSync(process.execPath,['--conditions=react-server','--import','tsx','scripts/podcast/prepare-episode-audio.ts','--episode='+episodeFile,'--budget='+budgetFile,'--out='+output,...args],{
  cwd:process.cwd(),encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH,NODE_ENV:'test',TG_PUBLISH_ENABLED:'false',ELEVENLABS_API_KEY:'',OPENAI_API_KEY:'',INWORLD_API_KEY:''}});
 const dry=run([]);assert.equal(dry.status,0,dry.stderr);assert.equal(JSON.parse(dry.stdout).providerCalls,0);await assert.rejects(access(directory));
 const plan=planEpisodeAudio(episode,sha(bytes),limits,catalog,models),markers:EpisodeRequestMarker[]=[];
 await mkdir(directory,{recursive:true,mode:0o700});await mkdir(output,{recursive:true});await writeFile(path.join(output,'episode.json'),bytes);
 await writeFile(path.join(directory,'scope.json'),JSON.stringify(plan));
 const foreignFiles=['root-review-edit.request.json','root-review-verify.request.json','root-review-edit.response.json','root-review-verify.receipt.json'];
 const foreignBytes=JSON.stringify({kind:'synthetic-editorial-review',key:plan.turns[0].key,characters:0})+'\n';
 for(const name of foreignFiles)await writeFile(path.join(directory,name),foreignBytes);
 const originalFailure=JSON.stringify({name:'Error',uncertainCharge:true})+'\n',capturedResponses=new Map<string,string>();
 for(const turn of plan.turns){
  const pcm=Buffer.alloc(24000),characters=[...turn.identity.text];
  const alignment={characters,character_start_times_seconds:characters.map((_,i)=>i*.4/characters.length),character_end_times_seconds:characters.map((_,i)=>(i+1)*.4/characters.length)};
  const captured=JSON.stringify({status:200,characterCost:'7',body:{audio_base64:pcm.toString('base64'),alignment,normalized_alignment:alignment}})+'\n';capturedResponses.set(turn.key,captured);
  const marker:EpisodeRequestMarker={key:turn.key,characters:turn.characters,reservedCredits:turn.characters,at:'2026-12-10T00:00:00Z',episodeSha256:plan.episodeSha256,uncertainCharge:true};markers.push(marker);
  await Promise.all([writeFile(path.join(directory,turn.key+'.request.json'),JSON.stringify(marker)),
   writeFile(path.join(directory,turn.key+'.response.json'),captured),writeFile(path.join(directory,turn.key+'.failure.json'),originalFailure)]);
  await assert.rejects(access(path.join(directory,turn.key+'.receipt.json')));
 }
 await writeFile(path.join(directory,'requests.json'),JSON.stringify({requests:markers}));
 const replay=run(['--confirm']);assert.equal(replay.status,0,replay.stderr);assert.equal(JSON.parse(replay.stdout).newProviderRequests,0);
 for(const turn of plan.turns){
  const receipt=JSON.parse(await readFile(path.join(directory,turn.key+'.receipt.json'),'utf8'));
  assert.equal(receipt.pcmSha256,sha(Buffer.alloc(24000)));assert.equal(receipt.words.map((word:{text:string})=>word.text).join(' '),turn.identity.text);
  assert.equal(receipt.characterCost,7);assert.equal(receipt.words.length,3);
  assert.equal(await readFile(path.join(directory,turn.key+'.failure.json'),'utf8'),originalFailure);
  assert.equal(await readFile(path.join(directory,turn.key+'.response.json'),'utf8'),capturedResponses.get(turn.key));
  const recovered=JSON.parse(await readFile(path.join(directory,turn.key+'.recovery.json'),'utf8'));
  assert.equal(recovered.newProviderRequests,0);assert.equal(recovered.originalFailureSha256,sha(originalFailure));assert.equal(recovered.recordedCharacterCost,7);
 }
 const manifest=JSON.parse(await readFile(path.join(output,'audio.json'),'utf8'));
 assert.equal(manifest.episodeSha256,sha(bytes));assert.equal(manifest.programmeUrl,'/podcast/episodes/'+episode.id+'/episode.json');
 assert.equal(manifest.model,undefined);assert.equal(manifest.provider,undefined);assert.ok(manifest.turns.every((turn:{voiceId?:string;words:unknown[]})=>!turn.voiceId&&turn.words.length));
 const reuse=run(['--verify-reuse']);assert.equal(reuse.status,0,reuse.stderr);assert.equal(JSON.parse(reuse.stdout).newProviderRequests,0);
 assert.equal(JSON.parse(reuse.stdout).totalRequests,2);
 const ledgerBefore=await readFile(path.join(directory,'requests.json'),'utf8');
 const receiptsBefore=await Promise.all(plan.turns.map(turn=>readFile(path.join(directory,turn.key+'.receipt.json'),'utf8')));
 const confirmedReuse=run(['--confirm']);assert.equal(confirmedReuse.status,0,confirmedReuse.stderr);
 assert.equal(JSON.parse(confirmedReuse.stdout).newProviderRequests,0);assert.equal(JSON.parse(confirmedReuse.stdout).calls,2);
 assert.equal(await readFile(path.join(directory,'requests.json'),'utf8'),ledgerBefore);
 assert.deepEqual(await Promise.all(plan.turns.map(turn=>readFile(path.join(directory,turn.key+'.receipt.json'),'utf8'))),receiptsBefore);
 for(const name of foreignFiles)assert.equal(await readFile(path.join(directory,name),'utf8'),foreignBytes);
 assert.equal((await readdir(directory)).filter(name=>/^[a-f0-9]{64}\.request\.json$/u.test(name)).length,2);
 await rm(path.join(directory,plan.turns[0].key+'.receipt.json'));await rm(path.join(directory,plan.turns[0].key+'.pcm'));
 await rm(path.join(directory,plan.turns[0].key+'.response.json'));
 const uncertain=run(['--confirm']);assert.equal(uncertain.status,1);assert.match(uncertain.stderr,/uncertain.*forbidden/u);
 assert.equal((await readdir(directory)).filter(name=>/^[a-f0-9]{64}\.request\.json$/u.test(name)).length,2);
 const wrongNative=JSON.parse(capturedResponses.get(plan.turns[0].key)!);wrongNative.body.alignment.characters[0]='X';wrongNative.body.normalized_alignment.characters[0]='X';
 await writeFile(path.join(directory,plan.turns[0].key+'.response.json'),JSON.stringify(wrongNative));
 const invalidReplay=run(['--confirm']);assert.equal(invalidReplay.status,1);assert.match(invalidReplay.stderr,/recording stopped/u);
 await assert.rejects(access(path.join(directory,plan.turns[0].key+'.receipt.json')));
 assert.equal(await readFile(path.join(directory,plan.turns[0].key+'.failure.json'),'utf8'),originalFailure);
 assert.equal(await readFile(path.join(directory,'requests.json'),'utf8'),ledgerBefore);
 await writeFile(episodeFile,Buffer.concat([bytes,Buffer.from('\n')]));
 const modified=run(['--confirm']);assert.equal(modified.status,1);assert.match(modified.stderr,/Frozen episode/u);
 await writeFile(episodeFile,bytes);
 await writeFile(path.join(directory,'0'.repeat(64)+'.request.json'),foreignBytes);
 const corruptTtsMarker=run(['--confirm']);assert.equal(corruptTtsMarker.status,1);assert.match(corruptTtsMarker.stderr,/Episode request marker is invalid/u);
 assert.equal(await readFile(path.join(directory,'requests.json'),'utf8'),ledgerBefore);
 for(const name of foreignFiles)assert.equal(await readFile(path.join(directory,name),'utf8'),foreignBytes);
});
