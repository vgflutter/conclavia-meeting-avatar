/** Deterministic offline export of exact cached real dialogue through canonical Studio art. */
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { StudioRenderer } from '@conclavia/avatar-kit/studio';
import { createSpeechAudioMixer, type SpeechPlaybackProgress } from '@conclavia/avatar-kit/speech/browser';
import { speechFrameAt, type SpeechPhone, type SpeechWord } from '@conclavia/avatar-kit/speech';
import { podcastStudioFrame } from '../../src/lib/podcast/studio-frame';
import { podcastPerformanceFrame } from '../../src/lib/podcast/performance-playback';
import { overlapAllowed } from '../../src/lib/podcast/rehearsal-player';
import { episodeSha256 as sha, readEpisodeJson as read, saveEpisodeJson as save } from '../../src/lib/podcast/file-episode-run';
import type { TalkResponse } from '../../src/types/podcast';
import type { TalkRunMessageResponse, TalkRunResponse } from '../../src/types/podcast-run';

type CacheTurn = { sequence: number; file: string; sha256: string; pcmFile: string; pcmSha256: string; samples: number; seconds: number; cues: { index: number; start: number; end: number }[] };
type Track = CacheTurn & { message: TalkRunMessageResponse; pcm: Buffer; samplesFloat: Float32Array; phones: SpeechPhone[]; words: SpeechWord[]; start: number; end: number; overlap: boolean };
type Event = { time: number; value: number; type: 'set' | 'linear' };
class Parameter {
  initial = 0; events: Event[] = [];
  constructor(private now: () => number) {}
  get value() { return this.at(this.now()); }
  set value(value: number) { this.initial = value; }
  at(time: number) {
    let previous = { time: 0, value: this.initial };
    for (const event of this.events) {
      if (event.time > time) return event.type === 'linear' && event.time > previous.time
        ? previous.value + (event.value - previous.value) * Math.max(0, (time - previous.time) / (event.time - previous.time)) : previous.value;
      previous = event;
    }
    return previous.value;
  }
  cancelScheduledValues(time: number) { this.events = this.events.filter(event => event.time < time); }
  setValueAtTime(value: number, time: number) { this.events.push({ type: 'set', value, time }); }
  linearRampToValueAtTime(value: number, time: number) { this.events.push({ type: 'linear', value, time }); }
}

