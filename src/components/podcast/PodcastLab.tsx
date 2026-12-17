'use client';
import Link from 'next/link';
import Image from 'next/image';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {StudioRenderer,type StudioDirection,type StudioShot} from '@conclavia/avatar-kit/studio';
import {podcastPilot} from '@/lib/podcast/pilot-bitcoin';
import type {PodcastProgramme} from '@/lib/podcast/recorded-episode';
import {buildPilotSpeechTracks,pilotStudioFrame,pilotTurnAt,validatePilotAudio,type PilotAudioManifest,type PilotSpeechTracks} from '@/lib/podcast/pilot-timeline';
import styles from './PodcastLab.module.css';

type Camera=StudioShot|'auto';
interface LabApi {readonly ready:boolean;readonly duration:number;seek:(seconds:number)=>Promise<void>;canvas:()=>HTMLCanvasElement|null;cover?:()=>string;diagnostics:()=>unknown}
declare global {interface Window {__PODCAST_POC__?:LabApi}}
const directions=[
 {id:'salon',number:'01',name:'Salotto',description:'Un tavolo, tre prospettive. Luce calda e regia da conversazione.',tag:'La proposta principale'},
 {id:'editorial',number:'02',name:'Editoriale',description:'Ritratti, spazio e parole. La chiarezza di un magazine animato.',tag:'Essenziale e leggibile'},
 {id:'signal',number:'03',name:'Segnale',description:'Identità sintetiche dichiarate. Un confronto nel mondo digitale.',tag:'Più sperimentale'},
] as const;
const clock=(seconds:number)=>`${Math.floor(Math.max(0,seconds)/60)}:${String(Math.floor(Math.max(0,seconds)%60)).padStart(2,'0')}`;
function PlayIcon({pause=false}:{pause?:boolean}){return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{pause?<><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></>:<path d="M7 4.5v15l13-7.5z"/>}</svg>;}

