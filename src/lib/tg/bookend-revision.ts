export const LEGACY_DAILY_BOOKENDS='cdaily-bookends-v1';
export const STUDIO_DAILY_BOOKENDS='cdaily-bookends-studio-v1';
export const SEATED_DAILY_BOOKENDS='cdaily-bookends-studio-seated-v1';
export const DAILY_STUDIO_STYLE='cdaily-studio-v1';
export const DAILY_SEATED_STUDIO_STYLE='cdaily-studio-seated-v1';
export type DailyBookendRevision=typeof LEGACY_DAILY_BOOKENDS|typeof STUDIO_DAILY_BOOKENDS|typeof SEATED_DAILY_BOOKENDS;

/** Select once, at synthesis. Rendering and retrying use the saved revision. */
export function dailyBookendRevision(date:string):DailyBookendRevision{
 if(date==='2026-11-22')return SEATED_DAILY_BOOKENDS;
 return date>='2026-11-20'?STUDIO_DAILY_BOOKENDS:LEGACY_DAILY_BOOKENDS;
}

export function dailyStudioStyle(revision?:DailyBookendRevision){
 if(revision===STUDIO_DAILY_BOOKENDS)return DAILY_STUDIO_STYLE;
 if(revision===SEATED_DAILY_BOOKENDS)return DAILY_SEATED_STUDIO_STYLE;
}
