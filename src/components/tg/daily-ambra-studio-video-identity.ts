import type {TgPromoConfig} from '@conclavia/avatar-kit/formats/tg';
import {AMBRA_DAILY_BOOKENDS} from '../../lib/tg/bookend-revision';
import type {TgManifest} from '../../lib/tg/types';
import {dailyStudioVideoIdentity} from './daily-studio-video-identity';

/** Ambra uses the same stage and the standing frontal rig as the original
 * studio. Keep the historical portrait and the shared palette immutable. */
export const dailyAmbraStudioVideoIdentity:TgPromoConfig={
 ...dailyStudioVideoIdentity,
 palette:{...dailyStudioVideoIdentity.palette,studioPortrait:'amber'},
};

/** Select from the recorded take, including on later re-renders. */
export function usesAmbraStudio(manifest:Pick<TgManifest,'product'|'bookends'>){
 return manifest.bookends?.revision===AMBRA_DAILY_BOOKENDS
  &&manifest.product.edition==='it'&&!manifest.product.programme;
}
