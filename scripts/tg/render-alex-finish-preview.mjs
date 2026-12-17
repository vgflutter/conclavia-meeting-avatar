import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [id, startText, ...flags] = process.argv.slice(2);
const studyKit = process.env.ALEX_FINISH_KIT;
const full = flags.includes('--full');
const part = flags.find(flag => flag.startsWith('--part='))?.slice('--part='.length);
const look = flags.includes('--premium') ? 'premium' : flags.includes('--sculpted') ? 'sculpted' : 'study';
const outputName = flags.find(flag => flag.startsWith('--output='))?.slice('--output='.length);
const duration = Number(flags.find(flag => flag.startsWith('--duration='))?.slice('--duration='.length) ?? 15);
const requestedStart = Number(startText);
const fps = 50;
if (!/^[a-f\d]{24}$/u.test(id ?? '') || !Number.isFinite(requestedStart) || requestedStart < 0 || Math.round(requestedStart * fps) / fps !== requestedStart
    || (full || part) && requestedStart !== 0 || part !== undefined && (full || !['opening', 'closing'].includes(part))
    || !Number.isFinite(duration) || duration <= 0 || Math.round(duration * fps) / fps !== duration
    || outputName !== undefined && !/^alex-[a-z0-9-]{1,48}$/u.test(outputName)) {
  throw Error('Usage: render-alex-finish-preview.mjs DAILY_JOB_ID START_SECONDS [--full | --part=opening|closing] [--duration=SECONDS] [--output=alex-NAME] [--landscape] [--sculpted | --premium] [--stills]');
}
if (!studyKit || !isAbsolute(studyKit)) throw Error('ALEX_FINISH_KIT must point to the isolated avatar kit study');
const palette = await readFile(join(studyKit, 'src/features/characters/robot/proposals/hybrid-studio.ts'), 'utf8');
if (!palette.includes("studioSurface==='satin'")) throw Error('The isolated kit lacks the satin study');
if (look === 'sculpted') {
  const renderer = await readFile(join(studyKit, 'src/features/characters/robot/renderer.ts'), 'utf8');
  if (!renderer.includes("'ceramic'")) throw Error('The isolated kit lacks the ceramic study');
}

const source = join(root, '.tg-artifacts', id);
const manifest = JSON.parse(await readFile(join(source, 'manifest.json')));
const timing = JSON.parse(await readFile(join(source, 'word-timings.json')));
const start = part === 'closing' ? manifest.bookends?.closingStart : requestedStart;
const seconds = full ? manifest.seconds : part === 'opening' ? manifest.bookends?.openingSeconds
  : part === 'closing' ? manifest.seconds - start : duration;
if (manifest.bookends?.revision !== 'cdaily-bookends-studio-v1' || !Number.isFinite(seconds) || seconds <= 0 ||
    !full && !part && (start < manifest.bookends.openingSeconds || start + seconds > manifest.bookends.closingStart) ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(manifest.date)) {
  throw Error('The comparison must use an existing standing Studio edition');
}

const portrait = !flags.includes('--landscape');
const name = `${portrait ? 'alex-verticale' : 'alex-orizzontale'}${part ? '-' + part : ''}`;
const output = join(root, '.tg-artifacts', outputName ?? `${full ? 'alex-regia' : 'alex-presenza'}-${manifest.date.replaceAll('-', '')}`);
const origin = 'http://daily-alex-finish.invalid';
const bundle = await build({ absWorkingDir: root, entryPoints: ['scripts/tg/alex-finish-preview.ts'],
  bundle: true, format: 'iife', write: false, nodePaths: [join(root, 'node_modules')],
  alias: {
    '@conclavia/avatar-kit/formats/tg': join(studyKit, 'src/features/formats/tg/index.ts'),
    '@conclavia/avatar-kit/performance': join(studyKit, 'src/features/performance/index.ts'),
    '@conclavia/avatar-kit/speech': join(studyKit, 'src/features/speech/index.ts'),
  } });
