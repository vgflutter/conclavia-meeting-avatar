import { loadTgPromoAssets, TgPromoRenderer, tgPromoFrameAt, type TgPromoSequence } from '@conclavia/avatar-kit/formats/tg';
import { punctuateSpeechWordAnchors, type SpeechWord } from '@conclavia/avatar-kit/speech';
import { dailyStudioVideoIdentity } from '../../src/components/tg/daily-studio-video-identity';
import { dailyProductionRenderOptions } from '../../src/lib/tg/daily-render-profile';
import { dailyRenderSequence } from '../../src/lib/tg/daily-render-sequence';
import { directDailyCueMotion } from '../../src/lib/tg/performance-direction';
import type { TgCue, TgManifest } from '../../src/lib/tg/types';
import { alexPreviewTiming, directAlexPreviewFrame } from './alex-preview-timing';

const assetsReady = loadTgPromoAssets(dailyStudioVideoIdentity);

/** A local appearance study on the standing Daily rig and its original score. */
const finish = {
  ...dailyStudioVideoIdentity.palette,
  studioSurface: 'satin' as const,
  ink: '#112532', features: '#26383f',
  face: '#f1dfca', faceShade: '#bba08d', screen: '#f0deca', lip: '#76504a', iris: '#3d7e82',
  shell: '#425966', shellLight: '#bacccd',
  jacket: '#1b3244', jacketLight: '#526e7a', jacketShade: '#0f222f',
  accent: '#e7daca', accentShade: '#a8b3b3', light: '#fff7e9',
};

const sculptedFinish = {
  ...finish,
  studioSurface: 'ceramic' as const,
  posture: 'desk' as const,
  ink: '#0d222e', features: '#173140',
  face: '#f8ead5', faceShade: '#a78e7c', lip: '#6e4a43', iris: '#246374',
  shell: '#223f50', shellLight: '#83b9cc',
  jacket: '#142f43', jacketLight: '#45697d', jacketShade: '#101e2b',
  accent: '#b1a58f', accentShade: '#74766b', light: '#f4eee1',
};

const premiumFinish = {
  ...dailyStudioVideoIdentity.palette,
  studioSurface: 'satin' as const,
  ink: '#101e2b', features: '#20343a',
  face: '#f2dfc5', faceShade: '#ab8d78', screen: '#f2dfc5', lip: '#724740', iris: '#307376',
  shell: '#354d59', shellLight: '#a2c2c6',
  jacket: '#1e3649', jacketLight: '#627d8b', jacketShade: '#13283a',
  accent: '#e3d4bd', accentShade: '#9d9c8b', light: '#fff3da',
};

function directBookends(sequence: TgPromoSequence, manifest: TgManifest) {
  const openingEnd = manifest.bookends!.openingSeconds;
  const closingStart = manifest.bookends!.closingStart;
  const sourceCue = sequence.cues.find(cue => cue.scene === 'outro' && cue.text.includes(sequence.url));
  const invitation = manifest.cues.find(cue => cue.storyId === 'outro' && cue.intent === 'point-down');
  if (!sourceCue || !invitation) throw Error('Nel parlato manca il richiamo ai commenti o alle fonti');
  const sourcesStart = sourceCue.start;
  sequence.scenes = sequence.scenes.flatMap(scene => {
    if (scene.id === 'intro') return [
      { ...scene, end: openingEnd, kicker: 'LE NOTIZIE DEL GIORNO', lines: [sequence.claim], direction: undefined },
      { ...scene, id: 'date', start: openingEnd },
    ];
    if (scene.id === 'outro') return [
      { ...scene, start: closingStart, end: sourcesStart, kicker: 'LA TUA DOMANDA',
        lines: [invitation.text] },
      { ...scene, id: 'sources', start: sourcesStart, kicker: 'LE FONTI', lines: [sequence.url] },
    ];
    return [scene];
  });
  sequence.cues = sequence.cues.map(cue => ({
    ...cue, scene: cue.scene === 'intro' && cue.start >= openingEnd ? 'date'
      : cue.scene === 'outro' && cue.start >= sourcesStart ? 'sources' : cue.scene,
  }));
}