export function PodcastLab({renderOnly=false,initialDirection='salon',initialShot='auto',portrait=false,single=false,programme=podcastPilot,assetBase='/podcast/pilot-bitcoin',episodeSha256}:{
 renderOnly?:boolean;initialDirection?:StudioDirection;initialShot?:Camera;portrait?:boolean;single?:boolean;
 programme?:PodcastProgramme;assetBase?:string;episodeSha256?:string;
}){
 const [direction,setDirection]=useState<StudioDirection>(initialDirection),[shot,setShot]=useState<Camera>(initialShot);
 const [manifest,setManifest]=useState<PilotAudioManifest>(),[ready,setReady]=useState(false),[time,setTime]=useState(0);
 const [playing,setPlaying]=useState(false),[captions,setCaptions]=useState(true),[tab,setTab]=useState<'dialogue'|'sources'>('dialogue');
 const [error,setError]=useState(''),[wide,setWide]=useState(false);
 const [mobile,setMobile]=useState(false);
 const vertical=portrait||(!renderOnly&&mobile);
 const canvasRef=useRef<HTMLCanvasElement>(null),audioRef=useRef<HTMLAudioElement>(null),rendererRef=useRef<StudioRenderer|null>(null);
 const tracksRef=useRef<PilotSpeechTracks>(new Map()),timeRef=useRef(0),renderReady=useRef(false);
 const stateRef=useRef({manifest,direction,shot,captions});
 useEffect(()=>{const query=matchMedia('(max-width: 560px)');const update=()=>setMobile(query.matches);
  update();query.addEventListener('change',update);return()=>query.removeEventListener('change',update);},[]);
 useEffect(()=>{stateRef.current={manifest,direction,shot,captions};},[manifest,direction,shot,captions]);
 const paint=useCallback((at:number)=>{
  const state=stateRef.current;
  rendererRef.current?.render(at,pilotStudioFrame(at,{manifest:state.manifest,tracks:tracksRef.current,direction:state.direction,
   shot:state.shot==='auto'?undefined:state.shot,captions:state.captions,single,programme}));
 },[single,programme]);
 const seek=useCallback(async(at:number)=>{
  const seconds=Math.max(0,Math.min(stateRef.current.manifest?.seconds??0,at));
  if(seconds<timeRef.current-.01)rendererRef.current?.reset();
  audioRef.current?.pause();
  // Offline capture owns an exact frame clock. It need not seek the audio
  // decoder, update controls or wait for display refresh for every image.
  if(renderOnly){timeRef.current=seconds;paint(seconds);return;}
  if(audioRef.current)audioRef.current.currentTime=seconds;
  timeRef.current=seconds;setTime(seconds);setPlaying(false);paint(seconds);
  await new Promise<void>(resolve=>requestAnimationFrame(()=>{paint(seconds);resolve();}));
 },[paint,renderOnly]);
 useEffect(()=>{
  const canvas=canvasRef.current;if(!canvas)return;
  const renderer=new StudioRenderer(canvas);rendererRef.current=renderer;
  let animation=0,previous=0;
  const loop=(now:number)=>{
   animation=requestAnimationFrame(loop);
   if(now-previous<1000/30)return;previous=now;
   const audio=audioRef.current;
   if(audio&&!audio.paused){timeRef.current=audio.currentTime;setTime(audio.currentTime);}
   paint(timeRef.current);
  };
  paint(0);if(!renderOnly)animation=requestAnimationFrame(loop);
  return()=>{cancelAnimationFrame(animation);renderer.dispose();rendererRef.current=null;};
 },[paint,vertical,renderOnly]);
 useEffect(()=>{
  const controller=new AbortController();let cancelled=false;
  void(async()=>{
   try{
    const response=await fetch(assetBase+'/audio.json',{signal:controller.signal,cache:'no-store'});
    if(!response.ok)throw Error('La traccia audio non è ancora disponibile.');
    const data=validatePilotAudio(await response.json(),programme,assetBase,episodeSha256);
    const media=await fetch(data.audioUrl,{signal:controller.signal});if(!media.ok)throw Error('Impossibile caricare le tre voci.');
    const context=new AudioContext();
    try{const buffer=await context.decodeAudioData(await media.arrayBuffer());
     if(Math.abs(buffer.duration-data.seconds)>.08)throw Error('La durata del dialogo non corrisponde alla traccia audio.');
     tracksRef.current=buildPilotSpeechTracks(data,buffer.getChannelData(0),buffer.sampleRate);
    }finally{await context.close();}
    await document.fonts.ready;if(cancelled)return;
    stateRef.current={...stateRef.current,manifest:data};setManifest(data);renderReady.current=true;setReady(true);paint(timeRef.current);
   }catch(cause){if(!cancelled)setError(cause instanceof Error?cause.message:'Impossibile aprire il pilota.');}
  })();
  return()=>{cancelled=true;controller.abort();renderReady.current=false;};
 },[paint,programme,assetBase,episodeSha256]);
 useEffect(()=>{
  window.__PODCAST_POC__={get ready(){return renderReady.current&&Boolean(rendererRef.current);},
   get duration(){return stateRef.current.manifest?.seconds??0;},seek,canvas:()=>canvasRef.current,
   ...(renderOnly?{cover:()=>{
    const renderer=rendererRef.current,canvas=canvasRef.current;
    if(!renderer||!canvas||!renderReady.current)throw Error('La copertina richiede la puntata caricata.');
    const frame=pilotStudioFrame(0,{direction:stateRef.current.direction,programme,captions:false});
    renderer.reset();renderer.render(0,{...frame,topic:programme.title,shot:'wide',
     caption:programme.speakers.map(speaker=>speaker.name).join(' · '),
     speakers:frame.speakers.map(speaker=>({...speaker,speaking:false,audioLevel:0,viseme:'rest',
      performance:{...speaker.performance,listening:true,gaze:'camera'}}))});
    return canvas.toDataURL('image/jpeg',.96);
   }}:{}),
   diagnostics:()=>({time:timeRef.current,frame:rendererRef.current?.sample(),audioReady:renderReady.current,
    ...(episodeSha256?{episodeId:programme.id,episodeSha256}:{}),offlineFrameClock:renderOnly})};
  return()=>{delete window.__PODCAST_POC__;};
 },[seek,episodeSha256,programme,renderOnly]);
 const changeDirection=(value:StudioDirection)=>{rendererRef.current?.reset();stateRef.current={...stateRef.current,direction:value};setDirection(value);paint(timeRef.current);};
 const toggle=async()=>{
  const audio=audioRef.current;if(!audio||!manifest)return;
  if(!audio.paused){audio.pause();setPlaying(false);return;}
  if(audio.currentTime>=manifest.seconds-.05){audio.currentTime=0;timeRef.current=0;rendererRef.current?.reset();}
  try{await audio.play();setPlaying(true);setError('');}catch{setError('Premi di nuovo Riproduci per ascoltare la puntata.');}
 };
 const current=pilotTurnAt(manifest,time),selected=directions.find(item=>item.id===direction)!;
 const pilot=programme.mode==='scripted-pilot',titleBreak=programme.title.indexOf(':');
 const videoUrl=assetBase+(pilot?'/conclavia-bitcoin-salon.mp4':'/conclavia-bitcoin-episode-01.mp4');
 const canvas=<canvas ref={canvasRef} width={vertical?1080:1920} height={vertical?1920:1080}
  className={styles.canvas} style={{aspectRatio:vertical?'9 / 16':'16 / 9'}} data-testid="podcast-lab-canvas" aria-label={`Studio podcast con ${programme.speakers.map(speaker=>speaker.name).join(', ')}`}/>;
 const audio=<audio ref={audioRef} src={manifest?.audioUrl} preload="auto" onEnded={()=>setPlaying(false)} onPause={()=>setPlaying(false)}/>;
 if(renderOnly)return <div className={styles.renderOnly} data-podcast-lab data-podcast-render>{canvas}{audio}</div>;
 return <div className={styles.root} data-podcast-lab>
  <header className={styles.header}>
   <Link href="/podcast" className={styles.wordmark}><span className={styles.symbol}>c.</span><span>conclavia<span className={styles.wordmarkSub}>PODCAST STUDIO</span></span></Link>
   <nav aria-label="Navigazione studio"><a href="#studio" aria-current="page">Lo studio</a><a href="#direzioni">Le direzioni</a><Link href="/podcast/preview">Studio classico <span>↗</span></Link></nav>
   <span className={styles.privateBadge}><i/> Anteprima privata</span>
  </header>
  <section className={styles.intro}>
   <div><p className={styles.eyebrow}>UNA CONVERSAZIONE CONCLAVIA</p><h1>Il valore di una <em>buona domanda.</em></h1>
    <p className={styles.lead}>Tre voci, punti di vista diversi. Il tempo di capirsi, il coraggio di non essere d’accordo.</p></div>
   <div className={styles.episodeMark}><span>EPISODIO</span><strong>01</strong><span>BITCOIN</span></div>
  </section>
  <div id="studio" className={`${styles.workspace} ${wide?styles.expanded:''}`}>
   <section className={styles.screenSection} aria-label="Anteprima audiovisiva">
    <div className={styles.screenTop}><span><i/> {selected.name.toUpperCase()}</span><span>{programme.speakers.length} VOCI AI <b>·</b> {pilot?'PILOTA MONTATO':'CONVERSAZIONE MONTATA'}</span></div>
    <div className={styles.screen} data-format={vertical?'portrait':'landscape'}>{canvas}{!ready&&<div className={styles.loading}>{error||'Caricamento delle voci…'}</div>}</div>
    {audio}
    <div className={styles.transport}>
     <button type="button" className={styles.play} disabled={!ready} onClick={()=>void toggle()} aria-label={playing?'Pausa':'Riproduci la puntata'}><PlayIcon pause={playing}/></button>
     <span className={styles.time}>{clock(time)}</span>
     <input aria-label="Posizione nella puntata" type="range" min="0" max={manifest?.seconds??1} step=".05" value={time} disabled={!ready}
      onChange={event=>void seek(Number(event.target.value))} className={styles.timeline}/>
     <span className={styles.duration}>{clock(manifest?.seconds??0)}</span>
     <button className={`${styles.control} ${captions?styles.enabled:''}`} aria-label="Sottotitoli" aria-pressed={captions} onClick={()=>setCaptions(value=>!value)}>CC</button>
     <button className={styles.control} aria-label={wide?'Riduci anteprima':'Espandi anteprima'} onClick={()=>setWide(value=>!value)}>⛶</button>
    </div>
    <div className={styles.cameraBar}><span>INQUADRATURA</span><div>{([['auto','Regia automatica'],['wide','Il tavolo'],['speaker','Chi parla'],['duo','Botta e risposta']] as const).map(([id,label])=><button key={id} onClick={()=>setShot(id)} aria-pressed={shot===id}>{label}</button>)}</div></div>
    {error&&ready&&<p role="alert" className={styles.error}>{error}</p>}
   </section>
   <aside className={styles.episode}>
    <p className={styles.eyebrow}>LA PRIMA CONVERSAZIONE</p><h2>{titleBreak<0?programme.title:<>{programme.title.slice(0,titleBreak+1)}<br/><em>{programme.title.slice(titleBreak+1).trim()}</em></>}</h2>
    <p className={styles.description}>{programme.subtitle}</p>
    <div className={styles.meta}><span>{ready?clock(manifest!.seconds):'—'} MIN</span><span>{programme.speakers.length} INTERLOCUTORI</span><span>ITALIANO</span></div>
    <div className={styles.tabs} role="tablist" aria-label="Contenuti puntata"><button role="tab" aria-selected={tab==='dialogue'} onClick={()=>setTab('dialogue')}>Il dialogo</button><button role="tab" aria-selected={tab==='sources'} onClick={()=>setTab('sources')}>Le fonti <span>{programme.sources.length}</span></button></div>
    {tab==='dialogue'?<div className={styles.transcript} role="tabpanel">{programme.turns.map(turn=>{
     const speaker=programme.speakers.find(item=>item.id===turn.speakerId)!;
     const timing=manifest?.turns.find(item=>item.id===turn.id);
     return <button key={turn.id} className={`${styles.turn} ${current?.id===turn.id?styles.activeTurn:''}`} onClick={()=>timing&&void seek(timing.start)} disabled={!timing}>
      <span className={styles.turnName} style={{color:speaker.accent}}>{speaker.name}<small>{timing?clock(timing.start):'—'}</small></span><span>{turn.text}</span></button>;
    })}</div>:<div className={styles.sourceList} role="tabpanel"><p>La conversazione parte da documenti verificabili. I punti di vista restano distinti dai fatti.</p>{programme.sources.map(source=><a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.title}<span>↗</span></a>)}</div>}
    <a className={styles.download} href={videoUrl} download>Scarica il video <span>↓</span></a>
   </aside>
  </div>
  <section className={styles.cast} aria-label="Gli interlocutori">{programme.speakers.map((speaker,index)=><article key={speaker.id}>
   <span className={styles.castNumber}>0{index+1}</span><div className={styles.castAvatar} style={{'--accent':speaker.accent} as CSSProperties}>{speaker.name.slice(0,1)}</div>
   <div><h3>{speaker.name}<span>AI</span></h3><p>{speaker.role}</p></div><span className={styles.castListening}>{current?.speakerId===speaker.id?'Sta parlando':'In ascolto'}</span>
  </article>)}</section>
  <section id="direzioni" className={styles.directions}>
   <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>LA STESSA CONVERSAZIONE, TRE ATMOSFERE</p><h2>Come vuoi <em>guardarla?</em></h2></div><p>Confronta scena, personaggi e regia.<br/>Le voci e il dialogo restano gli stessi.</p></div>
   <div className={styles.directionGrid}>{directions.map(item=><button key={item.id} onClick={()=>changeDirection(item.id)} aria-pressed={direction===item.id} className={`${styles.directionCard} ${direction===item.id?styles.selectedDirection:''}`}>
    <div className={`${styles.directionImage} ${styles[item.id]}`}><Image src={`${assetBase}/${item.id}-preview.jpg`} width={960} height={540} unoptimized loading="eager" alt={`Anteprima della direzione ${item.name}`}/><span>{item.number}</span></div>
    <div className={styles.directionCopy}><span className={styles.directionTag}>{item.tag}</span><h3>{item.name}<span>{direction===item.id?'✓':'↗'}</span></h3><p>{item.description}</p></div>
   </button>)}</div>
  </section>
  <footer className={styles.footer}><span>CONCLAVIA PODCAST</span><p>Voci virtuali. Domande reali.</p><Link href="/podcast/new?template=bitcoin">{pilot?'Prepara la puntata completa':'Apri la configurazione della puntata'} ↗</Link></footer>
 </div>;
}
