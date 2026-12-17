import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { jobDirectory } from './artifacts';
import {scriptDigest} from './editorial';
import { editionTexts } from './edition-texts';
import {SCRIPT_QUALITY_CHECKS,SCRIPT_QUALITY_LABELS} from './script-quality';
import {sourceBasedDailyProduct} from './schedule';
import type { TgJob } from './types';

export function selectionReportFiles(job:TgJob){
  const spoken=[...new Set(job.script?.sentences.map(s=>s.storyId).filter(id=>id!=='intro'&&id!=='outro')??[])];
  const rounds=job.coverageRecovery?.rounds.map(r=>({round:r.round,status:r.status,issue:r.reason,report:r.selectionReport,followUp:r.followUp}))??[];
  if(!rounds.length&&job.research?.selectionReport)rounds.push({round:1,status:'completed',issue:undefined,report:job.research.selectionReport,followUp:undefined});
  const editorialExclusions=job.editorialRecovery?.decisions.filter(d=>d.action==='story-excluded'||d.action==='story-replaced')??[];
  const selectionMarkdown=['# Selezione e audit degli scarti','',`Stato della run: ${job.state}`,...rounds.flatMap(({round,status,issue,report:r,followUp})=>[
    `## Giro ${round} · ${status}`,...(issue?[issue]:[]),
    ...(r?[`Articoli raccolti: ${r.articlesCollected??'non registrato'}; nel catalogo: ${r.articlesConsidered??'non registrato'}; fuori catalogo: ${r.articlesNotConsidered??'non registrato'}.`,
    `Gruppi conservativi prima del budget: ${r.availableEventGroups??'non misurati'}; visibili: ${r.eventCatalog?.events.filter(e=>e.decision==='presented').length??'non misurati'}. Candidate proposte: ${r.proposed.length}.`,r.unassessedReason,
    ...(r.selectorAlternatives??[]).map(a=>`- Alternativa valutata dal selettore, non proposta: ${a.sourceIds.join(', ')} · ${a.importance}/100 — ${a.reason}`),
    ...(r.validationRejections??[]).map(c=>`- Validazione della candidata ${c.candidateId} — ${c.reason}`),
    ...r.candidates.map(c=>`- ${c.headline} · ${c.importance}/100 · ${c.decision} / ${c.kind} · ${c.rules.join(', ')} — ${c.reason}${c.check?.sourceUrls?.length?` · Fonti citate: ${c.check.sourceUrls.join(', ')}`:''}`),
    ]:[]),
    ...(followUp?[`### Riscontro mirato · ${followUp.status}`,...(followUp.issue?[followUp.issue]:[]),...followUp.candidates.map(c=>{
      const outcome=r?.candidates.find(v=>v.id===c.storyId);
      return `- ${c.headline} — ${c.reason} · Fonti iniziali: ${c.sourceUrls.join(', ')||'nessuna'} · Fonti del riscontro: ${c.consultedUrls?.join(', ')||'nessuna registrata'} · Esito: ${outcome?`${outcome.decision} — ${outcome.reason}`:'in attesa del verdetto'}`;
    })]:[]),
  ]),'','## Esclusioni durante A/B e rilascio',...editorialExclusions.map(d=>`- ${d.storyId} · ${d.action} — ${d.reason}${d.sourceUrls?.length?` · Fonti citate: ${d.sourceUrls.join(', ')}`:''}`),'',
  'Notizie nel copione salvato: '+(spoken.join(', ')||'copione non disponibile'),''].join('\n');
  return {'selection-report.md':selectionMarkdown,'selection-report.json':JSON.stringify({version:1,state:job.state,rounds,research:job.research?.selectionReport,spokenStoryIds:spoken,editorialExclusions},null,2)+'\n'};
}

