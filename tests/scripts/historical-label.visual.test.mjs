import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {chromium} from '@playwright/test';
import {macRenderServer} from '../../scripts/tg/mac-render-server.mjs';
const exec=promisify(execFile);
const enabled=process.env.TG_VISUAL_TESTS==='1';

// Explicit opt-in: real local Chromium/FFmpeg, no providers, DB or Next server.
test('historical disclosure is visible in encoded portrait/landscape and absent from ordinary frames', {skip:!enabled,timeout:120000}, async t=>{
 const dir=await mkdtemp(path.join(tmpdir(),'conclavia-historical-label-'));
 const server=await macRenderServer();let browser;
 try{
  browser=await chromium.launch({channel:'chrome'});const page=await browser.newPage();
  await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===server.origin?r.continue():r.abort());
  await page.goto(server.origin+'/__cdaily-render__/');await page.waitForFunction(()=>window.conclaviaTgRender||window.conclaviaTgRenderError);
  assert.equal(await page.evaluate(()=>window.conclaviaTgRenderError),undefined);
  const manifest={version:1,seconds:4,date:'2026-10-27',product:{edition:'it',name:'Fixture'},stories:[],sources:[],cues:[{storyId:'intro',text:'Fixture only.',start:0,end:4,speaker:0,mood:'attention',intensity:.7,sourceIds:[],levels:[],phones:[]}]};
  for(const portrait of [false,true])await t.test(portrait?'portrait':'landscape',async()=>{
   const format=portrait?'portrait':'landscape';
   const frames=await page.evaluate(({manifest,portrait})=>{
    const api=window.conclaviaTgRender,canvas=document.querySelector('canvas');
    const w=portrait?1080:1920,h=portrait?1920:1080;
    const x=Math.round(w*(portrait?.07:.52)),y=Math.round(h*(portrait?.105:.07)),width=Math.round(w*(portrait?.86:.43)),height=portrait?48:44;
    const capture=m=>{
     api.prepare(m,portrait);const jpeg=api.frame(.75),c=canvas.getContext('2d'),pixels=c.getImageData(x,y,width,height).data;let dark=0;
     for(let i=0;i<pixels.length;i+=4)if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<120)dark++;
     const matrix=c.getTransform();return {jpeg,dark:dark/(width*height),state:[matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f,c.globalAlpha,c.textAlign,c.textBaseline]};
    };
    const ordinary=capture(manifest),demo=capture({...manifest,demo:true});
    const historical=capture({...manifest,historicalRehearsal:{kind:'historical-private',publicationEligible:false}});
    const back=capture(manifest),invalid=capture({...manifest,historicalRehearsal:{kind:'other',publicationEligible:false}});
    return {historical:historical.jpeg,ordinary:ordinary.jpeg,scores:{ordinary:ordinary.dark,demo:demo.dark,historical:historical.dark,back:back.dark,invalid:invalid.dark},sameContextState:JSON.stringify(ordinary.state)===JSON.stringify(historical.state),bounds:{x,y,width,height},w,h};
   },{manifest,portrait});
   assert.ok(frames.scores.historical>.7,'historical label must change actual pixels, not just metadata');
   for(const key of ['ordinary','demo','back','invalid'])assert.ok(frames.scores[key]<.05,`${key} must have no historical bar: ${JSON.stringify(frames.scores)}`);
   assert.ok(frames.sameContextState,'overlay must restore the renderer canvas transform and text state');
   assert.ok(frames.bounds.x>=frames.w*.05&&frames.bounds.x+frames.bounds.width<=frames.w*.95);
   assert.ok(frames.bounds.y>=frames.h*.05&&frames.bounds.y+frames.bounds.height<frames.h*.2);
   // Encode through JPEG -> H.264, then test the decoded pixels. The white
   // glyph mask separately proves the expected words exist, not just a bar.
   const input=path.join(dir,format+'.jpg'),video=path.join(dir,format+'.mp4'),decoded=path.join(dir,format+'-decoded.png');
   await writeFile(input,Buffer.from(frames.historical,'base64'));
   await exec('ffmpeg',['-y','-v','error','-loop','1','-i',input,'-frames:v','5','-r','50','-c:v','libx264','-pix_fmt','yuv420p',video]);
   await exec('ffmpeg',['-y','-v','error','-i',video,'-frames:v','1',decoded]);
   const png=(await readFile(decoded)).toString('base64');
   const ink=await page.evaluate(async({png,portrait,w,h,bounds,date})=>{
    const image=new Image();image.src='data:image/png;base64,'+png;await image.decode();
    const actual=document.createElement('canvas');actual.width=w;actual.height=h;const a=actual.getContext('2d');a.drawImage(image,0,0);
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;const c=mask.getContext('2d');c.font=`600 ${portrait?24:22}px "CDaily Editorial", sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';
    c.fillText(`PROVA STORICA · NON PUBBLICABILE · ${date}`,bounds.x+bounds.width/2,bounds.y+bounds.height/2,bounds.width-32);
    const pixels=a.getImageData(0,0,w,h).data,expected=c.getImageData(0,0,w,h).data;let ink=0,white=0,background=0,dark=0;
    for(let y=bounds.y;y<bounds.y+bounds.height;y++)for(let x=bounds.x;x<bounds.x+bounds.width;x++){
     const i=(y*w+x)*4;if(expected[i+3]>230){ink++;if(Math.min(pixels[i],pixels[i+1],pixels[i+2])>190)white++;}
     else if(expected[i+3]===0){background++;if(Math.max(pixels[i],pixels[i+1],pixels[i+2])<120)dark++;}
    }
    return {ink,whiteRatio:white/ink,darkRatio:dark/background};
   },{png,portrait,w:frames.w,h:frames.h,bounds:frames.bounds,date:manifest.date});
   assert.ok(ink.ink>1500,'the complete text must have a nonempty glyph mask');
   assert.ok(ink.whiteRatio>.88,`encoded label glyphs missing: ${JSON.stringify(ink)}`);
   assert.ok(ink.darkRatio>.9,`encoded label background missing: ${JSON.stringify(ink)}`);
   t.diagnostic(`${format}: expected text glyphs ${(ink.whiteRatio*100).toFixed(1)}%, dark backing ${(ink.darkRatio*100).toFixed(1)}%`);
  });
 }finally{await browser?.close();await server.close();await rm(dir,{recursive:true,force:true});}
});
