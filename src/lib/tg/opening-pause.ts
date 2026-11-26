import type {SpeechWord} from '@conclavia/avatar-kit/speech';
export const DAILY_OPENING_PAUSE_SECONDS=.5;

/** Product edit for Daily's measured intro handoff; 16-bit mono PCM only. */
export function insertDailyOpeningPause(pcm:Buffer,words:SpeechWord[],rate:number,before:number,after:number,seconds=DAILY_OPENING_PAUSE_SECONDS){
 if(!Number.isInteger(rate)||rate<8000||pcm.length%2||!Number.isFinite(before)||!Number.isFinite(after)||before<0||after<before||after>pcm.length/(rate*2)||seconds<.2||seconds>2)throw Error('Invalid Daily opening pause');
 const existing=after-before;
 const added=seconds-existing;
 if(Math.abs(added)<1/rate)return {pcm,words,edit:{atSeconds:before,addedSeconds:0,wordGapSeconds:existing,quietRms:0,fadeSeconds:0}};
 const count=Math.round(Math.abs(added)*rate),fade=Math.round(rate*.006),window=Math.max(Math.round(rate*.02),added<0?count:0),lo=Math.ceil(before*rate)+fade,hi=Math.floor(after*rate)-fade;
 if(hi-lo<window)throw Error('No measured word-free opening corridor; review the recording before editing');
 let best=Infinity,cut=-1;
 for(let at=lo;at+window<=hi;at+=Math.max(1,Math.round(rate*.002))){let power=0;for(let i=at;i<at+window;i++){const sample=pcm.readInt16LE(i*2)/32768;power+=sample*sample;}const rms=Math.sqrt(power/window);if(rms<best){best=rms;cut=added<0?at:at+Math.floor(window/2);}}
 const removed=added<0?count:0,inserted=added>0?count:0;
 if(cut<0||best>.02||words.some(w=>w.start<(cut+removed)/rate&&w.end>cut/rate))throw Error('Opening boundary is not safely quiet between measured words');
 const result=Buffer.concat([pcm.subarray(0,cut*2),Buffer.alloc(inserted*2),pcm.subarray((cut+removed)*2)]);
 for(let i=0;i<fade;i++){const gain=(1-Math.cos(Math.PI*i/(fade-1)))/2;const left=cut-fade+i,right=cut+inserted+i;result.writeInt16LE(Math.round(result.readInt16LE(left*2)*(1-gain)),left*2);result.writeInt16LE(Math.round(result.readInt16LE(right*2)*gain),right*2);}
 const shift=(inserted-removed)/rate,atSeconds=cut/rate;
 return {pcm:result,words:words.map(w=>w.start>=atSeconds?{...w,start:w.start+shift,end:w.end+shift}:{...w}),edit:{atSeconds,addedSeconds:shift,wordGapSeconds:existing+shift,quietRms:best,fadeSeconds:fade/rate,sourceWordGapSeconds:existing}};
}

/** Extend a measured inter-news gap without removing or fading any speech
 * sample. The quietest sample boundary stays inside the word-free interval. */
export function insertDailyNewsPause(pcm:Buffer,words:SpeechWord[],rate:number,before:number,after:number,seconds=2){
 if(!Number.isInteger(rate)||rate<8000||pcm.length%2||!Number.isFinite(before)||!Number.isFinite(after)||before<0||after<=before||after>pcm.length/(rate*2)||!Number.isFinite(seconds)||seconds<1||seconds>3)throw Error('Invalid measured news boundary');
 if(after-before>=seconds)return {pcm,words};
 const lo=Math.ceil(before*rate)+1,hi=Math.floor(after*rate)-1;
 if(hi<lo||words.some(w=>w.start<after&&w.end>before))throw Error('News pause would split a measured word');
 let cut=lo,best=Infinity;
 for(let i=lo;i<=hi;i++){const a=pcm.readInt16LE((i-1)*2),b=pcm.readInt16LE(i*2),power=a*a+b*b;if(power<best){best=power;cut=i;}}
 const samples=Math.ceil((seconds-(after-before))*rate),shift=samples/rate;
 return {pcm:Buffer.concat([pcm.subarray(0,cut*2),Buffer.alloc(samples*2),pcm.subarray(cut*2)]),words:words.map(w=>w.start>=cut/rate?{...w,start:w.start+shift,end:w.end+shift}:{...w})};
}
