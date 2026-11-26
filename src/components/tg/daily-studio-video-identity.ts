import type {TgPromoConfig} from '@conclavia/avatar-kit/formats/tg';
import {dailyStudioTrialPalette} from './daily-studio-trial-theme';
import {dailyVideoIdentity} from './daily-video-identity';

/** Approved Studio identity selected by the edition's bookend revision. */
const backdrop='/daily-studio/studio-petrolio-v1.png';
const mark='/brand/cdaily-white.svg';
export const dailyStudioVideoIdentity:TgPromoConfig={
 ...dailyVideoIdentity,
 visualStyle:'studio',landscapeUrl:backdrop,portraitUrl:backdrop,
 logoUrl:mark,invertedLogoUrl:mark,programmeLogoUrl:mark,
 palette:{...dailyStudioTrialPalette,posture:'standing'},
 paper:'#fff3df',ink:'#08232d',dark:'#08232d',accent:'#c7d8d8',highlight:'#8cb5ff',
};
