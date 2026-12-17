import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, unlink, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createConversationProofServer } from './serve-conversation-proof.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const talkId = 'a'.repeat(24), runId = 'b'.repeat(24);
const listen = server => new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)); });
const close = server => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });

async function syntheticArtifacts(count=2,maxTurns=undefined) {
  const directory = await mkdtemp(path.join(tmpdir(), 'podcast-cached-proof-'));
  const talk = { id: 'synthetic-source', title: 'Synthetic transport test', description: 'Offline fixture only',
    participants: [{ kind: 'ai', name: 'Alpha', modelOverride: 'openai-default' }, { kind: 'ai', name: 'Beta', modelOverride: 'openai-default' }],
    moderator: { kind: 'none' }, settings: { defaultModel: 'openai-default', voiceProvider: 'elevenlabs', allowInterruptions: true, interruptionOverlapMs: 650, ...(maxTurns===undefined?{}:{maxTurns}) } };
  const messages = Array.from({length:count},(_,i)=>i+1).map(sequence => ({ sequence, origin: 'ai', participantIndex: (sequence - 1)%2, provider: 'openai',
    speakerName: talk.participants[(sequence - 1)%2].name, content: 'Uno. Due.', intent: sequence === count ? 'closing' : 'challenge',
    performance: { version: 1, source: 'ai', sentences: [{ text: 'Uno.', mood: 'disagreement', intensity: .85, listenerMood: 'doubt', listenerIntensity: .65 }, { text: 'Due.', mood: 'surprise', intensity: .7, listenerMood: 'attention', listenerIntensity: .4 }] } }));
  const run = { id: 'synthetic-source', talkId: talk.id, talkSnapshot: talk, messages, status: 'completed' };
  const source = Buffer.from(JSON.stringify({ schema: 1, run }));
  const sourceRunSha256 = sha(source), playbackTalk = { ...talk, id: talkId };
  const bridge = { schema: 1, episodeId: 'synthetic-proof', sourceRunSha256, sourceFile: 'run.private.json', source: 'real-generated-dialogue', transport: 'local-cached-api-boundary', database: false, publication: false,
    talk: playbackTalk, run: { ...run, id: runId, talkId, talkSnapshot: playbackTalk } };
  const words = [{ text: 'Uno.', start: 0, end: .05 }, { text: 'Due.', start: .05, end: .1 }];
  const cues = [{ index: 0, start: 0, end: .05 }, { index: 1, start: .05, end: .1 }];
  const pcm = Buffer.alloc(4800), body = Buffer.from([{ words, cues, phones: [] }, { audio: pcm.toString('base64') }, { done: true }].map(frame => JSON.stringify(frame) + '\n').join(''));
  const turns = messages.map(message => { const key = sha('synthetic-' + message.sequence); return { sequence: message.sequence, key, file: `speech-cache/${key}.ndjson`, sha256: sha(body), bytes: body.length, seconds: .1, samples: pcm.length / 2, pcmSha256: sha(pcm), words, cues }; });
  const cache = { schema: 1, episodeId: bridge.episodeId, sourceRunSha256, runId, source: 'real-canonical-studio-speech', database: false, publication: false, turns };
  await mkdir(path.join(directory, 'speech-cache'));
  await Promise.all([writeFile(path.join(directory, 'run.private.json'), source), writeFile(path.join(directory, 'playback.private.json'), JSON.stringify(bridge)), writeFile(path.join(directory, 'speech-cache.private.json'), JSON.stringify(cache)),
    writeFile(path.join(directory, 'editorial-budget.json'), JSON.stringify({ episodeId: bridge.episodeId, model: 'synthetic-openai-model' })), ...turns.map(turn => writeFile(path.join(directory, turn.file), body))]);
  return { directory, bridge, cache, source, body, messages };
}

