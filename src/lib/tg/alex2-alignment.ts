import 'server-only';
import {connectAlex2} from './alex2-connection';
import {createHash} from 'node:crypto';
import {readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {PCM_TERMINAL_SOURCE} from './speech-plan';
import {type elevenLabsSpeechPcm,openAiSpeechWordTimings,OpenAiSpeechError,OPENAI_SPEECH_ALIGNMENT_MAX_SECONDS} from '@conclavia/avatar-kit/speech/server';
import {coalesceSpeechWordAnchors,punctuateSpeechWordAnchors,italianIntegerWords,measuredTerminalRecovery,SPEECH_SAMPLE_RATE,type SpeechWord} from '@conclavia/avatar-kit/speech';
import {TgEditorialError} from './editorial';
import {wave} from './wave';
import {localTerminalProof} from './alex2-local-terminal';
import {NEWS_SEPARATOR} from './news-separator-policy';
import {ProviderHttpError} from '../podcast/provider-failure';

/** Consume the adapter's single recording and retain the actual source of
 * the final clock. The measured pause changes no samples or earlier words. */
export function nativeAlex2Take(recorded:Awaited<ReturnType<typeof elevenLabsSpeechPcm>>){
 const pcm=Buffer.from(recorded.pcm),words=recorded.words,measurement=recorded.terminalMeasurement;
 if(!measurement)return {pcm,words,timingSource:'elevenlabs-native-characters' as const};
 return {pcm,words,timingSource:PCM_TERMINAL_SOURCE,
  recovery:{...measurement,sourcePcmSha256:createHash('sha256').update(pcm).digest('hex')}} as const;
}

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
/** A confirmed timing failure permits the existing one same-copy replacement.
 * Historical name retained for callers; never used for uncertain requests. */
export class Alex2TerminalRecoveryError extends TgEditorialError {}
/** A persisted, bound narrow response supplied no usable final measurement.
 * Only the original alignment entry may continue to its existing full-ASR port. */
class Alex2TargetedUnmeasuredError extends TgEditorialError {}
class UnconfirmedTarget extends TgEditorialError {
 constructor(message:string,readonly binding:string){super(message);}
}

const sameTranscript=(expected:string,actual:string)=>normal(expected)===normal(actual)
 &&JSON.stringify(numberSpans(expected))===JSON.stringify(numberSpans(actual));
/** Only confirmed, identical spoken copy can turn an unusable clock into a
 * bounded retake. A changed word/number or an absent receipt stays distinct. */
function confirmedAsrCopy(body:string|undefined,text:string){
 if(!body)return false;
 try{
  const data=JSON.parse(body);
  return typeof data.text==='string'&&sameTranscript(text,data.text)&&Array.isArray(data.words)&&data.words.length>0
   &&data.words.every((word:{word?:unknown})=>word&&typeof word.word==='string'&&word.word.trim())
   &&sameTranscript(text,data.words.map((word:{word:string})=>word.word).join(' '));
 }catch{return false;}
}

function terminalPercentageReported(tokens:string[],transcript:unknown){
 if(typeof transcript!=='string'||tokens.length<6||normal(tokens.at(-1)!)!=='cento'||normal(tokens.at(-2)!)!=='per')return false;
 const amount=tokens.at(-3)!;
 if(!/^[+-]?\d+(?:[.,]\d+)*$/u.test(amount))return false;
 const match=/([+-]?\d+(?:[.,]\d+)*)\s*%[.!?]?\s*$/u.exec(transcript);
 // This equivalence authorises a new measurement, never a timed expansion of %.
 return !!match&&numberKey(match[1])===numberKey(amount)
  &&normal(transcript.slice(0,match.index)).endsWith(normal(tokens.slice(-6,-3).join(' ')));
}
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
const pcmFrame=Math.round(SPEECH_SAMPLE_RATE*.005);
function frameEnergy(pcm:Buffer,from:number){
 let power=0,peak=0;
 for(let i=from;i<from+pcmFrame;i++){
  const sample=pcm.readInt16LE(i*2)/32768;power+=sample*sample;peak=Math.max(peak,Math.abs(sample));
 }
 return {rms:Math.sqrt(power/pcmFrame),peak};
}

/** Recover an absent terminal end only from a measured quiet tail. The ASR
 * recognition point must lie within the final spoken interval. */
function terminalPcmEnd(pcm:Buffer,onset:number,asrPoint:number){
 if(asrPoint<onset)return;
 const rate=SPEECH_SAMPLE_RATE,frame=pcmFrame,sampleCount=pcm.length/2;
 let end=sampleCount;
 while(end-frame>=Math.ceil(onset*rate)){
  const {rms,peak}=frameEnergy(pcm,end-frame);
  if(rms>NEWS_SEPARATOR.quietRms||peak>NEWS_SEPARATOR.quietPeak)break;
  end-=frame;
 }
 if(sampleCount-end>=rate*.12&&end/rate>asrPoint&&end-Math.ceil(onset*rate)>=frame)return end/rate;
}

/** A short click may follow a long measured pause. Only cut inside
 * silence, leaving at least 400 ms of quiet beyond the last word. */
function confirmedTail(pcm:Buffer,nativeStart:number,asrEnd:number){
 const rate=SPEECH_SAMPLE_RATE;
 let keepSamples=pcm.length/2,end=terminalPcmEnd(pcm,nativeStart,asrEnd);
 const quietEnd=keepSamples-Math.round(rate*.03);
 if(end===undefined&&quietEnd>rate*(asrEnd+.4)){
  const beforeClick=terminalPcmEnd(pcm.subarray(0,quietEnd*2),nativeStart,asrEnd);
  if(beforeClick!==undefined&&quietEnd/rate-beforeClick>=.4){
   end=beforeClick;
   keepSamples=quietEnd;
  }
 }
 if(end!==undefined&&end-asrEnd<=.2)return {end,keepSamples};
}

/** The narrow ASR can place the word boundary inside the last syllables.
 * Keep the native onset only if its preceding word is certified by both
 * clocks, the boundary is voiced throughout and the end is audible in PCM. */
function lateTerminalBoundary(pcm:Buffer,prefix:SpeechWord[],token:string,nativeStart:number,
 offsetSamples:number,words:SpeechWord[],transcript:string){
 const rate=SPEECH_SAMPLE_RATE,offset=offsetSamples/rate,seconds=(pcm.length/2-offsetSamples)/rate;
 const last=words.at(-1),prior=words.at(-2),previous=prefix.at(-1);
 if(!last||!prior||!previous||prefix.length<4||pcm.length%2||!/^\p{L}+[.!?]?$/u.test(token)
   ||words.some((w,i)=>!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0
    ||w.end<=w.start||w.end>seconds||i>0&&w.start<words[i-1].end))return;
 const asrStart=offset+last.start,asrEnd=offset+last.end;
 if(asrStart<=nativeStart||Math.round((asrStart-nativeStart)*rate)>Math.round(rate*.08)
   ||prior.end!==last.start||offset+prior.start>previous.start||previous.end>nativeStart
   ||last.end-last.start<.1)return;
 // Require all four native context words, allowing an apostrophe split and
 // at most the immediately preceding word if actually inside the short clip.
 const literal=(text:string)=>text.normalize('NFC').toLowerCase().replace(/['’]/gu,' ').replace(/[.!?]$/u,'').trim();
 const literalWords=words.map(w=>literal(w.text));
 const target=literal(token);
 if(literalWords.at(-1)!==target||literalWords.at(-2)!==literal(previous.text)
   ||literalWords.filter(w=>w===target).length!==1||literalWords.join(' ')!==literal(transcript))return;
 const matches=(count:number)=>literal([...prefix.slice(-count).map(w=>w.text),token].join(' '))===literal(transcript);
 const lead=prefix.at(-5);
 if(!matches(4)&&!(lead&&lead.start>=offset-1/rate&&matches(5)))return;
 const tail=confirmedTail(pcm,nativeStart,asrEnd);
 if(!tail)return;
 // Do not bridge a silent onset or a separate sound after the ASR word.
 let silence=0,voiced=0;
 for(let at=Math.ceil(nativeStart*rate);at+pcmFrame<=tail.end*rate;at+=pcmFrame){
  const {rms,peak}=frameEnergy(pcm,at);
  const signal=rms>NEWS_SEPARATOR.quietRms&&peak>NEWS_SEPARATOR.quietPeak;
  if(at<asrStart*rate&&!signal)return;
  if(signal&&at>=asrStart*rate&&at+pcmFrame<=asrEnd*rate)voiced+=pcmFrame;
  silence=rms<=NEWS_SEPARATOR.quietRms&&peak<=NEWS_SEPARATOR.quietPeak?silence+pcmFrame:0;
  if(silence>=rate*.04)return;
 }
 if(voiced<rate*.04)return;
 return {word:{text:token,start:nativeStart,end:tail.end},keepSamples:tail.keepSamples};
}

/** Match the exact last token and its context across provider word boundaries. */
function terminalAsrSpan(words:SpeechWord[],context:string[],token:string){
 const range=/^(\d{4})[-–](\d{4})[.!?]?$/u.exec(token);
 let first=words.length;
 let firstYear:SpeechWord|undefined;
 if(range){
  const [from,year,to,last]=words.slice(-4);
  if(words.length<4||Number(range[1])>=Number(range[2])||normal(from.text)!=='dal'||year.text.trim()!==range[1]
    ||normal(to.text)!=='al'||last.text.trim()!==range[2])return;
  first-=4;firstYear=year;
 }else{
  if(!/^[\p{L}]+(?:['’][\p{L}]+)*[.!?]?$/u.test(token))return;
  const expected=normal(token);
  let actual='';
  while(first>0&&actual.length<expected.length)actual=normal(words[--first].text)+actual;
  if(actual!==expected)return;
 }
 let preceding=first;
 for(const token of [...context].reverse()){
  const expected=normal(token);
  if(!expected)return;
  const end=preceding;
  let actual='';
  while(preceding>0&&actual.length<expected.length)actual=normal(words[--preceding].text)+actual;
  if(actual!==expected)return;
  if(/\d/u.test(token)&&JSON.stringify(numberSpans(token))!==JSON.stringify(numberSpans(words.slice(preceding,end).map(word=>word.text).join(' '))))return;
 }
 const terminal=words.slice(first);
 return {first:terminal[0],firstIndex:first,last:terminal.at(-1)!,firstYear,preceding,prior:words[first-1]};
}

async function asrBody(response:Response){
 if(!response.body)throw new OpenAiSpeechError(response.ok?502:response.status,'timing');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
 try{for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.length;if(bytes>500000)throw new OpenAiSpeechError(response.ok?502:response.status,'timing');chunks.push(next.value);}}
 finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
 return Buffer.concat(chunks).toString();
}

async function definitiveAsrRefusal(response:Response){
 try{
  const error=JSON.parse(await asrBody(response))?.error,code=error?.code??error?.type;
  if(code==='rate_limit_exceeded'||code==='insufficient_quota')
   return new ProviderHttpError('OpenAI ASR',response.status,{error:{code}},response.headers.get('retry-after'));
 }catch{/* An unrecognized response leaves the original attempt marker in place. */}
}

/** One independent narrow transcription of the same audio. The caller proves
 * eligibility; the receipt is persisted before its measurements are used. */
async function targetedTerminalWord(file:string,pcm:Buffer,prefix:SpeechWord[],token:string,signal:AbortSignal,nativeStart?:number,version?:3,automatic=false){
 const rate=SPEECH_SAMPLE_RATE,context=prefix.slice(nativeStart===undefined||version===3?-4:-1).map(word=>word.text);
 const offsetSamples=nativeStart===undefined?Math.floor((prefix.at(-4)?.start??0)*rate)
  :Math.round(Math.max(0,prefix.at(version===3?-4:-1)!.start-.08)*rate);
 const audio=pcm.subarray(offsetSamples*2),offset=offsetSamples/rate,seconds=audio.length/(rate*2);
 if(seconds<=0||seconds>15)return;
 const plan=nativeStart===undefined?{version:1,offsetSamples,context,token}:{version:version??2,offsetSamples,context,token,nativeStart,prefixEnd:prefix.at(-1)!.end};
 const binding=createHash('sha256').update(JSON.stringify(plan)).update(pcm).digest('hex');
 const suffix=version===3?'.asr-targeted-v3':'.asr-targeted';
 const receiptFile=file+suffix+'-response.json',attemptFile=file+suffix+'-attempt.json';
 const saved=await readFile(receiptFile,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 let body:string|undefined;
 let receiptPersisted=false;
 let refusal:ProviderHttpError|undefined;
 if(saved!==undefined){
  const receipt=JSON.parse(saved);
  if(receipt?.binding!==binding||typeof receipt.body!=='string')throw new TgEditorialError('Riscontro ASR mirato non corrispondente al take');
  body=receipt.body;
  receiptPersisted=true;
 }else{
  signal.throwIfAborted();
  try{await writeFile(attemptFile,JSON.stringify({binding,startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});}
  catch(error){
   if((error as NodeJS.ErrnoException).code==='EEXIST'){
    throw new UnconfirmedTarget('Misurazione finale già inviata con esito incerto: nessun nuovo addebito o registrazione sostitutiva',binding);
   }throw error;
  }
 }
 try{
  const words=await openAiSpeechWordTimings({wave:wave(audio),transcript:'Trascrivi fedelmente il parlato italiano.',language:'it',signal},{fetcher:async(input,init)=>{
   if(body!==undefined)return new Response(body,{headers:{'Content-Type':'application/json'}});
   const response=await connectAlex2(input,init,automatic);
   if(response.status===429){
    refusal=await definitiveAsrRefusal(response);
    return new Response(null,{status:429});
   }
   if(!response.ok)return response;
   body=await asrBody(response);
   await writeFile(receiptFile+'.partial',JSON.stringify({binding,...(nativeStart===undefined?{}:{plan}),body}),{mode:0o600});
   await rename(receiptFile+'.partial',receiptFile);
   receiptPersisted=true;
   return new Response(body,{headers:{'Content-Type':'application/json'}});
  }}).catch(error=>{
   // The general ASR adapter can reject the clock of the already certified
   // context. The target validator below checks the raw, persisted response
   // itself; no discarded context clock is ever returned as a new anchor.
   if(!(error instanceof OpenAiSpeechError)||error.stage!=='timing'||!body||!receiptPersisted)throw error;
   try{
    const data=JSON.parse(body);
    if(!Array.isArray(data.words)||!data.words.length||data.words.length>5000
     ||data.words.some((word:{word?:unknown})=>!word||typeof word.word!=='string'||!word.word.trim()))throw error;
    return data.words.map((word:{word:string;start:unknown;end:unknown})=>({text:word.word,
     start:typeof word.start==='number'?word.start:NaN,end:typeof word.end==='number'?word.end:NaN})) as SpeechWord[];
   }catch{throw error;}
  });
  if(nativeStart!==undefined){
   const transcript=JSON.parse(body??'null')?.text;
   const input={pcm,sampleRate:rate,offsetSamples,context,
    precedingContext:prefix.slice(0,-context.length).map(word=>word.text),token,nativeStart,prefixEnd:prefix.at(-1)!.end,words,transcript,quietRms:NEWS_SEPARATOR.quietRms,quietPeak:NEWS_SEPARATOR.quietPeak};
   let measured=typeof transcript==='string'?measuredTerminalRecovery(input):undefined;
   // A clip can start on a preposition that ASR omits. Its native
   // timing is already complete. Require the other three anchors verbatim,
   // an exact target, the same PCM binding and a measured quiet tail.
   if(!measured&&version===3&&context.length===4&&/^(di|da|a|in|su|per|con|tra|fra|contro)$/iu.test(context[0])
     &&words.length===4&&words[0].start===0&&typeof transcript==='string'
     &&sameTranscript([...context.slice(1),token].join(' '),transcript)
     &&words.every((w,i)=>sameTranscript(i===3?token:context[i+1],w.text))){
    const match=measuredTerminalRecovery({...input,context:context.slice(1),precedingContext:[]});
    if(match){
     const tail=confirmedTail(pcm,nativeStart,match.word.end);
     if(tail)measured={...match,keepSamples:tail.keepSamples,word:{...match.word,end:tail.end}};
    }
   }
   if(!measured&&version===3&&typeof transcript==='string'){
    measured=lateTerminalBoundary(pcm,prefix,token,nativeStart,offsetSamples,words,transcript);
   }
   const receiptSha256=createHash('sha256').update(body??'').digest('hex');
   if(!measured)return {unmeasured:true as const,receiptSha256};
   const derived=pcm.subarray(0,measured.keepSamples*2);
   return {word:measured.word,pcm:derived,recovery:{version:1,plan,receiptSha256,sourcePcmSha256:createHash('sha256').update(pcm).digest('hex'),derivedPcmSha256:createHash('sha256').update(derived).digest('hex'),keepSamples:measured.keepSamples,quiet:measured.quiet}};
  }
  const span=terminalAsrSpan(words,context,token);
  // Context text still has to match the certified native prefix. Its ASR clock
  // is redundant: validate only the new target instead of special-casing one
  // zero-duration predecessor and rejecting the next harmless variation.
  const leading=span?words.slice(0,span.preceding).map(word=>word.text).join(' '):'';
  const preceding=prefix.slice(0,-context.length);
  const knownLeading=!leading||preceding.some((_,i)=>sameTranscript(preceding.slice(i).map(word=>word.text).join(' '),leading));
  const measured=span?words.slice(span.firstIndex):[];
  if(!span||!knownLeading
    ||!measured.every((word,i)=>Number.isFinite(word.start)&&Number.isFinite(word.end)&&word.start>=0
     &&word.end>word.start&&word.end<=seconds&&(i===0||word.start>=measured[i-1].end)))
   return receiptPersisted?{unmeasured:true as const,receiptSha256:createHash('sha256').update(body??'').digest('hex')}:undefined;
  const transcript=JSON.parse(body??'null')?.text;
  if(typeof transcript!=='string'||normal(transcript)!==words.map(word=>normal(word.text)).join(''))
   return receiptPersisted?{unmeasured:true as const,receiptSha256:createHash('sha256').update(body??'').digest('hex')}:undefined;
  const start=(span.firstYear??span.first).start+offset,end=span.last.end+offset;
  if(start>=prefix.at(-1)!.end&&end>start&&end<=pcm.length/(rate*2))return {word:{text:token,start,end}};
  return receiptPersisted?{unmeasured:true as const,receiptSha256:createHash('sha256').update(body??'').digest('hex')}:undefined;
 }catch(error){
  if(refusal&&error instanceof OpenAiSpeechError&&error.status===429){
   await unlink(attemptFile);
   throw refusal;
  }
  signal.throwIfAborted();
  if(!(error instanceof OpenAiSpeechError))throw error;
  if(body!==undefined&&receiptPersisted)return {unmeasured:true as const,receiptSha256:createHash('sha256').update(body).digest('hex')};
  throw new UnconfirmedTarget('Misurazione finale senza risposta confermata: tentativo conservato, nessun nuovo addebito o registrazione sostitutiva',binding);
 }
}

/** A complete native prefix and final onset have an independently bound
 * narrow receipt. No full ASR, recursive replacement or clock transplantation. */
export async function recoverAlex2Terminal(file:string,texts:string[],pcm:Buffer,signal:AbortSignal,nativePrefix:SpeechWord[],onset:{text:string;start:number},extendedNativeContext=false,allowLocalProof=false){
 const tokens=texts.join(' ').match(/\S+/gu)??[],seconds=pcm.length/(SPEECH_SAMPLE_RATE*2);
 if(!nativePrefix.length||!Number.isFinite(onset.start)||nativePrefix.length!==tokens.length-1||nativePrefix.some((w,i)=>normal(w.text)!==normal(tokens[i]))
   ||normal(onset.text)!==normal(tokens.at(-1)??'')||onset.start<nativePrefix.at(-1)!.end||onset.start>=seconds)
  throw new TgEditorialError('Recupero finale senza prefisso e attacco nativi completi: nessuna nuova sintesi');
 const prefix=punctuateSpeechWordAnchors([tokens.slice(0,-1).join(' ')],coalesceSpeechWordAnchors([tokens.slice(0,-1).join(' ')],nativePrefix,seconds));
 const contextOffset=prefix.length>=4?Math.round(Math.max(0,prefix.at(-4)!.start-.08)*SPEECH_SAMPLE_RATE):0;
 const extendedContext=extendedNativeContext&&prefix.length>=4&&seconds-contextOffset/SPEECH_SAMPLE_RATE>0&&seconds-contextOffset/SPEECH_SAMPLE_RATE<=15;
 const legacyReceipt=await readFile(file+'.asr-targeted-response.json','utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 const legacyAttempt=await readFile(file+'.asr-targeted-attempt.json','utf8').catch(error=>{if(error.code!=='ENOENT')throw error;});
 // Existing v2 success wins. An uncertain v2 keeps its exclusive marker and
 // stops here; only a completed, bound but unmeasured result can reach v3.
 if(legacyReceipt!==undefined||legacyAttempt!==undefined||!extendedContext){
  const targeted=await targetedTerminalWord(file,pcm,prefix,tokens.at(-1)!,signal,onset.start,undefined,extendedNativeContext);
  if(targeted?.word)return {words:[...prefix,targeted.word],pcm:targeted.pcm??pcm,recovery:targeted.recovery,timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
  if(!targeted||!('unmeasured'in targeted)||!extendedContext){
   if(extendedNativeContext&&targeted&&'unmeasured'in targeted)throw new Alex2TargetedUnmeasuredError('Misurazione finale conclusa ma non utilizzabile: ricevuta conservata');
   throw new TgEditorialError('Recupero della parola finale esaurito: ricevute conservate, nessuna ulteriore sintesi automatica');
  }
 }
 // A fresh eligible take starts with context, rather than first submitting a
 // subsecond fragment. The distinct v3 plan/receipt never replaces v2 or full ASR.
 let targeted;
 try { targeted=await targetedTerminalWord(file,pcm,prefix,tokens.at(-1)!,signal,onset.start,3,extendedNativeContext); }
 catch(error){
  if(!allowLocalProof || !(error instanceof UnconfirmedTarget))throw error;
  signal.throwIfAborted();
  const end=terminalPcmEnd(pcm,onset.start,onset.start);
  if(end===undefined)throw error;
  const local=await localTerminalProof(file,error.binding,pcm,prefix,tokens.at(-1)!,onset.start,end,signal)
   .catch(()=>{signal.throwIfAborted();return undefined;});
  if(!local)throw error;
  return {words:[...prefix,local.word],pcm,recovery:local.recovery,
   timingSource:'elevenlabs-native-characters+local-whisper-verified-tail' as const};
 }
 if(targeted?.word)return {words:[...prefix,targeted.word],pcm:targeted.pcm??pcm,recovery:targeted.recovery,timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
 if(extendedNativeContext&&targeted&&'unmeasured'in targeted)throw new Alex2TargetedUnmeasuredError('Misurazione finale conclusa ma non utilizzabile: ricevuta conservata');
 throw new TgEditorialError('Recupero della parola finale esaurito: ricevute conservate, nessuna ulteriore sintesi automatica');
}
export async function alignAlex2Pcm(file:string,texts:string[],pcm:Buffer,signal:AbortSignal,nativePrefix:SpeechWord[]=[],nativeWordStart?:{text:string;start:number},recoverFinalOnset=false,retryRefusedVoice=false,allowLocalProof=false):Promise<{words:SpeechWord[];pcm?:Buffer;recovery?:unknown;timingSource:'elevenlabs-native-characters'|'whisper-1-verified-anchors'|'elevenlabs-native-characters+whisper-1-verified-anchors'|'elevenlabs-native-characters+local-whisper-verified-tail'}>{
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
 let raw:SpeechWord[]|undefined,savedResponse:string|undefined,status:number|undefined,refusal:ProviderHttpError|undefined;
 // The provider receipt is authoritative. Reparse it with the current adapter
 // instead of retaining a lossy derived cache that discarded a measured token.
 try{savedResponse=await readFile(file+'.asr-response.json','utf8');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new TgEditorialError('Risposta ASR conservata non leggibile');}
 if(!savedResponse)try{raw=JSON.parse(await readFile(file+'.asr.json','utf8'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw new TgEditorialError('Riscontro ASR non leggibile');}
 // Reuse every completed full receipt first. With only the final native end
 // missing, measure its existing narrow clip before submitting a full take.
 // Its separate marker never clears or repeats an uncertain full-ASR request.
 const clipSeconds=prefix.length?seconds-Math.round(Math.max(0,prefix.at(-1)!.start-.08)*SPEECH_SAMPLE_RATE)/SPEECH_SAMPLE_RATE:Infinity;
 if(!raw&&!savedResponse&&retryRefusedVoice&&recoverFinalOnset&&prefix.length>0&&prefix.length===tokens.length-1&&nativeWordStart
  &&Number.isFinite(nativeWordStart.start)&&normal(nativeWordStart.text)===normal(tokens.at(-1)??'')
  &&nativeWordStart.start>=prefix.at(-1)!.end&&nativeWordStart.start<seconds&&clipSeconds>0&&clipSeconds<=15)
  try{return await recoverAlex2Terminal(file,texts,pcm,signal,prefix,nativeWordStart,true,allowLocalProof);}
  catch(error){if(!(error instanceof Alex2TargetedUnmeasuredError))throw error;}
 if(!raw){
  if(!savedResponse){
   try{await writeFile(file+'.asr-attempt.json',JSON.stringify({startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});}
   catch{throw new TgEditorialError('Allineamento già richiesto con esito incerto: nessun nuovo addebito automatico');}
  }
  try{
   raw=await openAiSpeechWordTimings({wave:wave(pcm),transcript:texts.join(' '),language:'it',signal},{fetcher:async(input,init)=>{
    if(savedResponse){status=200;return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});}
    const response=await connectAlex2(input,init,retryRefusedVoice);status=response.status;
    if(retryRefusedVoice&&status===429){
     refusal=await definitiveAsrRefusal(response);
     return new Response(null,{status});
    }
    if(!response.ok)return response;
    savedResponse=await asrBody(response);
    await writeFile(file+'.asr-response.json.partial',savedResponse,{mode:0o600});await rename(file+'.asr-response.json.partial',file+'.asr-response.json');
    return new Response(savedResponse,{headers:{'Content-Type':'application/json'}});
   }});
  }catch(error){
   if(refusal&&error instanceof OpenAiSpeechError&&error.status===429){
    // The provider refused this request before alignment. Keep the saved voice
    // take and let the existing worker policy decide when to retry.
    await unlink(file+'.asr-attempt.json');
    throw refusal;
   }
   // A malformed ASR prefix must not invalidate an independently certified
   // native prefix. The adapter still REJECTS the response, exposing only its
   // measured ordered suffix. The exact/unambiguous merge below must prove
   // that native anchors cover every preceding script word; otherwise stop.
   if(error instanceof OpenAiSpeechError&&prefix.length&&error.alignedSuffix?.length)raw=error.alignedSuffix;
   else if(error instanceof OpenAiSpeechError){
    if(retryRefusedVoice&&recoverFinalOnset&&confirmedAsrCopy(savedResponse,texts.join(' ')))
     throw new Alex2TerminalRecoveryError('Misure ASR concluse ma inutilizzabili: ammessa una sola registrazione sostitutiva identica');
    throw new TgEditorialError(`Riallineamento Alex 2 non completato: HTTP ${status??'non ricevuto'}, fase ${error.stage}, adapter ${error.status}; risposta ${savedResponse?'conservata':'non disponibile'}, nessuna nuova sintesi`);
   }
   else throw error;
  }
  await writeFile(file+'.asr.json.partial',JSON.stringify(raw),{mode:0o600});await rename(file+'.asr.json.partial',file+'.asr.json');
 }
 const reportedTranscript=savedResponse?JSON.parse(savedResponse).text:undefined;
 if(!prefix.length){
  try{
   const reviewed=reviewedAsrSpellings(texts.join(' '),raw,reportedTranscript);
   return {words:punctuateSpeechWordAnchors(texts,coalesceSpeechWordAnchors(texts,reviewed,seconds)),timingSource:'whisper-1-verified-anchors' as const};
  }catch(error){
   if(retryRefusedVoice&&recoverFinalOnset&&confirmedAsrCopy(savedResponse,texts.join(' ')))
    throw new Alex2TerminalRecoveryError('Misure ASR concluse ma inutilizzabili: ammessa una sola registrazione sostitutiva identica');
   throw error;
  }
 }
 const lastToken=tokens.at(-1)!,matchedTerminal=recoverFinalOnset&&savedResponse&&prefix.length===tokens.length-1&&tokens.length>=4
   ?terminalAsrSpan(raw,tokens.slice(-4,-1),lastToken):undefined;
 // Reconcile only the last word when the exact ASR tail matches the script.
 if(recoverFinalOnset&&savedResponse&&nativeWordStart&&prefix.length===tokens.length-1&&tokens.length>=4&&raw.length>=4){
  const word=tokens.at(-1)!,last=raw.at(-1)!,start=nativeWordStart.start;
  if(matchedTerminal?.firstYear&&nativeWordStart.text===word&&start>=prefix.at(-1)!.end
   &&matchedTerminal.first.start<=start&&start<matchedTerminal.firstYear.end&&last.end>last.start&&last.end<=seconds){
   return {words:[...prefix,{text:word,start,end:last.end}],timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
  }
  const boundary=raw.slice(-4).map(anchor=>normal(anchor.text));
  if(normal(nativeWordStart.text)===normal(word)&&boundary.every((value,i)=>value===normal(tokens[tokens.length-4+i]))&&start>=prefix.at(-1)!.end){
   const onsetGap=last.start-start;
   let end: number | undefined;
   if(last.end===last.start)end=terminalPcmEnd(pcm,start,last.start);
   else if(last.end>start&&last.end<=seconds){
    if(Math.abs(onsetGap)<=.04)end=last.end;
    // A slightly later ASR onset can also cut into the phoneme at the end.
    // Require a measured quiet tail after the ASR end in that case.
    else if(onsetGap>0&&onsetGap<=.06&&/^\p{L}+[.!?]?$/u.test(word))end=terminalPcmEnd(pcm,start,last.end);
   }
   if(end!==undefined)return {words:[...prefix,{text:word,start,end}],timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
   // When the native tail overruns the PCM and places the last word
   // just after its verified ASR end, let the exact suffix matcher
   // locate an earlier measured boundary without keeping that onset.
   if(last.end>last.start&&last.end<=seconds&&start>=last.end&&start-last.end<=.08)nativeWordStart=undefined;
  }
  if(matchedTerminal&&!matchedTerminal.firstYear&&nativeWordStart&&normal(nativeWordStart.text)===normal(word)&&start>=prefix.at(-1)!.end){
   const {first,last,prior}=matchedTerminal;
   const overlaps=start>=first.start&&start<first.end;
   const abuts=prior&&start>=prior.start&&start<prior.end&&prior.end===first.start;
   const acousticEnd=abuts?terminalPcmEnd(pcm,start,first.start):undefined;
   if((overlaps||acousticEnd!==undefined)&&last.end>last.start&&last.end<=seconds)
    return {words:[...prefix,{text:word,start,end:Math.max(last.end,acousticEnd??0)}],timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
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
 const literal=matchedTerminal&&typeof reportedTranscript==='string'
   &&normal(reportedTranscript).endsWith(raw.slice(matchedTerminal.preceding).map(word=>normal(word.text)).join(''));
 const percentage=recoverFinalOnset&&nativeWordStart&&prefix.length===tokens.length-1
  &&normal(nativeWordStart.text)===normal(lastToken)&&nativeWordStart.start>=prefix.at(-1)!.end&&nativeWordStart.start<seconds
  &&terminalPercentageReported(tokens,reportedTranscript);
 if(retryRefusedVoice&&(literal||percentage)){
  const targeted=await targetedTerminalWord(file,pcm,prefix,lastToken,signal,percentage&&!literal?nativeWordStart!.start:undefined,undefined,retryRefusedVoice);
  if(targeted?.word)return {words:[...prefix,targeted.word],pcm:targeted.pcm??pcm,recovery:targeted.recovery,timingSource:'elevenlabs-native-characters+whisper-1-verified-anchors' as const};
  if(targeted&&'unmeasured'in targeted)throw new Alex2TerminalRecoveryError('La misurazione finale è conclusa ma inutilizzabile: ammessa una sola registrazione sostitutiva identica');
 }
 if(retryRefusedVoice&&recoverFinalOnset&&confirmedAsrCopy(savedResponse,texts.join(' ')))
  throw new Alex2TerminalRecoveryError('Misure ASR concluse ma inutilizzabili: ammessa una sola registrazione sostitutiva identica');
 throw new TgEditorialError('Il tratto da riallineare non ha un riscontro ASR completo e univoco: nessuna riscrittura automatica');
}
