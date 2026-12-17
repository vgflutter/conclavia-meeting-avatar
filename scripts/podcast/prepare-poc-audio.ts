/** Explicit, bounded Podcast audition. Never imported by the Daily or app routes. */
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {inworldSpeechResponse,meetingTtsConfig} from '@conclavia/avatar-kit/speech/server';
import {readSpeechLines,SPEECH_SAMPLE_RATE,buildAudioLipSync,coalesceSpeechWordAnchors,punctuateSpeechWordAnchors,type SpeechFrame,type SpeechWord,type SpeechPhone} from '@conclavia/avatar-kit/speech';
import {isAvatarVoice} from '@conclavia/avatar-kit/lib/avatar-voice-catalog';
import {podcastPilot} from '../../src/lib/podcast/pilot-bitcoin';
import {wave} from '../../src/lib/tg/wave';

const privateRoot=path.resolve('.local/podcast-poc/20261210');
const output=path.resolve('public/podcast/pilot-bitcoin');
const maxCalls=12,maxCharacters=2500,pricePerMillion=25,maxEstimatedUsd=.065;
const voices={alex:'Gianni',lia:'Orietta',nico:'community-wogdp7fnk36a'} as const;
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
async function read<T>(file:string):Promise<T|undefined>{try{return JSON.parse(await readFile(file,'utf8')) as T;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}
async function save(file:string,value:unknown){const temporary=file+'.'+randomUUID()+'.partial';await writeFile(temporary,JSON.stringify(value,null,2)+'\n',{mode:0o600});await rename(temporary,file);}
function local(file:string,args:string[],input?:Buffer){const r=spawnSync(file,args,{input,maxBuffer:30_000_000});if(r.status!==0)throw Error('Local '+file+' conversion failed');return r.stdout;}
const vttClock=(n:number)=>{const ms=Math.round(n*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
function captions(turns:{text:string;start:number;end:number;words:SpeechWord[]}[]){
 const cues:{text:string;start:number;end:number}[]=[];
 for(const turn of turns){
  if(!turn.words.length){cues.push({text:turn.text,start:turn.start,end:turn.end});continue;}
  let group:SpeechWord[]=[];
  const flush=()=>{if(group.length)cues.push({text:group.map(w=>w.text).join(' '),start:group[0].start,end:group.at(-1)!.end});group=[];};
  for(const word of turn.words){const joined=[...group,word].map(w=>w.text).join(' ');if(group.length&&(joined.length>76||word.end-group[0].start>5.5))flush();group.push(word);if(/[.!?;:]$/u.test(word.text))flush();}flush();
 }
 return 'WEBVTT\n\n'+cues.map((cue,index)=>`${index+1}\n${vttClock(cue.start)} --> ${vttClock(cue.end)}\n${cue.text}\n`).join('\n');
}
type TurnReceipt={schema:1;requestSha256:string;pcmSha256:string;bytes:number;seconds:number;words:SpeechWord[];phones:SpeechPhone[];rawResponseSha256:string};
type PreparedTurn=typeof podcastPilot.turns[number]&{start:number;end:number;duration:number;voiceId:string;frameSeconds:number;levels:number[];
 words:SpeechWord[];phones:{start:number;end:number;viseme:string}[];wordTiming:string;lipSync:string};

async function main(){
 if(process.env.TG_PUBLISH_ENABLED!=='false')throw Error('Podcast preparation requires publishing disabled');
 const config=meetingTtsConfig();
 const texts=podcastPilot.turns.map(turn=>turn.text),characters=texts.reduce((n,text)=>n+text.length,0);
 if(podcastPilot.turns.length>maxCalls||characters>maxCharacters||characters*pricePerMillion/1e6>maxEstimatedUsd)throw Error('Authorized audition allowance exceeded');
 if(config.model!=='inworld-tts-2'||!Object.values(voices).every(voice=>isAvatarVoice(voice,'it')))throw Error('Configured model or catalog voices differ from the audition scope');
 await mkdir(privateRoot,{recursive:true,mode:0o700});await mkdir(path.join(privateRoot,'turns'),{recursive:true,mode:0o700});
 const inputSha256=sha(JSON.stringify({pilot:podcastPilot,voices,provider:config.provider,model:config.model,speakingRate:1}));
 const scope={schema:1,inputSha256,provider:config.provider,model:config.model,voices,maxCalls,maxCharacters,maxEstimatedUsd,
  pricePerMillion,priceSource:'https://inworld.ai/pricing',characters,estimatedUsd:characters*pricePerMillion/1e6,
  automaticRetries:0,asrCalls:0,publication:false};
 const recorded=await read<typeof scope>(path.join(privateRoot,'scope.json'));
 if(recorded&&recorded.inputSha256!==inputSha256)throw Error('Audition input changed; original requests and allowance retained');
 if(!recorded)await save(path.join(privateRoot,'scope.json'),scope);
 if(!process.argv.includes('--confirm')){console.log(JSON.stringify({...scope,state:'planned',credentialsPresent:config.ready}));return;}
 const fallbackLedger=await read<{requests:{characters:number}[]}>(path.join(privateRoot,'elevenlabs','requests.json'));
 if(fallbackLedger?.requests.length)throw Error('The explicit fallback owns the remaining cumulative allowance; original Inworld request retained without repeat');
 if(!config.ready)throw Error('Configured speech service unavailable');
 const lock=path.join(privateRoot,'prepare.lock');await writeFile(lock,String(process.pid),{flag:'wx',mode:0o600});
 try{
  const chunks:Buffer[]=[Buffer.alloc(Math.round(.32*SPEECH_SAMPLE_RATE)*2)];
  const turns:PreparedTurn[]=[];let cursor=.32;
  for(const turn of podcastPilot.turns){
   const voiceId=voices[turn.speakerId];
   const identity={provider:config.provider,model:config.model,voiceId,language:'it' as const,speakingRate:1,text:turn.text};
   const key=sha(JSON.stringify(identity)),base=path.join(privateRoot,'turns',turn.id+'-'+key),pcmFile=base+'.pcm';
   let receipt=await read<TurnReceipt>(base+'.receipt.json'),pcm:Buffer|undefined;
   if(receipt){pcm=await readFile(pcmFile);if(receipt.requestSha256!==key||receipt.pcmSha256!==sha(pcm)||pcm.length!==receipt.bytes||pcm.length%2)throw Error('Cached audition audio failed integrity verification');}
   if(!pcm){
    if(await read(base+'.request.json'))throw Error('Uncertain previous synthesis retained for '+turn.id+'; no automatic repeat');
    const ledger=await read<{requests:{key:string;characters:number;at:string}[]}>(path.join(privateRoot,'requests.json'))??{requests:[]};
    if(ledger.requests.length>=maxCalls||ledger.requests.reduce((n,r)=>n+r.characters,0)+turn.text.length>maxCharacters)throw Error('Audition request allowance exhausted');
    await writeFile(base+'.request.json',JSON.stringify({key,...identity,at:new Date().toISOString(),uncertainCharge:true})+'\n',{flag:'wx',mode:0o600});
    ledger.requests.push({key,characters:turn.text.length,at:new Date().toISOString()});await save(path.join(privateRoot,'requests.json'),ledger);
    try{
     const response=await inworldSpeechResponse({...identity,signal:AbortSignal.timeout(95_000)});
     if(!response.body)throw Error('Empty speech response');
     const raw:unknown[]=[],pieces:Buffer[]=[],nativeWords:SpeechWord[]=[],phones:SpeechPhone[]=[];let done=false,bytes=0;
     for await(const value of readSpeechLines(response.body)){
      raw.push(value);const frame=value as SpeechFrame;if(frame.error)throw Error('Speech response interrupted');
      if(frame.audio){const piece=Buffer.from(frame.audio,'base64');bytes+=piece.length;if(bytes>SPEECH_SAMPLE_RATE*2*35)throw Error('Pilot turn exceeds bounded duration');pieces.push(piece);}
      if(frame.words)nativeWords.push(...frame.words);if(frame.phones)phones.push(...frame.phones);if(frame.done)done=true;
     }
     await save(base+'.response.json',raw);
     if(!done||bytes<2400||bytes%2)throw Error('Incomplete speech response');
     pcm=Buffer.concat(pieces);const seconds=pcm.length/(SPEECH_SAMPLE_RATE*2);
     let words:SpeechWord[]=[];
     try{const restored=punctuateSpeechWordAnchors([turn.text],coalesceSpeechWordAnchors([turn.text],nativeWords,seconds));
      if(restored.length&&restored.every((word,index)=>word.start>=0&&word.end>word.start&&word.end<=seconds+.02&&(!index||word.start>=restored[index-1].end-.03)))words=restored;
     }catch{/* Exact turn PCM remains usable; an untrusted word clock is not invented. */}
     await writeFile(pcmFile,pcm,{mode:0o600});
     receipt={schema:1,requestSha256:key,pcmSha256:sha(pcm),bytes:pcm.length,seconds,words,
      phones:phones.filter(phone=>phone.start>=0&&phone.end>phone.start&&phone.end<=seconds),rawResponseSha256:sha(JSON.stringify(raw))};
     await save(base+'.receipt.json',receipt);
    }catch(error){await save(base+'.failure.json',{at:new Date().toISOString(),name:error instanceof Error?error.name:'Error',status:(error as {status?:number})?.status,uncertainCharge:true});throw Error('Speech audition stopped at '+turn.id+'; request retained without repeat');}
   }
   const seconds=pcm.length/(SPEECH_SAMPLE_RATE*2),floats=new Float32Array(pcm.length/2);
   for(let n=0;n<floats.length;n++)floats[n]=pcm.readInt16LE(n*2)/32768;
   const lips=buildAudioLipSync(turn.text,floats,SPEECH_SAMPLE_RATE),start=cursor,end=start+seconds;
   const phones=receipt!.phones.length?receipt!.phones:lips.frames.map((frame,index)=>({start:index*lips.frameSeconds,end:Math.min(seconds,(index+1)*lips.frameSeconds),viseme:frame.viseme}));
   turns.push({...turn,start,end,duration:seconds,voiceId,frameSeconds:lips.frameSeconds,levels:lips.frames.map(frame=>frame.level),
    words:receipt!.words.map(word=>({...word,start:start+word.start,end:start+word.end})),
    phones:phones.map(phone=>({...phone,start:start+phone.start,end:start+phone.end})),
    wordTiming:receipt!.words.length?'native-restored':'measured-turn',lipSync:receipt!.phones.length?'native-phones':'text-pcm-estimate'});
   chunks.push(pcm);const gap=turn.intent==='challenge'?.06:turn.intent==='question'?.12:.10;
   chunks.push(Buffer.alloc(Math.round(gap*SPEECH_SAMPLE_RATE)*2));cursor=end+gap;
  }
  chunks.push(Buffer.alloc(Math.round(.8*SPEECH_SAMPLE_RATE)*2));
  const mixed=Buffer.concat(chunks),seconds=mixed.length/(SPEECH_SAMPLE_RATE*2),rawWave=wave(mixed);
  await writeFile(path.join(privateRoot,'raw.wav'),rawWave,{mode:0o600});await mkdir(output,{recursive:true});
  local('ffmpeg',['-y','-v','error','-i',path.join(privateRoot,'raw.wav'),'-af',`loudnorm=I=-16:TP=-1.5:LRA=11,aresample=${SPEECH_SAMPLE_RATE},asetpts=N/SR/TB,apad,atrim=end_sample=${mixed.length/2}`,'-ar',String(SPEECH_SAMPLE_RATE),'-ac','1','-c:a','pcm_s16le',path.join(output,'audio.wav')]);
  local('ffmpeg',['-y','-v','error','-i',path.join(output,'audio.wav'),'-c:a','libmp3lame','-b:a','192k',path.join(output,'audio.mp3')]);
  await writeFile(path.join(output,'captions.vtt'),captions(turns));
  const audio=await readFile(path.join(output,'audio.wav'));
  const manifest={schema:1,id:podcastPilot.id,title:podcastPilot.title,disclosure:'PILOTA · VOCI E PERSONAGGI AI',sampleRate:SPEECH_SAMPLE_RATE,seconds,
   provider:config.provider,model:config.model,audioUrl:'/podcast/pilot-bitcoin/audio.wav',captionsUrl:'/podcast/pilot-bitcoin/captions.vtt',
   audio:{bytes:audio.length,sha256:sha(audio)},turns};
  await writeFile(path.join(output,'audio.json'),JSON.stringify(manifest,null,2)+'\n');
  const requests=await read<{requests:unknown[]}>(path.join(privateRoot,'requests.json'));
  await save(path.join(privateRoot,'audio-verification.json'),{schema:1,seconds,turns:turns.length,characters,calls:requests?.requests.length??0,
   estimatedUsd:characters*pricePerMillion/1e6,rawPcmSha256:sha(mixed),audioSha256:sha(audio),audioBytes:audio.length,
   nativeWordTurns:turns.filter(turn=>turn.wordTiming==='native-restored').length,publication:false});
  console.log(JSON.stringify({state:'prepared',seconds,turns:turns.length,characters,calls:requests?.requests.length??0,output,audioSha256:sha(audio),published:false}));
 }finally{await unlink(lock).catch(()=>{});}
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Podcast audio preparation failed');process.exitCode=1;});
