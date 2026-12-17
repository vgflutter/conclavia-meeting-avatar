/** Cache exact canonical Studio speech for a separately budgeted private proof. */
import path from 'node:path';
import { mkdir, readFile, readdir, writeFile, unlink } from 'node:fs/promises';
import { elevenLabsSpeechResponse } from '@conclavia/avatar-kit/speech/server';
import { podcastSpeechOptions } from '../../src/lib/podcast/speech';
import { episodeSha256 as sha, readEpisodeJson as read, saveEpisodeJson as save } from '../../src/lib/podcast/file-episode-run';
import type { EpisodeVoiceBudget } from './episode-audio-plan';
import type { TalkResponse } from '../../src/types/podcast';
import type { TalkRunResponse } from '../../src/types/podcast-run';

interface Bridge { schema: 1; episodeId: string; sourceRunSha256: string; sourceFile: string; talk: TalkResponse; run: TalkRunResponse }
interface Marker { key: string; sequence: number; characters: number; reservedCredits: number; at: string; sourceRunSha256: string; uncertainCharge: true }
interface Captured { status: number; body: unknown; requestId: string | null; characterCost: string | null }
interface Receipt { sequence: number; key: string; file: string; sha256: string; bytes: number; seconds: number; pcmFile: string; pcmSha256: string; samples: number; words: unknown[]; cues: unknown[]; characters: number; characterCost?: number }
const markerPattern = /^[a-f0-9]{64}\.request\.json$/u;

function inspectSpeech(body: string, expectedSentences: number) {
  const frames = body.trimEnd().split('\n').map(line => JSON.parse(line));
  const metadata = frames.find(frame => Array.isArray(frame.words));
  const pcm = Buffer.concat(frames.filter(frame => typeof frame.audio === 'string').map(frame => Buffer.from(frame.audio, 'base64')));
  if (!metadata?.words.length || !Array.isArray(metadata.cues) || metadata.cues.length !== expectedSentences
    || !frames.at(-1)?.done || pcm.length < 2400 || pcm.length % 2) throw Error('Canonical speech did not expose complete native sentence timing; keep response, do not resynthesize');
  return { pcm, words: metadata.words as unknown[], cues: metadata.cues as unknown[], seconds: pcm.length / 48000 };
}

