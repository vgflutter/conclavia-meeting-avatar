import 'server-only';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {openAiSpeechWordTimings,OpenAiSpeechError,OPENAI_SPEECH_ALIGNMENT_MAX_SECONDS} from '@conclavia/avatar-kit/speech/server';
import {coalesceSpeechWordAnchors,punctuateSpeechWordAnchors,italianIntegerWords,SPEECH_SAMPLE_RATE,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {TgEditorialError} from './editorial';
import {wave} from './wave';

const normal=(s:string)=>s.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
// The conventional Italian spelling of the SI unit, not a phonetic name alias.
const unitAlternative=(s:string)=>/^((?:pico|nano|micro|milli|centi|deci|deca|etto|chilo|kilo|mega|giga|tera|peta|exa)?)[vw]att(?:ora|ore)?$/u.test(s)?s.replace(/([vw])att/u,(_,c)=>c==='w'?'vatt':'watt'):undefined;
function numberKey(s:string){
 const signed=s.startsWith('-')?'-':'',unsigned=s.replace(/^[+-]/u,'');
 const decimal=unsigned.includes(',')?unsigned.replace(/\./gu,'').replace(',','.'):/^\d{1,3}(?:\.\d{3})+$/u.test(unsigned)?unsigned.replace(/\./gu,''):unsigned;
 const [whole,fraction='']=decimal.split('.'),tail=fraction.replace(/0+$/u,'');
 return signed+(whole.replace(/^0+(?=\d)/u,'')||'0')+(tail?'.'+tail:'');
}
const numberSpans=(text:string)=>[...text.matchAll(/[+-]?\d+(?:[.,]\d+)*/gu)].map(m=>({from:normal(text.slice(0,m.index)).length,to:normal(text.slice(0,m.index+m[0].length)).length,key:numberKey(m[0])}));
/** Exact spelling/format equivalences only. Split decimal digits require the
 * original ASR transcript to document the separator; 589 is never 58,9. */
export function reviewedAsrSpellings(text:string,words:SpeechWord[],reportedTranscript?:string){
 const normalized=normal(text), tokens=text.match(/\S+/gu)??[];
 const variants=new Map<string,string>();
 for(const token of tokens){const digits=token.replace(/^[^\p{L}\p{N}+-]+|[^\p{L}\p{N}.,]+$/gu,'').replace(/[.,]$/u,'');if(/^\d{1,4}$/u.test(digits))variants.set(italianIntegerWords(Number(digits)),digits);}
 const expectedNumbers=numberSpans(text),rawText=words.map(w=>normal(w.text)).join(''),reported=reportedTranscript?normal(reportedTranscript):'';
 const sourceOffset=typeof reportedTranscript==='string'&&reported.endsWith(rawText)?reported.length-rawText.length:undefined,sourceNumbers=sourceOffset===undefined?[]:numberSpans(reportedTranscript!);
 let at=0,sourceAt=0;
 return words.map(word=>{
  const spoken=normal(word.text);let spelling=spoken;
  const expectedNumber=expectedNumbers.find(n=>n.from<=at&&at<n.to);
  if(expectedNumber&&/^\d+$/u.test(spoken)){
   const source=sourceNumbers.find(n=>n.from<=sourceOffset!+sourceAt&&sourceOffset!+sourceAt+spoken.length<=n.to);
   const own=numberSpans(word.text);
   const key=source?.key??(at===expectedNumber.from&&spoken.length===expectedNumber.to-expectedNumber.from&&own.length===1?own[0].key:undefined);
   if(key!==expectedNumber.key)throw new TgEditorialError('Il numero ASR non corrisponde al copione o ha un separatore ambiguo');
  }
  if(!normalized.startsWith(spelling,at)){
   const alternate=unitAlternative(spoken)??(/^\d{1,4}$/u.test(spoken)?italianIntegerWords(Number(spoken)):variants.get(spoken));
   if(!alternate||!normalized.startsWith(alternate,at))throw new TgEditorialError('Il take non corrisponde al copione: trascrizione da verificare, nessuna riscrittura automatica');
   spelling=alternate;
  }
  at+=spelling.length;sourceAt+=spoken.length;return {...word,text:spelling===spoken?word.text:spelling};
 });
}
export async function alignAlex2Pcm(file:string,texts:string[],pcm:Buffer,signal:AbortSignal,nativePrefix:SpeechWord[]=[],nativeWordStart?:{text:string;start:number},recoverFinalOnset=false){
 if(pcm.length>OPENAI_SPEECH_ALIGNMENT_MAX_SECONDS*SPEECH_SAMPLE_RATE*2)throw new TgEditorialError('Passaggio Alex 2 oltre il limite di allineamento: nessuna stima sostitutiva');
 const seconds=pcm.length/(SPEECH_SAMPLE_RATE*2);
 // Native timings already certify exact complete words, including those in a
 // partially damaged clause. Realign only the unmeasured suffix, not its valid
 // names/numbers again through ASR.
 const tokens=texts.join(' ').match(/\S+/gu)??[];
 if(nativePrefix.length>tokens.length||nativePrefix.some((w,i)=>normal(w.text)!==normal(tokens[i])))throw new TgEditorialError('Prefisso nativo diverso dal copione');
 const prefixText=tokens.slice(0,nativePrefix.length).join(' ');
 const prefix=nativePrefix.length?punctuateSpeechWordAnchors([prefixText],coalesceSpeechWordAnchors([prefixText],nativePrefix,seconds)):[];
 if(prefix.length===tokens.length)return {words:prefix,timingSource:'elevenlabs-native-characters' as const};
 let raw:SpeechWord[]|undefined,savedResponse:string|undefined,status:number|undefined;
 // The provider receipt is authoritative. Reparse it with the current adapter
 // instead of retaining a lossy derived cache that discarded a measured token.
 try{savedResponse=await readFile(file+'.asr-response.json','utf8');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new TgEditorialError('Risposta ASR conservata non leggibile');}
 if(!savedResponse)try{raw=JSON.parse(await readFile(file+'.asr.json','utf8'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new TgEditorialError('Riscontro ASR non leggibile');}
 if(!raw){
  if(!savedResponse){
   try{await writeFile(file+'.asr-attempt.json',JSON.stringify({startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});}
   catch{throw new TgEditorialError('Allineamento già richiesto con esito incerto: nessun nuovo addebito automatico');}
  }
  try{
   raw=await openAiSpeechWordTimings({wave:wave(pcm),transcript:texts.join(' '),language:'it',signal},{fetcher:async(input,init)=>{
    if(savedResponse){status=200;return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});}
    const response=await fetch(input,init);status=response.status;if(!response.ok)return response;
    if(!response.body)throw new OpenAiSpeechError(502,'timing');
    const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
    try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>500000)throw new OpenAiSpeechError(502,'timing');chunks.push(next.value);}}
    finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
    savedResponse=Buffer.concat(chunks).toString();
    await writeFile(file+'.asr-response.json.partial',savedResponse,{mode:0o600});await rename(file+'.asr-response.json.partial',file+'.asr-response.json');
    return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});
   }});
  }catch(error){
   // A malformed ASR prefix must not invalidate an independently certified
   // native prefix. The adapter still REJECTS the response, exposing only its
   // measured ordered suffix. The exact/unambiguous merge below must prove
   // that native anchors cover every preceding script word; otherwise stop.
   if(error instanceof OpenAiSpeechError&&prefix.length&&error.alignedSuffix?.length)raw=error.alignedSuffix;
   else if(error instanceof OpenAiSpeechError)throw new TgEditorialError(`Riallineamento Alex 2 non completato: HTTP ${status??'non ricevuto'}, fase ${error.stage}, adapter ${error.status}; risposta ${savedResponse?'conservata':'non disponibile'}, nessuna nuova sintesi`);
   else throw error;
  }
  await writeFile(file+'.asr.json.partial',JSON.stringify(raw),{mode:0o600});await rename(file+'.asr.json.partial',file+'.asr.json');
 }
 const reportedTranscript=savedResponse?JSON.parse(savedResponse).text:undefined;
 if(!prefix.length){
  const reviewed=reviewedAsrSpellings(texts.join(' '),raw,reportedTranscript);
  return {words:punctuateSpeechWordAnchors(texts,coalesceSpeechWordAnchors(texts,reviewed,seconds)),timingSource:'whisper-1-verified-anchors' as const};
 }
 // Explicit offline recovery: combine the recorded native onset with the
 // measured ASR end when the clocks differ by at most one 20 ms ASR step.
 if(recoverFinalOnset&&savedResponse&&nativeWordStart&&prefix.length===tokens.length-1&&tokens.length>=4&&raw.length>=4){
  const word=tokens.at(-1)!,last=raw.at(-1)!,start=nativeWordStart.start;
  const boundary=raw.slice(-4).map(anchor=>normal(anchor.text));
  if(normal(nativeWordStart.text)===normal(word)&&boundary.every((value,i)=>value===normal(tokens[tokens.length-4+i]))
    &&start>=prefix.at(-1)!.end&&Math.abs(start-last.start)<=.02&&last.end>start&&last.end<=seconds){
   return {words:[...prefix,{text:word,start,end:last.end}],timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
  }
 }
 // Find the latest native-word boundary with one exact, complete ASR suffix.
 // Preserve the valid native start of an otherwise unfinished word too: ASR
 // only supplies its missing end, not a spelling or a different native clock.
 for(let count=prefix.length;count>0;count--){
  const kept=prefix.slice(0,count),remaining=[tokens.slice(count).join(' ')],matches:SpeechWord[][]=[];
  for(let i=0;i<raw.length;i++){
   const last=kept.at(-1)!;
   if(i>0&&raw[i-1].end>last.end+.03)continue; // no discarded speech beyond the retained native prefix
   const start=count===prefix.length&&nativeWordStart&&normal(nativeWordStart.text)===normal(tokens[count])&&nativeWordStart.start>=last.end-.03&&raw[i].start<=nativeWordStart.start&&nativeWordStart.start<raw[i].end?nativeWordStart.start:raw[i].start;
   if(start<last.end-.03)continue;
   const first=normal(raw[i].text),expected=normal(remaining[0]);
   if(!expected.startsWith(first)&&!expected.startsWith(unitAlternative(first)??'\0')&&!/^\d/u.test(first)&&!/^\d/u.test(expected))continue;
   try{
    const suffix=raw.slice(i).map((word,index)=>index===0?{...word,start}:word);
    const measured=punctuateSpeechWordAnchors(remaining,coalesceSpeechWordAnchors(remaining,reviewedAsrSpellings(remaining.join(' '),suffix,reportedTranscript),seconds));
    if(nativeWordStart){
     // Backing off earlier native words must not forget a known onset of the
     // incomplete word. Its measured ASR interval must still contain that
     // native onset; use that actual anchor, never an interpolated boundary.
     const index=prefix.length-count,word=measured[index];
     if(!word||normal(word.text)!==normal(nativeWordStart.text)||word.start>nativeWordStart.start||word.end<=nativeWordStart.start
       ||index>0&&nativeWordStart.start<measured[index-1].end-.03)continue;
     measured[index]={...word,start:nativeWordStart.start};
    }
    matches.push(measured);
   }catch{/* not an exact, complete measured suffix */}
  }
  if(matches.length>1)break;
  if(matches.length===1)return {words:[...kept,...matches[0]],timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
 }
 throw new TgEditorialError('Il tratto da riallineare non ha un riscontro ASR completo e univoco: nessuna riscrittura automatica');
}
