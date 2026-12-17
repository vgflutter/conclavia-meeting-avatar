"use client";

import {useCallback,useEffect,useRef,useState} from 'react';
import type {PodcastResearchDossier,PodcastResearchSettings} from '@/lib/podcast/research-contract';
import {podcastResearchExpiresAt,podcastResearchSourceUrl,podcastResearchView,prepareSavedPodcastResearch,type PodcastResearchReply} from '@/lib/podcast/research-view';
import {Field,readableError,usePodcastCopy} from './PodcastUi';
import styles from './Podcast.module.css';
import research from './PodcastResearchPanel.module.css';

function displayDate(value:string,english:boolean,withTime=false){
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return value;
 return new Intl.DateTimeFormat(english?'en-GB':'it-IT',{year:'numeric',month:'short',day:'numeric',timeZone:'Europe/Zurich',
  ...(withTime?{hour:'2-digit',minute:'2-digit',timeZoneName:'short'} as const:{})}).format(date);
}

async function readResearch(id:string,signal?:AbortSignal){
 const response=await fetch(`/api/podcast/talks/${id}/research`,{cache:'no-store',signal});
 const data=await response.json();
 if(!response.ok)throw Error(typeof data.error==='string'?data.error:'Unable to load research');
 return data as PodcastResearchReply;
}

