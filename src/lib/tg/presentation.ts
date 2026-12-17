import type { TgJob, TgPlatform } from './types';
import {DAILY_SITE_ORIGIN,maQuindiDisclosure,siteEditionPath} from './site-contract';
import {dailyEditorialQualityEnabled} from './narrative-policy';
import {briefEditionTitle} from './brief-distribution';

export const TG_REVIEW_CHECKS = {
  facts: 'Ho controllato fatti, numeri, date e attribuzioni',
  sources: 'Le fonti sono pertinenti e i riscontri indipendenti',
  balance: 'Selezione, contesto e incertezze sono corretti per questa edizione',
  media: 'Ho visto il video e ascoltato audio, pronunce e sottotitoli',
  publication: 'Titolo, testo social, diritti e dichiarazione AI sono corretti',
} as const;
export const TG_STATE_NAMES: Record<string, string> = {
  queued: 'In coda', researching: 'Ricerca', writing: 'Scrittura', verifying: 'Verifica', editorial_ready:'Copione verificato', voicing: 'Creazione audio', rendering: 'Rendering video', reviewing: 'Revisione finale AI',
  needs_review: 'Video da rivedere', ready: 'Approvata', publishing: 'In distribuzione', published: 'Pubblicata', blocked: 'Intervento richiesto', failed: 'Interrotta', cancelled:'Annullata',
};
export const TG_DELIVERY_NAMES: Record<string, string> = {
  waiting: 'In attesa', dispatching: 'Invio in corso', uploading: 'Caricamento riprendibile', submitted: 'Ricevuta · in verifica', polling: 'Controllo ricevuta',
  finalizing: 'Pubblicazione in corso', published: 'Pubblicata', unknown: 'Esito incerto', blocked: 'Intervento richiesto',
};

/** Same reviewed summary in the preview and adapters; no new AI copy at posting time. */
export function publicationCopy(job: Pick<TgJob,'product'|'edition'|'date'|'script'|'research'>, platform: TgPlatform) {
  if(job.product.programme==='ma-quindi')return {title:job.script?.title??job.product.name,
    description:[job.script?.description,maQuindiDisclosure].filter(Boolean).join('\n\n')};
  const current=dailyEditorialQualityEnabled(job.product,job.date);
  const first=job.script?.sentences.find(s=>!['intro','outro'].includes(s.storyId));
  const lead=first&&job.script?.headlines?.find(h=>h.storyId===first.storyId)?.title;
  const editionTitle=job.script&&briefEditionTitle(job,job.script);
  const baseTitle=editionTitle??(current&&lead?lead:job.script?.title||job.product.name);
  const datedTitle=`${baseTitle} | ${job.date}`;
  const title=datedTitle.length<=100?datedTitle:baseTitle.length<=100?baseTitle:`${job.product.name} | ${job.date}`;
  const it = job.product.language === 'it';
  const disclosure = it
    ? 'Edizione preparata con AI per ricerca, stesura, presentatori e voci.'
    : 'AI used for research, script preparation, virtual presenters and voices.';
  const spokenIds = new Set(job.script?.sentences.flatMap(s => s.sourceIds) ?? []);
  const sources = job.research?.sources.filter(s => spokenIds.has(s.id)) ?? [];
  const limit = platform === 'instagram' || platform === 'tiktok' ? 2200 : 4800;
  const header=platform==='instagram'||platform==='tiktok'?title:'';
  const body=job.script?.description??'';
  const invitation=it?'Segui Conclavia Daily e scrivici cosa vuoi approfondire.':'Follow Conclavia Daily and tell us what you would like us to explore.';
  const siteUrl=job.product.siteFirst?DAILY_SITE_ORIGIN+siteEditionPath(job.edition,job.date):DAILY_SITE_ORIGIN;
  const website=(it?'Fonti e approfondimenti: ':'Sources and further coverage: ')+siteUrl;
  // The edition page already lists every spoken source. Do not append a second,
  // arbitrarily cut source directory to a short social summary.
  const separateSources=current&&job.product.siteFirst;
  const footer=[invitation,website,disclosure,...(separateSources?[]:[it?'Fonti:':'Sources:'])].join('\n\n');
  // Summary length is advisory; caption limits remain platform-specific.
  // Never truncate a factual sentence or cut off the AI disclosure to fit a caption.
  const summary=body&&header.length+body.length+footer.length+4<=limit?body:current&&!header?baseTitle:'';
  let description=[header,summary,footer].filter(Boolean).join('\n\n');
  for (const source of separateSources?[]:sources) {
    const credit = `\n${source.publisher}: ${source.url}`;
    if (description.length + credit.length <= limit) description += credit;
  }
  if(current&&description.length>limit)throw Error('Copia di pubblicazione oltre il limite del canale: nessun taglio delle frasi');
  return { title, description };
}

/** The platform copy must contain the entire reviewed summary in its body. */
export function publicationSummaryIsPreserved(job:Pick<TgJob,'product'|'edition'|'date'|'script'|'research'>){
  const summary=job.script?.description;
  if(!summary?.trim())return false;
  return job.product.platforms.every(platform=>{
    const {title,description}=publicationCopy(job,platform);
    const header=platform==='instagram'||platform==='tiktok'?title+'\n\n':'';
    return description.startsWith(header+summary+'\n\n');
  });
}
