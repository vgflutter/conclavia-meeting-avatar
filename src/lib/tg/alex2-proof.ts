import 'server-only';
import {PCM_TERMINAL_SOURCE} from './speech-plan';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { alex2Config, alex2ConfigDigest } from './alex2-config';
import {measureTerminalPause,punctuateSpeechWordAnchors,type SpeechWord} from '@conclavia/avatar-kit/speech';

/** Bind a replayed terminal boundary to the exact PCM, including replacements.
 * A receipt from an interrupted or different recording is insufficient. */
export function verifiedPcmEnd(pcm:Buffer,words:SpeechWord[],recovery:unknown){
  if(!recovery||typeof recovery!=='object'||words.length<2)return false;
  const proof='terminal' in recovery?recovery.terminal:recovery;
  if(!proof||typeof proof!=='object'||!('nativeEnd' in proof)||typeof proof.nativeEnd!=='number')return false;
  const word=words.at(-1)!;
  const measured=measureTerminalPause(pcm,words.at(-2)!,{...word,end:proof.nativeEnd});
  if(!measured||measured.word.end!==word.end)return false;
  const record=proof as Record<string,unknown>;
  return record.method===measured.method&&record.sourcePcmSha256===createHash('sha256').update(pcm).digest('hex')
    &&record.quietFromSample===measured.quietFromSample&&record.quietToSample===measured.quietToSample
    &&record.trailingSamples===measured.trailingSamples&&JSON.stringify(record.word)===JSON.stringify(word);
}

export const ALEX2_PROBE_TEXT='Ciao, questo è Conclavia Daily. Le notizie contano quando le capiamo. Scrivici nei commenti cosa vuoi approfondire: partiamo dalle tue domande.';
export const alex2ProofDirectory=(env:Record<string,string|undefined>=process.env)=>path.resolve(env.TG_ARTIFACT_DIR||'.tg-artifacts','.alex2-voice-proof');
/** A configured key is not proof of synthesis. This checks the private receipt
 * and actual bounded audio, without exposing IDs, account data or credentials. */
export function alex2SynthesisVerified(env:Record<string,string|undefined>=process.env,now=Date.now()) {
  try {
    const config=alex2Config(env),directory=alex2ProofDirectory(env),file=path.join(directory,'proof.json'),audio=path.join(directory,'take.wav');
    if(statSync(file).size>100000||statSync(audio).size>24000*2*60+44)return false;
    const proof=JSON.parse(readFileSync(file,'utf8')),time=Date.parse(proof.checkedAt),bytes=readFileSync(audio),tokens=ALEX2_PROBE_TEXT.split(/\s+/u);
    const seconds=(bytes.length-44)/48000;
    let power=0,peak=0,clipped=0;
    for(let i=44;i+1<bytes.length;i+=2){const sample=Math.abs(bytes.readInt16LE(i)/32768);power+=sample*sample;peak=Math.max(peak,sample);if(sample>.995)clipped++;}
    const count=(bytes.length-44)/2;
    const legacy=proof.version===1&&proof.text===ALEX2_PROBE_TEXT&&proof.words?.length===tokens.length;
    const measured=proof.version===2&&typeof proof.text==='string'&&proof.text.length>0&&proof.text.length<=4000&&['elevenlabs-native-characters','whisper-1-verified-anchors','elevenlabs-native-characters+whisper-1-verified-anchors',PCM_TERMINAL_SOURCE].includes(proof.alignmentSource);
    if(!legacy&&!measured)return false;
    if(proof.alignmentSource===PCM_TERMINAL_SOURCE&&!verifiedPcmEnd(bytes.subarray(44),proof.words,proof.recovery))return false;
    punctuateSpeechWordAnchors([proof.text],proof.words);
    return proof.configSha256===alex2ConfigDigest(config)
      &&bytes.length>2444&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.readUInt32LE(24)===24000
      &&Number.isInteger(count)&&Math.sqrt(power/count)>.004&&peak>.02&&clipped/count<.001
      &&Math.abs(proof.seconds-seconds)<1/24000&&proof.audioSha256===createHash('sha256').update(bytes).digest('hex')
      &&Array.isArray(proof.words)&&proof.words.length>0
      &&proof.words.every((w:{text:string;start:number;end:number},i:number)=>(!legacy||w.text===tokens[i])&&Number.isFinite(w.start)&&Number.isFinite(w.end)
        &&w.start>=0&&w.end>w.start&&w.end<=seconds+.02&&(!i||w.start>=proof.words[i-1].end-.03))
      &&Number.isFinite(time)&&time<=now&&now-time<7*86400000;
  } catch { return false; }
}
