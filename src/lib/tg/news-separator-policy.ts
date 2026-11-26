import type {TgManifest,TgProduct} from './types';

// The approved 10 November sound becomes mandatory only for future editions.
// Completed editions, including 12 November, retain their original contract.
export const NEWS_SEPARATOR={revision:'news-soft-cue-v1' as const,file:'assets/tg/daily-bookends-v1/news-soft-cue-v1.wav',sha256:'4684efe6381fe9035832c649d00302ecf38a206dfdaec88636b345a31d4ea4b1',seconds:.46,gain:1,beforeSeconds:.10,afterSeconds:.54,quietRms:.001,quietPeak:.003};
export const newsSeparatorsEnabled=(product:Pick<TgProduct,'productionStandard'>,date:string)=>product.productionStandard==='cdaily-v1'&&date>='2026-11-13';

/** Browser-safe gate: a future master cannot silently omit any separator. */
export function newsSeparatorsAreBound(manifest:TgManifest){
 if(!newsSeparatorsEnabled(manifest.product,manifest.date))return true;
 const receipt=manifest.bookends?.newsSeparators;
 if(!receipt||receipt.revision!==NEWS_SEPARATOR.revision||receipt.audioSha256!==NEWS_SEPARATOR.sha256||receipt.seconds!==NEWS_SEPARATOR.seconds||receipt.gain!==1||!Array.isArray(receipt.transitions))return false;
 const boundaries=manifest.cues.flatMap((after,i)=>{
  const before=manifest.cues[i-1];
  return before&&before.storyId!==after.storyId&&![before.storyId,after.storyId].some(id=>['intro','outro'].includes(id))?[{before,after}]:[];
 });
 if(receipt.transitions.length!==boundaries.length||manifest.bookends!.stingStarts.length!==boundaries.length)return false;
 return boundaries.every(({before,after},i)=>{
  const t=receipt.transitions[i],epsilon=2/24000;
  return t&&[t.voiceEnd,t.nextVoiceStart,t.start,t.addedSeconds,t.quietRms,t.quietPeak].every(Number.isFinite)
   &&t.beforeStoryId===before.storyId&&t.afterStoryId===after.storyId
   &&Math.abs(t.voiceEnd-before.end)<epsilon&&Math.abs(t.nextVoiceStart-after.start)<epsilon
   &&Math.abs(t.start-t.voiceEnd-NEWS_SEPARATOR.beforeSeconds)<epsilon
   &&Math.abs(t.nextVoiceStart-t.start-receipt.seconds-NEWS_SEPARATOR.afterSeconds)<epsilon
   &&Math.abs(manifest.bookends!.stingStarts[i]-t.start)<epsilon
   &&t.quietRms>=0&&t.quietRms<=NEWS_SEPARATOR.quietRms&&t.quietPeak>=0&&t.quietPeak<=NEWS_SEPARATOR.quietPeak;
 });
}
