/** Private cached dialogue through the normal Studio. No environment, database or provider access. */
import { createServer, request as httpRequest } from 'node:http';
import { createHash } from 'node:crypto';
import { open, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hex24 = /^[a-f0-9]{24}$/u;
const hex64 = /^[a-f0-9]{64}$/u;
const loopback = hostname => ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostname);
const proofLabel = 'PROVA PRIVATA · AUDIO E DIALOGO IN CACHE';

async function privateFile(directory, relative, maxBytes = 64 * 1024 * 1024) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/u).some(part => !part || part === '.' || part === '..')) throw Error('Invalid private proof artifact path');
  const filename = await realpath(path.join(directory, relative));
  if (!filename.startsWith(directory + path.sep)) throw Error('Proof artifacts must stay inside the private directory');
  const info = await stat(filename);
  if (!info.isFile() || info.size < 1 || info.size > maxBytes) throw Error('Invalid proof artifact size');
  return readFile(filename);
}

async function loadProof(directory) {
  const bridge = JSON.parse(await privateFile(directory, 'playback.private.json', 8 * 1024 * 1024));
  const cache = JSON.parse(await privateFile(directory, 'speech-cache.private.json', 8 * 1024 * 1024));
  const budget = JSON.parse(await privateFile(directory, 'editorial-budget.json', 1024 * 1024));
  const configuredTurns=bridge.talk?.settings?.maxTurns;
  // Old proofs retain their six-turn cap. A frozen episode may explicitly
  // request more, bounded by the private runner's seventeen turns + closing.
  const turnLimit=configuredTurns===undefined?6:Number.isInteger(configuredTurns)&&configuredTurns>=1&&configuredTurns<=17?configuredTurns+1:0;
  if (bridge.schema !== 1 || bridge.source !== 'real-generated-dialogue' || bridge.transport !== 'local-cached-api-boundary'
    || bridge.database !== false || bridge.publication !== false || bridge.sourceFile !== 'run.private.json'
    || !hex24.test(bridge.talk?.id) || !hex24.test(bridge.run?.id) || bridge.run.talkId !== bridge.talk.id
    || bridge.run.talkSnapshot?.id !== bridge.talk.id || !hex64.test(bridge.sourceRunSha256)
    || !Array.isArray(bridge.run.messages) || bridge.run.messages.length < 1 || bridge.run.messages.length > turnLimit
    || !Array.isArray(bridge.talk.participants) || bridge.talk.participants.length < 2 || bridge.talk.participants.length > 3
    || bridge.talk.participants.some(person => person.kind !== 'ai') || bridge.talk.moderator?.kind !== 'none') throw Error('A bounded private generated dialogue bridge is required');
  const source = await privateFile(directory, bridge.sourceFile, 8 * 1024 * 1024);
  const checkpoint = JSON.parse(source);
  if (sha(source) !== bridge.sourceRunSha256 || JSON.stringify(bridge.run.messages) !== JSON.stringify(checkpoint.run?.messages)
    || JSON.stringify({ ...bridge.talk, id: checkpoint.run?.talkSnapshot?.id }) !== JSON.stringify(checkpoint.run?.talkSnapshot)) throw Error('The playback bridge differs from its exact generated dialogue');
  if (budget.episodeId !== bridge.episodeId || typeof budget.model !== 'string' || !budget.model.trim()
    || cache.schema !== 1 || cache.episodeId !== bridge.episodeId || cache.runId !== bridge.run.id
    || cache.sourceRunSha256 !== bridge.sourceRunSha256 || cache.source !== 'real-canonical-studio-speech'
    || cache.database !== false || cache.publication !== false || !Array.isArray(cache.turns)
    || cache.turns.length !== bridge.run.messages.length) throw Error('The complete canonical speech cache must match this dialogue');
  const speech = new Map();
  for (let index = 0; index < bridge.run.messages.length; index++) {
    const message = bridge.run.messages[index], receipt = cache.turns[index];
    if (!Number.isSafeInteger(message.sequence) || message.sequence !== index + 1 || message.origin !== 'ai'
      || !Number.isInteger(message.participantIndex) || !bridge.talk.participants[message.participantIndex]
      || message.performance?.source !== 'ai' || !message.performance.sentences?.length
      || message.performance.sentences.map(sentence => sentence.text.trim()).join(' ') !== message.content.trim()
      || receipt.sequence !== message.sequence || !hex64.test(receipt.key) || !hex64.test(receipt.sha256)
      || receipt.file !== `speech-cache/${receipt.key}.ndjson` || !hex64.test(receipt.pcmSha256)) throw Error('A cached turn does not match its source performance');
    const bytes = await privateFile(directory, receipt.file);
    if (sha(bytes) !== receipt.sha256 || bytes.length !== receipt.bytes) throw Error('Cached speech identity check failed');
    const frames = bytes.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
    const metadata = frames.find(frame => Array.isArray(frame.words));
    const pcm = Buffer.concat(frames.filter(frame => typeof frame.audio === 'string').map(frame => Buffer.from(frame.audio, 'base64')));
    if (!frames.at(-1)?.done || !metadata?.words.length || metadata.cues?.length !== message.performance.sentences.length
      || pcm.length < 2400 || pcm.length % 2 || sha(pcm) !== receipt.pcmSha256 || pcm.length / 2 !== receipt.samples
      || !Number.isFinite(receipt.seconds) || Math.abs(pcm.length / 48000 - receipt.seconds) > 1 / 24000
      || JSON.stringify(metadata.words) !== JSON.stringify(receipt.words) || JSON.stringify(metadata.cues) !== JSON.stringify(receipt.cues)) throw Error('Cached speech has invalid native timing or PCM identity');
    speech.set(message.sequence, { bytes, seconds: receipt.seconds });
  }
  return { bridge, speech, model: budget.model };
}