export function PodcastResearchPanel({id,settings,unsaved,refreshKey=0,onChange,onReadyChange,onBlockedChange}:{
 id?:string;settings:PodcastResearchSettings;unsaved:boolean;refreshKey?:number;
 onChange:(settings:PodcastResearchSettings)=>void;onReadyChange?:(ready:boolean)=>void;
 onBlockedChange?:(blocked:boolean)=>void;
}){
 const copy=usePodcastCopy(),english=copy('it','en')==='en';
 const [reply,setReply]=useState<PodcastResearchReply>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [checking,setChecking]=useState(Boolean(id)),[loadError,setLoadError]=useState('');
 const [checkedKey,setCheckedKey]=useState<string>();
 const [,refreshFreshness]=useState(0);
 const action=useRef<AbortController|undefined>(undefined);
 const reading=useRef<AbortController|undefined>(undefined);
 const receiptKey=`${id??'new'}:${refreshKey}`;
 const verifying=checking||Boolean(id&&checkedKey!==receiptKey);
 const view=podcastResearchView(settings,reply,unsaved||!id,busy,{checking:verifying,loadError:Boolean(loadError)});
 const expiresAt=podcastResearchExpiresAt(reply);
 const load=useCallback(()=>{
  if(!id)return Promise.resolve();
  reading.current?.abort();
  const controller=new AbortController();reading.current=controller;
  return readResearch(id,controller.signal)
   .then(result=>{if(!controller.signal.aborted){setReply(result);setLoadError('');setCheckedKey(receiptKey);}})
   .catch(cause=>{if(!controller.signal.aborted){setLoadError(readableError(cause));setCheckedKey(receiptKey);}})
   .finally(()=>{if(reading.current===controller){reading.current=undefined;if(!controller.signal.aborted)setChecking(false);}});
 },[id,receiptKey]);
 function refresh(){setChecking(true);setLoadError('');return load();}
 useEffect(()=>{
  void load();
  return()=>{reading.current?.abort();action.current?.abort();};
  // This GET reads the saved receipt; it never starts research or generation.
 },[load,refreshKey]);
 useEffect(()=>{
  if(!settings.enabled||expiresAt===undefined)return;
  const refresh=()=>{if(document.visibilityState==='visible')refreshFreshness(value=>value+1);};
  const remaining=expiresAt-Date.now();
  const timer=remaining>0?window.setTimeout(()=>refreshFreshness(value=>value+1),remaining):undefined;
  document.addEventListener('visibilitychange',refresh);
  return()=>{if(timer!==undefined)window.clearTimeout(timer);document.removeEventListener('visibilitychange',refresh);};
 },[expiresAt,settings.enabled]);
 useEffect(()=>{onReadyChange?.(view.ready);},[onReadyChange,view.ready]);
 // Failed attempts require an explicit retry with their receipt. A new or
 // expired dossier can still be prepared from the main episode action.
 const blocked=busy||settings.enabled&&(verifying||view.status==='error'||view.status==='preparing'||
  view.status==='uncertain'||view.status==='failed'||view.status==='unavailable');
 useEffect(()=>{onBlockedChange?.(blocked);},[onBlockedChange,blocked]);

 async function prepare(){
  if(!id||!view.canPrepare||action.current)return;
  const controller=new AbortController();action.current=controller;setBusy(true);setError('');
  try{
   const retry=reply?.research?.status==='failed'&&reply.scopeMatches!==false?reply.research.attemptId:undefined;
   const data=await prepareSavedPodcastResearch(id,controller.signal,retry);
   if(!controller.signal.aborted)setReply(data);
  }catch(cause){if(!controller.signal.aborted){setError(readableError(cause));await refresh();}}
  finally{if(action.current===controller){action.current=undefined;setBusy(false);}}
 }

 const statusLabel={disabled:copy('Disattivata','Disabled'),unsaved:copy('Salva le impostazioni','Save settings'),preparing:copy('Ricerca in corso','Research in progress'),
  uncertain:copy('Esito da verificare','Outcome needs verification'),stale:copy('Da aggiornare','Needs refresh'),ready:copy('Dossier pronto','Dossier ready'),
  failed:copy('Ricerca non completata','Research incomplete'),loading:copy('Verifica disponibilità','Checking availability'),error:copy('Verifica non riuscita','Verification failed'),unavailable:copy('Non disponibile','Unavailable'),missing:copy('Da preparare','Not prepared')}[view.status];
 const record=reply?.research,dossier=record?.dossier;
 return <section className={styles.panel} data-testid="podcast-research-panel" aria-busy={busy||verifying}>
  <div className={research.heading}><h2>{copy('Ricerca e fonti','Research & sources')}</h2><span className={research.status} data-ready={view.ready} role="status">{statusLabel}</span></div>
  <p className={research.intro}>{copy('Tutte le voci condividono un dossier con fonti ufficiali, notizie, tesi e obiezioni. Le discussioni pubbliche su Reddit e altri social suggeriscono domande quando sono disponibili.', 'Each speaker receives the same brief with primary sources, news, arguments and objections. Public discussions on Reddit and other platforms can suggest questions when available.')}</p>
  <label className={styles.switch}><input data-testid="podcast-research-enabled" type="checkbox" checked={settings.enabled} onChange={event=>onChange({...settings,enabled:event.target.checked})}/><span>{copy('Ricerca web prima della conversazione','Web research before the conversation')}</span></label>
  {settings.enabled&&<>
   <div className={`${styles.row} ${research.controls}`}>
    <Field label={copy('Notizie da considerare','News lookback')}><select className={styles.input} data-testid="podcast-research-lookback" value={settings.lookbackDays} onChange={event=>onChange({...settings,lookbackDays:Number(event.target.value) as PodcastResearchSettings['lookbackDays']})}>
     <option value={1}>{copy('Ultime 24 ore','Last 24 hours')}</option><option value={7}>{copy('Ultimi 7 giorni','Last 7 days')}</option><option value={30}>{copy('Ultimi 30 giorni','Last 30 days')}</option>
    </select></Field>
    <Field label={copy('Orizzonte per gli scenari di mercato','Market scenario horizon')}><select className={styles.input} data-testid="podcast-research-horizon" value={settings.horizonMonths} onChange={event=>onChange({...settings,horizonMonths:Number(event.target.value) as PodcastResearchSettings['horizonMonths']})}>
     <option value={1}>{copy('1 mese','1 month')}</option><option value={6}>{copy('6 mesi','6 months')}</option><option value={12}>{copy('12 mesi','12 months')}</option>
    </select></Field>
   </div>
   {view.status==='unsaved'&&<p className={styles.notice}>{copy('Il dossier viene preparato sulla domanda salvata. La sola modifica del testo non avvia ricerche a pagamento.', 'Research uses the saved question. Editing the text alone does not trigger paid searches.')}</p>}
   {view.status==='unavailable'&&<p className={styles.notice}>{reply?.credentialConfigured===false?copy('La chiave API per la ricerca non è configurata sul server.','The research API key is not configured on the server.'):copy('La ricerca AI non è attiva nella configurazione del server.','AI research is not enabled on the server.')}</p>}
   {view.status==='uncertain'&&<p className={styles.notice}>{copy('La richiesta precedente ha un esito incerto. La ricevuta è conservata e la chiamata non viene ripetuta automaticamente.','The previous request has an uncertain outcome. Its receipt is preserved and the call is not repeated automatically.')}</p>}
   {view.status==='stale'&&<p className={styles.notice}>{copy('Il dossier conservato è scaduto o riguarda impostazioni diverse. Preparane uno aggiornato prima di avviare una nuova conversazione.','The stored dossier has expired or belongs to different settings. Prepare an updated one before starting a new conversation.')}</p>}
   {view.status==='error'&&<p className={styles.notice}>{copy('Riprova la verifica per controllare la ricevuta salvata. Questa azione non avvia una nuova ricerca.','Retry verification to check the saved receipt. This does not start a new search.')}</p>}
   <div className={research.actions}><button type="button" className={styles.secondary} data-testid="podcast-research-prepare" disabled={!view.canPrepare} onClick={()=>void prepare()}>{busy?copy('Ricerca in corso…','Researching…'):view.ready?copy('Dossier già pronto','Dossier already ready'):record?.status==='failed'&&reply?.scopeMatches!==false?copy('Nuovo tentativo','New attempt'):record?copy('Prepara ricerca aggiornata','Prepare updated research'):copy('Prepara ricerca web','Prepare web research')}</button>
    {id&&<button type="button" className={styles.linkButton} data-testid="podcast-research-refresh" disabled={busy||verifying} onClick={()=>{setError('');void refresh();}}>{loadError?copy('Riprova verifica','Retry verification'):copy('Aggiorna stato','Refresh status')}</button>}
   </div>
   <p className={research.meta}>{copy('Ricerca con','Research via')} <strong>OpenAI{reply?.model?` · ${reply.model}`:''}</strong>{record?.asOf&&<><br/>{copy('Riferimenti al','As of')} <strong>{displayDate(record.asOf,english,true)}</strong></>}</p>
  </>}
  {(loadError||error)&&<div className={styles.error} role="alert">{loadError||error}</div>}
  {record?.issue&&settings.enabled&&!unsaved&&!loadError&&!error&&<p className={styles.notice}>{record.issue}</p>}
  {dossier&&view.ready&&<PodcastDossier dossier={dossier}/>}
 </section>;
}

