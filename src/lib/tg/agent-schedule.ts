import { parseProduct } from './config';
import { addCalendarDays, editionHasStarted, editionSlot, localEditionDate,slotHasClosed } from './schedule';
import type { TgJob, TgProduct } from './types';
import {DAILY_EDITORIAL_MODEL,DAILY_TECHNICAL_FALLBACK} from './model-policy';

const editorialModels=['gpt-5.4','gpt-5.4-mini',DAILY_EDITORIAL_MODEL,DAILY_TECHNICAL_FALLBACK] as const;

export interface DailyAgentSchedule {
  version:1; firstEditionDate:string; product:TgProduct;
  editorialModel?:typeof editorialModels[number];
  productionDriver:'launchd'|'systemd'; publicationDriver:'chatgpt-work';
}
export function parseAgentSchedule(raw:unknown):DailyAgentSchedule {
  const value=raw as DailyAgentSchedule;
  const date=value?.firstEditionDate;
  if(value?.version!==1 || typeof date!=='string' || !/^\d{4}-\d{2}-\d{2}$/u.test(date) ||
    !Number.isFinite(Date.parse(date+'T12:00:00Z')) || new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date ||
    !['launchd','systemd'].includes(value.productionDriver)||value.publicationDriver!=='chatgpt-work') throw new Error('Piano Daily non valido');
  if(value.editorialModel!==undefined&&!editorialModels.includes(value.editorialModel))throw new Error('Modello editoriale Daily non supportato');
  const product=parseProduct(value.product);
  if(!product.productionTime||!product.automatic||product.publicationDriver!=='chatgpt-work') throw new Error('Il Daily richiede un orario di avvio automatico e un ricevitore separato per la pubblicazione');
  return {version:1,firstEditionDate:date,productionDriver:value.productionDriver,publicationDriver:'chatgpt-work',product,...(value.editorialModel?{editorialModel:value.editorialModel}:{})};
}
export function agentCalendar(plan:DailyAgentSchedule,now:Date,days=7) {
  const today=localEditionDate(now,plan.product.timezone);
  const first=today<plan.firstEditionDate?plan.firstEditionDate:today;
  return Array.from({length:days},(_,i)=>editionSlot(plan.product,addCalendarDays(first,i)));
}
export function agentDecision(plan:DailyAgentSchedule,now:Date,existing?:TgJob) {
  const date=localEditionDate(now,plan.product.timezone),slot=editionSlot(plan.product,date);
  const continuing=!!existing&&existing.date===date&&existing.edition===plan.product.edition&&editionHasStarted(existing);
  const reason=!plan.product.enabled?'disabled':date<plan.firstEditionDate?'before_first_edition':
    now.getTime()<Date.parse(slot.prepareAt)?'before_production':slotHasClosed(slot,now)&&!continuing?'closed':'due';
  return {date,slot,reason,due:reason==='due',continuing};
}
