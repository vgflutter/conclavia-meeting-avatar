import type {TgPromoConfig} from '@conclavia/avatar-kit/formats/tg';
import {dailyStudioVideoIdentity} from './daily-studio-video-identity';

export const dailySeatedStudioVideoIdentity:TgPromoConfig={
 ...dailyStudioVideoIdentity,
 palette:{...dailyStudioVideoIdentity.palette,posture:'desk',headGeometry:'spatial'},
};
export const dailySeatedStudioYaw=22*Math.PI/180;