function json(response, status, value) {
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': body.length, 'X-Conclavia-Proof': 'private-cached-replay' });
  response.end(body);
}

async function bodyJson(request) {
  let bytes = 0;
  const chunks = [];
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 1024) throw Error('Proof request body exceeds its limit');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function safeProxyPath(url, studioPath) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return false; }
  if (pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').some(part => part === '..')) return false;
  if (pathname === studioPath) return true;
  if (pathname === '/_next/image') {
    const image = url.searchParams.get('url') ?? '';
    return /^\/(brand|avatars|podcast\/design-assets)\//u.test(image) && !image.includes('..') && !image.includes('\\');
  }
  return pathname.startsWith('/_next/static/') || pathname.startsWith('/brand/') || pathname.startsWith('/avatars/')
    || pathname.startsWith('/podcast/design-assets/') || pathname.startsWith('/podcast/tracking-assets/')
    || ['/favicon.ico', '/icon.svg', '/apple-icon.png'].includes(pathname);
}

/** Factory for offline tests; callers decide when to listen, always on loopback. */
export async function createConversationProofServer({ directory, upstream = 'http://127.0.0.1:3107' }) {
  directory = await realpath(path.resolve(directory));
  const publicRoot = path.resolve('public');
  if (directory === publicRoot || directory.startsWith(publicRoot + path.sep)) throw Error('The cached proof directory must remain private');
  const origin = new URL(upstream);
  if (origin.protocol !== 'http:' || !loopback(origin.hostname) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw Error('The GUI upstream must be a local HTTP origin');
  const { bridge, speech, model } = await loadProof(directory);
  const talkId = bridge.talk.id, runId = bridge.run.id, studioPath = `/podcast/${talkId}/studio`;
  const talk = { ...bridge.talk, title: `[${proofLabel}] ${bridge.talk.title}`, description: `${proofLabel}. Riproduzione privata dei messaggi reali già generati e delle voci già sintetizzate. Nessuna nuova generazione, nessuna scrittura nel database.\n\n${bridge.talk.description ?? ''}` };
  const stats = { cursor: 0, maxTurns: bridge.run.messages.length, advances: [], speechRequests: [], upstreamReads: [], blocked: [], resets: 0, activeSpeechResponses: 0, maxActiveSpeechResponses: 0 };
  const now = () => new Date().toISOString();
  const currentRun = () => ({ ...bridge.run, talkSnapshot: talk, messages: bridge.run.messages.slice(0, stats.cursor),
    status: stats.cursor === bridge.run.messages.length ? 'completed' : 'idle', phase: stats.cursor === bridge.run.messages.length ? 'completed' : 'discussion',
    participantTurnCount: bridge.run.messages.slice(0, stats.cursor).filter(message => message.intent !== 'closing').length,
    estimatedAirtimeSeconds: bridge.run.messages.slice(0, stats.cursor).reduce((sum, message) => sum + speech.get(message.sequence).seconds, 0) });
  const status = () => ({ schema: 1, episodeId: bridge.episodeId, talkId, runId, studioPath, source: 'exact-cached-real-dialogue-and-voices', sourceRunSha256: bridge.sourceRunSha256,
    providerCallsFromProxy: 0, databaseWrites: 0, publication: false, ...stats });
  const configuration = () => {
    const providers = { openai: false, claude: false, gemini: false };
    for (const message of bridge.run.messages) if (Object.hasOwn(providers, message.provider)) providers[message.provider] = true;
    const voiceProvider = talk.settings.voiceProvider ?? 'inworld';
    return { source: 'private-cached-proof', ai: { enabled: true, ready: Object.values(providers).some(Boolean), providers,
      models: Object.fromEntries(Object.entries(providers).map(([provider, ready]) => [provider, ready ? bridge.run.messages.find(message => message.provider === provider)?.providerModel ?? (provider === 'openai' ? model : 'Modello della cache privata') : null])) },
    speech: { enabled: true, ready: true, providers: { elevenlabs: voiceProvider === 'elevenlabs', inworld: voiceProvider === 'inworld', kokoro: voiceProvider === 'kokoro' },
      models: { [voiceProvider]: 'Voci reali già sintetizzate · cache privata' } } };
  };
  const serveVideo = async (request, response) => {
    let file;
    try {
      const expected = path.join(directory, 'deterministic-export', 'conclavia-openai-mood-test.mp4');
      // Fixed delivery artifact only: neither a URL parameter nor a symlink can select another private file.
      if (await realpath(expected) !== expected) throw Error('Invalid video artifact');
      file = await open(expected, 'r');
      const info = await file.stat(), size = info.size;
      if (!info.isFile() || !Number.isSafeInteger(size) || size < 1 || size > 512 * 1024 * 1024) throw Error('Invalid video artifact size');
      let start = 0, end = size - 1, partial = false;
      if (request.headers.range !== undefined) {
        const match = /^bytes=(\d*)-(\d*)$/u.exec(request.headers.range.trim());
        if (!match || !match[1] && !match[2]) {
          await file.close(); file = undefined;
          response.writeHead(416, { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Length': 0 }); return response.end();
        }
        const first = match[1] ? Number(match[1]) : undefined, last = match[2] ? Number(match[2]) : undefined;
        if (first !== undefined && (!Number.isSafeInteger(first) || first >= size)
          || last !== undefined && !Number.isSafeInteger(last)
          || first === undefined && (!last || last < 0)
          || first !== undefined && last !== undefined && last < first) {
          await file.close(); file = undefined;
          response.writeHead(416, { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Length': 0 }); return response.end();
        }
        start = first === undefined ? Math.max(0, size - last) : first;
        end = first === undefined || last === undefined ? size - 1 : Math.min(size - 1, last);
        partial = true;
      }
      response.writeHead(partial ? 206 : 200, {
        'Content-Type': 'video/mp4', 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store',
        'Content-Disposition': 'inline; filename="conclavia-openai-mood-test.mp4"', 'X-Content-Type-Options': 'nosniff',
        'X-Conclavia-Proof': 'private-deterministic-offline-export', ...(partial ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
      });
      if (request.method === 'HEAD') { await file.close(); file = undefined; return response.end(); }
      const stream = file.createReadStream({ start, end, autoClose: true }); file = undefined;
      stream.once('error', () => response.destroy()); response.once('close', () => stream.destroy());
      return stream.pipe(response);
    } catch {
      await file?.close().catch(() => undefined);
      return json(response, 404, { error: 'The private deterministic video is not available' });
    }
  };
  let server;
  const handler = async (request, response) => {
    try {
      const address = server.address(), localPort = typeof address === 'object' && address ? address.port : undefined;
      const host = new URL(`http://${request.headers.host ?? 'invalid'}`);
      if (!loopback(host.hostname) || Number(host.port || 80) !== localPort) return json(response, 403, { error: 'Local proof host required' });
      const url = new URL(request.url, host), method = request.method ?? 'GET', pathname = url.pathname;
      const block = (code = 451, reason = 'This route is blocked by the private cached proof') => {
        stats.blocked.push({ method, path: pathname, at: now() }); return json(response, code, { error: reason, source: 'private-cached-proof' });
      };
      if (method !== 'GET' && method !== 'HEAD' && request.headers.origin) {
        let source;
        try { source = new URL(request.headers.origin); } catch { return block(403, 'Invalid local proof origin'); }
        if (source.protocol !== 'http:' || !loopback(source.hostname) || Number(source.port || 80) !== localPort) return block(403, 'Cross-origin proof mutations are blocked');
      }
      if (pathname === '/proof-video.mp4' && ['GET', 'HEAD'].includes(method)) return serveVideo(request, response);
      if (pathname === '/proof-status' && method === 'GET') return json(response, 200, status());
      if (pathname === '/proof-reset' && method === 'POST') {
        if (stats.activeSpeechResponses) return block(409, 'Wait for cached speech responses to finish before resetting');
        if (Object.keys(await bodyJson(request)).length) return block(400, 'Reset accepts an empty local request only');
        stats.cursor = 0; stats.resets++; return json(response, 200, { ...status(), reloadStudio: true });
      }
      if (pathname === '/api/podcast/config' && method === 'GET') return json(response, 200, configuration());
      if (pathname === `/api/podcast/talks/${talkId}` && method === 'GET') return json(response, 200, { talk });
      if (pathname === `/api/podcast/talks/${talkId}/runs` && method === 'GET') { const run = currentRun(); return json(response, 200, { run, runs: [run] }); }
      if (pathname === `/api/podcast/runs/${runId}` && method === 'GET') return json(response, 200, { run: currentRun() });
      if ([`/api/podcast/runs/${runId}/next`, `/api/podcast/runs/${runId}/next/stream`].includes(pathname) && method === 'POST') {
        if (Object.keys(await bodyJson(request)).length) return block(400, 'Cached advancement accepts no generation input');
        if (stats.cursor >= bridge.run.messages.length) return block(409, 'All cached proof turns have already been released');
        stats.cursor++;
        stats.advances.push({ sequence: stats.cursor, stream: pathname.endsWith('/stream'), at: now() });
        const run = currentRun();
        if (!pathname.endsWith('/stream')) return json(response, 200, { run });
        response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Conclavia-Proof': 'private-cached-replay' });
        return response.end([{ type: 'speech_stored', run }, { type: 'complete', run }].map(event => `data: ${JSON.stringify(event)}\n\n`).join(''));
      }
      if (pathname === `/api/podcast/runs/${runId}/speech` && method === 'POST') {
        const body = await bodyJson(request), cached = speech.get(body.sequence);
        if (Object.keys(body).some(key => key !== 'sequence') || !Number.isSafeInteger(body.sequence) || body.sequence > stats.cursor || !cached) return block(400, 'Only released exact cached speech sequences are available');
        stats.activeSpeechResponses++; stats.maxActiveSpeechResponses = Math.max(stats.maxActiveSpeechResponses, stats.activeSpeechResponses);
        const entry = { sequence: body.sequence, bytes: cached.bytes.length, startedAt: now() };
        stats.speechRequests.push(entry);
        let ended = false;
        const finish = () => { if (!ended) { ended = true; stats.activeSpeechResponses--; entry.finishedAt = now(); } };
        response.once('finish', finish); response.once('close', finish);
        response.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Content-Length': cached.bytes.length, 'Cache-Control': 'no-store', 'X-Conclavia-Proof': 'exact-cached-canonical-speech' });
        return response.end(cached.bytes);
      }
      if (pathname.startsWith('/api/') || pathname.startsWith('/proof-') || !['GET', 'HEAD'].includes(method)) return block();
      if (pathname === '/' && method === 'GET') { response.writeHead(303, { Location: studioPath }); return response.end(); }
      if (!safeProxyPath(url, studioPath)) return block(404);
      stats.upstreamReads.push({ method, path: pathname, at: now() });
      const headers = {};
      for (const name of ['accept', 'accept-language', 'user-agent', 'range', 'if-none-match', 'if-modified-since', 'rsc', 'next-router-state-tree', 'next-url', 'next-router-prefetch']) if (request.headers[name]) headers[name] = request.headers[name];
      const outgoing = httpRequest(new URL(url.pathname + url.search, origin), { method, headers, timeout: 30_000 }, incoming => {
        const forwarded = { ...incoming.headers, 'cache-control': 'no-store', 'x-conclavia-proof': 'gui-assets-only' };
        delete forwarded['set-cookie']; delete forwarded.connection; delete forwarded['keep-alive']; delete forwarded.refresh;
        if (forwarded.location) {
          const redirect = new URL(forwarded.location, origin);
          if (redirect.origin !== origin.origin || !safeProxyPath(redirect, studioPath)) { incoming.resume(); return json(response, 502, { error: 'GUI redirects outside this cached proof are blocked' }); }
          forwarded.location = redirect.pathname + redirect.search;
        }
        // The normal GUI may only connect back to this cached boundary while it is replayed.
        forwarded['content-security-policy'] = "connect-src 'self'";
        response.writeHead(incoming.statusCode ?? 502, forwarded); incoming.pipe(response);
      });
      outgoing.once('error', () => { if (!response.headersSent) json(response, 502, { error: 'The local GUI upstream is unavailable' }); else response.destroy(); });
      outgoing.once('timeout', () => outgoing.destroy());
      request.once('aborted', () => outgoing.destroy()); outgoing.end();
    } catch {
      if (!response.headersSent) json(response, 400, { error: 'Invalid private cached proof request' }); else response.destroy();
    }
  };
  server = createServer((request, response) => { void handler(request, response); });
  return { server, status, studioPath };
}

async function main() {
  const options = {};
  for (const arg of process.argv.slice(2)) {
    const match = /^--(directory|upstream|port)=(.+)$/u.exec(arg);
    if (!match) throw Error('Use --directory=PRIVATE_DIR [--upstream=http://127.0.0.1:3107] [--port=3110]');
    options[match[1]] = match[2];
  }
  if (!options.directory) throw Error('Pass --directory for the existing private generated dialogue and speech cache');
  const port = Number(options.port ?? 3110);
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 3101) throw Error('Invalid local cached proof port; 3101 belongs to regression tests');
  if (Number(new URL(options.upstream ?? 'http://127.0.0.1:3107').port || 80) === port) throw Error('The cached proof proxy cannot be its own upstream');
  const proof = await createConversationProofServer(options);
  await new Promise((resolve, reject) => { proof.server.once('error', reject); proof.server.listen(port, '127.0.0.1', resolve); });
  console.log(JSON.stringify({ state: 'ready', url: `http://127.0.0.1:${port}${proof.studioPath}`, status: `http://127.0.0.1:${port}/proof-status`, providerCallsFromProxy: 0, databaseWrites: 0, source: 'private-cached-real-proof' }));
  const close = () => proof.server.close(() => process.exit(0));
  process.once('SIGTERM', close); process.once('SIGINT', close);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main().catch(error => { console.error(error instanceof Error ? error.message : 'Private cached proof stopped'); process.exitCode = 1; });
