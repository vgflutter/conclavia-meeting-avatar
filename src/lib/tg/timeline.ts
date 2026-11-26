import type { TgFrame } from '@conclavia/avatar-kit/formats/tg';
import type { TgManifest } from './types';
import { presenterBeatAt } from '@conclavia/avatar-kit/performance';
import type {SpeechWord} from '@conclavia/avatar-kit/speech';
import {dailyEditorialQualityEnabled} from './narrative-policy';
export function tgFrameAt(manifest: TgManifest, seconds: number, portrait = false): TgFrame {
  const cue = manifest.cues.find(c => seconds >= c.start && seconds < c.end);
  const previous = cue ?? manifest.cues.findLast(c => c.start <= seconds);
  const window=previous?.performanceWindow;
  const motion=window&&previous&&Number.isFinite(window.start)&&Number.isFinite(window.end)&&window.start>=0&&window.start<=previous.start&&window.end>=previous.end&&window.end<=manifest.seconds?window:previous;
  const story = manifest.stories.find(s => s.id === previous?.storyId) ?? manifest.stories[0];
  const storyIndex = manifest.stories.findIndex(s => s.id === story?.id);
  const closing=previous?.storyId==='outro',it=manifest.product.language==='it';
  const frameIndex = cue ? Math.floor((seconds - cue.start) / (cue.frameSeconds ?? .04)) : -1;
  const phone = cue?.phones?.find(p => seconds - cue.start >= p.start && seconds - cue.start < p.end);
  let caption: string | undefined;
  if (cue) {
    const chunks: string[] = []; let chunk = '';
    for (const word of cue.text.split(/\s+/u)) { const candidate = chunk ? chunk + ' ' + word : word; if (candidate.length > (portrait ? 76 : 180) && chunk) { chunks.push(chunk); chunk = word; } else chunk = candidate; }
    if (chunk) chunks.push(chunk);
    caption = chunks[Math.min(chunks.length - 1, Math.floor((seconds - cue.start) / Math.max(.01, cue.end - cue.start) * chunks.length))];
  }
  return {
    caption,
    brand: manifest.product.name, edition: manifest.product.edition === 'it' ? 'Italia' : 'World', date: manifest.date,
    headline: closing?(it?'Cosa vuoi approfondire?':'What should we explore next?'):story?.headline??manifest.product.name, context:closing?(it?'Scrivici nei commenti.':'Tell us in the comments.'):story?.whyItMatters??'', change:closing?(it?'Meno rumore. Più contesto.':'Less noise. More context.'):story?.changedSinceYesterday??'',
    sources: (closing?[]:manifest.sources).filter(s => story?.sourceIds.includes(s.id)).map(s => s.publisher).filter((s, i, all) => all.indexOf(s) === i).slice(0, 3),
    story: storyIndex + 1, totalStories: manifest.stories.length, seconds, duration: manifest.seconds, portrait, demo: manifest.demo,
    speakers: Array.from({ length: manifest.product.presenters }, (_, i) => ({ name: manifest.product.language === 'it' ? i === 0 ? 'Riccardo' : 'Sofia' : i === 0 ? 'Alex' : 'Maya',
      appearance: i === 0 ? 'male' as const : 'female' as const,
      speaking: Boolean(cue && cue.speaker === i), emotion: cue?.speaker === i ? cue.mood : cue?.mood === 'empathy' ? 'empathy' : cue?.mood === 'doubt' ? 'curiosity' : 'attention', intensity: cue?.speaker === i ? cue.intensity : .32,
      audioLevel: cue?.speaker === i ? cue.levels?.[frameIndex] ?? 0 : 0, viseme: cue?.speaker === i ? phone?.viseme ?? 'rest' : 'rest',
      performance: previous ? {...presenterBeatAt({ start: motion!.start, end: motion!.end, seconds,
        cueId: `${manifest.date}:${motion!.start}:${previous.speaker}`, listening: cue?.speaker !== i,
        gaze: cue && cue.speaker !== i && manifest.product.presenters === 2 ? 'partner' : 'camera',gazeDirection:i===0?1:-1 }),choreography:previous.choreography}
        : { phase: 'settle' as const, progress: 1, listening: true, gaze: 'camera' as const } })),
  };
}
const captionText=(text:string)=>text.normalize('NFC').replace(/\s+/gu,' ').trim();
const captionLines=(text:string)=>{
  const lines:string[]=[];let line='';
  for(const word of text.split(/\s+/u)){
    if(word.length>42)throw Error('Parola troppo lunga per un sottotitolo leggibile: nessun taglio automatico');
    if(line&&line.length+word.length+1>42){lines.push(line);line=word;}else line+=(line?' ':'')+word;
  }
  if(line)lines.push(line);return lines;
};
/** Captions follow measured word groups, never proportional passage timing.
 * ASR spellings have already been checked/restored before this receipt is saved. */
