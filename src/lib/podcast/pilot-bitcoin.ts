import type {PerformanceMood} from '@conclavia/avatar-kit/performance';
import type {TalkRunIntent,TalkRunPerformance} from '@/types/podcast-run';

// TypeScript resolves the untracked pilot-lines.ts file on the recording Mac
// before pilot-lines/index.ts. A clean checkout uses only the synthetic sample.
import {pilotLines} from './pilot-lines';

/** Studio rehearsal material without a publication receipt. */
export type PilotSpeakerId='alex'|'lia'|'nico';
export interface PodcastPilotSpeaker {
 id:PilotSpeakerId;name:string;role:string;perspective:string;accent:string;appearance:'male'|'female';
 studioPortrait?:'alex-graphite';
}
export interface PodcastPilotTurn {
 id:string;speakerId:PilotSpeakerId;addresseeId?:PilotSpeakerId;text:string;intent:TalkRunIntent;
 mood:PerformanceMood;intensity:number;sourceIds:readonly string[];
 /** Full sentence score for new generated conversations. The top-level mood remains the fallback. */
 performance?:TalkRunPerformance;
}
export interface PodcastPilotSource {id:string;title:string;url:string;claims:readonly string[]}
export interface PodcastPilotChapter {
 id:string;startMinute:number;endMinute:number;title:string;question:string;beats:readonly string[];sourceIds:readonly string[];
}
/** External, measured audio. An absent asset stays absent; estimates never become word timings. */
export interface PodcastPilotAudioAsset {
 turnId:string;url:string;duration:number;words?:readonly {text:string;start:number;end:number}[];
}
export interface PodcastPilot {
 id:string;title:string;subtitle:string;description:string;language:'it';mode:'scripted-pilot';factCheckedAt:string;
 speakers:readonly PodcastPilotSpeaker[];turns:readonly PodcastPilotTurn[];
 sources:readonly PodcastPilotSource[];outline:readonly PodcastPilotChapter[];
}