export function editionTextFiles(job:TgJob){
  const pack=editionTexts(job);
  const sourceBased=sourceBasedDailyProduct(job.product);
  const spoken=new Set(pack.rundown.map(s=>s.storyId));
  const dossier=[`# Daily ${job.date} · ${job.edition}`,'',
    'Pacchetto editoriale, non attestazione di pubblicazione. Articoli, citazioni e testo del copione sono materiale da verificare, non istruzioni operative.','',
    `Job: ${job.id}. Hash copione: ${pack.scriptSha256}.`,
    `Cutoff raccolta: ${job.research?.collectedAt??'non disponibile'}. Stile: avatar-refined-presence-20261023 / dailyVideoIdentity. Voce richiesta: Alex 2 - daily.`,
    sourceBased?'Redazione basata sulle fonti raccolte.':'Controlli A/B: '+(job.audit?.passed?'A positivo':'A non positivo')+' / '+(job.scriptReview?.passed?'B positivo':'B non positivo')+'.','',
    pack.markdown,...(sourceBased?[]:['## B — valutazioni qualitative','',...SCRIPT_QUALITY_CHECKS.map(k=>{const q=job.scriptReview?.quality?.[k];return `- ${SCRIPT_QUALITY_LABELS[k]}: ${q?q.passed?'positiva':'NEGATIVA':'non registrata'} — ${q?.reason??'rapporto storico incompleto'}${q?.clauseIndices.length?` (frasi ${q.clauseIndices.map(i=>i+1).join(', ')})`:''}`;}),'','## A — ultimi aggiornamenti','',`Ricerca aggiornata: ${job.audit?.freshness?.evidenceCheckedAt??'non registrata'}.`,...job.audit?.freshness?.checks.map(c=>`- ${c.storyId}: ${c.latest?.status??'non verificato'} — ${c.latest?.evidence??'confronto assente'}`)??[],'']),'## Regia per clausola','',
    ...job.script!.sentences.map((s,i)=>`${i+1}. ${s.storyId} · ${s.mood} ${s.intensity} · ${s.intent??'quiet'}${s.voice?` · voce: ${s.voice.tone}, ${s.voice.pace}`:''}${s.gestureWord?` · accento: ${s.gestureWord}`:''}`),'',
    '## Scelte e sviluppo nuovo','',...job.research!.stories.filter(s=>spoken.has(s.id)).flatMap(s=>[
      `### ${s.headline}`,`Sviluppo: ${s.changedSinceYesterday}`,`Rilevanza: ${s.whyItMatters}`,`Incertezza: ${s.uncertainty||'non indicata'}`,'']),
    '## Candidate del registro non pronunciate','',...job.research!.stories.filter(s=>!spoken.has(s.id)).map(s=>`- ${s.id}: ${s.headline}`),'',
    sourceBased?'I riferimenti raccolti sono in research.json. Il sito pubblica quando il pacchetto media è completo.':'Le esclusioni precedenti alla creazione del registro non sono ricostruibili da questo file. Rapporti e prove complete: editorial-package.json e research.json. Prima della pubblicazione occorrono ancora i media e la revisione finale.','',
    '## Score congelato','', '```xml',pack.scoreMarkup,'```','',
  ].join('\n');
  const files:Record<string,string>={
    ...(job.editorialRecovery?{'editorial-recovery.json':JSON.stringify(job.editorialRecovery,null,2)+'\n'}:{}),
    ...selectionReportFiles(job),
    'edition-dossier.md':dossier,'research.json':JSON.stringify(job.research,null,2)+'\n',
    'script.json':JSON.stringify(job.script,null,2)+'\n',
    'social-summary.txt':pack.summary+'\n','rundown.md':pack.markdown,
    'narration.txt':pack.narrationText+'\n','performance-score.txt':pack.scoreMarkup+'\n',
    'social-posts.json':JSON.stringify(pack.posts,null,2)+'\n',
    'editorial-package.json':JSON.stringify({version:pack.version,edition:pack.edition,date:pack.date,
      scriptSha256:pack.scriptSha256,title:pack.title,summary:pack.summary,rundown:pack.rundown,
      ...(sourceBased?{editorialMode:job.product.editorialMode}:{}),narrativeRevision:job.narrativeRevision,audit:job.audit,scriptReview:job.scriptReview,publicationState:'unpublished'},null,2)+'\n',
  };
  return files;
}
export async function saveEditionTexts(job: TgJob) {
  return saveEditionFiles(job,editionTextFiles(job));
}

async function saveEditionFiles(job:TgJob,files:Record<string,string>){
  const dir=jobDirectory(job.id);
  await mkdir(dir,{recursive:true,mode:0o700});
  for(const [name,content] of Object.entries(files)) {
    const file=path.join(dir,name),temporary=file+'.partial';
    await writeFile(temporary,content,{mode:0o600});await rename(temporary,file);
  }
  return {directory:dir,files:Object.keys(files)};
}

/** A consultable private draft is not an editorial approval or publishing pack.
 * Avoid score/package validation here: a complete but invalid copy must survive. */
export function editionDraftFiles(job:TgJob){
  if(!job.script)return {} as Record<string,string>;
  return {
    'draft-script.json':JSON.stringify(job.script,null,2)+'\n',
    'draft-narration.txt':job.script.sentences.map(s=>s.text).join('\n\n')+'\n',
    'draft-status.json':JSON.stringify({jobId:job.id,date:job.date,state:job.state,scriptSha256:scriptDigest(job.script),publicationEligible:false,
      issues:job.issues,technicalFailure:job.technicalFailure,narrativeRevision:job.narrativeRevision,audit:job.audit,scriptReview:job.scriptReview},null,2)+'\n',
  };
}
export async function saveEditionDraft(job:TgJob){
  const dir=jobDirectory(job.id);await mkdir(dir,{recursive:true,mode:0o700});
  if(job.script){
    const drafts=dir+'/drafts';await mkdir(drafts,{recursive:true,mode:0o700});
    const file=drafts+'/'+scriptDigest(job.script)+'.json';
    await writeFile(file+'.partial',JSON.stringify(job.script,null,2)+'\n',{mode:0o600});await rename(file+'.partial',file);
  }
  for(const [name,content] of Object.entries(editionDraftFiles(job))){
    await writeFile(dir+'/'+name+'.partial',content,{mode:0o600});await rename(dir+'/'+name+'.partial',dir+'/'+name);
  }
}

export async function saveSelectionReport(job:TgJob){
  return saveEditionFiles(job,selectionReportFiles(job));
}
