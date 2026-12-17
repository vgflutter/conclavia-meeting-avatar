import 'server-only';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { italianIntegerWords, measuredTerminalRecovery, SPEECH_SAMPLE_RATE as rate, type SpeechWord } from '@conclavia/avatar-kit/speech';
import { NEWS_SEPARATOR } from './news-separator-policy';

type Recognition = { name:string; sha256:string; text:string; words:(SpeechWord & {probability:number})[] };
const sha = (data:Buffer|string) => createHash('sha256').update(data).digest('hex');
const key = (s:string) => s.normalize('NFC').trim().toLowerCase().replace(/[.,!?;:]$/u,'');

// An Italian number may be spelled out in the certified context and written as
// digits by both local recognizers. Never expand a number into a new clock.
function sameContext(expected:string, recognized:string) {
  const a=key(expected), b=key(recognized);
  return a===b || (/^[1-9]\d{0,3}$/u.test(b) && a===italianIntegerWords(Number(b)));
}

export function verifyLocalTerminal(pcm:Buffer, prefix:SpeechWord[], token:string,
    nativeStart:number, acousticEnd:number, models:Recognition[]) {
  const offsetSamples=pcm.length/2-5*rate;
  if (offsetSamples<0 || prefix.length<4 || !/^\p{L}+[.?!]?$/u.test(token)
    || !Number.isFinite(acousticEnd) || acousticEnd<=nativeStart || pcm.length/2/rate-acousticEnd<.12
    || models.length!==2 || models[0].name!=='base' || models[1].name!=='tiny') return;
  const context=prefix.slice(-4);
  for (const model of models) {
    const words=model.words.slice(-5);
    if (words.length!==5 || !/^[a-f0-9]{64}$/u.test(model.sha256)
      || model.words.map(w=>w.text).join(' ')!==model.text.trim()
      || words.some((w,i)=>!Number.isFinite(w.probability)||w.probability<.8||w.probability>1 ||
        !Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>5||
        (i>0&&w.start<words[i-1].end))
      || context.some((w,i)=>!sameContext(w.text,words[i].text)) || key(words[4].text)!==key(token)) return;
    const match=measuredTerminalRecovery({pcm,sampleRate:rate,offsetSamples,
      context:words.slice(0,4).map(w=>w.text),token,nativeStart,prefixEnd:prefix.at(-1)!.end,words,
      transcript:words.map(w=>w.text).join(' '),quietRms:NEWS_SEPARATOR.quietRms,quietPeak:NEWS_SEPARATOR.quietPeak});
    if (!match || Math.abs(match.word.end-acousticEnd)>.020001) return;
  }
  return {text:token,start:nativeStart,end:acousticEnd};
}

// No provider keys, model download, prompt, replacement take or payment.
// The two local clocks corroborate an independently measured PCM boundary.
export async function localTerminalProof(file:string, binding:string, pcm:Buffer, prefix:SpeechWord[],
    token:string, nativeStart:number, acousticEnd:number, signal:AbortSignal) {
  const marker=await readFile(file+'.asr-targeted-v3-attempt.json','utf8');
  const attempt=JSON.parse(marker);
  if (attempt.binding!==binding || !Number.isFinite(Date.parse(attempt.startedAt)) ||
    pcm.length<rate*10 || pcm.length%2 || prefix.length<4 || nativeStart<pcm.length/2/rate-5) return;
  const clip=pcm.subarray(-rate*10);
  const stdout=await new Promise<string>((resolve,reject)=>{
    const child=execFile('../conclavia-avatar-kit/.local/lipsync-env/bin/python',
      ['-I','-B','scripts/tg/local-alex2-terminal.py'],
      {env:{PATH:process.env.PATH,NODE_ENV:process.env.NODE_ENV},timeout:30_000,killSignal:'SIGKILL',signal,maxBuffer:64*1024},
      (error,out)=>error?reject(error):resolve(out));
    child.stdin!.on('error',reject);
    child.stdin!.end(clip);
  });
  signal.throwIfAborted();
  const models:Recognition[]=JSON.parse(stdout).models;
  const word=verifyLocalTerminal(pcm,prefix,token,nativeStart,acousticEnd,models);
  if (!word) return;
  return {word,recovery:{version:1,method:'local-whisper-dual-pcm',binding,
    uncertainAttemptSha256:sha(marker),sourcePcmSha256:sha(pcm),clipSha256:sha(clip),models,word}};
}
