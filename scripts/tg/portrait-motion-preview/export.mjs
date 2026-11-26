import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const [id, referenceName, previewName, ...options] = process.argv.slice(2);
const motionName = /^alex-motion-\d{8}(?:-v\d+)?$/u;
const layerArg = options.find(option => option.startsWith('--layer-sources='));
const layerSources = layerArg?.slice('--layer-sources='.length);
const artArg = options.find(option => option.startsWith('--layer-art='));
const layerArt = artArg?.slice('--layer-art='.length);
const stopArg = options.find(option => option.startsWith('--stop-at='));
const study = options.includes('--performance-study');
const followAlex = options.includes('--follow-alex');
if (!/^[a-f\d]{24}$/u.test(id ?? '') || !/^alex-design-\d{8}$/u.test(referenceName ?? '') ||
    !motionName.test(previewName ?? '') || (layerArg && !motionName.test(layerSources)) ||
    (artArg && !motionName.test(layerArt)) || (study && !layerSources) || (followAlex && !study)) {
  throw Error('Usage: export.mjs DAILY_JOB_ID alex-design-YYYYMMDD alex-motion-YYYYMMDD[-vN] [--stills] [--gesture-check] [--landscape] [--refined] [--layer-sources=alex-motion-YYYYMMDD[-vN]] [--layer-art=alex-motion-YYYYMMDD[-vN]] [--stop-at=SECONDS] [--performance-study] [--follow-alex]');
}
const require = createRequire(join(root, 'package.json'));
const { build } = require('esbuild');
const { chromium } = require('@playwright/test');
const reference = join(root, '.tg-artifacts', referenceName);
const output = join(root, '.tg-artifacts', previewName);
const calibration = layerSources ? join(root, '.tg-artifacts', layerSources) : output;
const paint = layerArt ? join(root, '.tg-artifacts', layerArt) : output;
const artifact = join(root, '.tg-artifacts', id);
const manifest = JSON.parse(await readFile(join(artifact, 'manifest.json')));
const timing = JSON.parse(await readFile(join(artifact, 'word-timings.json')));
const opening = manifest.cues.find(cue => cue.storyId === manifest.stories[0]?.id);
const empathy = manifest.cues.find(cue => cue.mood === 'empathy' && cue.storyId !== 'intro');
if (!manifest.bookends || !opening || !empathy)
  throw Error('The prototype needs an opening, a news cue marked empathy and fixed bookends');

const fps = 50;
const atFrame = seconds => Math.round(seconds*fps)/fps;
function excerpt(cue, minSeconds) {
  const complete = timing.words.find(({text,start,end}) => start > cue.start+minSeconds &&
    end <= cue.end+.001 && /[.!?]$/u.test(text));
  return atFrame(Math.min(manifest.seconds, (complete?.end ?? cue.end)+.17));
}

const fullSequence = [
  { start: 0, end: atFrame(manifest.bookends.openingSeconds), angle: 'front', label: 'Apertura' },
  { start: atFrame(opening.start-.13), end: excerpt(opening, 8), angle: 'angle', label: 'Cronaca',
    headline: manifest.stories[0].headline },
  { start: atFrame(empathy.start-.13), end: excerpt(empathy, 4), angle: 'front', label: 'Tono raccolto',
    headline: manifest.stories.find(story => story.id === empathy.storyId)?.headline },
  { start: atFrame(manifest.bookends.closingStart), end: atFrame(manifest.seconds), angle: 'angle', label: 'Chiusura',
    headline: 'daily.conclavia.me' },
];
const newsShot = fullSequence[1];
if (stopArg) {
  const end = atFrame(Number(stopArg.slice('--stop-at='.length)));
  if (!layerSources || !Number.isFinite(end) || end <= newsShot.start || end > newsShot.end) {
    throw new Error('The layered preview cut must be within the opening story excerpt');
  }
  newsShot.end = end;
}
const studyShots = [
  fullSequence[0],
  { ...newsShot, start: followAlex ? fullSequence[0].end : newsShot.start,
    end: atFrame(manifest.bookends.stingStarts?.[0] - .08) },
  ...(followAlex ? [{ ...fullSequence[2], label: 'Cronaca', end: atFrame(empathy.end - .038) }] : []),
  { ...fullSequence[3], angle: 'front' },
];
const shots = followAlex ? studyShots.map(shot => ({ ...shot, angle: 'front' }))
  : study ? studyShots : layerSources ? [newsShot] : fullSequence;
if (shots.some(shot => !Number.isFinite(shot.start) || !Number.isFinite(shot.end) || shot.start >= shot.end))
  throw Error('Invalid media ranges');