await mkdir(output, { recursive: true, mode: 0o700 });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><html lang="it"><meta charset="utf-8"><canvas></canvas><script src="/preview.js"></script></html>' });
    if (url.pathname === '/preview.js') return route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text });
    if (/^\/(?:brand|daily-studio)\/[a-zA-Z0-9._-]+\.(?:png|jpg|svg|woff2)$/u.test(url.pathname)) {
      return route.fulfill({ path: join(root, 'public', url.pathname) });
    }
    return route.abort();
  });
  await page.goto(origin);
  const setup = variant => page.evaluate(async ({ manifest, timing, portrait, variant, bookends }) => {
    window.drawAlexFinish = await window.prepareAlexFinish(manifest, timing, portrait, variant, bookends);
  }, { manifest, timing, portrait, variant, bookends: full || Boolean(part) || (look === 'premium' && start === manifest.bookends.openingSeconds) });
  const draw = (frames, sampleLayout = false) => page.evaluate(({ frames, fps, sampleLayout }) => frames.map(n => {
    const image = window.drawAlexFinish(n / fps);
    if (!sampleLayout || n % 10 !== 0) return { image };
    const { seconds, regions, texts } = window.sampleAlexFinish();
    return { image, layout: { seconds, regions, texts } };
  }), { frames, fps, sampleLayout });

  if (flags.includes('--stills')) {
    for (const variant of look === 'sculpted' ? ['study', look] : ['daily', look]) {
      await setup(variant);
      const positions = full ? [2.54, manifest.bookends.openingSeconds + 5, manifest.bookends.openingSeconds + 19.38,
        manifest.bookends.closingStart + 2.96] : [.13, .36, .62, .87].map(fraction => start + seconds * fraction);
      const images = await draw(positions.map(at => Math.round(at * fps)));
      for (const [i, { image }] of images.entries()) {
        await writeFile(join(output, `${name}-${variant}-${i}.jpg`), Buffer.from(image, 'base64'));
      }
    }
  } else {
    await setup(look);
    const first = Math.round(start * fps);
    const warmup = look === 'premium' || part ? start - 3 : 0;
    const preroll = Math.min(first, Math.round(Math.max(manifest.bookends.openingSeconds, warmup) * fps));
    for (let n = preroll; n < first; n += 40) {
      await page.evaluate(({ n, end, fps }) => {
        for (let frame = n; frame < end; frame++) window.drawAlexFinish(frame / fps, false);
      }, { n, end: Math.min(n + 40, first), fps });
    }
    const temporary = join(output, `${name}.partial.mp4`);
    const encoder = spawn('ffmpeg', ['-y', '-nostdin', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps),
      '-vcodec', 'mjpeg', '-i', 'pipe:0', '-ss', String(start), '-i', join(source, 'track.wav'), '-map', '0:v', '-map', '1:a',
      '-t', String(seconds), '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', temporary], { stdio: ['pipe', 'ignore', 'pipe'] });
    let reason = '';
    const layouts = [];
    encoder.stderr.on('data', chunk => { reason += chunk.toString(); });
    encoder.stdin.on('error', error => { reason += error.message; });
    const closed = once(encoder, 'close');
    void closed.catch(() => undefined);
    try {
      const frameCount = Math.round(seconds * fps);
      for (let n = 0; n < frameCount; n += 12) {
        const images = await draw(Array.from({ length: Math.min(12, frameCount - n) }, (_, i) => first + n + i), look !== 'study');
        for (const { image, layout } of images) {
          if (layout) layouts.push(layout);
          if (!encoder.stdin.write(Buffer.from(image, 'base64'))) {
            await Promise.race([once(encoder.stdin, 'drain'), closed.then(() => { throw Error(reason || 'Encoder closed early'); })]);
          }
        }
      }
      encoder.stdin.end();
      const [code] = await closed;
      if (code || errors.length) throw Error(reason || errors.join('\n'));
      if (layouts.length) {
        const [width, height] = portrait ? [720, 1280] : [1280, 720];
        const minMargin = ({ x, y, width: w, height: h }) => Math.min(x, y, width - x - w, height - y - h);
        const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width
          && a.y < b.y + b.height && b.y < a.y + a.height;
        const summary = { frames: layouts.length, actorFrames: 0, width, height, handMargin: null, croppedHands: 0, textOverlapsHead: 0, overflowingText: 0 };
        for (const layout of layouts) {
          summary.overflowingText += Number(layout.texts.some(text => text.overflow));
          const actor = layout.regions[0];
          if (!actor) continue;
          summary.actorFrames++;
          const clearance = Math.min(...actor.hands.map(minMargin));
          if (Number.isFinite(clearance)) summary.handMargin = Math.min(summary.handMargin ?? clearance, clearance);
          summary.croppedHands += Number(clearance < 0);
          summary.textOverlapsHead += Number(layout.texts.some(text => text.ink && overlap(text.ink, actor.head)));
        }
        await writeFile(join(output, name + '-layout.json'), JSON.stringify(summary, null, 2) + '\n');
      }
      await rename(temporary, join(output, `${name}.mp4`));
    } finally {
      if (encoder.exitCode === null && encoder.signalCode === null) encoder.kill('SIGTERM');
      await closed.catch(() => undefined);
      await rm(temporary, { force: true });
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally {
  await browser.close();
}