function directStorySentences(sequence: TgPromoSequence, manifest: TgManifest, words: SpeechWord[]) {
  const stories = new Set(manifest.stories.map(story => story.id));
  const owners = new Map<TgCue, number>();
  const motionCues = manifest.cues.flatMap((cue, index) => {
    if (!stories.has(cue.storyId)) return [{ ...cue }];

    const clauses: TgCue[] = [];
    const minimum = 4.4; // Allow preparation, the held gesture and a full return.
    let start = cue.start;
    for (const word of words) {
      if (word.start < start || word.end - start < minimum || cue.end - word.end < minimum) continue;
      if (!/[.!?][”"'»)]*$/u.test(word.text)) continue;
      clauses.push({ ...cue, start, end: word.end, choreography: undefined, performanceWindow: undefined });
      start = word.end;
    }
    clauses.push({ ...cue, start, choreography: undefined, performanceWindow: undefined });
    owners.set(clauses[0], index);
    return clauses;
  });

  // The shadow cues only direct the actor. The spoken cues, phones, levels and
  // word times remain those of the approved take.
  directDailyCueMotion(motionCues, manifest.date, { delivery: 'conversational', words });
  for (const [clause, index] of owners) {
    sequence.cues[index].choreography = clause.choreography;
    sequence.cues[index].performanceWindow = clause.performanceWindow;
  }
}

function directStudyPresence(sequence: TgPromoSequence, manifest: TgManifest, words: SpeechWord[], sculpted = false) {
  const timed = punctuateSpeechWordAnchors(manifest.cues.map(cue => cue.text), words);
  type Plan = NonNullable<TgPromoSequence['cues'][number]['choreography']>;
  const prepared = new Map<Plan, Plan>();
  const physicalContacts = new Set(['fold-hands', 'palms-joined', 'chin-touch', 'point-up', 'point-down']);
  let latestFocus = -Infinity;
  let focusSide: -1 | 1 = -1;
  for (const cue of sequence.cues) {
    const plan = cue.choreography;
    if (!plan) continue;
    const previous = prepared.get(plan);
    if (previous) { cue.choreography = previous; continue; }
    const start = cue.performanceWindow?.start ?? cue.start;
    const strokes = plan.strokes.map((stroke, index) => {
      if (physicalContacts.has(stroke.kind)) return stroke;
      const previousEnd = plan.strokes[index - 1]?.end ?? 0;
      const next = plan.strokes[index + 1]?.start ?? plan.durationSeconds;
      const accent = start + stroke.apex;
      const mood = sequence.cues.find(part => accent >= part.start && accent < part.end)?.mood ?? cue.mood;
      const emphasis = stroke.kind === 'compare' || stroke.kind === 'offer' || stroke.kind === 'precision' || stroke.kind === 'underline';
      const accentGain = mood === 'empathy' ? .74 : sculpted && emphasis ? 1.18 : .92;
      const singleHand = mood !== 'surprise' && (stroke.kind === 'open'
        || sculpted && stroke.hand === 0 && (stroke.kind === 'explain' || stroke.kind === 'gather'));
      const release = sculpted && emphasis ? 1.62 : 1.48;
      return {
        ...stroke,
        // Keep the verbal accent. Prepare earlier and give the wrist more
        // time to land, with clearance before the next gesture.
        start: Math.min(stroke.start, Math.max(previousEnd, stroke.apex - 1.0)),
        end: Math.max(stroke.end, Math.min(next - .16, stroke.apex + stroke.hold + release)),
        hand: singleHand ? (stroke.variant < .5 ? -1 as const : 1 as const) : stroke.hand,
        strength: Math.min(1, stroke.strength * accentGain),
      };
    });
    const focusShifts = timed.flatMap((word, index) => {
      const next = timed[index + 1];
      const at = word.end - start;
      if (!next || next.start - word.end < .035 || !/[.!?][”"'»)]*$/u.test(word.text)
        || at < .45 || at + 2.55 > plan.durationSeconds || word.end - latestFocus < 3.2
        || strokes.some(stroke => Math.abs(stroke.apex - at) < .7)) return [];
      latestFocus = word.end;
      const side = focusSide;
      focusSide = side === -1 ? 1 : -1;
      return [{ at, side }];
    });
    const directed = { ...plan, strokes, focusShifts, steadySupport: true };
    prepared.set(plan, directed);
    cue.choreography = directed;
  }
}

async function prepare(manifest: TgManifest, timing: unknown, portrait: boolean, variant: 'daily' | 'study' | 'sculpted' | 'premium', bookends = false) {
  const assets = await assetsReady;
  const options = dailyProductionRenderOptions(manifest, timing);
  const sequence = { ...dailyRenderSequence(manifest, options), words: options.words };
  const alternateDirection = variant === 'study' || variant === 'sculpted';
  if (alternateDirection) {
    directStorySentences(sequence, manifest, options.words);
    directStudyPresence(sequence, manifest, options.words, variant === 'sculpted');
  }
  if (bookends) directBookends(sequence, manifest);
  const motionTiming = alternateDirection ? alexPreviewTiming(sequence.cues, options.words) : undefined;
  const canvas = document.querySelector('canvas')!;
  canvas.width = portrait ? 1080 : 1920;
  canvas.height = portrait ? 1920 : 1080;
  const palette = variant === 'premium' ? premiumFinish : variant === 'sculpted' ? sculptedFinish : variant === 'study' ? finish : assets.config.palette;
  const config = { ...assets.config, palette: palette as typeof assets.config.palette };
  const renderer = new TgPromoRenderer(canvas, { ...assets, config });
  window.sampleAlexFinish = () => renderer.sample();
  return (seconds: number, capture = true) => {
    const frame = tgPromoFrameAt(sequence, seconds, portrait);
    renderer.render(seconds, motionTiming ? directAlexPreviewFrame(frame, motionTiming) : frame);
    return capture ? canvas.toDataURL('image/jpeg', .96).split(',')[1] : '';
  };
}

declare global {
  interface Window {
    prepareAlexFinish: typeof prepare;
    drawAlexFinish?: Awaited<ReturnType<typeof prepare>>;
    sampleAlexFinish?: () => unknown;
  }
}
window.prepareAlexFinish = prepare;
