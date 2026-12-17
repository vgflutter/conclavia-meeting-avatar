import type {PerformanceChoreography, PerformanceContact, PerformanceGesture, PodcastEmotion} from '@conclavia/avatar-kit/performance';

export type AlexGesture = PerformanceGesture | 'steeple' | 'interlace';

type GestureTrial = {
 label: string;
 mood: PodcastEmotion;
 hand: -1 | 0 | 1;
 contact?: PerformanceContact;
};

/** Controls and the performance reel share these choices; the kit resolves the poses. */
export const alexGestures: Record<AlexGesture, GestureTrial> = {
 explain: {label:'Spiega un punto', mood:'attention', hand:0},
 precision: {label:'Un dettaglio preciso', mood:'attention', hand:1},
 offer: {label:'Una mano aperta', mood:'curiosity', hand:1},
 compare: {label:'Spiega con entrambe', mood:'curiosity', hand:0},
 underline: {label:'Sottolinea un passaggio', mood:'disagreement', hand:-1},
 gather: {label:'Raccogli le mani', mood:'attention', hand:0},
 reassure: {label:'Rassicura', mood:'empathy', hand:-1},
 open: {label:'Apri il discorso', mood:'surprise', hand:0},
 reflect: {label:'Rifletti', mood:'doubt', hand:1},
 acknowledge: {label:'Fai un cenno', mood:'agreement', hand:-1},
 'point-down': {label:'Indica in basso', mood:'curiosity', hand:1},
 'point-up': {label:'Indice in alto', mood:'attention', hand:1},
 'fold-hands': {label:'Sovrapponi le mani', mood:'attention', hand:0, contact:'overlap'},
 steeple: {label:'Unisci i polpastrelli', mood:'doubt', hand:0, contact:'steeple'},
 interlace: {label:'Intreccia le dita', mood:'attention', hand:0, contact:'interlace'},
 'palms-joined': {label:'Unisci i palmi', mood:'agreement', hand:0},
 'chin-touch': {label:'Tocca il mento', mood:'doubt', hand:1},
 'count-two': {label:'Mostra due elementi', mood:'attention', hand:1},
 'count-three': {label:'Mostra tre elementi', mood:'attention', hand:1},
 balance: {label:'Pesa due alternative', mood:'doubt', hand:0},
 contain: {label:'Delimita un punto', mood:'attention', hand:0},
 expand: {label:'Allarga il quadro', mood:'curiosity', hand:0},
 converge: {label:'Avvicina due idee', mood:'agreement', hand:0},
 chest: {label:'Porta la mano al petto', mood:'empathy', hand:1},
 vertical: {label:'Segna una distinzione', mood:'attention', hand:1},
 sweep: {label:'Accompagna un passaggio', mood:'curiosity', hand:-1},
 listen: {label:'Ascolta', mood:'attention', hand:0},
};

export const alexGestureDuration = 8;

export function alexGesturePlan(move:AlexGesture, vitality:number, conversational=false):PerformanceChoreography {
 const {hand,contact}=alexGestures[move];
 const kind=move==='steeple'||move==='interlace'?'fold-hands':move;
 const deliberate=Boolean(contact)||move==='palms-joined'||move==='chin-touch';
 return {
  version:1, key:'avatar-two-hands:'+move, durationSeconds:alexGestureDuration,
  stance:.2, energy:1, articulation:'spine', phrasing:'connected',
  delivery:conversational?'conversational':undefined, restPose:.35, vitality,
  strokes:[{
   kind, contact, hand, start:.4, apex:deliberate?2.1:1.35,
   hold:deliberate?1.4:.9, end:deliberate?5.2:4.6, strength:1, variant:.8,
  }],
 };
}
