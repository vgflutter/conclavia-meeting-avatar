import type {TgProduct} from './types';
import {usesBriefDaily} from './source-based-brief';

export const LEGACY_DAILY_BOOKENDS='cdaily-bookends-v1';
export const BRIEF_DAILY_BOOKENDS='cdaily-bookends-brief-v1';
export const AMBRA_DAILY_BOOKENDS='cdaily-bookends-ambra-v1';
export const ALEX_DAILY_BOOKENDS='cdaily-bookends-alex-v1';
export const COPPER_DAILY_BOOKENDS='cdaily-bookends-alex-rame-v1';
export const STUDIO_DAILY_BOOKENDS='cdaily-bookends-studio-v1';
export const SEATED_DAILY_BOOKENDS='cdaily-bookends-studio-seated-v1';
export const DAILY_STUDIO_STYLE='cdaily-studio-v1';
export const DAILY_SEATED_STUDIO_STYLE='cdaily-studio-seated-v1';
export type DailyBookendRevision=typeof LEGACY_DAILY_BOOKENDS|typeof STUDIO_DAILY_BOOKENDS|typeof SEATED_DAILY_BOOKENDS|typeof BRIEF_DAILY_BOOKENDS|typeof AMBRA_DAILY_BOOKENDS|typeof ALEX_DAILY_BOOKENDS|typeof COPPER_DAILY_BOOKENDS;

/** Visual revisions of the same short Alex 2 recording. */
export function usesBriefAlexAudio(revision?:string){
 return revision===BRIEF_DAILY_BOOKENDS||revision===ALEX_DAILY_BOOKENDS||revision===COPPER_DAILY_BOOKENDS;
}

export function isBriefDailyBookendRevision(revision?:string){
 return usesBriefAlexAudio(revision)||revision===AMBRA_DAILY_BOOKENDS;
}

/** Select once, at synthesis. Rendering and retrying use the saved revision. */
export function dailyBookendRevision(date:string,product?:TgProduct):DailyBookendRevision{
 if(product&&usesBriefDaily(product,date))return date>='2026-12-15'?COPPER_DAILY_BOOKENDS:ALEX_DAILY_BOOKENDS;
 if(date==='2026-11-22')return SEATED_DAILY_BOOKENDS;
 return date>='2026-11-20'?STUDIO_DAILY_BOOKENDS:LEGACY_DAILY_BOOKENDS;
}

export function dailyStudioStyle(revision?:DailyBookendRevision){
 if(revision===STUDIO_DAILY_BOOKENDS||isBriefDailyBookendRevision(revision))return DAILY_STUDIO_STYLE;
 if(revision===SEATED_DAILY_BOOKENDS)return DAILY_SEATED_STUDIO_STYLE;
}
export function programmeStudioStyle(manifest:Pick<import('./types').TgManifest,'product'|'bookends'>){
 return manifest.product.programme==='ma-quindi'?DAILY_STUDIO_STYLE:dailyStudioStyle(manifest.bookends?.revision);
}