async function main() {
  const args = process.argv.slice(2);
  const value = args.find(arg => arg.startsWith('--episode-dir='))?.slice('--episode-dir='.length);
  if (!value) throw Error('Pass --episode-dir for a completed private generated proof; dry-run is the default');
  const directory = path.resolve(value);
  if (directory === path.resolve('public') || directory.startsWith(path.resolve('public') + path.sep)) throw Error('Conversation proof caches must remain private');
  const bridge = await read<Bridge>(path.join(directory, 'playback.private.json'));
  const budget = await read<EpisodeVoiceBudget>(path.join(directory, 'voice-budget.json'));
  if (!bridge || bridge.schema !== 1 || !/^[a-f0-9]{24}$/u.test(bridge.run.id) || !/^[a-f0-9]{24}$/u.test(bridge.talk.id)
    || bridge.sourceFile !== 'run.private.json' || bridge.run.talkId !== bridge.talk.id || bridge.run.talkSnapshot?.id !== bridge.talk.id
    || !budget || budget.schema !== 1 || budget.episodeId !== bridge.episodeId || budget.model !== 'eleven_v4'
    || !Number.isInteger(budget.maxCalls) || budget.maxCalls < 1 || budget.maxCalls > 18
    || !Number.isInteger(budget.maxCharacters) || budget.maxCharacters < 1 || budget.maxCharacters > 6500
    || !Number.isInteger(budget.maxCredits) || budget.maxCredits < 1 || budget.maxCredits > 6500)
    throw Error('A valid separately frozen proof, playback bridge and bounded voice budget are required');
  const source = await readFile(path.join(directory, bridge.sourceFile));
  const checkpoint = JSON.parse(source.toString()) as { run: TalkRunResponse };
  if (sha(source) !== bridge.sourceRunSha256 || JSON.stringify(bridge.run.messages) !== JSON.stringify(checkpoint.run.messages)
    || bridge.run.messages.length < 1 || bridge.run.messages.length > budget.maxCalls) throw Error('Playback dialogue differs from the exact generated run');
  const catalog = await read<{ status: number; payload: { voices: { voice_id: string }[] } }>(budget.verifiedVoicesFile);
  const models = await read<{ status: number; payload: { model_id: string; token_cost_factor: number }[] }>(budget.verifiedModelsFile);
  if (catalog?.status !== 200 || models?.status !== 200 || models.payload.find(model => model.model_id === budget.model)?.token_cost_factor !== 1
    || Object.values(budget.voices).some(voice => !catalog.payload.voices.some(item => item.voice_id === voice))) throw Error('Existing verified voice/model provenance is required');
  const plan = bridge.run.messages.map(message => {
    if (message.origin !== 'ai' || message.provider !== 'openai' || message.performance?.source !== 'ai') throw Error('Only complete real OpenAI AI turns can be recorded');
    const speech = podcastSpeechOptions(bridge.run as unknown as Parameters<typeof podcastSpeechOptions>[0], message.sequence);
    if (!speech || speech.provider !== 'elevenlabs' || speech.language !== 'it' || !Object.values(budget.voices).includes(speech.voiceId)
      || !speech.segments || speech.segments.length !== message.performance.sentences.length) throw Error('Canonical Studio speech options differ from the reviewed proof');
    const identity = { ...speech, model: budget.model };
    const characters = speech.text.length + (speech.audioTags ?? []).reduce((sum, tag) => sum + tag.tag.length + 3, 0);
    if (characters > 4000) throw Error('A voice request exceeds the canonical submitted-text cap');
    return { sequence: message.sequence, identity, characters, expectedSentences: message.performance.sentences.length, key: sha(JSON.stringify(identity)) };
  });
  const unique = [...new Map(plan.map(turn => [turn.key, turn])).values()];
  const characters = unique.reduce((sum, turn) => sum + turn.characters, 0);
  if (unique.length > budget.maxCalls || characters > budget.maxCharacters || characters > budget.maxCredits) throw Error('The complete canonical speech plan exceeds its frozen proof allowance');
  const scope = { schema: 1, episodeId: bridge.episodeId, sourceRunSha256: bridge.sourceRunSha256, budget,
    turns: plan.map(({ sequence, key, characters }) => ({ sequence, key, characters })) };
  const scopeSha256 = sha(JSON.stringify(scope));
  if (!args.includes('--confirm') && !args.includes('--verify-reuse')) {
    console.log(JSON.stringify({ state: 'planned', episodeId: bridge.episodeId, plannedCalls: unique.length, submittedCharacters: characters,
      reservedCredits: characters, maxCalls: budget.maxCalls, maxCharacters: budget.maxCharacters, maxCredits: budget.maxCredits,
      scopeSha256, canonicalSpeech: true, perSentenceMoods: true, providerCalls: 0, database: false, publication: false }));
    return;
  }
  if (args.includes('--confirm') && process.env.TG_PUBLISH_ENABLED !== 'false') throw Error('Explicit recording requires TG_PUBLISH_ENABLED=false');
  const lock = path.join(directory, 'speech-cache.lock');
  await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
  let providerCalls = 0;
  try {
    const frozen = await read<{ scopeSha256: string }>(path.join(directory, 'speech-scope.private.json'));
    if (frozen && frozen.scopeSha256 !== scopeSha256) throw Error('Speech input or budget changed; preserve old recordings and allowance');
    if (!frozen) await save(path.join(directory, 'speech-scope.private.json'), { ...scope, scopeSha256 });
    const cache = path.join(directory, 'speech-cache');
    await mkdir(cache, { recursive: true, mode: 0o700 });
    const journalFile = path.join(directory, 'speech-requests.private.json');
    const journal = await read<{ schema: number; episodeId: string; attempts: Marker[] }>(journalFile);
    if (!journal || journal.schema !== 1 || journal.episodeId !== bridge.episodeId || !Array.isArray(journal.attempts)) throw Error('Original speech request journal is required');
    const markers: Marker[] = [];
    for (const name of (await readdir(cache)).filter(name => markerPattern.test(name))) {
      const marker = await read<Marker>(path.join(cache, name));
      const turn = unique.find(turn => turn.key === marker?.key);
      if (!marker || !turn || name !== marker.key + '.request.json' || marker.sourceRunSha256 !== bridge.sourceRunSha256
        || marker.characters !== turn.characters || marker.reservedCredits !== turn.characters || marker.uncertainCharge !== true) throw Error('A durable speech request marker is altered');
      markers.push(marker);
    }
    if (markers.length !== journal.attempts.length || journal.attempts.some(item => !markers.some(marker => JSON.stringify(marker) === JSON.stringify(item)))) throw Error('Speech journal differs from its durable markers');
    if (markers.length > budget.maxCalls || markers.reduce((sum, item) => sum + item.characters, 0) > budget.maxCharacters
      || markers.reduce((sum, item) => sum + item.reservedCredits, 0) > budget.maxCredits) throw Error('The existing cumulative speech allowance is exhausted or altered');
    for (const marker of markers) {
      const prefix = path.join(cache, marker.key);
      if (!await read<Receipt>(prefix + '.receipt.json') && !await read<Captured>(prefix + '.response.json')) throw Error('An uncertain speech request is retained; no further provider submission is allowed');
    }
    const receipts = new Map<string, Receipt>();
    for (const turn of unique) {
      const prefix = path.join(cache, turn.key);
      let receipt = await read<Receipt>(prefix + '.receipt.json');
      if (receipt) {
        if (receipt.file !== 'speech-cache/' + turn.key + '.ndjson' || receipt.pcmFile !== 'speech-cache/' + turn.key + '.pcm') throw Error('Completed speech cache paths differ from their exact content identity');
        const bytes = await readFile(path.join(directory, receipt.file));
        const pcm = await readFile(path.join(directory, receipt.pcmFile));
        if (receipt.key !== turn.key || receipt.sha256 !== sha(bytes) || receipt.bytes !== bytes.length || receipt.pcmSha256 !== sha(pcm)) throw Error('Completed speech cache integrity failed');
        inspectSpeech(bytes.toString(), turn.expectedSentences);
      } else {
        if (args.includes('--verify-reuse')) throw Error('Reuse verification requires completed speech receipts; no synthesis was submitted');
        const captured = await read<Captured>(prefix + '.response.json');
        const marker = markers.find(marker => marker.key === turn.key);
        if (marker && !captured) throw Error('An uncertain speech request is retained; automatic resend is forbidden');
        if (captured && !marker) throw Error('A speech response without its durable request cannot authorize a new submission');
        if (!marker) {
          if (!process.env.ELEVENLABS_API_KEY?.trim()) throw Error('Existing ElevenLabs credential is absent');
          const spent = journal.attempts.reduce((sum, item) => sum + item.reservedCredits, 0);
          const submitted = journal.attempts.reduce((sum, item) => sum + item.characters, 0);
          if (journal.attempts.length >= budget.maxCalls || spent + turn.characters > budget.maxCredits || submitted + turn.characters > budget.maxCharacters) throw Error('Cumulative speech allowance exhausted before request');
          const request: Marker = { key: turn.key, sequence: turn.sequence, characters: turn.characters, reservedCredits: turn.characters,
            at: new Date().toISOString(), sourceRunSha256: bridge.sourceRunSha256, uncertainCharge: true };
          await writeFile(prefix + '.request.json', JSON.stringify(request) + '\n', { flag: 'wx', mode: 0o600 });
          journal.attempts.push(request); markers.push(request); await save(journalFile, journal);
        }
        try {
          const response = await elevenLabsSpeechResponse({ ...turn.identity, signal: AbortSignal.timeout(125000) }, {
            apiKey: captured ? 'recorded-response-only' : process.env.ELEVENLABS_API_KEY,
            fetcher: async (...request) => {
              if (captured) return new Response(JSON.stringify(captured.body), { status: captured.status, headers: { 'Content-Type': 'application/json' } });
              providerCalls++;
              const response = await fetch(...request), body = await response.clone().json();
              await save(prefix + '.response.json', { status: response.status, body, requestId: response.headers.get('request-id') ?? response.headers.get('x-request-id'), characterCost: response.headers.get('character-cost') });
              return response;
            },
          });
          const body = await response.text(), measured = inspectSpeech(body, turn.expectedSentences);
          const raw = await read<Captured>(prefix + '.response.json');
          const cost = raw?.characterCost == null ? undefined : Number(raw.characterCost);
          if (cost !== undefined && (!Number.isFinite(cost) || cost < 0 || cost > turn.characters)) throw Error('Observed speech credits exceed the conservative reservation');
          const bytes = Buffer.from(body);
          receipt = { sequence: turn.sequence, key: turn.key, file: 'speech-cache/' + turn.key + '.ndjson', sha256: sha(bytes), bytes: bytes.length,
            seconds: measured.seconds, pcmFile: 'speech-cache/' + turn.key + '.pcm', pcmSha256: sha(measured.pcm), samples: measured.pcm.length / 2,
            words: measured.words, cues: measured.cues, characters: turn.characters, ...(cost === undefined ? {} : { characterCost: cost }) };
          await writeFile(path.join(directory, receipt.file), bytes, { mode: 0o600 });
          await writeFile(path.join(directory, receipt.pcmFile), measured.pcm, { mode: 0o600 });
          await save(prefix + '.receipt.json', receipt);
          if (captured) await save(prefix + '.recovery.json', { source: 'captured-provider-response', sourceRunSha256: bridge.sourceRunSha256, key: turn.key, providerCalls: 0, at: new Date().toISOString() });
        } catch (error) {
          const previous = await read<unknown>(prefix + '.failure.json');
          await save(prefix + (previous ? '.replay-failure.json' : '.failure.json'), { at: new Date().toISOString(), uncertainCharge: true, name: error instanceof Error ? error.name : 'Error' });
          throw Error('Canonical speech preparation stopped; request/response retained with no automatic retry');
        }
      }
      receipts.set(turn.key, receipt);
    }
    const turns = plan.map(turn => ({ ...receipts.get(turn.key)!, sequence: turn.sequence }));
    const proof = { schema: 1, episodeId: bridge.episodeId, sourceRunSha256: bridge.sourceRunSha256, runId: bridge.run.id,
      scopeSha256, source: 'real-canonical-studio-speech', turns, totalRequests: journal.attempts.length,
      submittedCharacters: journal.attempts.reduce((sum, item) => sum + item.characters, 0),
      confirmedCredits: [...receipts.values()].reduce((sum, item) => sum + (item.characterCost ?? 0), 0),
      unknownCreditReceipts: [...receipts.values()].filter(item => item.characterCost === undefined).length,
      providerCalls, perSentenceMoods: true, database: false, publication: false };
    await save(path.join(directory, args.includes('--verify-reuse') ? 'speech-reuse-verification.private.json' : 'speech-cache.private.json'), proof);
    console.log(JSON.stringify({ state: args.includes('--verify-reuse') ? 'reused' : 'prepared', episodeId: bridge.episodeId,
      turns: turns.length, totalRequests: proof.totalRequests, submittedCharacters: proof.submittedCharacters,
      confirmedCredits: proof.confirmedCredits, unknownCreditReceipts: proof.unknownCreditReceipts, providerCalls,
      nativeSentenceCues: turns.reduce((sum, turn) => sum + turn.cues.length, 0), database: false, publication: false }));
  } finally { await unlink(lock); }
}
void main().catch(error => { console.error(error instanceof Error ? error.message : 'Private conversation speech stopped'); process.exitCode = 1; });
