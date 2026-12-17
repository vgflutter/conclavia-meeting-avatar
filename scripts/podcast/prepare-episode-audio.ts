/** Explicit file-only episode recording. No dialogue generation, DB or publication. */
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,unlink,readdir} from 'node:fs/promises';
import path from 'node:path';
import {elevenLabsSpeechPcm} from '@conclavia/avatar-kit/speech/server';
import {SPEECH_SAMPLE_RATE,coalesceSpeechWordAnchors,punctuateSpeechWordAnchors,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {validateRecordedEpisode} from '../../src/lib/podcast/recorded-episode';
import {audioDigest as sha,planEpisodeAudio,validateEpisodeRequestJournal,type EpisodeVoiceBudget,type EpisodeRequestMarker} from './episode-audio-plan';
import {writeEpisodeAudio,type EpisodeRecording} from './episode-audio-output';

const flags=process.argv.slice(2),flag=(name:string)=>flags.find(value=>value.startsWith(name+'='))?.slice(name.length+1);
// Editorial requests share the episode directory. Only content-addressed TTS
// markers belong to this ledger; responses/receipts use the same exact SHA key.
const ttsRequestFile=/^[a-f0-9]{64}\.request\.json$/u;
async function read<T>(file:string):Promise<T|undefined>{try{return JSON.parse(await readFile(file,'utf8')) as T;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}
async function save(file:string,value:unknown){const temporary=file+'.'+randomUUID()+'.partial';await writeFile(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(temporary,file);}
type Request=EpisodeRequestMarker;
interface Receipt {requestSha256:string;pcmSha256:string;bytes:number;seconds:number;words:SpeechWord[];characterCost?:number}
interface Captured {status:number;body:unknown;characterCost?:string|null}

async function main(){
 const episodeFile=flag('--episode'),budgetFile=flag('--budget');
 if(!episodeFile||!budgetFile)throw Error('Pass --episode=FILE and --budget=PRIVATE_FILE; dry-run is the default');
 const bytes=await readFile(path.resolve(episodeFile)),episode=validateRecordedEpisode(JSON.parse(bytes.toString())),episodeSha256=sha(bytes);
 if(episode.id==='bitcoin-cosa-compri-20261210')throw Error('The historical pilot allowance is closed; use a distinct episode');
 const budget=await read<EpisodeVoiceBudget>(path.resolve(budgetFile));if(!budget)throw Error('A separate private episode budget is required');
 const catalogue=await read<Parameters<typeof planEpisodeAudio>[3]>(path.resolve(budget.verifiedVoicesFile)),models=await read<Parameters<typeof planEpisodeAudio>[4]>(path.resolve(budget.verifiedModelsFile));
 const plan=planEpisodeAudio(episode,episodeSha256,budget,catalogue!,models!);
 const directory=path.resolve('.local/podcast-episodes',episode.id),output=path.resolve(flag('--out')??path.join('public/podcast/episodes',episode.id));
 const assetBase=flag('--asset-base')??'/podcast/episodes/'+episode.id;
 if(assetBase!=='/podcast/episodes/'+episode.id)throw Error('The asset base must match the distinct episode identity');
 const summary={episodeId:episode.id,episodeSha256,plannedCalls:plan.plannedCalls,submittedCharacters:plan.submittedCharacters,
  reservedCredits:plan.reservedCredits,maxCalls:plan.maxCalls,maxCharacters:plan.maxCharacters,maxCredits:plan.maxCredits,
  estimatedSeconds:Math.round(episode.turns.reduce((sum,turn)=>sum+turn.text.trim().split(/\s+/u).length,0)/145*60),publication:false};
 if(!flags.includes('--confirm')&&!flags.includes('--verify-reuse')){console.log(JSON.stringify({state:'planned',...summary,providerCalls:0}));return;}
 if(flags.includes('--confirm')&&process.env.TG_PUBLISH_ENABLED!=='false')throw Error('Recording requires TG_PUBLISH_ENABLED=false');
 await mkdir(directory,{recursive:true,mode:0o700});
 const lock=path.join(directory,'prepare.lock');await writeFile(lock,String(process.pid),{flag:'wx',mode:0o600});
 let newProviderRequests=0;
 try{
  const existingScope=await read<typeof plan>(path.join(directory,'scope.json'));
  if(existingScope&&existingScope.scopeSha256!==plan.scopeSha256)throw Error('Frozen episode or budget changed; existing allowance and receipts remain retained');
  if(!existingScope)await save(path.join(directory,'scope.json'),plan);
  const markers:Request[]=[];
  for(const name of (await readdir(directory)).filter(name=>ttsRequestFile.test(name))){
   const marker=await read<Request>(path.join(directory,name));if(!marker||name!==marker.key+'.request.json')throw Error('Episode request marker is invalid');markers.push(marker);
  }
  validateEpisodeRequestJournal(plan,markers,await read<{requests:Request[]}>(path.join(directory,'requests.json')));
  const recordings=new Map<string,EpisodeRecording>();
  for(const turn of plan.turns){
   const file=path.join(directory,turn.key);let receipt=await read<Receipt>(file+'.receipt.json'),pcm:Buffer|undefined;
   if(receipt){pcm=await readFile(file+'.pcm');if(receipt.requestSha256!==turn.key||receipt.pcmSha256!==sha(pcm)||receipt.bytes!==pcm.length)throw Error('Recorded source integrity failed');}
   if(!pcm){
    const captured=await read<Captured>(file+'.response.json'),requested=await read<Request>(file+'.request.json');
    if(flags.includes('--verify-reuse')&&!receipt)throw Error('Reuse verification requires completed receipts; no synthesis sent');
    if(requested&&!captured)throw Error('An uncertain recorded request is retained; automatic resend is forbidden');
    if(!requested){
     if(captured)throw Error('A response without its prior request marker cannot authorize a new send');
     if(!process.env.ELEVENLABS_API_KEY)throw Error('Existing ElevenLabs credential is absent');
     const ledger:Request[]=[];
     for(const name of (await readdir(directory)).filter(name=>ttsRequestFile.test(name))){const item=await read<Request>(path.join(directory,name));if(!item||item.episodeSha256!==episodeSha256)throw Error('Episode request journal is invalid');ledger.push(item);}
     const {characters,credits}=validateEpisodeRequestJournal(plan,ledger,await read<{requests:Request[]}>(path.join(directory,'requests.json')));
     if(ledger.length>=plan.maxCalls||characters+turn.characters>plan.maxCharacters||credits+turn.characters>plan.maxCredits)throw Error('Cumulative episode allowance exhausted');
     const marker:Request={key:turn.key,characters:turn.characters,reservedCredits:turn.characters,at:new Date().toISOString(),episodeSha256,uncertainCharge:true};
     await writeFile(file+'.request.json',JSON.stringify(marker)+'\n',{mode:0o600,flag:'wx'});
     await save(path.join(directory,'requests.json'),{schema:1,episodeId:episode.id,episodeSha256,requests:[...ledger,marker]});
    }
    try{
     const result=await elevenLabsSpeechPcm({...turn.identity,signal:AbortSignal.timeout(125_000)},
      {apiKey:captured?'recorded-response-only':process.env.ELEVENLABS_API_KEY,fetcher:async(...args)=>{
       if(captured)return new Response(JSON.stringify(captured.body),{status:captured.status,headers:{'Content-Type':'application/json'}});
       newProviderRequests++;const response=await fetch(...args),body=await response.clone().json();
       await save(file+'.response.json',{status:response.status,requestId:response.headers.get('request-id')??response.headers.get('x-request-id'),characterCost:response.headers.get('character-cost'),body});return response;
      }});
     pcm=Buffer.from(result.pcm);const seconds=pcm.length/(SPEECH_SAMPLE_RATE*2);
     // Each source is already one whole turn. The canonical restorers validate
     // complete matching text and measured intervals; a one-segment timeline is
     // deliberately labelled sentence-pcm, not word, even with perfect anchors.
     const words=punctuateSpeechWordAnchors([turn.identity.text],coalesceSpeechWordAnchors([turn.identity.text],result.words,seconds));
     const response=await read<Captured>(file+'.response.json'),cost=response?.characterCost==null?undefined:Number(response.characterCost);
     if(cost!==undefined&&(!Number.isFinite(cost)||cost<0||cost>turn.characters))throw Error('Recorded credit cost exceeds its conservative reservation');
     await writeFile(file+'.pcm',pcm,{mode:0o600});receipt={requestSha256:turn.key,pcmSha256:sha(pcm),bytes:pcm.length,seconds,words,...(cost===undefined?{}:{characterCost:cost})};await save(file+'.receipt.json',receipt);
     if(captured){
      const failureBytes=await readFile(file+'.failure.json').catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
      await save(file+'.recovery.json',{schema:1,at:new Date().toISOString(),source:'captured-http-response',requestSha256:turn.key,episodeSha256,
       responseSha256:sha(await readFile(file+'.response.json')),originalFailureSha256:failureBytes?sha(failureBytes):undefined,
       httpStatus:captured.status,recordedCharacterCost:cost,pcmSha256:receipt.pcmSha256,nativeWords:words.length,newProviderRequests:0});
     }
    }catch(error){
     const failureFile=file+'.failure.json',previous=await readFile(failureFile).catch(readError=>{if(readError.code==='ENOENT')return undefined;throw readError;});
     await save(previous?file+'.replay-failure.json':failureFile,{at:new Date().toISOString(),name:error instanceof Error?error.name:'Error',stage:(error as {stage?:string})?.stage,uncertainCharge:true});
     throw Error('Episode recording stopped; original request/response retained, no automatic retry');
    }
   }
   recordings.set(turn.turnId,{pcm,words:receipt!.words,voiceId:turn.identity.voiceId,sourceSha256:receipt!.pcmSha256});
  }
  const requests=(await readdir(directory)).filter(name=>ttsRequestFile.test(name)).length;
  if(flags.includes('--verify-reuse')){
   const manifest=await read<{episodeSha256:string;audio:{bytes:number;sha256:string};turns:{id:string;pcmSha256:string}[]}>(path.join(output,'audio.json')),audio=await readFile(path.join(output,'audio.wav'));
   if(!manifest||manifest.episodeSha256!==episodeSha256||manifest.audio.bytes!==audio.length||manifest.audio.sha256!==sha(audio)
    ||episode.turns.some(turn=>manifest.turns.find(saved=>saved.id===turn.id)?.pcmSha256!==sha(recordings.get(turn.id)!.pcm)))throw Error('Saved episode audio differs from its immutable inputs/recordings');
   const proof={schema:1,state:'reused',episodeId:episode.id,episodeSha256,cachedTurns:recordings.size,totalRequests:requests,newProviderRequests:0,audioSha256:sha(audio)};
   await save(path.join(directory,'idempotence-verification.json'),proof);console.log(JSON.stringify(proof));return;
  }
  const proof=await writeEpisodeAudio(episode,recordings,{privateRoot:directory,output,assetBase,episodeSha256,provider:'elevenlabs',model:budget.model,calls:requests,characters:plan.submittedCharacters,creditsCap:plan.maxCredits});
  console.log(JSON.stringify({state:'prepared',episodeId:episode.id,...proof,newProviderRequests,published:false}));
 }finally{await unlink(lock).catch(()=>{});}
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Episode recording failed');process.exitCode=1;});