const clock = (seconds: number) => { const ms = Math.round(seconds * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`; };
const wav = (pcm: Buffer) => { const header = Buffer.alloc(44); header.write('RIFF'); header.writeUInt32LE(pcm.length + 36, 4); header.write('WAVEfmt ', 8); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22); header.writeUInt32LE(24000, 24); header.writeUInt32LE(96000, 28); header.writeUInt16LE(4, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40); return Buffer.concat([header, pcm]); };
const checked = (command: string, args: string[]) => { const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 4_000_000 }); if (result.status !== 0) throw Error(`${command} stopped: ${result.stderr.slice(-1500)}`); return result.stdout; };

async function main() {
  const args = process.argv.slice(2), flag = (name: string) => args.find(arg => arg.startsWith(name + '='))?.slice(name.length + 1);
  const directory = path.resolve(flag('--episode-dir') ?? '.local/podcast-episodes/openai-mood-test-20261210');
  const canvasPath = flag('--canvas-module');
  if (!canvasPath) throw Error('Pass --canvas-module=/absolute/path/to/an/existing/Canvas2D/backend');
  const output = path.resolve(flag('--out') ?? path.join(directory, 'deterministic-export'));
  const videoName=flag('--video-name')??'conclavia-openai-mood-test.mp4';
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]*\.mp4$/u.test(videoName))throw Error('A plain MP4 basename is required');
  const expressive=args.includes('--expressive');
  if (!output.startsWith(directory + path.sep)) throw Error('The proof export must remain inside its private episode directory');
  await mkdir(output, { recursive: true, mode: 0o700 });
  const bridge = await read<{ schema: number; episodeId: string; sourceRunSha256: string; source: string; talk: TalkResponse; run: TalkRunResponse }>(path.join(directory, 'playback.private.json'));
  const cache = await read<{ sourceRunSha256: string; turns: CacheTurn[] }>(path.join(directory, 'speech-cache.private.json'));
  if (!bridge || !cache || bridge.source !== 'real-generated-dialogue' || bridge.sourceRunSha256 !== cache.sourceRunSha256
    || sha(await readFile(path.join(directory, 'run.private.json'))) !== bridge.sourceRunSha256) throw Error('Exact generated run and completed speech provenance are required');
  // Visual-only replay overrides never rewrite frozen dialogue, voice receipts,
  // overlap settings or the original run. They are recorded in export provenance.
  const visualOverrides=expressive?{gestureStrength:.95,cameraEnergy:.9,expressionStrength:.95,listenerReactivity:.9}:undefined;
  const visualTalk=visualOverrides?{...bridge.talk,settings:{...bridge.talk.settings,...visualOverrides}}:bridge.talk;
  const tracks: Track[] = [];
  let previousOverlap = false;
  for (const cached of cache.turns) {
    const pcm = await readFile(path.join(directory, cached.pcmFile)), body = await readFile(path.join(directory, cached.file));
    if (sha(pcm) !== cached.pcmSha256 || sha(body) !== cached.sha256 || pcm.length / 2 !== cached.samples) throw Error('Cached voice source changed');
    const metadata = body.toString().trimEnd().split('\n').map(line => JSON.parse(line)).find(frame => frame.words);
    const message = bridge.run.messages.find(message => message.sequence === cached.sequence);
    if (!message || message.origin !== 'ai' || !message.performance || !metadata?.phones || cached.cues.length !== message.performance.sentences.length) throw Error('Real sentence performance and native timing are required');
    const floats = new Float32Array(pcm.length / 2); for (let index = 0; index < floats.length; index++) floats[index] = pcm.readInt16LE(index * 2) / 32768;
    const previous = tracks.at(-1), duration = floats.length / 24000;
    let start = .32, overlaps = false;
    if (previous) {
      // One PCM sample inside the configured window avoids floating-point
      // threshold drift and matches a real progress event inside that window.
      const amount = Math.max(0, Math.round((bridge.talk.settings.interruptionOverlapMs ?? 420) * 24) - 1) / 24000;
      const at = previous.seconds - amount, cue = previous.cues.find(cue => at >= cue.start && at < cue.end);
      const progress = { seconds: at, bufferedSeconds: previous.seconds, complete: true, ...(cue ? { sentenceIndex: cue.index, sentenceProgress: (at - cue.start) / (cue.end - cue.start) } : {}) };
      overlaps = !previousOverlap && overlapAllowed(previous.message, message, progress, bridge.talk.settings);
      const base = bridge.talk.settings.pace === 'deep' ? 340 : bridge.talk.settings.pace === 'fast' ? 90 : 170;
      const pause = previous.message.intent === 'question' || previous.message.intent === 'challenge' ? Math.max(60, base - 60) : base;
      start = previous.end + (overlaps ? -amount : pause / 1000);
    }
    start = Math.round(start * 24000) / 24000;
    tracks.push({ ...cached, seconds: duration, message, pcm, samplesFloat: floats, phones: metadata.phones, words: metadata.words, start, end: start + duration, overlap: overlaps });
    previousOverlap = overlaps;
  }
  const duration = tracks.at(-1)!.end + .8, samples = Math.ceil(duration * 24000);
  const context = { currentTime: 0, destination: {}, gains: [] as { gain: Parameter; connect: (node: unknown) => void; disconnect: () => void }[], pans: [] as { pan: Parameter; connect: (node: unknown) => void; disconnect: () => void }[],
    createGain() { const node = { gain: new Parameter(() => context.currentTime), connect() {}, disconnect() {} }; this.gains.push(node); return node; },
    createStereoPanner() { const node = { pan: new Parameter(() => context.currentTime), connect() {}, disconnect() {} }; this.pans.push(node); return node; } };
  const mixer = createSpeechAudioMixer(context as unknown as AudioContext, { channels: bridge.talk.participants.length as 2 | 3 });
  const events = tracks.flatMap(track => [{ time: track.start, type: 'start' as const, index: track.message.participantIndex! }, { time: track.end, type: 'end' as const, index: track.message.participantIndex! }]).sort((a, b) => a.time - b.time);
  for (const event of events) { context.currentTime = event.time; mixer[event.type](event.index); }
  const pcm = Buffer.alloc(samples * 4); let peak = 0, maxVoices = 0;
  for (let index = 0; index < samples; index++) {
    const time = index / 24000, active = tracks.filter(track => time >= track.start && time < track.end); maxVoices = Math.max(maxVoices, active.length);
    if (active.length > 2) throw Error('Canonical export must never contain three simultaneous voices');
    let left = 0, right = 0;
    for (const track of active) {
      const slot = track.message.participantIndex!, offset = index - Math.round(track.start * 24000), value = track.samplesFloat[offset] ?? 0;
      const gain = context.gains[slot + 1].gain.at(time) * context.gains[0].gain.at(time), pan = context.pans[slot]?.pan.at(time) ?? 0, angle = (pan + 1) * Math.PI / 4;
      left += value * gain * Math.cos(angle); right += value * gain * Math.sin(angle);
    }
    peak = Math.max(peak, Math.abs(left), Math.abs(right));
    if (Math.abs(left) > 1 || Math.abs(right) > 1) throw Error('Canonical source mix clips; no sample may be silently clamped');
    pcm.writeInt16LE(Math.round(left * 32767), index * 4); pcm.writeInt16LE(Math.round(right * 32767), index * 4 + 2);
  }
  mixer.dispose();
  const audioFile = path.join(output, 'conversation.wav'); await writeFile(audioFile, wav(pcm), { mode: 0o600 });
  const cues = tracks.flatMap(track => track.cues.map(cue => ({ sequence: track.sequence, start: track.start + cue.start, end: track.start + cue.end, text: track.message.performance!.sentences[cue.index].text })));
  const vtt = 'WEBVTT\n\n' + cues.map((cue, index) => `${index + 1}\n${clock(cue.start)} --> ${clock(cue.end)}\n${cue.text}\n`).join('\n');
  const captionFile = path.join(output, 'captions.vtt'); await writeFile(captionFile, vtt, { mode: 0o600 });
  await save(path.join(output, 'timeline.private.json'), { schema: 1, episodeId: bridge.episodeId, sourceRunSha256: bridge.sourceRunSha256, source: 'deterministic-replay-of-cached-real-dialogue',
    seconds: duration, samples, maxVoices, peak, overlaps: tracks.filter(track => track.overlap).map(track => ({ incomingSequence: track.sequence, start: track.start, seconds: tracks[tracks.indexOf(track) - 1].end - track.start })),
    tracks: tracks.map(({ sequence, start, end, seconds, pcmSha256, overlap, cues, message }) => ({ sequence, start, end, seconds, pcmSha256, overlap, nativeSentenceCues: cues, performance: message.performance, intent: message.intent })),
    canonicalMixer: 'createSpeechAudioMixer', gainEvents: context.gains.map(node => node.gain.events), stereoPans: context.pans.map(node => node.pan.initial), providerCalls: 0, publication: false });
  const require = createRequire(import.meta.url), backend = require(path.resolve(canvasPath));
  Object.defineProperty(globalThis, 'Path2D', { value: backend.Path2D, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: { createElement(tag: string) { if (tag !== 'canvas') throw Error('Only Canvas2D is used by this export'); return backend.createCanvas(1, 1); } }, configurable: true });
  const raster = backend.createCanvas(1920, 1080), renderer = new StudioRenderer(raster as HTMLCanvasElement), fps = 30;
  const direction = { layout: bridge.talk.settings.studioLayout ?? 'studio', focus: 'all' as const, emotion: 'attention' as const, intensity: .55, emotion2: 'curiosity' as const, intensity2: .5, emotion3: 'attention' as const, intensity3: .5, captions: true, automatic: true };
  let lastCue: ReturnType<typeof podcastPerformanceFrame>;
  const frameAt = (time: number) => {
    const active = tracks.filter(track => time >= track.start && time < track.end), foreground = active.at(-1), held = tracks.filter(track => track.start <= time).at(-1);
    const voices = active.map(track => {
      const local = time - track.start, cue = track.cues.find(cue => local >= cue.start && local < cue.end), articulation = speechFrameAt(track.samplesFloat, local, track.phones, local);
      const progress: SpeechPlaybackProgress = { seconds: local, bufferedSeconds: track.seconds, complete: true,
        words: track.words, sentenceCues: track.cues,
        ...(cue ? { sentenceIndex: cue.index, sentenceProgress: (local - cue.start) / (cue.end - cue.start) } : {}) };
      return { message: track.message, viseme: articulation.viseme, level: articulation.level, progress, programmeSeconds:time };
    });
    if (foreground) lastCue = podcastPerformanceFrame(foreground.message, voices.at(-1)?.progress);
    const presentation = podcastStudioFrame({ talk: visualTalk, direction, voices, programmeSeconds:time,
      playbackSeconds:foreground?time-foreground.start:held?Math.min(held.seconds,time-held.start):0,speakingIndex: foreground?.message.participantIndex,
      performance: lastCue?.cue, caption: foreground ? lastCue?.sentence.text : '', spokenTopic: foreground?.message.threadLabel ?? held?.message.threadLabel });
    if (!presentation) throw Error('Canonical Studio adapter rejected the actual configured cast');
    renderer.render(time, presentation.frame);
    return renderer.sample();
  };
  const selectedTimes=flag('--snapshot-times')?.split(',').map(Number);
  if(selectedTimes&&(selectedTimes.length>20||selectedTimes.some(t=>!Number.isFinite(t)||t<0||t>=duration)))throw Error('Snapshot times must lie inside the episode');
  const evidenceTimes = selectedTimes??[tracks[0].start + 3, tracks[2].start + .15, tracks[3].start + 2, Math.min(duration-.1,tracks[5].start + 7)];
  const snapshots = [];
  for (let index = 0; index < evidenceTimes.length; index++) { renderer.reset(); lastCue = undefined; const snapshot = frameAt(evidenceTimes[index]); const file = path.join(output, `frame-${index + 1}.png`); await writeFile(file, raster.toBuffer('image/png'), { mode: 0o600 }); snapshots.push({ seconds: evidenceTimes[index], file, snapshot }); }
  renderer.reset(); lastCue = undefined;
  if (!args.includes('--stills')) {
    const videoFile = path.join(output, videoName);
    const ffmpeg = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '1920x1080', '-r', String(fps), '-i', 'pipe:0', '-i', audioFile, '-i', captionFile,
      '-map', '0:v:0', '-map', '1:a:0', '-map', '2:s:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=ita', '-movflags', '+faststart', videoFile], { stdio: ['pipe', 'ignore', 'pipe'] });
    let errors = ''; ffmpeg.stderr.on('data', chunk => { errors += chunk.toString(); });
    const completed = new Promise<void>((resolve, reject) => { ffmpeg.once('error', reject); ffmpeg.once('close', code => code === 0 ? resolve() : reject(Error('FFmpeg export failed: ' + errors.slice(-1500)))); });
    const context2d = raster.getContext('2d'), count = Math.ceil(duration * fps);
    for (let index = 0; index < count; index++) {
      frameAt(index / fps); const bytes = context2d.getImageData(0, 0, 1920, 1080).data;
      if (!ffmpeg.stdin.write(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength))) await once(ffmpeg.stdin, 'drain');
      if (index % 300 === 0) console.log(JSON.stringify({ state: 'rendering', frame: index, frames: count, providerCalls: 0 }));
    }
    ffmpeg.stdin.end(); await completed;
    const metadata = JSON.parse(checked('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,sample_rate,channels:format=duration,size', '-of', 'json', videoFile]));
    await save(path.join(output, 'export.private.json'), { schema: 1, episodeId: bridge.episodeId, source: 'deterministic-offline-replay-not-browser-recording',
      renderer: 'canonical StudioRenderer + canonical podcastStudioFrame', canvasBackend: require(path.join(path.dirname(path.resolve(canvasPath)), 'package.json')).name,
      sourceRunSha256: bridge.sourceRunSha256, visualOverrides, videoFile, videoSha256: sha(await readFile(videoFile)), audioSha256: sha(await readFile(audioFile)), metadata, fps, frames: count, snapshots, providerCalls: 0, publication: false });
    console.log(JSON.stringify({ state: 'exported', videoFile, seconds: duration, overlaps: tracks.filter(track => track.overlap).length, providerCalls: 0 }));
  } else console.log(JSON.stringify({ state: 'stills', output, seconds: duration, frames: snapshots.length, providerCalls: 0 }));
  renderer.dispose();
  const files = ['../conclavia-avatar-kit/src/features/studio/renderer.ts', '../conclavia-avatar-kit/src/features/studio/performance.ts', '../conclavia-avatar-kit/src/features/studio/illustration.ts', '../conclavia-avatar-kit/src/features/studio/gesture.ts', '../conclavia-avatar-kit/src/features/studio/camera.ts', '../conclavia-avatar-kit/src/features/studio/layout.ts', '../conclavia-avatar-kit/src/features/studio/presentation.ts', '../conclavia-avatar-kit/src/features/studio/contracts.ts', '../conclavia-avatar-kit/src/features/speech/mixer.ts', '../conclavia-avatar-kit/src/features/speech/protocol.ts', 'src/lib/podcast/studio-frame.ts', 'src/lib/podcast/performance-playback.ts', 'src/lib/podcast/rehearsal-player.ts'];
  files.push('../conclavia-avatar-kit/src/features/speech/segments.ts', 'src/lib/podcast/performance.ts');
  if(visualTalk.participants.some(person=>person.studioPortrait)){
    files.push('src/lib/podcast/studio-themes.ts');
    const robot='../conclavia-avatar-kit/src/features/characters/robot';
    for(const folder of [robot,path.join(robot,'proposals')]){
      for(const name of (await readdir(folder)).sort())if(name.endsWith('.ts'))files.push(path.join(folder,name));
    }
  }
  for (const folder of ['../conclavia-avatar-kit/src/features/performance', '../conclavia-avatar-kit/src/lib/podcast-originals', '../conclavia-avatar-kit/src/lib/podcast-directions']) for (const name of (await readdir(folder)).sort()) if (name.endsWith('.ts')) files.push(path.join(folder, name));
  await save(path.join(output, 'source-provenance.private.json'), { schema: 1, sourceRunSha256: bridge.sourceRunSha256, visualOverrides, sources: await Promise.all(files.map(async file => ({ file, sha256: sha(await readFile(file)) }))),
    attribution: 'Original upstream attribution remains in canonical source assets and renderer files; no copied artwork implementation.', providerCalls: 0, browserAutomation: false, publication: false });
}
void main().catch(error => { console.error(error instanceof Error ? error.message : 'Offline proof export stopped'); process.exitCode = 1; });
