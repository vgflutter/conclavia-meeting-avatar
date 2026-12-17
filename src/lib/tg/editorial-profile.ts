import type {TgProduct} from './types';
import {sourceBasedDailyProduct} from './schedule';

/** Publication eligibility of central-event evidence; never a retrieval receipt TTL. */
export const CENTRAL_EVIDENCE_HOURS=72;
export const CENTRAL_EVIDENCE_WINDOW_MS=CENTRAL_EVIDENCE_HOURS*3600000;

/** Editorial policy is versioned separately from the approved avatar identity.
 * Frozen editions without the field retain their original acceptance limits. */
export const BROAD_ITALIA_PROFILE='italia-morning-v2' as const;
export const eventItalia=(product:Pick<TgProduct,'editorialProfile'>)=>product.editorialProfile==='italia-events-v3';
export const broadItalia=(product:Pick<TgProduct,'editorialProfile'>)=>product.editorialProfile===BROAD_ITALIA_PROFILE||eventItalia(product);
export const minimumDailySeconds=(product:TgProduct)=>sourceBasedDailyProduct(product)?0:broadItalia(product)?60:180;
export const candidateRange=(product:TgProduct)=>broadItalia(product)?{min:eventItalia(product)?1:6,target:14,max:18}:undefined;
export const EVENT_ITALIA_SCOPE=`Select distinct consequential events for a general Italian audience, including major international developments on their own merits. No required domestic percentage, maximum world/science allocation, category quota or minimum editorial story count. The final rundown has at most eight newsworthy stories, never eight places to fill; the candidate/reserve pool may be larger. Consider public consequences and scale, people affected, political/economic/social/international significance, supported current state, audience relevance and informational value. Explain relevance using the actual evidence, never a privileged country, name or keyword. Assess evidence strength separately: popularity, repeated coverage, easy verification and the number of publishers do not increase journalistic importance. Rank independently of corroboration; an important unverified event remains ineligible. Duration follows useful documented explanation, with unequal story lengths and no five-minute target or filler.`;
export const BROAD_ITALIA_SCOPE=`Italy includes public life, economy, work, justice, health, society, nationally relevant sport, culture and science. Italian sport and culture do not need a legislative or economic consequence to be newsworthy: assess significance, novelty and public interest; routine fixtures and celebrity schedules remain weak. Attributed expert warnings can be news without a newly enacted policy, but are not established outcomes. At most two exceptionally major international events may stand on their own; Italian stories must remain a strict majority. Never invent Italian effects. One shared-knowledge science/health item per edition is allowed when newly disclosed and well corroborated, even without a specific Italian consequence: explain its actual relevance and scientific limits. Early clinical results are not an approved treatment or advice. Neither a national focus nor a relevance judgement can replace factual corroboration, freshness or independence.`;