export const podcastPilot={
 id:'bitcoin-cosa-compri-20261210',
 title:'Bitcoin: cosa compri davvero?',
 subtitle:'Tre prospettive. Una domanda: utilità e prezzo coincidono?',
 description:'Alex, Lia e Nico mettono alla prova ciò che Bitcoin permette di fare, il significato della scarsità e la responsabilità di custodirlo. Tre voci virtuali, domande reciproche e un dissenso preciso sul rapporto tra utilità e prezzo.',
 language:'it',mode:'scripted-pilot',factCheckedAt:'2026-12-10',
 speakers:[
  {id:'alex',name:'Alex',role:'Domande e regia',appearance:'male',accent:'#71c9c8',
   perspective:'Curioso e concreto. Chiede esempi comprensibili, porta alla luce le differenze e non inventa un accordo finale.'},
  {id:'lia',name:'Lia',role:'La prospettiva tecnica',appearance:'female',accent:'#e5b371',
   perspective:'Considera utile una rete di trasferimento senza un intermediario obbligatorio. Distingue quella funzione dal prezzo e ammette i limiti della propria posizione.'},
  {id:'nico',name:'Nico',role:'Il punto di vista critico',appearance:'male',accent:'#a79cd4',
   perspective:'Verifica domanda, conseguenze e rischi concreti. Mette alla prova le premesse di Lia senza negare per principio la funzione della rete.'},
 ],
 turns:[
  {id:'t01',speakerId:'alex',addresseeId:'lia',intent:'opening',mood:'curiosity',intensity:.58,sourceIds:[],
   text:pilotLines.t01},
  {id:'t02',speakerId:'lia',addresseeId:'alex',intent:'answer',mood:'attention',intensity:.51,sourceIds:['whitepaper','developer-guide'],
   text:pilotLines.t02},
  {id:'t03',speakerId:'nico',addresseeId:'lia',intent:'challenge',mood:'doubt',intensity:.57,sourceIds:[],
   text:pilotLines.t03},
  {id:'t04',speakerId:'lia',addresseeId:'nico',intent:'question',mood:'curiosity',intensity:.54,sourceIds:['bitcoin-faq'],
   text:pilotLines.t04},
  {id:'t05',speakerId:'nico',addresseeId:'lia',intent:'answer',mood:'attention',intensity:.53,sourceIds:['bitcoin-faq','esa-warning'],
   text:pilotLines.t05},
  {id:'t06',speakerId:'alex',addresseeId:'lia',intent:'question',mood:'doubt',intensity:.48,sourceIds:[],
   text:pilotLines.t06},
  {id:'t07',speakerId:'lia',addresseeId:'alex',intent:'answer',mood:'empathy',intensity:.5,sourceIds:['bitcoin-faq','esa-warning'],
   text:pilotLines.t07},
  {id:'t08',speakerId:'nico',addresseeId:'lia',intent:'clarification',mood:'attention',intensity:.5,sourceIds:['esa-warning'],
   text:pilotLines.t08},
  {id:'t09',speakerId:'alex',addresseeId:'lia',intent:'question',mood:'curiosity',intensity:.54,sourceIds:[],
   text:pilotLines.t09},
  {id:'t10',speakerId:'lia',addresseeId:'nico',intent:'argument',mood:'attention',intensity:.52,sourceIds:['whitepaper'],
   text:pilotLines.t10},
  {id:'t11',speakerId:'nico',addresseeId:'lia',intent:'reply',mood:'doubt',intensity:.47,sourceIds:[],
   text:pilotLines.t11},
  {id:'t12',speakerId:'alex',intent:'closing',mood:'attention',intensity:.5,sourceIds:[],
   text:pilotLines.t12},
 ],
 sources:[
  {id:'whitepaper',title:'Bitcoin: A Peer-to-Peer Electronic Cash System',url:'https://bitcoin.org/bitcoin.pdf',
   claims:['La proposta originaria descrive pagamenti fra parti senza passare da un’istituzione finanziaria e un sistema contro la doppia spesa. È una descrizione del progetto, non una garanzia di prezzo o sicurezza assoluta.']},
  {id:'developer-guide',title:'Bitcoin Developer Guide · Block Chain',url:'https://developer.bitcoin.org/devguide/block_chain.html',
   claims:['I full node verificano autonomamente i blocchi secondo regole di consenso. La verificabilità della rete è distinta dalla disponibilità di un intermediario a custodire i fondi.']},
  {id:'bitcoin-faq',title:'Bitcoin FAQ · Emissione e custodia',url:'https://bitcoin.org/en/faq',
   claims:['Le regole attuali prevedono un’offerta complessiva limitata a 21 milioni di bitcoin. La scarsità non impone una domanda.',
    'La custodia personale affida il controllo alle chiavi private; conservarne copie sicure resta responsabilità del titolare.']},
  {id:'esa-warning',title:'ESMA, EBA ed EIOPA · Warning on crypto-assets (2025)',url:'https://www.esma.europa.eu/sites/default/files/2025-10/Joint_ESAs_revised_warning_on_crypto-assets.pdf',
   claims:['I prezzi delle cripto-attività possono variare rapidamente e il capitale investito può andare perso.',
    'La perdita delle chiavi può impedire definitivamente l’accesso. Le protezioni dipendono da attività e fornitore; MiCA non equivale a una garanzia sul valore.']},
 ],
 outline:[
  {id:'opening',startMinute:0,endMinute:1,title:'La domanda che divide',question:pilotLines.openingQuestion,
   beats:['Alex apre con la domanda; Lia identifica una funzione concreta e Nico separa utilità e prezzo.','Il conflitto nasce dalle risposte effettive, senza presentare un vincitore.'],sourceIds:['whitepaper']},
  {id:'utility',startMinute:1,endMinute:3,title:'Che cosa permette di fare',question:'Quale problema risolve una rete senza un intermediario obbligatorio?',
   beats:['Spiegare il controllo di una transazione e il problema della doppia spesa con un esempio semplice.','Nico chiede a Lia quali compromessi restino: verificabilità non significa assenza di costi o rischi.'],sourceIds:['whitepaper','developer-guide']},
  {id:'scarcity',startMinute:3,endMinute:5,title:'Scarso non basta',question:'Perché ventuno milioni non determinano il prezzo?',
   beats:['Distinguere l’offerta prevista dalle regole dalla domanda di chi compra o usa la rete.','Usare un esempio dichiaratamente ipotetico di oggetto raro che nessuno desidera; evitare target di prezzo.'],sourceIds:['bitcoin-faq','esa-warning']},
  {id:'custody',startMinute:5,endMinute:7,title:'Di chi sono le chiavi',question:'Custodirlo personalmente risolve quale rischio e ne aggiunge quale?',
   beats:['Confrontare controllo diretto e dipendenza da un custode, senza promettere una scelta adatta a tutti.','Separare perdita di accesso, rischio del fornitore e oscillazione di prezzo.'],sourceIds:['bitcoin-faq','esa-warning']},
  {id:'governance',startMinute:7,endMinute:9,title:'Chi decide quando qualcosa cambia',question:'Come si aggiorna un sistema senza un amministratore centrale?',
   beats:['Chiarire proposta, software e adozione delle regole senza fingere che il consenso sia un voto societario.','Prima della puntata verificare le notizie di sicurezza rilevanti; distinguere ipotesi, allarmi e vulnerabilità dimostrate.'],sourceIds:['developer-guide','bitcoin-faq']},
  {id:'conclusion',startMinute:9,endMinute:10,title:'Un accordo e un dissenso vero',question:'Che cosa abbiamo chiarito e che cosa resta controverso?',
   beats:['Conservare l’accordo sui meccanismi verificati e il dissenso sul rapporto fra utilità e valutazione.','Alex riprende la domanda iniziale senza fabbricare consenso né trasformare il finale in un invito a investire.'],sourceIds:['whitepaper','esa-warning']},
 ],
} as const satisfies PodcastPilot;

export const podcastPilotWordCount=podcastPilot.turns.reduce((total,turn)=>total+turn.text.trim().split(/\s+/u).length,0);
/** Scheduling estimate for the script; player and exports must use measured audio duration. */
export const podcastPilotEstimatedSeconds=Math.round(podcastPilotWordCount/170*60+4);
