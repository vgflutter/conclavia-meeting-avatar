import 'server-only';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import type {TgManifest,TgScript} from './types';

export const dailyCoverFormats={
 instagramDaily:{width:1080,height:1920,video:'portrait.mp4'},
 youtubeDaily:{width:1280,height:720,video:'landscape.mp4'},
 instagramHighlight:{width:1080,height:1920,video:'portrait.mp4'},
} as const;
export type DailyCoverKind=keyof typeof dailyCoverFormats;
export interface HighlightSelection {storyId:string;start:number;end:number}

export function coverStories(manifest:Pick<TgManifest,'cues'>,script:Pick<TgScript,'headlines'|'cards'>){
 return (script.headlines??[]).flatMap(({storyId,title})=>{
  const cues=manifest.cues.filter(c=>c.storyId===storyId);
  return cues.length&&title.trim()?[{storyId,title,consequence:script.cards?.find(c=>c.storyId===storyId)?.change?.trim()||undefined,
   start:cues[0].start,end:cues.at(-1)!.end}]:[];
 }).sort((a,b)=>a.start-b.start);
}

export function dailyCoverInput(kind:DailyCoverKind,manifest:TgManifest,script:TgScript,selection?:HighlightSelection){
 const stories=coverStories(manifest,script);
 const story=selection?stories.find(s=>s.storyId===selection.storyId):stories[0];
 if(!story||(kind==='instagramHighlight')!==Boolean(selection))throw Error('Serve il servizio verificato della copertina');
 const fps=manifest.fps??50;
 if(selection&&(!Number.isFinite(selection.start)||!Number.isFinite(selection.end)||selection.start<story.start||selection.end>story.end
   ||selection.end-selection.start<1/fps||manifest.cues.some(c=>c.storyId!==story.storyId&&c.start<selection.end&&c.end>selection.start)))throw Error('Intervallo highlight fuori dal servizio selezionato');
 if(!Number.isFinite(fps)||fps<=0)throw Error('Frequenza del master non valida');
 const first=Math.ceil((selection?.start??story.start)*fps);
 const last=Math.ceil((selection?.end??story.end)*fps)-1;
 if(first>last)throw Error('Intervallo privo di fotogrammi');
 const preferred=(selection?Math.max(selection.start+.35,story.start+8):story.start+9)*fps;
 const frame=kind==='youtubeDaily'&&manifest.bookends
  ?Math.round(Math.min(2.8,manifest.bookends.openingSeconds/2)*fps)
  :Math.min(last,Math.max(first,Math.round(preferred)));
 const consequence=selection?story.consequence:undefined;
 // A consequence can win on length only if its full, approved wording is
 // actually spoken inside the selected excerpt and still names its subject.
 // Keep qualifiers verbatim.
 const headline=story.title.trim();
 const normalize=(value:string)=>value.trim().replace(/[.!?]$/u,'').toLocaleLowerCase('it');
 const words=(value:string):string[]=>normalize(value).match(/\p{L}{5,}/gu)??[];
 const namedTopic=consequence&&words(headline).slice(0,2).some(word=>words(consequence).includes(word));
 const heard=selection&&consequence&&namedTopic&&manifest.cues.some(c=>c.storyId===story.storyId&&c.start>=selection.start&&c.end<=selection.end
  &&c.text.split(/(?<=[.!?])\s+/u).some(sentence=>normalize(sentence)===normalize(consequence)));
 const chosen=heard&&consequence.length<headline.length?consequence:headline;
 return {title:chosen,date:new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(manifest.date+'T12:00:00Z')),
  frameAt:frame/fps,selection,options:{fact:headline,consequence},storyId:story.storyId};
}

const run=promisify(execFile);
export async function renderDailyCover(video:string,kind:DailyCoverKind,input:ReturnType<typeof dailyCoverInput>,signal:AbortSignal){
 const format=dailyCoverFormats[kind];
 const [frame,logo,display,sans]=await Promise.all([
  run('ffmpeg',['-v','error','-ss',String(input.frameAt),'-i',video,'-map','0:v:0','-frames:v','1','-f','image2pipe','-vcodec','png','pipe:1'],
   {encoding:'buffer',timeout:22000,maxBuffer:8*1024*1024,signal}).then(r=>r.stdout),
  readFile('public/brand/cdaily-white.svg'),readFile('public/brand/cdaily-bricolage.woff2'),readFile('public/brand/cdaily-manrope.woff2'),
 ]);
 if(!frame.length)throw Error('Fotogramma della copertina assente');
 const bundled=await access(chromium.executablePath()).then(()=>true,()=>false);
 const channel=process.env.TG_CHROME_CHANNEL||(bundled?undefined:'chrome');
 const browser=await chromium.launch({channel,timeout:15000});
 const abort=()=>void browser.close().catch(()=>undefined);
 signal.addEventListener('abort',abort,{once:true});
 try{
  signal.throwIfAborted();
  const page=await browser.newPage();
  await page.addScriptTag({path:'scripts/tg/daily-cover-layout.js'});
  const data={kind,format,input,frame:frame.toString('base64'),logo:logo.toString('base64'),display:display.toString('base64'),sans:sans.toString('base64')};
  const encoded=await page.evaluate(values=>(globalThis as unknown as {drawDailyCover(input:typeof values):Promise<string>}).drawDailyCover(values),data);
  return Buffer.from(encoded,'base64');
 }finally{
  signal.removeEventListener('abort',abort);
  await browser.close();
 }
}
