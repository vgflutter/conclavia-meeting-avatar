import { TgRunModel } from '@/models/tg/TgRun';
import { TgDeliveryModel } from '@/models/tg/TgDelivery';
import { addCalendarDays, sourceBasedDailyProduct } from './schedule';
import { usesBriefDaily } from './source-based-brief';
import { TgEditorialError } from './editorial';
import type { TgEdition, TgJob, TgPublishedEdition } from './types';

type Receipt={jobId:string;state:string;updatedAt:Date|string};
export function publishedStories(job:TgJob){
 const speech=job.manifest?.cues??job.script?.sentences;
 if(!speech?.length)throw new TgEditorialError('Archivio pubblicato senza copione: confronto editoriale impossibile');
 const stories=[...new Set(speech.map(s=>s.storyId).filter(id=>!['intro','outro'].includes(id)))].map(storyId=>({
  key:`${job.id}:${storyId}`,
  headline:job.manifest?.stories?.find(s=>s.id===storyId)?.headline??job.script?.headlines?.find(h=>h.storyId===storyId)?.title??job.research?.stories.find(s=>s.id===storyId)?.headline??storyId,
  claims:speech.filter(s=>s.storyId===storyId).map(s=>s.text),
  development:job.audit?.freshness?.checks?.find(c=>c.storyId===storyId)?.development,
 }));
 if(!stories.length)throw new TgEditorialError('Archivio pubblicato senza fatti confrontabili');return stories;
}
/** Only confirmed published speech enters memory; research drafts never count as aired. */
export function publishedHistory(jobs:TgJob[],receipts:Receipt[],now:Date):TgPublishedEdition[] {
  return jobs.flatMap(job=>{
    const publishedReceipts=receipts.filter(r=>r.jobId===job.id&&r.state==='published');
    const delivered=publishedReceipts.length>0||job.deliveries?.some(d=>d.state==='published')||Boolean(job.sitePublication);
    if(job.state!=='published'&&!delivered)return [];
    const times=[job.publishedAt,job.sitePublication?.publishedAt,...publishedReceipts.map(r=>new Date(r.updatedAt).toISOString())].filter((s):s is string=>Boolean(s)).map(Date.parse);
    if(!times.length||times.some(t=>!Number.isFinite(t)||t>now.getTime()))throw new TgEditorialError('Data di un’uscita pubblicata non verificabile');
    if(job.sitePublication&&!job.sitePublication.stories?.length)throw new TgEditorialError('Archivio sito senza snapshot del testo pubblicato');
    const stories=job.sitePublication?.stories??publishedStories(job);
    if(!stories.length)throw new TgEditorialError('Archivio pubblicato senza fatti confrontabili');
    return [{id:job.id,edition:job.edition,date:job.date,publishedAt:new Date(Math.min(...times)).toISOString(),stories}];
  }).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export async function loadPublishedHistory(edition:TgEdition,date:string,now=new Date(),days:1|7=7,mode:'strict'|'ranking'='strict'):Promise<TgPublishedEdition[]> {
  const first=addCalendarDays(date,-days);
  const records=await TgRunModel.find({edition,date:days===1?first:{$lt:date,$gte:first}})
    .select('_id edition date state publishedAt sitePublication deliveries.state research.stories.id research.stories.headline script.sentences.storyId script.sentences.text script.headlines manifest.cues.storyId manifest.cues.text manifest.stories.id manifest.stories.headline audit.freshness.checks.storyId audit.freshness.checks.development').sort({date:-1}).limit(days).lean();
  if(!records.length)return [];
  const ids=records.map(r=>r._id.toString());
  const receipts=await TgDeliveryModel.find({jobId:{$in:ids},state:'published'}).select('jobId state updatedAt').lean();
  const jobs=records.map(r=>({...r,id:r._id.toString()})) as unknown as TgJob[];
  // Only optional ranking context may skip a damaged day. Publication
  // and review paths still require the complete, strict history.
  const history=mode==='strict'?publishedHistory(jobs,receipts,now):jobs.flatMap(job=>{
    try{
      const day=publishedHistory([job],receipts,now);
      if(day.every(item=>Array.isArray(item.stories)&&item.stories.every(story=>
        Array.isArray(story?.claims)&&story.claims.length&&story.claims.every(text=>typeof text==='string'&&text.trim()))))return day;
    }catch{/* Never log a private receipt. */}
    console.warn(JSON.stringify({event:'tg_previous_broadcast_unavailable'}));
    return [];
  });
  if(Buffer.byteLength(JSON.stringify(history))>180000)throw new TgEditorialError('Archivio settimanale troppo grande: confronto incompleto non consentito');
  return history;
}
/** The Mac and site must use the same history requirement at handoff.
 * assertSiteReady still checks the approved package on both sides. */
export async function loadSiteHistory(job:TgJob,now:Date){
  if(sourceBasedDailyProduct(job.product)&&!job.privateEditorial&&job.review?.mode==='source-based'&&job.review.scope==='website')return [];
  return loadPublishedHistory(job.edition,job.date,now);
}
/** Published history informs ranking only. Once the selection
 * is saved, a later worker can finish entirely from that checkpoint. */
export async function loadWorkerHistory(job:Pick<TgJob,'edition'|'date'|'product'|'privateEditorial'|'research'|'script'>,now=new Date()):Promise<TgPublishedEdition[]> {
  if(job.edition!=='it'||job.privateEditorial||!sourceBasedDailyProduct(job.product))
    return loadPublishedHistory(job.edition,job.date,now);
  if(job.research||job.script)return [];
  try{
    return await loadPublishedHistory(job.edition,job.date,now,usesBriefDaily(job.product,job.date)?7:1,'ranking');
  }catch{
    console.warn(JSON.stringify({event:'tg_previous_broadcast_unavailable'}));
    return [];
  }
}
