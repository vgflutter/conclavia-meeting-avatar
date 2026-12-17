/** Explicit fallback after the recorded Inworld 401; never an automatic provider change. */
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import path from 'node:path';
import {elevenLabsSpeechPcm,type ElevenLabsAudioTag} from '@conclavia/avatar-kit/speech/server';
import {SPEECH_SAMPLE_RATE,coalesceSpeechWordAnchors,punctuateSpeechWordAnchors,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {writePocAudio,type PocRecording} from './poc-audio-output';
import {splitRecorded} from './poc-recorded-cut';

const base=path.resolve('.local/podcast-poc/20261210'),directory=path.join(base,'elevenlabs'),output=path.resolve('public/podcast/pilot-bitcoin');
const voices={alex:'AoDiNCBmWOepj3vizqi1',lia:'ZzFXkjuO1rPntDj6At5C',nico:'W6wuIh5Oj9g0abkoHpfM'} as const;
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
async function read<T>(file:string):Promise<T|undefined>{try{return JSON.parse(await readFile(file,'utf8')) as T;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}
async function save(file:string,value:unknown){const temporary=file+'.'+randomUUID()+'.partial';await writeFile(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(temporary,file);}
type Request={key:string;characters:number;at:string};
type Receipt={requestSha256:string;pcmSha256:string;bytes:number;seconds:number;words:SpeechWord[];sourceTurns:string[]};
type Turn=typeof podcastPilot.turns[number];
function tags(turns:Turn[]){let offset=0;const result:ElevenLabsAudioTag[]=[];for(const turn of turns){result.push({offset,tag:turn.mood==='curiosity'?'curious, conversational':turn.mood==='doubt'?'thoughtful, conversational':turn.mood==='empathy'?'warm, conversational':'engaged, conversational'});offset+=turn.text.length+1;}return result;}



async function main(){
 if(process.env.TG_PUBLISH_ENABLED!=='false')throw Error('Private audition requires publishing disabled');
 const catalog=await read<{status:number;payload:{voices:{voice_id:string}[]}}>(path.join(base,'elevenlabs-voices-readonly.json'));
 const models=await read<{status:number;payload:{model_id:string;token_cost_factor:number}[]}>(path.join(base,'elevenlabs-models-readonly.json'));
 if(catalog?.status!==200||!Object.values(voices).every(id=>catalog.payload.voices.some(voice=>voice.voice_id===id))
  ||models?.status!==200||models.payload.find(model=>model.model_id==='eleven_v4')?.token_cost_factor!==1)throw Error('Verified account voice/model catalog required');
 const second=podcastPilot.turns.find(turn=>turn.id==='t12')!;
 const groups=podcastPilot.turns.filter(turn=>turn.id!=='t12').map(turn=>turn.id==='t09'?[turn,second]:[turn]);
 const submittedCharacters=groups.reduce((n,group)=>n+group.map(turn=>turn.text).join(' ').length+tags(group).reduce((m,tag)=>m+tag.tag.length+3,0),0);
 const prior=await read<{requests:Request[]}>(path.join(base,'requests.json'))??{requests:[]};
 if(groups.length+prior.requests.length>12||submittedCharacters+prior.requests.reduce((n,r)=>n+r.characters,0)>2500)throw Error('Cumulative authorization exceeded');
 const scope={schema:1,provider:'elevenlabs',model:'eleven_v4',voices,groups:groups.map(group=>group.map(turn=>turn.id)),
  totalSynthesisCallCap:12,creditCap:2500,characterCap:2500,submittedCharacters,priorProviderRequests:prior.requests,
  inputSha256:sha(JSON.stringify({pilot:podcastPilot,voices,tags:groups.map(tags)})),automaticRetries:0,publication:false};
 await mkdir(directory,{recursive:true,mode:0o700});const priorScope=await read<typeof scope>(path.join(directory,'scope.json'));
 if(priorScope&&priorScope.inputSha256!==scope.inputSha256)throw Error('Audition input changed; previous allowance and receipts retained');
 if(!priorScope)await save(path.join(directory,'scope.json'),scope);
 if(!process.argv.includes('--confirm')){console.log(JSON.stringify({...scope,state:'planned',credentialsPresent:Boolean(process.env.ELEVENLABS_API_KEY)}));return;}
 const lock=path.join(directory,'prepare.lock');await writeFile(lock,String(process.pid),{flag:'wx',mode:0o600});
 try{
  const recordings=new Map<string,PocRecording>();
  for(const group of groups){
   const text=group.map(turn=>turn.text).join(' '),voiceId=voices[group[0].speakerId],audioTags=tags(group);
   const identity={text,voiceId,model:'eleven_v4' as const,language:'it' as const,audioTags},key=sha(JSON.stringify(identity));
   const file=path.join(directory,group.map(turn=>turn.id).join('-')+'-'+key);let receipt=await read<Receipt>(file+'.receipt.json'),pcm:Buffer|undefined;
   if(receipt){pcm=await readFile(file+'.pcm');if(receipt.requestSha256!==key||sha(pcm)!==receipt.pcmSha256||pcm.length!==receipt.bytes)throw Error('Recorded source integrity failed');}
   if(!pcm){
    const captured=await read<{status:number;body:unknown}>(file+'.response.json');
    const requested=await read(file+'.request.json');
    if(process.argv.includes('--verify-reuse')&&!captured)throw Error('Verification requires an already recorded source; no synthesis sent');
    if(requested&&!captured)throw Error('Uncertain synthesis retained for '+group[0].id+'; no automatic repeat');
    if(!requested){
     const ledger=await read<{requests:Request[]}>(path.join(directory,'requests.json'))??{requests:[]},characters=text.length+audioTags.reduce((n,tag)=>n+tag.tag.length+3,0);
     if(ledger.requests.length+prior.requests.length>=12||ledger.requests.reduce((n,r)=>n+r.characters,0)+characters+prior.requests.reduce((n,r)=>n+r.characters,0)>2500)throw Error('Cumulative synthesis allowance exhausted');
     await writeFile(file+'.request.json',JSON.stringify({key,...identity,characters,at:new Date().toISOString(),uncertainCharge:true})+'\n',{mode:0o600,flag:'wx'});
     ledger.requests.push({key,characters,at:new Date().toISOString()});await save(path.join(directory,'requests.json'),ledger);
    }
    try{
     const result=await elevenLabsSpeechPcm({...identity,signal:AbortSignal.timeout(125_000)},{fetcher:async(...args)=>{
      if(captured)return new Response(JSON.stringify(captured.body),{status:captured.status,headers:{'Content-Type':'application/json'}});
      const response=await fetch(...args),body=await response.clone().json();await save(file+'.response.json',{status:response.status,requestId:response.headers.get('request-id')??response.headers.get('x-request-id'),characterCost:response.headers.get('character-cost'),body});return response;
     }});
     pcm=Buffer.from(result.pcm);const seconds=pcm.length/(SPEECH_SAMPLE_RATE*2),words=punctuateSpeechWordAnchors(group.map(turn=>turn.text),coalesceSpeechWordAnchors(group.map(turn=>turn.text),result.words,seconds));
     await writeFile(file+'.pcm',pcm,{mode:0o600});receipt={requestSha256:key,pcmSha256:sha(pcm),bytes:pcm.length,seconds,words,sourceTurns:group.map(turn=>turn.id)};await save(file+'.receipt.json',receipt);
    }catch(error){await save(file+'.failure.json',{at:new Date().toISOString(),name:error instanceof Error?error.name:'Error',status:(error as {status?:number})?.status,stage:(error as {stage?:string})?.stage,uncertainCharge:true});throw Error('ElevenLabs audition stopped at '+group[0].id+'; response and requests retained');}
   }
   const split=splitRecorded(pcm,receipt!.words,group.map(turn=>turn.text));if(split.proof)await save(file+'.cut-proof.json',split.proof);
   for(const [index,turn]of group.entries())recordings.set(turn.id,{...split.clips[index],voiceId,sourceSha256:receipt!.pcmSha256});
  }
  const ledger=await read<{requests:Request[]}>(path.join(directory,'requests.json'))??{requests:[]};
  if(process.argv.includes('--verify-reuse')){
   const manifest=await read<{audio:{sha256:string;bytes:number};turns:{id:string;pcmSha256:string;sourceSha256:string}[]}>(path.join(output,'audio.json'));
   const audio=await readFile(path.join(output,'audio.wav'));
   if(!manifest||manifest.audio.sha256!==sha(audio)||manifest.audio.bytes!==audio.length
    ||podcastPilot.turns.some(turn=>{const recorded=recordings.get(turn.id)!,saved=manifest.turns.find(item=>item.id===turn.id);return !saved||saved.pcmSha256!==sha(recorded.pcm)||saved.sourceSha256!==recorded.sourceSha256;}))throw Error('Completed output differs from its recorded clips');
   const verification={schema:1,checkedAt:new Date().toISOString(),cachedTurns:recordings.size,totalRequests:ledger.requests.length+prior.requests.length,newProviderRequests:0,audioSha256:sha(audio)};
   await save(path.join(directory,'idempotence-verification.json'),verification);console.log(JSON.stringify(verification));return;
  }
  const proof=await writePocAudio(recordings,{privateRoot:directory,output,provider:'elevenlabs',model:'eleven_v4',calls:ledger.requests.length+prior.requests.length,characters:submittedCharacters,creditsCap:2500});
  console.log(JSON.stringify({state:'prepared',...proof,output,published:false}));
 }finally{await unlink(lock).catch(()=>{});}
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Podcast audition failed');process.exitCode=1;});
