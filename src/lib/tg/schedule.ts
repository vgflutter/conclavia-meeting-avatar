import type { TgJob, TgProduct } from './types';
export function localEditionDate(now: Date, timezone: string) { return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); }

/** Legacy cutoff admission distinguishes a reservation from started work. */
export function editionHasStarted(job: Pick<TgJob,'attempts'|'research'|'script'>) {
  return job.attempts > 0 || Boolean(job.research || job.script);
}

export const PREPARATION_LEAD_MS = 45 * 60000;
export const PUBLICATION_GRACE_MS = 30 * 60000;
export const DAILY_OPEN_SCHEDULE_FROM='2026-11-15';
export function dailySiteProduct(product:Pick<TgProduct,'productionStandard'|'publicationDriver'|'siteFirst'>){
 return product.productionStandard==='cdaily-v1'&&product.publicationDriver==='chatgpt-work'&&product.siteFirst===true;
}
export function sourceBasedDailyProduct(product:TgProduct){
 return product.editorialMode==='source-based'&&product.edition==='it'&&product.automatic
  &&product.productionMode==='full'&&product.textReviewMode!=='manual'&&!product.programme&&dailySiteProduct(product);
}
export function dailyScopedReviewEnabled(product:TgProduct,date:string){
 return date>='2026-12-04'&&product.edition==='it'&&product.automatic&&dailySiteProduct(product)
  &&product.textReviewMode!=='manual'&&product.productionMode!=='editorial';
}
/** The site releases checked media for the current edition as soon as it is ready. */
export function dailyOpenSchedule(product:Pick<TgProduct,'productionStandard'|'publicationDriver'|'siteFirst'|'publishTime'>,date:string){
 return dailySiteProduct(product)&&(product.publishTime===undefined||date>=DAILY_OPEN_SCHEDULE_FROM);
}
export interface TgSlot {
  edition: TgProduct['edition']; date: string; timezone: string;
  prepareAt: string; scheduledAt?: string; closesAt?: string;
  adjusted: boolean; enabled: boolean; automatic: boolean; jobId?: string; state?: TgJob['state'];
  productionMode?:TgProduct['productionMode'];
}
export function slotHasClosed(slot:Pick<TgSlot,'closesAt'>,now:Date){return slot.closesAt!==undefined&&now.getTime()>Date.parse(slot.closesAt);}
const wall = (date: Date, timezone: string) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).format(date).replace(' ', 'T');
export function addCalendarDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T12:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}
/** Resolve a wall clock independently of the server/browser zone.
 * Autumn repeats use the first occurrence; a missing spring minute moves to
 * the first existing minute after it. Both choices are visible in the calendar.
 */
export function editionInstant(date: string, time: string, timezone: string) {
  const target = `${date}T${time}`, nominal = Date.parse(target + ':00Z');
  if (!Number.isFinite(nominal)) throw new Error('Data di programmazione non valida');
  // Offsets on either side also cover fractional-hour and DST transitions.
  const offsets = new Set([-36, -12, 0, 12, 36].map(h => {
    const at = nominal + h * 3600000;
    return Date.parse(wall(new Date(at), timezone) + ':00Z') - at;
  }));
  const matches = [...offsets].map(offset => nominal - offset).filter(at => wall(new Date(at), timezone) === target).sort((a, b) => a - b);
  if (matches.length) return { at: new Date(matches[0]), adjusted: matches.length > 1 };
  // The uncommon DST gap: inspect at most a four-hour transition window.
  const candidates = [...offsets].map(offset => nominal - offset).sort((a, b) => a - b);
  for (let at = candidates[0] - 2 * 3600000; at <= candidates.at(-1)! + 2 * 3600000; at += 60000) {
    const local = wall(new Date(at), timezone);
    if (local.slice(0, 10) === date && local >= target) return { at: new Date(at), adjusted: true };
  }
  throw new Error('Orario non disponibile in questo fuso');
}
export function editionSlot(product: TgProduct, date: string): TgSlot {
  const production = product.productionTime ? editionInstant(date, product.productionTime, product.timezone) : undefined;
  const slot = {edition:product.edition,date,timezone:product.timezone,productionMode:product.productionMode,enabled:product.enabled,automatic:product.automatic};
  const open = dailyOpenSchedule(product,date);
  if(open&&production)return {...slot,prepareAt:production.at.toISOString(),adjusted:production.adjusted};
  if(!product.publishTime)throw new Error('Serve un orario di avvio per il Daily o un orario di uscita per il calendario programmato');
  const { at, adjusted } = editionInstant(date, product.publishTime, product.timezone);
  if (production && production.at >= at) throw new Error('La produzione deve precedere la pubblicazione');
  return {...slot,prepareAt:production?.at.toISOString()??new Date(at.getTime()-PREPARATION_LEAD_MS).toISOString(),
    ...(!open?{scheduledAt:at.toISOString(),closesAt:new Date(at.getTime()+PUBLICATION_GRACE_MS).toISOString()}:{}),adjusted:adjusted||Boolean(production?.adjusted)};
}
export function dueSlot(product: TgProduct, now: Date) {
  if (!product.enabled) return undefined;
  const today = localEditionDate(now, product.timezone);
  // Preparation can start on the preceding day for a midnight edition.
  return [-1, 0, 1].map(d => editionSlot(product, addCalendarDays(today, d))).find(slot =>
    now.getTime() >= Date.parse(slot.prepareAt) && !slotHasClosed(slot,now) && (slot.closesAt!==undefined||slot.date===today));
}
/** Private tests keep their explicitly bounded execution permit, independent
 * of the ordinary production/publication calendar. */
export function privateEditorialDuration(product:TgProduct,date:string){
 const slot=editionSlot(product,date);
 return slot.closesAt===undefined?2*60*60000:Date.parse(slot.closesAt)-Date.parse(slot.prepareAt);
}
export function scheduleCalendar(products: TgProduct[], jobs: TgJob[], now: Date, days = 7) {
  return products.flatMap(product => {
    const today = localEditionDate(now, product.timezone);
    return Array.from({ length: days }, (_, i) => {
      const date = addCalendarDays(today, i), job = jobs.find(j => j.edition === product.edition && j.date === date);
      const slot = editionSlot(job?.product ?? product, date);
      return {...slot,...(job?{jobId:job.id,state:job.state,...(job.publicationPlan?{scheduledAt:job.publicationPlan.scheduledAt}:{})}:{})};
    });
  }).sort((a, b) => (a.scheduledAt??a.prepareAt).localeCompare(b.scheduledAt??b.prepareAt));
}

/** Open Daily production has no recovery deadline. Private trials and legacy
 * editions retain their explicit limits. */
export const COVERAGE_WINDOW_CLOSED='Finestra di recupero chiusa: nessuna produzione o pubblicazione fuori orario';
export function editionRecoveryDeadline(job:Pick<TgJob,'product'|'date'|'attempts'|'research'|'script'|'privateEditorial'>,now=new Date()){
 if(job.privateEditorial)return new Date(job.privateEditorial.deadline);
 const slot=editionSlot(job.product,job.date);
 if(!slot.closesAt)return undefined;
 if(!editionHasStarted(job)||localEditionDate(now,job.product.timezone)!==job.date)return new Date(slot.closesAt);
 return editionInstant(addCalendarDays(job.date,1),'00:00',job.product.timezone).at;
}
