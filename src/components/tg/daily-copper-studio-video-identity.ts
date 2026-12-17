import {withStudioWardrobe} from '@conclavia/avatar-kit/characters/robot';
import type {TgPromoConfig} from '@conclavia/avatar-kit/formats/tg';
import {COPPER_DAILY_BOOKENDS} from '../../lib/tg/bookend-revision';
import type {TgManifest} from '../../lib/tg/types';
import {dailyAlexStudioVideoIdentity} from './daily-alex-studio-video-identity';

export const dailyCopperStudioVideoIdentity:TgPromoConfig={
 ...dailyAlexStudioVideoIdentity,
 palette:withStudioWardrobe(dailyAlexStudioVideoIdentity.palette,'copper'),
};

/** Always match the recorded bookends, even when resuming an older edition. */
export function usesCopperStudio(manifest:Pick<TgManifest,'product'|'bookends'>){
 return manifest.bookends?.revision===COPPER_DAILY_BOOKENDS
  &&manifest.product.edition==='it'&&!manifest.product.programme;
}
