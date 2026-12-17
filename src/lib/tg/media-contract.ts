import {minimumDailySeconds} from './editorial-profile';
import {DAILY_OPENING_PAUSE_SECONDS} from './opening-pause';
import type { TgJob, TgManifest, TgProduct } from './types';
import {newsSeparatorsAreBound} from './news-separator-policy';

export const naturalDailyClock = (product: TgProduct) => product.productionStandard === 'cdaily-v1' || product.programme==='ma-quindi';
export const validExplainerSeconds=(seconds:number)=>Number.isFinite(seconds)&&seconds>0&&seconds<=300;
export const dailyRenderFps = (product: TgProduct) => naturalDailyClock(product) ? 50 : 25;
/** The product keeps its editorial target. The measured master owns its clock. */
export function validMasterClock(product: TgProduct, manifest?: TgManifest) {
  if (!manifest || !Number.isFinite(manifest.seconds) || manifest.seconds<=0 || manifest.product.seconds !== (naturalDailyClock(product) ? product.seconds : manifest.seconds)) return false;
  if(product.programme==='ma-quindi')return manifest.product.programme===product.programme&&validExplainerSeconds(manifest.seconds)
    &&!manifest.bookends&&manifest.fps===50&&manifest.speech?.provider==='elevenlabs'&&manifest.lipSync==='word-anchored-estimate'
    &&manifest.cues.every(c=>c.alignment==='word');
  if (!naturalDailyClock(product)) return manifest.seconds === product.seconds;
  if(manifest.product.editorialProfile!==product.editorialProfile)return false;
  const firstNews=manifest.cues.findIndex(c=>c.storyId!=='intro'), introEnd=manifest.cues[firstNews-1]?.end, newsStart=manifest.cues[firstNews]?.start;
  const pointer=manifest.cues.filter(c=>c.intent==='point-down');
  return newsSeparatorsAreBound(manifest)&&manifest.seconds >= minimumDailySeconds(product) && manifest.seconds < 600 && manifest.fps === 50
    && product.edition==='it'&&product.presenters===1&&/^[a-f\d]{64}$/u.test(manifest.voiceConfigSha256??'')
    && manifest.speech?.provider === 'elevenlabs' && manifest.speech.model === 'eleven_v4'
    && manifest.speech.voices.length === 1 && manifest.speech.voices[0] === 'Alex 2 - daily'
    && [DAILY_OPENING_PAUSE_SECONDS,2].some(pause=>Math.abs((manifest.openingPause?.wordGapSeconds??0)-pause)<1/24000) && manifest.lipSync === 'word-anchored-estimate'
    && firstNews>0&&Number.isFinite(introEnd)&&Number.isFinite(newsStart)&&Math.abs(newsStart-introEnd-manifest.openingPause!.wordGapSeconds)<1/24000
    && pointer.length===1&&pointer[0].storyId==='outro'&&pointer[0].gestureWord==='commenti'&&pointer[0].gestureAlignment==='word'
    && Number.isFinite(pointer[0].gestureAccent)&&pointer[0].gestureAccent!>=0&&pointer[0].gestureAccent!<pointer[0].end-pointer[0].start
    && manifest.cues.every((c,i) => c.alignment === 'word'&&Number.isFinite(c.start)&&Number.isFinite(c.end)&&c.start>=0&&c.end>c.start
      &&c.end<=manifest.seconds&&(!i||c.start>=manifest.cues[i-1].end-.01));
}
export const masterSeconds = (job: Pick<TgJob, 'product' | 'manifest'>) => job.manifest?.seconds ?? job.product.seconds;
