import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {SPEECH_SAMPLE_RATE,buildAudioLipSync,type SpeechWord,type SpeechPhone} from '@conclavia/avatar-kit/speech';
import type {PodcastProgramme} from '../../src/lib/podcast/recorded-episode';
import {wave} from '../../src/lib/tg/wave';

export type EpisodeRecording={pcm:Buffer;words:SpeechWord[];phones?:SpeechPhone[];voiceId:string;sourceSha256:string};
const sha=(value:Buffer)=>createHash('sha256').update(value).digest('hex');
const clock=(time:number)=>{const ms=Math.round(time*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
function encode(args:string[]){const r=spawnSync('ffmpeg',args,{maxBuffer:2_000_000});if(r.status!==0)throw Error('Local Podcast audio encoding failed');}

/** The shared kit owns PCM/lip timing; this application assembles its recorded programme. */
export async function writeEpisodeAudio(episode:Pick<PodcastProgramme,'id'|'title'|'turns'|'mode'>,recordings:Map<string,EpisodeRecording>,options:{privateRoot:string;output:string;assetBase:string;episodeSha256?:string;legacy?:boolean;provider:string;model:string;calls:number;characters:number;creditsCap:number}){
 const chunks:Buffer[]=[Buffer.alloc(Math.round(.32*SPEECH_SAMPLE_RATE)*2)];let cursor=chunks[0].length/2;
 const turns=episode.turns.map(turn=>{
  const recorded=recordings.get(turn.id);if(!recorded||recorded.pcm.length<2400||recorded.pcm.length%2)throw Error('Missing measured turn '+turn.id);
  const samples=recorded.pcm.length/2,seconds=samples/SPEECH_SAMPLE_RATE,start=cursor/SPEECH_SAMPLE_RATE,end=(cursor+samples)/SPEECH_SAMPLE_RATE;
  if(recorded.words.some((word,index)=>word.start<0||word.end<=word.start||word.end>seconds+.02||index>0&&word.start<recorded.words[index-1].end-.03))throw Error('Recorded word timing differs from its derived clip');
  const floats=new Float32Array(samples);for(let n=0;n<samples;n++)floats[n]=recorded.pcm.readInt16LE(n*2)/32768;
  const lips=buildAudioLipSync(turn.text,floats,SPEECH_SAMPLE_RATE);
  const phones=recorded.phones?.length?recorded.phones:lips.frames.map((frame,index)=>({start:index*lips.frameSeconds,end:Math.min(seconds,(index+1)*lips.frameSeconds),viseme:frame.viseme}));
  chunks.push(recorded.pcm);cursor+=samples;
  const gap=Math.round((turn.intent==='challenge'?.06:turn.intent==='question'?.12:.1)*SPEECH_SAMPLE_RATE);chunks.push(Buffer.alloc(gap*2));cursor+=gap;
  return {id:turn.id,speakerId:turn.speakerId,text:turn.text,intent:turn.intent,mood:turn.mood,intensity:turn.intensity,
   sourceIds:turn.sourceIds,...(turn.addresseeId?{addresseeId:turn.addresseeId}:{}),start,end,duration:seconds,
   ...(options.legacy?{voiceId:recorded.voiceId}:{}),sourceSha256:recorded.sourceSha256,pcmSha256:sha(recorded.pcm),frameSeconds:lips.frameSeconds,
   levels:lips.frames.map(frame=>frame.level),words:recorded.words.map(word=>({...word,start:start+word.start,end:start+word.end})),
   phones:phones.map(phone=>({...phone,start:start+phone.start,end:start+phone.end})),
   wordTiming:recorded.words.length?'native-restored':'measured-turn',lipSync:recorded.phones?.length?'native-phones':'text-pcm-estimate'};
 });
 chunks.push(Buffer.alloc(Math.round(.8*SPEECH_SAMPLE_RATE)*2));const pcm=Buffer.concat(chunks),seconds=pcm.length/(SPEECH_SAMPLE_RATE*2);
 await mkdir(options.privateRoot,{recursive:true,mode:0o700});await mkdir(options.output,{recursive:true});
 await writeFile(path.join(options.privateRoot,'raw.wav'),wave(pcm),{mode:0o600});
 const normalized=path.join(options.privateRoot,'audio-normalized.partial.wav'),mp3=path.join(options.privateRoot,'audio.partial.mp3');
 encode(['-y','-v','error','-i',path.join(options.privateRoot,'raw.wav'),'-af',`loudnorm=I=-16:TP=-1.5:LRA=11,aresample=${SPEECH_SAMPLE_RATE},asetpts=N/SR/TB,apad,atrim=end_sample=${pcm.length/2}`,'-ar',String(SPEECH_SAMPLE_RATE),'-ac','1','-c:a','pcm_s16le',normalized]);
 encode(['-y','-v','error','-i',normalized,'-c:a','libmp3lame','-b:a','192k',mp3]);
 await rename(normalized,path.join(options.output,'audio.wav'));await rename(mp3,path.join(options.output,'audio.mp3'));
 const cues:{text:string;start:number;end:number}[]=[];
 for(const turn of turns){
  if(!turn.words.length){cues.push({text:turn.text,start:turn.start,end:turn.end});continue;}
  let group:SpeechWord[]=[];const flush=()=>{if(group.length)cues.push({text:group.map(word=>word.text).join(' '),start:group[0].start,end:group.at(-1)!.end});group=[];};
  for(const word of turn.words){if(group.length&&([...group,word].map(w=>w.text).join(' ').length>76||word.end-group[0].start>5.5))flush();group.push(word);if(/[.!?;:]$/u.test(word.text))flush();}flush();
 }
 const captionFile=path.join(options.privateRoot,'captions.partial.vtt');
 await writeFile(captionFile,'WEBVTT\n\n'+cues.map((cue,index)=>`${index+1}\n${clock(cue.start)} --> ${clock(cue.end)}\n${cue.text}\n`).join('\n'));await rename(captionFile,path.join(options.output,'captions.vtt'));
 const audio=await readFile(path.join(options.output,'audio.wav'));
 const manifest={schema:1,id:episode.id,title:episode.title,disclosure:episode.mode==='scripted-pilot'?'PILOTA · VOCI E PERSONAGGI AI':'VOCI E PERSONAGGI AI',sampleRate:SPEECH_SAMPLE_RATE,seconds,
  ...(options.legacy?{provider:options.provider,model:options.model}:{episodeId:episode.id,episodeSha256:options.episodeSha256,programmeUrl:options.assetBase+'/episode.json'}),
  audioUrl:options.assetBase+'/audio.wav',captionsUrl:options.assetBase+'/captions.vtt',audio:{bytes:audio.length,sha256:sha(audio)},turns};
 const manifestFile=path.join(options.privateRoot,'audio-manifest.partial.json');await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n');await rename(manifestFile,path.join(options.output,'audio.json'));
 const proof={schema:1,seconds,turns:turns.length,characters:options.characters,calls:options.calls,creditsCap:options.creditsCap,
  sourcePcmSha256:sha(pcm),audio:manifest.audio,nativeWordTurns:turns.filter(turn=>turn.wordTiming==='native-restored').length,publication:false};
 await writeFile(path.join(options.privateRoot,'audio-verification.json'),JSON.stringify(proof,null,2)+'\n',{mode:0o600});return proof;
}