test('private proxy replays exact generated performance and speech, blocks every live API fallback, and bounds/reset only its memory cursor', async () => {
  const fixture = await syntheticArtifacts(), upstreamRequests = [];
  const upstream = createServer((request, response) => { upstreamRequests.push({ method: request.method, path: request.url }); response.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'fixture=not-forwarded' }); response.end('Synthetic Studio HTML'); });
  let proof;
  try {
    const upstreamUrl = await listen(upstream);
    proof = await createConversationProofServer({ directory: fixture.directory, upstream: upstreamUrl });
    const base = await listen(proof.server);
    const read = async pathname => (await fetch(base + pathname)).json();
    const post = (pathname, value = {}) => fetch(base + pathname, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
    const gui = await fetch(base + proof.studioPath);
    assert.equal(await gui.text(), 'Synthetic Studio HTML'); assert.equal(gui.headers.get('set-cookie'), null);
    assert.equal(gui.headers.get('content-security-policy'), "connect-src 'self'");
    const talk = (await read(`/api/podcast/talks/${talkId}`)).talk;
    assert.match(talk.title, /PROVA PRIVATA.*CACHE/u);
    assert.equal((await read(`/api/podcast/runs/${runId}`)).run.messages.length, 0);
    const config = await read('/api/podcast/config');
    assert.equal(config.ai.models.openai, 'synthetic-openai-model'); assert.equal(config.speech.providers.elevenlabs, true);
    assert.equal((await post(`/api/podcast/runs/${runId}/speech`, { sequence: 1 })).status, 400, 'unreleased voices cannot be fetched');
    const first = await post(`/api/podcast/runs/${runId}/next/stream`);
    const events = (await first.text()).trim().split('\n\n').map(block => JSON.parse(block.slice(6)));
    assert.deepEqual(events.map(event => event.type), ['speech_stored', 'complete']);
    assert.deepEqual(events[0].run.messages, [fixture.messages[0]], 'the original spoken text and all sentence/listener moods stay exact');
    const spoken = await post(`/api/podcast/runs/${runId}/speech`, { sequence: 1 });
    assert.deepEqual(Buffer.from(await spoken.arrayBuffer()), fixture.body);
    assert.equal((await post(`/api/podcast/runs/${runId}/speech`, { sequence: 1, text: 'Injected spoken text' })).status, 400);
    const second = await post(`/api/podcast/runs/${runId}/next`);
    assert.equal((await second.json()).run.status, 'completed');
    assert.equal((await post(`/api/podcast/runs/${runId}/next/stream`)).status, 409, 'the finite cached dialogue cannot generate a seventh or replacement turn');
    for (const pathname of ['/api/podcast/talks', `/api/podcast/talks/${talkId}/runs`, '/api/tg/worker', `/api/podcast/runs/${'c'.repeat(24)}/speech`]) assert.equal((await post(pathname)).status, 451);
    assert.equal((await fetch(base + '/_next/image?url=https://example.invalid/external.png')).status, 404);
    assert.equal((await fetch(base + '/api/podcast/config', { method: 'PATCH' })).status, 451);
    assert.equal((await fetch(base + '/proof-reset', { method: 'POST', headers: { Origin: 'https://example.invalid' } })).status, 403);
    const status = await read('/proof-status');
    assert.equal(status.cursor, 2); assert.equal(status.providerCallsFromProxy, 0); assert.equal(status.databaseWrites, 0);
    assert.equal(status.advances.length, 2); assert.equal(status.speechRequests.length, 1); assert.equal(status.activeSpeechResponses, 0);
    assert.deepEqual(upstreamRequests, [{ method: 'GET', path: proof.studioPath }], 'no API or mutation ever reaches the real app');
    assert.equal((await post('/proof-reset')).status, 200);
    const reset = await read('/proof-status'); assert.equal(reset.cursor, 0); assert.equal(reset.resets, 1); assert.equal(reset.advances.length, 2, 'reset preserves the in-memory request record');
    assert.deepEqual(await readFile(path.join(fixture.directory, 'run.private.json')), fixture.source, 'replay never rewrites the real source');
  } finally { if (proof) await close(proof.server); await close(upstream); await rm(fixture.directory, { recursive: true, force: true }); }
});

test('longer frozen private episodes remain bounded by their explicit turn count and the eighteen-turn absolute cap',async()=>{
 for(const [count,maxTurns,valid] of [[15,14,true],[18,17,true],[16,14,false],[19,17,false],[7,undefined,false],[15,18,false]]){
  const fixture=await syntheticArtifacts(count,maxTurns);
  try{
   if(valid){const proof=await createConversationProofServer({directory:fixture.directory});assert.equal(proof.status().maxTurns,count);proof.server.close();}
   else await assert.rejects(createConversationProofServer({directory:fixture.directory}),/bounded private/u);
  }finally{await rm(fixture.directory,{recursive:true,force:true});}
 }
});

