import 'server-only';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import type {TgNewsSeparators} from './types';
import {NEWS_SEPARATOR,newsSeparatorsAreBound} from './news-separator-policy';
import type {TgManifest} from './types';

interface Boundary {beforeStoryId:string;afterStoryId:string;beforeWord:number;afterWord:number}
/** Acoustic silence, not the nominal timestamp gap, owns the edit. The search
 * spans the boundary words because a word's timestamp can include the pause.
 * Only a unique, sustained, near-silent corridor may be changed. */
export function insertNewsSeparators(pcm:Buffer,sourceWords:SpeechWord[],rate:number,boundaries:Boundary[]){
 if(rate!==24000||pcm.length%2)throw Error('Formato PCM degli stacchi non valido');
 let audio:Buffer=pcm;const words=sourceWords.map(w=>({...w})),transitions:TgNewsSeparators['transitions']=[];
 const step=Math.round(rate*.005),minimum=Math.round(rate*.04);
 for(const boundary of boundaries){
  const before=words[boundary.beforeWord],after=words[boundary.afterWord];
  if(!before||!after||boundary.afterWord!==boundary.beforeWord+1)throw Error('Confine delle notizie non verificabile');
  const previous=words[boundary.beforeWord-1];
  const lo=Math.max(0,Math.ceil((before.start+.025)*rate)),hi=Math.min(audio.length/2,Math.floor((after.end-.025)*rate));
  // Occasionally the final word is timestamped inside the inter-story
  // pause. Inspect only the otherwise unassigned audio since the previous
  // word. A normal boundary must retain its original search grid.
  const gap=previous?before.start-previous.end:0;
  const scanFrom=gap>=.25&&gap<=.8?lo-Math.floor(gap*rate/step)*step:lo;
  const corridors:{from:number;to:number;power:number;peak:number}[]=[];
  let run:{from:number;to:number;power:number;peak:number}|undefined;
  for(let at=scanFrom;at+step<=hi;at+=step){
   let power=0,peak=0;for(let n=at;n<at+step;n++){const v=audio.readInt16LE(n*2)/32768;power+=v*v;peak=Math.max(peak,Math.abs(v));}
   if(Math.sqrt(power/step)<=NEWS_SEPARATOR.quietRms&&peak<=NEWS_SEPARATOR.quietPeak){
    if(!run)run={from:at,to:at,power:0,peak:0};run.to=at+step;run.power+=power;run.peak=Math.max(run.peak,peak);
   }else if(run){if(run.to-run.from>=minimum)corridors.push(run);run=undefined;}
  }
  if(run&&run.to-run.from>=minimum)corridors.push(run);
  // A corridor at the search edge has no measured voice on both sides.
  const ranked=corridors.filter(c=>c.from>lo&&c.to<hi-step).sort((a,b)=>(b.to-b.from)-(a.to-a.from));
  let quiet=ranked[0];
  const other=ranked[1];
  if(!quiet&&scanFrom<lo&&corridors.length===1){
   const pause=corridors[0];
   // Both sides must contain voice. Never shorten the preceding word or
   // borrow its samples. Require a single sustained pause spanning the
   // reported start, followed by a measured onset before the next word.
   if(pause.from-scanFrom>=rate*.12&&pause.to-pause.from>=rate*.30&&hi-pause.to>=rate*.06
     &&pause.from/rate<before.start&&pause.to/rate>before.start&&pause.to/rate<=after.start){
    let energy=0;
    for(let n=scanFrom;n<pause.from;n++){const v=audio.readInt16LE(n*2)/32768;energy+=v*v;}
    if(Math.sqrt(energy/(pause.from-scanFrom))>.01){
     before.start=previous.end;
     quiet=pause;
    }
   }
  }
  if(!quiet||other&&quiet.to-quiet.from-(other.to-other.from)<minimum)throw Error(`Stacco ${boundary.beforeStoryId} → ${boundary.afterStoryId}: silenzio acustico assente o ambiguo; produzione fermata, nessuna nuova sintesi`);
  const left=quiet.from/rate,right=quiet.to/rate;
  if(before.start>=left||after.end<=right||words[boundary.beforeWord-1]?.end>left||words[boundary.afterWord+1]?.start<right)throw Error('Il silenzio acustico non separa con certezza le parole delle due notizie');
  const target=Math.round((NEWS_SEPARATOR.beforeSeconds+NEWS_SEPARATOR.seconds+NEWS_SEPARATOR.afterSeconds)*rate);
  const delta=target-(quiet.to-quiet.from),cut=quiet.from+Math.min(Math.round(rate*.02),Math.floor((quiet.to-quiet.from)/2));
  const removed=Math.max(0,-delta),inserted=Math.max(0,delta);
  if(cut+removed>quiet.to)throw Error('Lo stacco richiederebbe di rimuovere voce');
  audio=Buffer.concat([audio.subarray(0,cut*2),Buffer.alloc(inserted*2),audio.subarray((cut+removed)*2)]);
  // Repair only the measured endpoints touching this acoustic corridor. Other
  // word durations and every voice sample outside verified silence are intact.
  before.end=left;after.start=right;
  for(let i=boundary.afterWord;i<words.length;i++){words[i].start+=delta/rate;words[i].end+=delta/rate;}
  transitions.push({beforeStoryId:boundary.beforeStoryId,afterStoryId:boundary.afterStoryId,voiceEnd:left,nextVoiceStart:right+delta/rate,start:left+NEWS_SEPARATOR.beforeSeconds,addedSeconds:delta/rate,quietRms:Math.sqrt(quiet.power/(quiet.to-quiet.from)),quietPeak:quiet.peak});
 }
 return {pcm:audio,words,receipt:{revision:NEWS_SEPARATOR.revision,audioSha256:NEWS_SEPARATOR.sha256,seconds:NEWS_SEPARATOR.seconds,gain:NEWS_SEPARATOR.gain,transitions} satisfies TgNewsSeparators};
}

/** Verify the actual decoded track against the approved sound, including AAC
 * encoding tolerance. A metadata-only receipt can never pass this check. */
export function assertNewsSeparatorAudio(pcm:Buffer,reference:Buffer,rate:number,manifest:TgManifest){
 if(!newsSeparatorsAreBound(manifest))throw Error('Stacchi fra notizie mancanti o non conformi');
 const transitions=manifest.bookends!.newsSeparators!.transitions,count=reference.length/2;
 if(!Number.isInteger(count)||Math.abs(count/rate-NEWS_SEPARATOR.seconds)>.002)throw Error('Riferimento dello stacco non valido');
 for(const t of transitions){
  const from=Math.round(t.start*rate);let best=0,bestGain=0;
  for(let shift=-Math.round(rate*.004);shift<=Math.round(rate*.004);shift++){
   if(from+shift<0||from+shift+count>pcm.length/2)continue;
   let xy=0,xx=0,yy=0;
   for(let i=0;i<count;i++){const x=reference.readInt16LE(i*2),y=pcm.readInt16LE((from+shift+i)*2);xy+=x*y;xx+=x*x;yy+=y*y;}
   const correlation=xx&&yy?xy/Math.sqrt(xx*yy):0;
   if(correlation>best){best=correlation;bestGain=xy/xx;}
  }
  if(best<.97||bestGain<.85||bestGain>1.15)throw Error(`Stacco audio ${t.beforeStoryId} → ${t.afterStoryId} assente, alterato o coperto dalla voce`);
 }
}
