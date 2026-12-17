import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {artifactPath, artifactRoot, jobDirectory, writeArtifact} from '../../src/lib/tg/artifacts';
import {assetResponse} from '../../src/lib/tg/asset-response';

test('Daily media resolve at runtime and the reader serves the volume used by the worker', async t => {
  const saved = process.env.TG_ARTIFACT_DIR;
  const root = await mkdtemp(path.join(tmpdir(), 'tg-runtime-'));
  t.after(async () => {
    if (saved === undefined) delete process.env.TG_ARTIFACT_DIR;
    else process.env.TG_ARTIFACT_DIR = saved;
    await rm(root, {recursive: true, force: true});
  });

  delete process.env.TG_ARTIFACT_DIR;
  assert.equal(artifactRoot(), path.join(process.cwd(), '.tg-artifacts'));
  process.env.TG_ARTIFACT_DIR = path.relative(process.cwd(), root);
  assert.equal(artifactRoot(), root);
  process.env.TG_ARTIFACT_DIR = root;
  const id = 'a'.repeat(24);
  assert.equal(jobDirectory(id), path.join(root, id));
  for (const file of ['portrait.mp4', 'landscape.mp4', 'audio.mp3', 'captions.vtt', 'manifest.json'] as const) {
    assert.equal(artifactPath(id, file), path.join(root, id, file));
  }
  assert.throws(() => artifactPath('invalid', 'portrait.mp4'), /Id TG non valido/);
  const name = 'portrait.mp4';
  const bytes = Buffer.from('sample-media');
  const asset = await writeArtifact(id, name, bytes);
  assert.equal(asset.bytes, bytes.length);
  const read = (method: string, range?: string) => assetResponse(id, name,
    new Request('http://localhost/portrait.mp4', {method, headers: range ? {range} : undefined}));
  const head = await read('HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), String(asset.bytes));
  assert.equal(head.body, null);
  const full = await read('GET');
  assert.equal(full.status, 200);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), bytes);
  const part = await read('GET', 'bytes=2-5');
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 2-5/${bytes.length}`);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), bytes.subarray(2, 6));
  assert.equal((await read('GET', 'bytes=99-')).status, 416);
});
