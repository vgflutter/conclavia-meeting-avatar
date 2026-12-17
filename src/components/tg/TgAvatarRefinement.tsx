'use client';
import {useEffect,useRef,useState} from 'react';
import {withStudioWardrobe} from '@conclavia/avatar-kit/characters/robot';
import {TgPromoRenderer,loadTgPromoAssets,tgPromoFrameAt,type TgPromoSequence} from '@conclavia/avatar-kit/formats/tg';
import {names,planPerformancePhrases,type PodcastEmotion,type PerformanceChoreography} from '@conclavia/avatar-kit/performance';
import {dailyVideoIdentity} from './daily-video-identity';
import {dailyAlexStudioVideoIdentity} from './daily-alex-studio-video-identity';
import {dailyCopperStudioVideoIdentity} from './daily-copper-studio-video-identity';
import {dailyAmbraStudioVideoIdentity} from './daily-ambra-studio-video-identity';
import {dailyStudioVideoIdentity} from './daily-studio-video-identity';
import {directDailyLaunchMotion} from './daily-launch-motion';
import {alexGestureDuration,alexGesturePlan,alexGestures,type AlexGesture} from './alex-rehearsal';
import {TgNavigation} from './TgNavigation';
import styles from './TgAvatarRefinement.module.css';

const source='/daily-launch/revisions/avatar-refined-presence-20261023';
const studioThreeQuarter=28*Math.PI/180;
const portraits={copper:'Alex Rame',graphite:'Alex Grafite',alex:'Alex',magnetic:'Alex magnetico',daily:'Alex classico',amber:'Ambra',titanium:'Titanio'} as const;
const graphite={...dailyAlexStudioVideoIdentity,palette:withStudioWardrobe(dailyAlexStudioVideoIdentity.palette,'graphite')};
type Finish='original'|'shell'|'sculpted'|'studio'|keyof typeof portraits;
type Gesture='audio'|AlexGesture;
const preciseContact=(value:Gesture)=>value==='palms-joined'||value==='chin-touch';
type ReviewApi={frame:(time:number,capture?:boolean)=>string;sample:()=>unknown;duration:number};
declare global {interface Window{conclaviaAvatarReview?:ReviewApi}}
/** Product review only: one cached take, one clock and the canonical shared rig. */
export function TgAvatarRefinement(){
 const canvas=useRef<HTMLCanvasElement>(null),audio=useRef<HTMLAudioElement>(null),draw=useRef<(t:number,capture?:boolean)=>string>(()=>'');
 const clock=useRef<number|null>(null),mood=useRef<PodcastEmotion|'audio'>('audio'),gesture=useRef<Gesture>('audio'),reset=useRef(()=>{});
 const viewYaw=useRef(0);
 const [posture,setPosture]=useState<'standing'|'desk'>('standing');
 const [finish,setFinish]=useState<Finish>('copper'),[portrait,setPortrait]=useState(false),[loaded,setLoaded]=useState(''),[error,setError]=useState('');
 const [sequence,setSequence]=useState<TgPromoSequence>(),[playing,setPlaying]=useState(false),[time,setTime]=useState(0),[emotion,setEmotion]=useState<PodcastEmotion|'audio'>('audio');
 const [movement,setMovement]=useState<Gesture>('audio');
 const [threeQuarter,setThreeQuarter]=useState(false);
 const [close,setClose]=useState(true);
 const study=finish in portraits;
 const portraitName=study?portraits[finish as keyof typeof portraits]:'Alex';
 const shot=[finish,portrait,posture,study&&close].join(':');
 const ready=loaded===shot;
 useEffect(()=>{const mediaFrame=requestAnimationFrame(()=>setPortrait(matchMedia('(max-width:700px)').matches)),controller=new AbortController();
  void fetch(source+'/manifest.json',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Prova non disponibile');return r.json();}).then(s=>{if(!controller.signal.aborted)setSequence(s);}).catch(()=>{if(!controller.signal.aborted)setError('La prova non è disponibile.');});return()=>{cancelAnimationFrame(mediaFrame);controller.abort();};
 },[]);
 useEffect(()=>{mood.current=emotion;if(audio.current?.paused)reset.current();draw.current(clock.current??audio.current?.currentTime??0);},[emotion]);
 useEffect(()=>{
  const element=canvas.current;if(!element||!sequence)return;
  let stopped=false,raf=0,renderer:TgPromoRenderer|undefined,report:unknown,lastDrawn:number|undefined;
  element.width=portrait?1080:1920;element.height=portrait?1920:1080;
  const studio=finish==='studio'||study;
  const candidate={finish:studio?'studio' as const:'sculpted' as const,posture,
   handStyle:studio||finish==='sculpted'?'anatomical' as const:finish==='shell'?'shell' as const:undefined};
  const identity=finish==='copper'?dailyCopperStudioVideoIdentity:finish==='graphite'?graphite:
   finish==='alex'||finish==='magnetic'?dailyAlexStudioVideoIdentity:finish==='amber'?dailyAmbraStudioVideoIdentity:dailyStudioVideoIdentity;
  const palette={...(studio?identity.palette:dailyVideoIdentity.palette),...candidate,
   ...(finish==='magnetic'?{studioSuspension:'magnetic' as const}:{}),
   ...(finish==='studio'?{headGeometry:'spatial' as const}:{}),
   ...(finish==='titanium'?{studioPortrait:finish}:{})};
  const config=study?{...identity,palette,...(close?{studioFraming:'close-up' as const}:{})}
   :{...dailyVideoIdentity,palette,secondaryPalette:dailyVideoIdentity.secondaryPalette?{...dailyVideoIdentity.secondaryPalette,...candidate}:undefined};
  const rehearsal=structuredClone(sequence);
  // Rehearse the same approved take under another posture; never mutate
  // the frozen published motion plan while comparing the seated direction.
  if(posture==='desk'){
   for(const cue of rehearsal.cues){delete cue.choreography;delete cue.performanceWindow;}
   for(const scene of rehearsal.scenes)for(const turn of scene.turns??[])delete turn.choreography;
  }
  const directed=directDailyLaunchMotion(rehearsal,{posture});
  const deliveryVitality=studio ? .87 : sequence.cues.find(c=>c.choreography?.vitality)?.choreography?.vitality??0;
  const moodPlans=Object.fromEntries((Object.keys(names) as PodcastEmotion[]).map(m=>[m,
   planPerformancePhrases([{cueId:'mood-rehearsal:'+m,mood:m,durationSeconds:sequence.duration,intensity:.84}],
    {seed:'avatar-mood-rehearsal',actorId:'Alex',articulated:true,vitality:deliveryVitality,phrasing:'connected',
     delivery:studio?'conversational':undefined})[0]])) as Record<PodcastEmotion,PerformanceChoreography>;
  const gesturePlans=new Map<AlexGesture,PerformanceChoreography>();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  draw.current=(t,capture=false)=>{
   if(!renderer)return '';const frame=tgPromoFrameAt(directed,t,portrait),override=mood.current,move=gesture.current;
   if(override!=='audio'){
    frame.scene={...frame.scene,id:'avatar-rehearsal',kind:'host',lines:[names[override]],kicker:'PROVA DELLE ESPRESSIONI'};
    frame.progress=1;frame.speaker={...frame.speaker,emotion:override,intensity:.84,performance:{...frame.speaker.performance,
     cueId:'mood-rehearsal:'+override,progress:Math.min(1,t/sequence.duration),durationSeconds:sequence.duration,choreography:moodPlans[override]}};frame.conversation=undefined;
   }
   if(move!=='audio'){
    const trial=alexGestures[move];
    const choreography=gesturePlans.get(move)??alexGesturePlan(move,deliveryVitality,studio);
    gesturePlans.set(move,choreography);
    frame.scene={...frame.scene,id:'hands-rehearsal',kind:'host',lines:[trial.label],kicker:'PROVA DEI GESTI'};
    frame.progress=1;frame.conversation=undefined;
    frame.speaker={...frame.speaker,speaking:true,emotion:override==='audio'?(studio?trial.mood:'attention'):override,intensity:.84,
     performance:{cueId:'hands-rehearsal',progress:Math.min(1,t/alexGestureDuration),durationSeconds:alexGestureDuration,choreography}};
   }
   if(study){
    frame.scene={...frame.scene,kind:'host',kicker:'STUDIO CDAILY',lines:[move==='audio'?names[frame.speaker.emotion??'attention']:alexGestures[move].label]};
    frame.direction={composition:'adaptive',solo:1,close:1,insertOpacity:0,titleOpacity:1};
    frame.presentation='broadcast';frame.conversation=undefined;frame.disclosure='';
    frame.brandLabel='';frame.caption='';
   }
   const yaw=finish==='studio'?viewYaw.current:0;
   renderer.render(t,frame,reduced.matches,yaw);lastDrawn=t;report=renderer.sample();element.dataset.ready='true';element.dataset.finish=finish;element.dataset.mood=override==='audio'?frame.speaker.emotion:override;element.dataset.gesture=move;element.dataset.posture=posture;
   element.dataset.view=yaw?'three-quarter':'front';
   return capture?element.toDataURL('image/png').split(',')[1]:'';
  };
  // A paused media clock holds the rendered pose too: do not rasterize the
  // identical hands sixty times per second while reviewing a still.
  const tick=()=>{if(stopped)return;const t=audio.current?.paused?(clock.current??audio.current.currentTime):audio.current?.currentTime??0;if(t!==lastDrawn){draw.current(t);setTime(t);}raf=requestAnimationFrame(tick);};
  void loadTgPromoAssets(config).then(assets=>{if(stopped)return;renderer=new TgPromoRenderer(element,assets);reset.current=()=>renderer?.reset();setLoaded(shot);setError('');tick();window.conclaviaAvatarReview={frame(t,capture=true){clock.current=t;setTime(t);return draw.current(t,capture);},sample:()=>report,duration:sequence.duration};}).catch(()=>{if(!stopped)setError('Impossibile caricare lo studio.');});
  return()=>{stopped=true;cancelAnimationFrame(raf);renderer?.dispose();delete window.conclaviaAvatarReview;draw.current=()=>'';};
 },[sequence,finish,portrait,posture,study,close,shot]);
 async function toggle(){const a=audio.current;if(!a)return;if(!a.paused){a.pause();return;}if(clock.current!==null){a.currentTime=clock.current;clock.current=null;}if(sequence&&a.currentTime>=sequence.duration-.1)a.currentTime=0;try{await a.play();}catch{setError('Premi nuovamente Play per avviare l’audio.');}}
 function seek(t:number){clock.current=null;if(audio.current)audio.current.currentTime=t;setTime(t);draw.current(t);}
 function chooseMovement(value:Gesture){
  gesture.current=value;setMovement(value);
  if(value==='interlace')setPosture('desk');
  if(preciseContact(value)&&(finish==='original'||finish==='shell'))setFinish('studio');
  audio.current?.pause();clock.current=0;if(audio.current)audio.current.currentTime=0;
  reset.current();setTime(0);draw.current(0);
 }
 function chooseFinish(value:Finish){
  if((value==='original'||value==='shell')&&preciseContact(gesture.current))chooseMovement('audio');
  setFinish(value);
 }
 function choosePosture(value:'standing'|'desk'){if(value==='standing'&&gesture.current==='interlace')chooseMovement('audio');setPosture(value);}
 function chooseView(value:boolean){
  viewYaw.current=value?studioThreeQuarter:0;
  setThreeQuarter(value);
  draw.current(audio.current?.paused?(clock.current??audio.current.currentTime):audio.current?.currentTime??0);
 }
 return <main className={styles.root}><TgNavigation/><header className={styles.heading}><p>CDaily · Studio del personaggio</p><h1>Volto e movimento</h1><span>Ferma la voce su una parola e cambia ritratto per confrontare sguardo, labiale e materiali. Le prove restano separate dalle edizioni del Daily.</span><p className={styles.exports}><a href="/daily-launch/hand-lab/index.html">Apri la prova rapida delle mani · 6 secondi ↗</a></p></header>
  <div className={styles.studies}>
   <div className={styles.segment} role="group" aria-label="Ritratti del Daily">
    {(Object.keys(portraits) as (keyof typeof portraits)[]).map(key=><button key={key} data-portrait={key} aria-pressed={finish===key} onClick={()=>chooseFinish(key)}>{portraits[key]}</button>)}
   </div>
   {study&&<div className={styles.segment} role="group" aria-label="Inquadratura del ritratto"><button aria-pressed={close} onClick={()=>setClose(true)}>Primo piano</button><button aria-pressed={!close} onClick={()=>setClose(false)}>Mezzo busto</button></div>}
  </div>
  <div className={styles.toolbar}><div className={styles.segment} aria-label="Postura del personaggio"><button aria-pressed={posture==='standing'} onClick={()=>choosePosture('standing')}>In piedi</button><button aria-pressed={posture==='desk'} onClick={()=>choosePosture('desk')}>Seduto · confronto</button></div><div className={styles.segment} aria-label="Finitura del personaggio"><button className={styles.studioChoice} aria-pressed={finish==='studio'} onClick={()=>chooseFinish('studio')}>Finitura Studio</button><button aria-pressed={finish==='sculpted'} onClick={()=>chooseFinish('sculpted')}>Mani rifinite</button><button aria-pressed={finish==='original'} onClick={()=>chooseFinish('original')}>Versione precedente</button><details><summary>Laboratorio delle mani</summary><div className={styles.segment}><button aria-pressed={finish==='shell'} onClick={()=>chooseFinish('shell')}>Gusci · prova scartata</button></div></details></div><div className={styles.segment} aria-label="Formato video"><button aria-pressed={!portrait} onClick={()=>setPortrait(false)}>16:9</button><button aria-pressed={portrait} onClick={()=>setPortrait(true)}>9:16</button></div></div>
  {finish==='studio'&&<div className={`${styles.segment} ${styles.angles}`} role="group" aria-label="Angolazione di Alex"><button aria-pressed={!threeQuarter} onClick={()=>chooseView(false)}>Frontale</button><button aria-pressed={threeQuarter} onClick={()=>chooseView(true)}>Tre quarti</button></div>}
  <div className={`${styles.viewport} ${portrait?styles.portrait:''}`}><canvas ref={canvas} aria-label={portraitName+' nello studio CDaily'}/>{!ready&&!error&&<p>Preparazione dello studio…</p>}</div>
  <audio ref={audio} src={source+'/audio.wav'} preload="metadata" onPlay={()=>{clock.current=null;setPlaying(true);}} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)}/>
  <div className={styles.playback}><button onClick={()=>void toggle()} disabled={!ready}>{playing?'Pausa':'Avvia prova'}</button><label>Posizione<input aria-label="Posizione della prova avatar" type="range" min="0" max={sequence?.duration??36.88} step=".01" value={time} onChange={e=>seek(Number(e.target.value))}/></label><output>{time.toFixed(1)} / {sequence?.duration.toFixed(1)??'—'} s</output></div>
  <details className={styles.moods}><summary>Prova le otto espressioni</summary><p>Il mood guida volto e corpo. La registrazione rimane la stessa, per valutare il disegno, i gesti e le transizioni.</p><div className={styles.segment}><button aria-pressed={emotion==='audio'} onClick={()=>setEmotion('audio')}>Segue il copione</button>{(Object.keys(names) as PodcastEmotion[]).map(m=><button key={m} aria-pressed={emotion===m} onClick={()=>setEmotion(m)}>{names[m]}</button>)}</div></details>
  <details className={styles.moods}><summary>Prova le pose delle mani</summary><p>Scegli un gesto e avvia la prova per vederne preparazione, tenuta e rilascio. Per osservare l’intreccio, l’avatar passa alla postura seduta.</p><div className={styles.segment}>
   <button aria-pressed={movement==='audio'} onClick={()=>chooseMovement('audio')}>Gesti del copione</button>
   {(Object.keys(alexGestures) as AlexGesture[]).map(value=><button key={value} aria-pressed={movement===value} onClick={()=>chooseMovement(value)}>{alexGestures[value].label}</button>)}
  </div></details>
  <p className={styles.note}>Alex indossa Rame nel Daily e Grafite nel podcast. Qui puoi confrontare i due abiti con la stessa voce Alex 2. Per provare l’intreccio delle mani scegli la postura seduta. I video qui sotto mostrano la versione di riferimento di ottobre.</p>
  {sequence?.mediaVersion&&<p className={styles.exports}>Video completo aggiornato: <a href={`${source}/portrait.mp4?v=${sequence.mediaVersion}`} target="_blank" rel="noopener">Verticale 9:16 ↗</a><a href={`${source}/landscape.mp4?v=${sequence.mediaVersion}`} target="_blank" rel="noopener">Orizzontale 16:9 ↗</a></p>}
  <p className={styles.exports}><a href="/daily-launch/revisions/avatar-refined-presence-20261023/index.html">Guarda la presentazione completa nei due formati ↗</a></p>
  {error&&<p role="alert">{error}</p>}
 </main>;
}
