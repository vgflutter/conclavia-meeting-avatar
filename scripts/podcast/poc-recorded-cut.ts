import {createHash} from 'node:crypto';
import {SPEECH_SAMPLE_RATE,alignSpeechSegments,type SpeechWord} from '@conclavia/avatar-kit/speech';
const sha=(value:Buffer)=>createHash('sha256').update(value).digest('hex');

/** One edit only, within actual native word anchors and independently measured silence. */
export function splitRecorded(pcm:Buffer,words:SpeechWord[],texts:string[]){
 const duration=pcm.length/(SPEECH_SAMPLE_RATE*2),segments=alignSpeechSegments(texts,words,duration);
 if(texts.length===1)return {clips:[{pcm,words}],proof:undefined};
 if(texts.length!==2||segments.some(segment=>segment.alignment!=='word'))throw Error('The combined source has no exact native turn boundary');
 const index=words.findIndex(word=>Math.abs(word.start-segments[1].start)<1e-7),before=words[index-1],after=words[index];
 if(!before||!after||after.start-before.end<.025)throw Error('No measured word gap for the combined source');
 const cut=Math.round((before.end+after.start)/2*SPEECH_SAMPLE_RATE),half=Math.round(.01*SPEECH_SAMPLE_RATE);
 let power=0,peak=0;for(let n=cut-half;n<cut+half;n++){const sample=pcm.readInt16LE(n*2)/32768;power+=sample*sample;peak=Math.max(peak,Math.abs(sample));}
 const rms=Math.sqrt(power/(half*2));if(rms>.001||peak>.003)throw Error('The native boundary does not contain measured quiet audio');
 const at=cut/SPEECH_SAMPLE_RATE,first=pcm.subarray(0,cut*2),second=pcm.subarray(cut*2);
 return {clips:[{pcm:first,words:words.slice(0,index)},{pcm:second,words:words.slice(index).map(word=>({...word,start:word.start-at,end:word.end-at}))}],
  proof:{sourceSha256:sha(pcm),sourceSamples:pcm.length/2,cutSample:cut,quiet:{fromSample:cut-half,toSample:cut+half,rms,peak},
   first:{fromSample:0,toSample:cut,sha256:sha(first)},second:{fromSample:cut,toSample:pcm.length/2,sha256:sha(second)}}};
}
