import type {TgPromoConfig} from '@conclavia/avatar-kit/formats/tg';
import {ALEX_DAILY_BOOKENDS} from '../../lib/tg/bookend-revision';
import type {TgManifest} from '../../lib/tg/types';
import {dailyStudioVideoIdentity} from './daily-studio-video-identity';

/** The clean-shaven Alex uses the approved frontal studio rig and wardrobe. */
export const dailyAlexStudioVideoIdentity:TgPromoConfig={
 ...dailyStudioVideoIdentity,
 palette:{...dailyStudioVideoIdentity.palette,studioPortrait:'amber-square'},
};

/** The portrait follows the stored take, including on later re-renders. */
export function usesAlexStudio(manifest:Pick<TgManifest,'product'|'bookends'>){
 return manifest.bookends?.revision===ALEX_DAILY_BOOKENDS
  &&manifest.product.edition==='it'&&!manifest.product.programme;
}