export function measuredCaptionCues(manifest:TgManifest,words:SpeechWord[]){
  if(!words.length||words.some((w,i)=>!w.text.trim()||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>manifest.seconds+.02||i>0&&w.start<words[i-1].end-.03)
    ||captionText(words.map(w=>w.text).join(' '))!==captionText(manifest.cues.map(c=>c.text).join(' ')))throw Error('Parole misurate diverse dal copione o tempi non validi');
  const result:{start:number;end:number;text:string}[]=[];let cursor=0;
  for(const cue of manifest.cues){
    const group:SpeechWord[]=[];const expected=captionText(cue.text);let actual='';
    while(actual.length<expected.length&&cursor<words.length){group.push(words[cursor++]);actual=captionText(group.map(w=>w.text).join(' '));}
    if(actual!==expected||!group.length||Math.abs(group[0].start-cue.start)>.03||Math.abs(group.at(-1)!.end-cue.end)>.03)throw Error('Sottotitoli non allineati ai confini del parlato verificato');
    let chunk:SpeechWord[]=[];
    const flush=()=>{if(!chunk.length)return;const lines=captionLines(chunk.map(w=>w.text).join(' '));if(lines.length>2)throw Error('Gruppo vocale non segmentabile in due righe senza inventare tempi');result.push({start:chunk[0].start,end:chunk.at(-1)!.end,text:lines.join('\n')});chunk=[];};
    for(const word of group){
      const last=chunk.at(-1);
      if(last&&(captionLines([...chunk,word].map(w=>w.text).join(' ')).length>2||word.end-chunk[0].start>6||word.start-last.end>.8||/[.!?;:]$/u.test(last.text)))flush();
      chunk.push(word);
    }
    flush();
  }
  if(cursor!==words.length)throw Error('Parole misurate aggiunte dopo la fine del copione');
  for(const [i,cue] of result.entries()){
    // The same <=30 ms overlap tolerated by native anchors must not display
    // two caption blocks together. Use the next measured start as the boundary.
    cue.end=Math.min(cue.end,result[i+1]?.start??cue.end);
    if(Math.round(cue.end*1000)<=Math.round(cue.start*1000))throw Error('Intervallo sottotitolo privo di durata misurata');
  }
  return result;
}
function renderCaptions(cues:{start:number;end:number;text:string}[],escapeMarkup=false){
  const stamp = (s: number) => { const ms = Math.round(s * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
  return 'WEBVTT\n\n' + cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${escapeMarkup?c.text.replace(/&/gu,'&amp;').replace(/</gu,'&lt;').replace(/>/gu,'&gt;'):c.text.replace(/-->/gu, '→').replace(/[<>]/gu, '')}\n`).join('\n');
}
export function captionsVtt(manifest: TgManifest,words?:SpeechWord[]) {
  if(dailyEditorialQualityEnabled(manifest.product,manifest.date)){
    if(!words)throw Error('Tempi delle parole necessari per i sottotitoli della nuova edizione');
    return renderCaptions(measuredCaptionCues(manifest,words),true);
  }
  return renderCaptions(manifest.cues);
}
export function inspectCaptionText(manifest:TgManifest,words:SpeechWord[],vtt:string){
  const cues=measuredCaptionCues(manifest,words);
  if(vtt!==renderCaptions(cues,true))throw Error('Sottotitoli diversi dal testo o dai tempi misurati');
  return {mode:'separate-webvtt' as const,textVerified:true as const,timingVerified:true as const,
    words:captionText(manifest.cues.map(c=>c.text).join(' ')).split(' ').length,measuredAnchors:words.length,cues:cues.length,
    maxLines:Math.max(...cues.map(c=>c.text.split('\n').length)),maxLineCharacters:Math.max(...cues.flatMap(c=>c.text.split('\n').map(l=>l.length))),
    samples:[...new Set([0,Math.floor(cues.length/2),cues.length-1])].map(i=>cues[i])};
}
