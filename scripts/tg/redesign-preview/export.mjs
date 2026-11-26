import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const id=process.argv[2],design=process.argv[3];
if(!/^[a-f0-9]{24}$/u.test(id??'')||!/^daily-redesign-\d{8}$/u.test(design??'')){
 throw Error('Usage: export.mjs DAILY_JOB_ID daily-redesign-YYYYMMDD [--stills] [--rig]');
}
const artifact=join(root,'.tg-artifacts',id);
const output=join(root,'.tg-artifacts',design);
const require=createRequire(join(root,'package.json'));
const {build}=require('esbuild');
const {chromium}=require('@playwright/test');
const manifest=JSON.parse(await readFile(join(artifact,'manifest.json'),'utf8'));
const timing=JSON.parse(await readFile(join(artifact,'word-timings.json'),'utf8'));
const opening=manifest.cues.find(cue=>cue.storyId===manifest.stories[0].id);
if(!opening||!manifest.bookends)throw Error('The preview uses a completed Daily with fixed bookends');
const rig=process.argv.includes('--rig');
const fps=rig?50:30;
const cut=rig?timing.words.find(word=>word.start>=opening.start+8&&word.end<opening.end&&/[.!?]$/u.test(word.text)):undefined;
const firstFrames=Math.ceil((cut?Math.min(opening.end,cut.end+.14):opening.end)*fps);
const closeAt=manifest.bookends.closingStart;
const closeFrames=Math.round((manifest.seconds-closeAt)*fps);
const end=firstFrames/fps,closingEnd=closeAt+closeFrames/fps;
const origin='http://cdaily-render.invalid';
const media=join(artifact,'track.wav');
const scratch=await mkdtemp(join(tmpdir(),'cdaily-redesign-'));
let browser;
try{
 const file=join(scratch,'scene.js');
 await build({absWorkingDir:root,entryPoints:['scripts/tg/redesign-preview/scene.ts'],bundle:true,format:'iife',outfile:file});
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']});
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="it"><meta charset="utf-8"><body data-reference="${rig}"><canvas></canvas><script src="/scene.js"></script></html>`});
  if(url.pathname==='/scene.js')return route.fulfill({contentType:'text/javascript',path:file});
  if(url.pathname==='/studio.png')return route.fulfill({path:join(output,'studio-blu.png')});
  if(rig&&url.pathname==='/head.json')return route.fulfill({path:join(output,'head.json')});
  if(rig&&url.pathname==='/head-front.png')return route.fulfill({path:join(root,'.tg-artifacts/alex-design-20261122/alex-frontale.png')});
  if(rig&&url.pathname==='/head-vowel.png')return route.fulfill({path:join(root,'.tg-artifacts/alex-motion-20261123-v3/ah.png')});
  if(/^\/brand\/cdaily-(?:white\.svg|bricolage\.woff2|manrope\.woff2)$/u.test(url.pathname))
   return route.fulfill({path:join(root,'public',url.pathname)});
  return route.abort();
 });
 await page.goto(origin);
 await page.waitForFunction(()=>window.redesign||document.body.dataset.error,undefined,{timeout:18000});
 if(errors.length)throw Error(errors.join('\n'));
 for(const vertical of [false,true]){
  const label=vertical?'verticale':'orizzontale';
  const stills=process.argv.includes('--stills');
  await page.evaluate(({manifest,timing,vertical,scale})=>window.redesign.prepare(manifest,timing,vertical,scale),
   {manifest,timing,vertical,scale:stills?1:1.5});
  if(stills){
   for(const [time,name] of [[opening.start+2.6,label],[opening.start+9.5,label+'-parlato']]){
    const image=await page.evaluate(time=>window.redesign.frame(time),time);
    await writeFile(join(output,name+'.jpg'),Buffer.from(image,'base64'));
   }
   continue;
  }
  const target=join(scratch,label+'.mp4');
  const audio=`[1:a]atrim=start=0:end=${end},asetpts=PTS-STARTPTS[a];[1:a]atrim=start=${closeAt}:end=${closingEnd},asetpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=0:a=1[voice]`;
  const args=['-y','-nostdin','-v','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
   '-i',media,'-filter_complex',audio,'-map','0:v:0','-map','[voice]',
   '-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-threads','5','-c:a','aac','-b:a','192k',
   '-movflags','+faststart','-metadata','title=Conclavia Daily — prova di nuova regia',target];
  const encoder=spawn('ffmpeg',args,{stdio:['pipe','ignore','pipe']});
  let reason='';
  encoder.stderr.on('data',b=>{reason=(reason+b).slice(-1600);});
  const closed=once(encoder,'close');
  try{
   for(const [start,length] of [[0,firstFrames],[closeAt,closeFrames]]){
    for(let at=0;at<length;at+=8){
     const frames=await page.evaluate(({start,count,at,fps})=>
      Array.from({length:count},(_,i)=>window.redesign.frame(start+(at+i)/fps)),{start,count:Math.min(8,length-at),at,fps});
     for(const jpg of frames)if(!encoder.stdin.write(Buffer.from(jpg,'base64')))
      await Promise.race([once(encoder.stdin,'drain'),closed.then(()=>{throw Error(reason||'Encoder stopped');})]);
     if(at%240===0)console.log(label,start,at,'/',length);
    }
   }
   encoder.stdin.end();
   const [code]=await closed;
   if(code||errors.length)throw Error(reason||errors.join('\n'));
   await rename(target,join(output,'daily-'+label+'.mp4'));
  }finally{if(!encoder.stdin.writableEnded){encoder.kill('SIGTERM');await closed.catch(()=>undefined);}}
 }
}finally{
 await browser?.close();
 await rm(scratch,{recursive:true,force:true});
}
