import {eventItalia} from './editorial-profile';
import {DAILY_SELECTION_GENERATION} from './narrative-policy';
import {createHash} from 'node:crypto';
import type {TgProduct,TgSource} from './types';
import type {FeedCollectionHealth} from './sources';
export const SELECTION_SNAPSHOT_TTL_MS=30*60_000;
export interface SelectionSnapshot {
 version:1;at:string;expiresAt:string;productSha256:string;configurationSha256:string;
 round:number;target:number;allowPartial:true;previous:string;feedback:string;
 eventCatalog?:{sources:TgSource[];sourceVariants?:TgSource[];events:ReturnType<typeof import('./sources').eventSourceCatalog>['events'];excerptLimit:number;byteLimit:number;baselineBytes:number;groupedPrefix?:number};
 ledger:TgSource[];warnings:string[];collection:FeedCollectionHealth;
}
export const selectionProductDigest=(product:TgProduct)=>createHash('sha256').update(JSON.stringify(product)).digest('hex');
/** Configuration fingerprint only; never includes credentials. */
export function selectionConfigurationDigest(product?:TgProduct){return createHash('sha256').update(JSON.stringify({model:product&&eventItalia(product)?DAILY_SELECTION_GENERATION.model:process.env.PODCAST_OPENAI_MODEL?.trim()||process.env.OPENAI_MEETING_MODEL?.trim()||'gpt-5.4-mini',effort:'low',schema:product&&eventItalia(product)?'catalogResearchSchema-events-v3-dated-candidates-v2-enrichment-v2-collected-evidence':'catalogResearchSchema-v1'})).digest('hex');}
export function selectionSnapshotIsCurrent(snapshot:SelectionSnapshot,product:TgProduct,round:number,now:Date){
 return snapshot.version===1&&snapshot.round===round&&snapshot.productSha256===selectionProductDigest(product)&&snapshot.configurationSha256===selectionConfigurationDigest(product)&&Date.parse(snapshot.at)<=now.getTime()&&Date.parse(snapshot.expiresAt)>now.getTime()&&Date.parse(snapshot.expiresAt)-Date.parse(snapshot.at)<=SELECTION_SNAPSHOT_TTL_MS;
}