export function PodcastDossier({dossier}:{dossier:PodcastResearchDossier}){
 const copy=usePodcastCopy(),english=copy('it','en')==='en';
 const kinds={primary:copy('Fonte primaria','Primary source'),news:copy('Stampa','News outlet'),
  analysis:copy('Approfondimento','Analysis'),social:copy('Discussione pubblica','Public discussion')};
 const sourceFor=(id:string)=>dossier.sources.find(source=>source.id===id);
 const sourceLink=(id:string)=>{const source=sourceFor(id),url=source&&podcastResearchSourceUrl(source.url);return source&&url?<a key={id} href={url} target="_blank" rel="noopener noreferrer">{source.title}</a>:null;};
 return <div className={research.dossier} data-testid="podcast-research-dossier">
   <p>{dossier.overview}</p>
   <h3>{copy('Fatti e riscontri','Findings & evidence')}</h3>
   <ul className={research.facts}>{dossier.facts.map(fact=><li key={fact.id}>{fact.text}<div className={research.references}>{fact.sourceIds.map(sourceLink)}</div></li>)}</ul>
   {dossier.positions&&dossier.positions.length>0&&<>
    <h3>{copy('Tesi e obiezioni','Arguments & objections')}</h3>
    <div className={research.scenarios}>{dossier.positions.map((position,index)=><article className={research.scenario} key={index}>
     <strong>{copy('Tesi','Argument')}</strong><p>{position.argument}</p>
     <strong>{copy('Obiezione','Objection')}</strong><p>{position.objection}</p>
     <div className={research.references}>{position.sourceIds.map(sourceLink)}</div>
    </article>)}</div>
   </>}
   {dossier.socialSignals&&<>
    <h3>{copy('Cosa emerge dai social','Public discussion')}</h3>
    {dossier.socialSignals.length>0?<><p>{copy('Esempi di opinioni e domande pubbliche. Il campione non rappresenta la popolazione.', 'Examples of public opinions and questions. The sample is not representative.')}</p>
     <ul className={research.facts}>{dossier.socialSignals.map((signal,index)=><li key={index}>{signal.text}
      <div className={research.references}>{sourceLink(signal.sourceId)}</div>
     </li>)}</ul></>:<p>{copy('Nessuna discussione pubblica verificabile nel periodo scelto.', 'No verifiable public discussions found in this period.')}</p>}
   </>}
   {dossier.scenarios.length>0&&<>
   <h3>{copy('Tre scenari, con condizioni','Three conditional scenarios')}</h3>
   <div className={research.scenarios}>{(['bull','base','bear'] as const).map(kind=>{const scenario=dossier.scenarios.find(item=>item.kind===kind);if(!scenario)return null;return <article className={research.scenario} data-kind={kind} key={kind}>
    <h4>{kind==='bull'?copy('Scenario favorevole','Favourable scenario'):kind==='base'?copy('Scenario centrale','Central scenario'):copy('Scenario avverso','Adverse scenario')} · {scenario.horizonMonths} {copy('mesi','months')}</h4>
    <p>{scenario.summary}</p><strong>{copy('Condizioni necessarie','Required conditions')}</strong><ul>{scenario.conditions.map((condition,index)=><li key={index}>{condition}</li>)}</ul>
    <strong>{copy('Cosa lo smentirebbe','What would invalidate it')}</strong><ul>{scenario.invalidation.map((condition,index)=><li key={index}>{condition}</li>)}</ul>
    {scenario.target&&<div className={research.target}>{copy('Target riportato dalla fonte','Target reported by the source')}: {scenario.target.text}<div className={research.references}>{sourceLink(scenario.target.sourceId)}</div></div>}
   </article>;})}</div>
   </>}
   <h3>{copy('Fonti consultabili','Sources you can open')}</h3>
   <ol className={research.sources}>{dossier.sources.map(source=>{const url=podcastResearchSourceUrl(source.url);return <li key={source.id}>{url?<a href={url} target="_blank" rel="noopener noreferrer">{source.title}</a>:source.title}<small>{source.kind&&kinds[source.kind]+' · '}{url?new URL(url).hostname:''}{source.publishedAt?` · ${displayDate(source.publishedAt,english)}`:''}</small></li>;})}</ol>
   {dossier.scenarios.length>0&&<p className={research.footnote}>{copy('Gli scenari sono ipotesi. Le stime citate restano attribuite alle rispettive fonti.', 'Scenarios are hypothetical. Estimates remain attributed to their sources.')}</p>}
 </div>;
}
