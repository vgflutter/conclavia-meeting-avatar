import 'server-only';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
import {tgPromoHostEyeOpening} from '@conclavia/avatar-kit/formats/tg';
import {COPPER_DAILY_BOOKENDS,isBriefDailyBookendRevision} from './bookend-revision';
import {briefEditionTitle} from './brief-distribution';
import {usesBriefDaily} from './source-based-brief';
import type {TgManifest,TgScript} from './types';

export const dailyCoverFormats={
 instagramDaily:{width:1080,height:1920,video:'portrait.mp4'},
 youtubeDaily:{width:1280,height:720,video:'landscape.mp4'},
 instagramHighlight:{width:1080,height:1920,video:'portrait.mp4'},
} as const;
export type DailyCoverKind=keyof typeof dailyCoverFormats;
export interface HighlightSelection {storyId:string;start:number;end:number}
const excerptPaddingSeconds=.5;

export function coverStories(manifest:Pick<TgManifest,'cues'> & Partial<Pick<TgManifest,'product'|'date'>>,
 script:Pick<TgScript,'headlines'|'cards'|'shortStoryIds'>){
 const ranked=manifest.product&&manifest.date&&usesBriefDaily(manifest.product,manifest.date)&&Array.isArray(script.shortStoryIds)
  ?script.shortStoryIds.slice(0,2):[];
 return (script.headlines??[]).flatMap(({storyId,title})=>{
  const cues=manifest.cues.filter(c=>c.storyId===storyId);
  const rank=ranked.indexOf(storyId)+1;
  return cues.length&&title.trim()?[{storyId,title,consequence:script.cards?.find(c=>c.storyId===storyId)?.change?.trim()||undefined,
   start:cues[0].start,end:cues.at(-1)!.end,...(rank?{shortRank:rank}:{})}]:[];
 }).sort((a,b)=>a.start-b.start);
}

export function dailyCoverInput(kind:DailyCoverKind,manifest:TgManifest,script:TgScript,selection?:HighlightSelection){
 const stories=coverStories(manifest,script);
 const story=selection?stories.find(s=>s.storyId===selection.storyId):stories[0];
 if(!story||(kind==='instagramHighlight')!==Boolean(selection))throw Error('Serve il servizio verificato della copertina');
 const fps=manifest.fps??50;
 if(selection&&(!Number.isFinite(selection.start)||!Number.isFinite(selection.end)||selection.start<Math.max(0,story.start-excerptPaddingSeconds)
   ||selection.end>Math.min(manifest.seconds,story.end+excerptPaddingSeconds)||selection.end-selection.start<1/fps
   ||manifest.cues.some(c=>c.storyId!==story.storyId&&c.start<selection.end&&c.end>selection.start)))throw Error('Intervallo highlight fuori dal servizio selezionato');
 if(!Number.isFinite(fps)||fps<=0)throw Error('Frequenza del master non valida');
 const first=Math.ceil(Math.max(selection?.start??story.start,story.start)*fps);
 const last=Math.ceil(Math.min(selection?.end??story.end,story.end)*fps)-1;
 if(first>last)throw Error('Intervallo privo di fotogrammi');
 // The saved opening fixes the framing. An archived master can have a
 // different shot even if it is rendered after the short format launched.
 const brief=isBriefDailyBookendRevision(manifest.bookends?.revision)&&manifest.product?.edition==='it'&&!manifest.product.programme;
 // Rame's magnetic collar needs the wider shot. Use the first cue while
 // the chapter title is still on screen. A later cut keeps its own framing.
 const copper=brief&&manifest.bookends?.revision===COPPER_DAILY_BOOKENDS&&kind!=='youtubeDaily';
 const titleEnd=copper&&selection?Math.min(story.start+4,manifest.cues.find(c=>c.storyId===story.storyId)!.end):0;
 const titleLast=Math.min(last,Math.ceil(titleEnd*fps)-1);
 const wide=copper&&(!selection||titleLast>=first);
 const sampleLast=wide&&selection?titleLast:last;
 const preferred=(selection?Math.max(selection.start+.35,story.start+(wide?2.8:8)):story.start+9)*fps;
 const preferredFrame=(kind==='youtubeDaily'||(brief&&!selection))&&manifest.bookends
  ?Math.round(Math.min(2.8,manifest.bookends.openingSeconds/2)*fps)
  :Math.min(sampleLast,Math.max(first,Math.round(preferred)));
 // Keep both eyes open across the nearby frames, including the slight lag
 // of the second eyelid. Never leave this service or touch a fixed bookend.
 let frame=preferredFrame;
 if(brief&&selection){
  const offsets=[0,.28,-.28,.56,-.56].map(seconds=>Math.round(seconds*fps));
  frame=offsets.map(offset=>preferredFrame+offset).find(f=>f>=first&&f<=sampleLast&&
   [-1,0,1].every(delta=>tgPromoHostEyeOpening((f+delta)/fps)>.98))??preferredFrame;
 }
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
 const chosen=brief
  ?(selection?headline:briefEditionTitle(manifest,script)??headline)
  :heard&&consequence.length<headline.length?consequence:headline;
 return {title:chosen,date:new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(manifest.date+'T12:00:00Z')),
  frameAt:frame/fps,selection,options:{fact:headline,consequence},storyId:story.storyId,
  ...(brief?{briefLayout:selection?'story' as const:'edition' as const}:{}),
  ...(wide?{widePortrait:true}:{}),
  ...(manifest.product?.programme==='ma-quindi'?{label:'MA QUINDI?'}:{})};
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