const scratch = await mkdtemp(join(tmpdir(), 'daily-portrait-motion-'));
const origin = 'http://daily-portrait-motion.invalid';
const layout = options.includes('--landscape') ? 'landscape' : 'portrait';
const name = layout === 'portrait' ? 'alex-verticale' : 'alex-orizzontale';
let browser;
try {
  await mkdir(output, { recursive: true, mode: 0o700 });
  const bundle = join(scratch, 'scene.js');
  await build({
    absWorkingDir: root, entryPoints: ['scripts/tg/portrait-motion-preview/scene.ts'],
    bundle: true, format: 'iife', outfile: bundle,
  });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const paths = new Map([
    ['/scene.js', bundle],
    ['/front.png', join(reference,'alex-frontale.png')],
    ['/ah.png', join(calibration,'ah.png')],
    ['/calibration.json', join(calibration,'calibration.json')],
    ...(followAlex ? ['stage', 'desk', 'actor', 'near', 'far']
      : ['stage', 'desk', 'body', 'head', 'near', 'far']).map(file => [
      '/layers/front/' + file + '.png', join(paint, 'front', file + '.png'),
    ]),
    ...(!followAlex ? [
      ['/angle.png', join(reference,'alex-tre-quarti.png')],
      ['/lift.png', join(calibration,'lift.png')],
      ...['stage', 'desk', 'body', 'head', 'near'].map(file => [
        '/layers/' + file + '.png', join(paint, file + '.png'),
      ]),
      ...['front','angle'].flatMap(angle => ['studio.jpg','matte.png'].map(suffix => {
        const file = angle+'-'+suffix;
        return ['/'+file,join(output,file)];
      })),
    ] : []),
    ...['cdaily-white.svg','cdaily-manrope.woff2','cdaily-bricolage.woff2'].map(file =>
      ['/brand/'+file, join(root,'public/brand',file)]),
  ]);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html', body: `<!doctype html><html lang="it"><meta charset="utf-8">
      <style>@font-face{font-family:Manrope;src:url(/brand/cdaily-manrope.woff2);font-weight:200 800}
      @font-face{font-family:Bricolage;src:url(/brand/cdaily-bricolage.woff2);font-weight:200 800}</style>
      <canvas></canvas><script src="/scene.js"></script></html>`,
    });
    const path = paths.get(url.pathname);
    return path ? route.fulfill({ path }) : route.abort();
  });
  await page.goto(origin);
  await page.evaluate(async ({manifest,timing,layout,refined,layered,study,followAlex}) => {
    window.portraitMotion = await window.preparePortraitMotion(manifest,timing,layout,1,refined,layered,study,followAlex);
  }, {manifest,timing,layout,refined:options.includes('--refined') || Boolean(layerSources),layered:Boolean(layerSources),study,followAlex});

  if (options.includes('--gesture-check')) {
    const shot = followAlex ? shots[1] : newsShot;
    const phases = [0,.2,.4,.6,.8,1];
    const images = await page.evaluate(({ phases, shot }) =>
      phases.map(phase => window.portraitMotion(shot.start,shot,phase)), { phases, shot });
    for (const [n, jpeg] of images.entries()) {
      await writeFile(join(tmpdir(),`alex-gesture-${n}.jpg`),Buffer.from(jpeg,'base64'));
    }
    console.log(tmpdir());
  } else if (options.includes('--stills')) {
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i];
      const { start, end } = shot;
      const times = study ? [.06,.17,.24,.33,.49,.575,.66,.82,.94].map(fraction => start+(end-start)*fraction)
        : Array.from({length: 8}, (_, n) => start+(end-start)*.47+n/fps);
      const images = await page.evaluate(({ times, shot }) =>
        times.map(t => window.portraitMotion(t,shot)), { times, shot });
      for (const [n, jpeg] of images.entries()) {
        await writeFile(join('/private/tmp', `${name}-${i}-${n}.jpg`),Buffer.from(jpeg,'base64'));
      }
    }
  } else {
    const media = join(artifact,'track.wav');
    const target = join(scratch,name+'.mp4');
    const audio = shots.map(({start,end}, i) =>
      `[1:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS[a${i}]`).join(';')+';'+
      shots.map((_,i)=>`[a${i}]`).join('')+`concat=n=${shots.length}:v=0:a=1[voice]`;
    const encoder = spawn('ffmpeg',[
      '-y','-nostdin','-v','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-i',media,'-filter_complex',audio,'-map','0:v:0','-map','[voice]',
      '-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-threads','5',
      '-c:a','aac','-b:a','192k','-movflags','+faststart',target,
    ], { stdio:['pipe','ignore','pipe'] });
    let stderr = '';
    encoder.stderr.on('data',data => { stderr += data.toString(); });
    const closed = once(encoder,'close');
    encoder.stdin.on('error',error => { stderr += error.message; });
    try {
      for (const shot of shots) {
        const { start, end, label } = shot;
        const count = Math.round((end-start)*fps);
        for (let frame = 0; frame < count; frame += 12) {
          const times = Array.from({length:Math.min(count-frame,12)},(_,i) => start+(frame+i)/fps);
          const frames = await page.evaluate(({ times, shot }) =>
            times.map(t => window.portraitMotion(t,shot)), { times, shot });
          for (const jpeg of frames) {
            if (!encoder.stdin.write(Buffer.from(jpeg,'base64'))) {
              await Promise.race([
                once(encoder.stdin,'drain'),
                closed.then(() => { throw Error(stderr || 'Encoder closed early'); }),
              ]);
            }
          }
        }
        console.log(layout,label,count,'frames');
      }
      encoder.stdin.end();
      const [exit] = await closed;
      if (exit || pageErrors.length) throw Error(stderr || pageErrors.join('\n'));
      await rename(target,join(output,name+'.mp4'));
    } finally {
      if (encoder.exitCode === null && encoder.signalCode === null) encoder.kill('SIGTERM');
      await closed;
    }
  }
  if (pageErrors.length) throw Error(pageErrors.join('\n'));
} finally {
  await browser?.close();
  await rm(scratch,{ recursive:true, force:true });
}
