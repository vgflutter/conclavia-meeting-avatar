import {dailySiteProduct} from './schedule';
import type {TgProduct} from './types';

export const DAILY_EDITORIAL_MODEL='gpt-6.1-terra';
export const DAILY_TECHNICAL_FALLBACK='gpt-6.2-sol';

export function dailyResearchModel(env:Record<string,string|undefined>=process.env){
 return env.TG_RESEARCH_MODEL?.trim()||env.PODCAST_OPENAI_MODEL?.trim()||DAILY_EDITORIAL_MODEL;
}

/** The scheduled worker supplies the configured model. Standalone Daily
 * checks use the same default instead of inheriting the Meeting model. */
export function dailyEditorialOverride(product?:TgProduct){
 return product&&dailySiteProduct(product)&&!process.env.PODCAST_OPENAI_MODEL?.trim()?DAILY_EDITORIAL_MODEL:undefined;
}