test('proof startup rejects changed dialogue, corrupted PCM and escaped artifact paths before opening a listener', async () => {
  for (const corrupt of ['dialogue', 'pcm', 'path']) {
    const fixture = await syntheticArtifacts();
    try {
      if (corrupt === 'dialogue') { fixture.bridge.run.messages[0].content = 'Changed'; await writeFile(path.join(fixture.directory, 'playback.private.json'), JSON.stringify(fixture.bridge)); }
      if (corrupt === 'pcm') { fixture.cache.turns[0].pcmSha256 = '0'.repeat(64); await writeFile(path.join(fixture.directory, 'speech-cache.private.json'), JSON.stringify(fixture.cache)); }
      if (corrupt === 'path') { fixture.cache.turns[0].file = '../outside.ndjson'; await writeFile(path.join(fixture.directory, 'speech-cache.private.json'), JSON.stringify(fixture.cache)); }
      await assert.rejects(createConversationProofServer({ directory: fixture.directory }));
    } finally { await rm(fixture.directory, { recursive: true, force: true }); }
  }
});

test('fixed private video delivery supports GET/HEAD and bounded single ranges without an upstream fallback', async () => {
  const fixture = await syntheticArtifacts();
  let proof;
  try {
    proof = await createConversationProofServer({ directory: fixture.directory });
    const base = await listen(proof.server), filename = path.join(fixture.directory, 'deterministic-export', 'conclavia-openai-mood-test.mp4');
    assert.equal((await fetch(base + '/proof-video.mp4')).status, 404);
    await mkdir(path.dirname(filename));
    const video = Buffer.from('Synthetic cached video transport bytes 0123456789');
    await writeFile(filename, video);
    const complete = await fetch(base + '/proof-video.mp4');
    assert.equal(complete.status, 200); assert.equal(complete.headers.get('content-type'), 'video/mp4');
    assert.equal(complete.headers.get('accept-ranges'), 'bytes'); assert.equal(complete.headers.get('content-length'), String(video.length));
    assert.deepEqual(Buffer.from(await complete.arrayBuffer()), video);
    const head = await fetch(base + '/proof-video.mp4', { method: 'HEAD' });
    assert.equal(head.status, 200); assert.equal(head.headers.get('content-length'), String(video.length)); assert.equal((await head.arrayBuffer()).byteLength, 0);
    for (const [range, start, end] of [['bytes=0-3', 0, 3], ['bytes=4-', 4, video.length - 1], ['bytes=-5', video.length - 5, video.length - 1], ['bytes=0-999', 0, video.length - 1]]) {
      const response = await fetch(base + '/proof-video.mp4', { headers: { Range: range } });
      assert.equal(response.status, 206); assert.equal(response.headers.get('content-range'), `bytes ${start}-${end}/${video.length}`);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), video.subarray(start, end + 1));
    }
    const partialHead = await fetch(base + '/proof-video.mp4', { method: 'HEAD', headers: { Range: 'bytes=1-4' } });
    assert.equal(partialHead.status, 206); assert.equal(partialHead.headers.get('content-length'), '4'); assert.equal((await partialHead.arrayBuffer()).byteLength, 0);
    for (const range of ['bytes=999-', 'bytes=-0', 'bytes=5-2', 'bytes=0-1,3-4', 'items=0-3', 'bytes=-', 'bytes=9007199254740992-']) {
      const response = await fetch(base + '/proof-video.mp4', { headers: { Range: range } });
      assert.equal(response.status, 416); assert.equal(response.headers.get('content-range'), `bytes */${video.length}`); assert.equal((await response.arrayBuffer()).byteLength, 0);
    }
    assert.equal((await fetch(base + '/proof-video.mp4', { method: 'POST' })).status, 451);
    assert.equal((await fetch(base + '/proof-video.mp4/other')).status, 451);
    assert.equal(proof.status().cursor, 0); assert.deepEqual(proof.status().upstreamReads, []);
    await truncate(filename, 512 * 1024 * 1024 + 1);
    assert.equal((await fetch(base + '/proof-video.mp4')).status, 404, 'oversized videos are never streamed');
    await unlink(filename); await symlink(path.join(fixture.directory, 'run.private.json'), filename);
    assert.equal((await fetch(base + '/proof-video.mp4')).status, 404, 'a symlink cannot expose another private artifact');
  } finally { if (proof) await close(proof.server); await rm(fixture.directory, { recursive: true, force: true }); }
});
