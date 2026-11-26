'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { TgStage } from '@conclavia/avatar-kit/formats/tg/react';
import type { TgFrame } from '@conclavia/avatar-kit/formats/tg';
import { TG_PRODUCTS, TG_PLATFORM_LABELS } from '@/lib/tg/config';
import type { TgEdition, TgJob, TgProduct } from '@/lib/tg/types';
import type { tgReadiness } from '@/lib/tg/readiness';
import styles from './TgStudio.module.css';
import { TgNavigation } from './TgNavigation';
import {dailyStudioConfig} from './daily-studio-theme';
import {names as moodNames,type PodcastEmotion} from '@conclavia/avatar-kit/performance';
import {tgSpeechPlan} from '@/lib/tg/speech-plan';
import { TG_STATE_NAMES } from '@/lib/tg/presentation';
import { dailySiteProduct } from '@/lib/tg/schedule';
const moods=Object.keys(moodNames) as PodcastEmotion[];
type EditionConfig = { product: TgProduct; revision: number; dirty?: boolean; readiness?: ReturnType<typeof tgReadiness> };
async function api<T>(url: string, init?: RequestInit): Promise<T> { const response = await fetch(url, { ...init, cache: 'no-store', headers: { 'Content-Type': 'application/json', ...init?.headers } }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Operazione TG non riuscita'); return data; }
export function TgStudio() {
  const [editions, setEditions] = useState<EditionConfig[]>(TG_PRODUCTS.map(product => ({ product, revision: 0 })));
  const [selected, setSelected] = useState<TgEdition>('it'), [jobs, setJobs] = useState<TgJob[]>([]), [jobId, setJobId] = useState<string>();
  const [portrait, setPortrait] = useState(false), [time, setTime] = useState(0), [pending, setPending] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [previewMood,setPreviewMood]=useState<PodcastEmotion|'automatic'>('automatic');
  const current = editions.find(x => x.product.edition === selected)!, product = current.product, dirty = current.dirty === true;
  const job = jobs.find(x => x.id === jobId && x.edition === selected) ?? jobs.find(x=>x.edition===selected), isItalian = selected === 'it';
  const speech = tgSpeechPlan(product), daily = product.productionStandard === 'cdaily-v1';
  useEffect(() => { let active = true; const controller = new AbortController();
    const load = () => { void api<{editions: EditionConfig[]}>('/api/tg/config', {signal:controller.signal}).then(data=>{if(active)setEditions(all=>all.map(current=>({...current,readiness:data.editions.find(x=>x.product.edition===current.product.edition)?.readiness})));}).catch(()=>undefined); void api<{jobs: TgJob[]}>('/api/tg/editions', { signal: controller.signal }).then(data => { if (active) setJobs(data.jobs); }).catch(() => { if (active) setError('Archivio TG non raggiungibile'); }); };
    void api<{editions: EditionConfig[]}>('/api/tg/config', { signal: controller.signal }).then(data => { if (active) setEditions(data.editions); }).catch(() => { if (active) setError('Configurazione TG non raggiungibile'); });
    load(); const timer = setInterval(load, 5000); return () => { active = false; controller.abort(); clearInterval(timer); };
  }, []);
  useEffect(() => { const timer = setInterval(() => setTime(t => t + .12), 120); return () => clearInterval(timer); }, []);
  function change(update: Partial<TgProduct>) { setEditions(all => all.map(x => x.product.edition === selected ? { ...x, dirty: true, product: { ...x.product, ...update } } : x)); }
  async function act(action: () => Promise<void>) { setPending(true); setError(''); setNotice(''); try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Operazione TG non riuscita'); } finally { setPending(false); } }
  async function save() { const data = await api<EditionConfig>('/api/tg/config', { method: 'PUT', body: JSON.stringify({ product, revision: current.revision }) }); setEditions(all => all.map(x => x.product.edition === selected ? data : x)); setNotice('Configurazione salvata. Le edizioni già avviate conservano la loro impostazione.'); }
  async function queue() { if (dirty) await save(); const data = await api<{job: TgJob}>('/api/tg/editions', { method: 'POST', body: JSON.stringify({ edition: selected }) }); setJobs(all => [data.job, ...all.filter(x => x.id !== data.job.id)]); setJobId(data.job.id); setNotice('Edizione accodata. Il worker produce il video; la prima pubblicazione richiede la tua revisione.'); }
  const frame: TgFrame = { brand: product.name, edition: isItalian ? 'Italia' : 'World', date: new Intl.DateTimeFormat(isItalian ? 'it-IT' : 'en-GB', { timeZone: product.timezone, dateStyle: 'medium' }).format(new Date()),
    headline: isItalian ? 'Capire il presente. Una notizia alla volta.' : 'A clearer picture. One story at a time.', context: isItalian ? 'Che cosa è successo. Perché conta. Che cosa cambia per te.' : 'What happened. Why it matters. What changes next.', change: isItalian ? 'Fatti, contesto e conseguenze documentate.' : 'Facts, context and documented consequences.', sources: ['FONTI TRACCIABILI', 'COPIONE ORIGINALE'], story: 1, totalStories: isItalian ? 5 : 6, seconds: time % product.seconds, duration: product.seconds, demo: true, portrait,
    speakers: Array.from({ length: product.presenters }, (_, i) => {
      const speaking=Math.floor(time/6)%product.presenters===i;
      return {name:daily?'Alex 2':isItalian?i===0?'Riccardo':'Sofia':i===0?'Alex':'Maya',speaking,
        emotion:speaking?(previewMood==='automatic'?moods[Math.floor(time/6)%moods.length]:previewMood):'attention',intensity:speaking?.85:.38,
        viseme:Math.sin(time*5)>0?'a':'rest',performance:{cueId:'preview-'+Math.floor(time/6),progress:(time%6)/6,durationSeconds:6,phase:'delivery',gaze:speaking?'camera':'partner',gazeDirection:i===0?1:-1,listening:!speaking},audioLevel:.28+Math.sin(time*4)*.18};
    }) };
  return <main className={styles.root} data-testid="tg-studio"><TgNavigation/>
    <header className={styles.heading}><div><div className={styles.eyebrow}>LA REDAZIONE QUOTIDIANA DI CONCLAVIA</div><h1>Le notizie. Il contesto.</h1><p>Lo studio e il formato delle edizioni Italia e World. Per leggere il copione, guardare i video e seguire le lavorazioni, apri la Redazione.</p></div><Link className={styles.button} href="/podcast/tg/redazione">Apri la Redazione →</Link></header>
    <div className={styles.cards}>{editions.map(({product: p}) => <button type="button" key={p.edition} className={`${styles.card} ${p.edition === selected ? styles.selected : ''}`} data-testid={`tg-edition-${p.edition}`} aria-pressed={p.edition === selected} onClick={() => { setSelected(p.edition); setJobId(undefined); }}><div className={styles.cardHeader}><h2>{p.name}</h2><span className={styles.edition}>{p.language === 'it' ? 'ITALIANO' : 'ENGLISH'}</span></div><div className={styles.meta}><span>{p.productionStandard==='cdaily-v1'?'Durata naturale':`${Math.floor(p.seconds / 60)}:${String(p.seconds % 60).padStart(2,'0')} di formato`}</span><span>{dailySiteProduct(p)?'Pubblicazione dopo i controlli':`Uscita ${p.publishTime} · ${p.timezone}`}</span><span>Revisione editoriale</span></div></button>)}</div>
    {error && <div role="alert" className={styles.error}>{error}</div>}{notice && <div role="status" className={styles.notice}>{notice}</div>}
    <div className={styles.grid}><div className={styles.main}>
      <section className={styles.panel}><div className={styles.toolbar}><h2>L’identità del TG</h2><div className={styles.switches}><button className={styles.chip} aria-pressed={!portrait} onClick={() => setPortrait(false)}>16:9 · episodio</button><button className={styles.chip} aria-pressed={portrait} onClick={() => setPortrait(true)}>9:16 · social</button></div></div><div className={`${styles.preview} ${portrait ? styles.portrait : ''}`}><TgStage frame={frame} studio={dailyStudioConfig} /></div><label className={styles.field}>Prova un’espressione<select data-testid="tg-preview-mood" value={previewMood} onChange={e=>setPreviewMood(e.target.value as PodcastEmotion|'automatic')}><option value="automatic">Tutti i mood · sequenza automatica</option>{moods.map(mood=><option key={mood} value={mood}>{moodNames[mood]}</option>)}</select></label><p className={styles.previewNote}>La prova cambia solo questa anteprima, senza audio. Nelle puntate ogni frase segue il proprio mood. Studio, recitazione e renderer sono gli stessi dei video esportati.</p></section>
      <section className={`${styles.panel} ${styles.policy}`}><div><strong>Fatti, non tifoserie</strong><p>Almeno due fonti indipendenti per notizia. Dichiarazioni attribuite e incertezze esplicite.</p></div><div><strong>Che cosa cambia</strong><p>Ogni edizione valuta le notizie della propria giornata, con date, contesto e attualità verificabili.</p></div><div><strong>Perché conta</strong><p>Ogni notizia spiega una conseguenza concreta. Niente titoli costruiti solo per attirare clic.</p></div></section>
      {job && <section className={styles.panel} data-testid="tg-review">
        <p className={styles.label}>Ultima lavorazione · {job.date}</p>
        <h2>{TG_STATE_NAMES[job.state] ?? job.state}</h2>
        <p>{job.script?.title || job.product.name}</p>
        {job.issues.map((issue,i) => <p key={i} className={styles.error}>{issue}</p>)}
        <Link className={styles.button} href={`/podcast/tg/redazione?job=${job.id}`}>Apri questa edizione →</Link>
      </section>}
    </div><aside className={styles.aside}>
      <section className={styles.panel}><h2>Formato dell’edizione</h2>
        <label className={styles.field}>Nome<input value={product.name} maxLength={70} onChange={e => change({name:e.target.value})}/></label>
        {!daily && <label className={styles.field}>Durata del formato<select value={product.seconds} onChange={e => change({seconds:Number(e.target.value)})}>{[60,90,120,180,240,300].map(n => <option key={n} value={n}>{n===90?'1 minuto e 30 secondi':`${n / 60} minuti`}</option>)}</select></label>}
        <label className={styles.field}>In conduzione<select data-testid="tg-presenters" value={product.presenters} onChange={e => change({presenters:Number(e.target.value) as 1|2})}><option value={1}>Una voce · ritmo da notiziario</option><option value={2} disabled={daily}>Due voci · spiegazioni e domande</option></select></label>
        {daily && <p>Fino a otto notizie, scelte per rilevanza. La durata segue il racconto, senza un minutaggio da riempire.</p>}
        <p className={styles.previewNote}>Voce: {speech.voices.join(' e ')} · {speech.provider==='elevenlabs'?'ElevenLabs':'Inworld'}</p>
        <div className={styles.actions}><button className={`${styles.button} ${styles.secondary}`} disabled={pending || !dirty} onClick={() => void act(save)}>{pending?'Salvataggio…':'Salva formato'}</button></div>
        {dirty && <p role="status" className={styles.previewNote}>Modifiche non ancora salvate.</p>}
        <p className={styles.previewNote}>Programmazione, canali e approvazioni sono in <Link href="/podcast/tg/redazione">Redazione</Link>.</p>
        <details className={styles.manualActions}><summary>Preparazione manuale</summary><p>Avvia la produzione di oggi usando la configurazione selezionata. Questa operazione usa i servizi di produzione.</p><button className={styles.button} data-testid="tg-prepare" disabled={pending} onClick={() => void act(queue)}>Prepara edizione di oggi</button></details>
      </section>
      <section className={styles.panel}><h2>Prima della messa in onda</h2>{current.readiness?.checks.map(check => <div className={styles.status} key={check.id}><i className={`${styles.dot} ${check.ready ? styles.ok : ''}`}/><span>{check.label}</span><span>{check.ready ? 'Pronto' : 'Da collegare'}</span></div>)}<h3 className={styles.label}>Canali dell’edizione</h3><div className={styles.channels}>{current.readiness?.channels.map(channel => <span className={`${styles.channel} ${channel.ready ? styles.channelReady : ''}`} key={channel.platform}>{TG_PLATFORM_LABELS[channel.platform]} · {channel.ready ? 'pronto' : 'da collegare'}</span>)}</div><p className={styles.previewNote}>Spotify video richiede un host compatibile. TikTok usa il connettore Metricool, da collegare al brand TG. Puoi avviare i canali già collegati e aggiungere gli altri in seguito.</p></section>
      <section className={styles.panel}><h2>Ultime edizioni</h2><div className={styles.jobs}>{jobs.filter(x => x.edition === selected).map(item => <Link className={styles.job} key={item.id} data-testid="tg-job" href={`/podcast/tg/redazione?job=${item.id}`}><strong>{new Date(`${item.date}T12:00:00`).toLocaleDateString('it-IT',{day:'numeric',month:'long'})}</strong><small>{TG_STATE_NAMES[item.state] ?? item.state}</small></Link>)}</div>{!jobs.some(x => x.edition === selected) && <p>La prima edizione nasce da qui. Nessuna ricerca o pubblicazione parte aprendo questa pagina.</p>}</section>
    </aside></div>
  </main>;
}
