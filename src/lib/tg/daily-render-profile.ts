import {punctuateSpeechWordAnchors,type SpeechWord} from '@conclavia/avatar-kit/speech';
import type {TgManifest} from './types';
import type {dailyRenderSequence} from './daily-render-sequence';
import {COPPER_DAILY_BOOKENDS} from './bookend-revision';
import {usesBriefDaily} from './source-based-brief';

export const DAILY_RENDER_PROFILE='cdaily-combined-adaptive-v1';

/** Product composition only. Cards use literal approved speech in the
 * existing direction builder; no second summary of the evidence dossier. */
export function dailyProductionRenderOptions(manifest:TgManifest,timing:unknown):NonNullable<Parameters<typeof dailyRenderSequence>[1]>{
 const data=timing as {version?:number;words?:SpeechWord[]}|undefined,words=data?.words;
 if(data?.version!==1||!Array.isArray(words)||!words.length||words.some((w,i)=>
  typeof w.text!=='string'||!w.text.trim()||!Number.isFinite(w.start)||!Number.isFinite(w.end)||w.start<0||w.end<=w.start||w.end>manifest.seconds+.02||i>0&&w.start<words[i-1].end-.03)){
  throw Error('Tempi originali delle parole mancanti o non validi: rendering Combinata fermato');
 }
 // Validate identity, without changing, resampling or estimating any timing.
 punctuateSpeechWordAnchors(manifest.cues.map(c=>c.text),words);
 const broadcast=manifest.date>='2026-12-12'&&manifest.product.edition==='it'&&manifest.product.productionStandard==='cdaily-v1'&&manifest.product.programme!=='ma-quindi';
 // Select by edition, including delayed retries. Keep older masters and
 // other presenters on the direction paired with their recorded bookends.
 const phrased=manifest.date>='2026-12-17'&&usesBriefDaily(manifest.product,manifest.date)
  &&manifest.bookends?.revision===COPPER_DAILY_BOOKENDS;
 return {direction:'adaptive',performance:'conversational',words,
  ...(broadcast?{presentation:'broadcast' as const}:{}),...(phrased?{motion:'phrased' as const}:{})};
}
