import * as T from 'three';
import {advanceRobotPose,type RobotPose} from '@conclavia/avatar-kit/characters/robot';
import {tgPromoFrameAt} from '@conclavia/avatar-kit/formats/tg';
import {createAlexStudio} from './alex';
import type {HeadReference,HeadScan} from './reference-head';
import {dailyProductionRenderOptions} from '../../../src/lib/tg/daily-render-profile';
import {dailyRenderSequence} from '../../../src/lib/tg/daily-render-sequence';
import type {TgManifest} from '../../../src/lib/tg/types';

const canvas=document.querySelector('canvas')!;
const context=canvas.getContext('2d')!;
const gl=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
gl.setClearColor(0x000000,0);
gl.toneMapping=T.ACESFilmicToneMapping;
gl.toneMappingExposure=1.075;
const scene=new T.Scene();
const camera=new T.PerspectiveCamera(27,1,.1,65);
const image=async(url:string)=>{const item=new Image();item.src=url;await item.decode();return item;};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>{const x=clamp(n);return x*x*(3-2*x);};
const ink='#f5f3ee',faint='#a9bcce',accent='#75adff';
const categoryLabel={world:'MONDO',economy:'ECONOMIA',society:'SOCIETÀ',science:'SCIENZA',culture:'CULTURA'};
const frame=(x:number,y:number,w:number,h:number,color:string)=>{
 context.fillStyle=color;context.fillRect(x,y,w,h);
};
const font=(size:number,weight:number,family='Show')=>{
 context.font=`${weight} ${size}px "${family}"`;
 context.textBaseline='top';context.textAlign='left';
};
function measure(text:string,size:number,max:number,height:number){
 let rows:string[]=[];
 for(;size>=20;size--){
  font(size,760);
  rows=[];
  for(const raw of text.split('\n')){
   let line='';
   for(const word of raw.split(/\s+/u)){
    const merged=line?line+' '+word:word;
    if(line&&context.measureText(merged).width>max){rows.push(line);line=word;}else line=merged;
   }
   if(line)rows.push(line);
  }
  if(rows.length*size*1.03<=height&&rows.every(row=>context.measureText(row).width<=max))return {rows,size};
 }
 throw Error('Titolo fuori dalla composizione');
}
function write(text:string,x:number,y:number,size:number,color:string,weight=650,family='Show'){
 font(size,weight,family);
 context.fillStyle=color;
 context.fillText(text,x,y);
}
function gradient(x:number,y:number,ex:number,ey:number,stops:[number,string][]){
 const g=context.createLinearGradient(x,y,ex,ey);
 stops.forEach(([at,color])=>g.addColorStop(at,color));return g;
}
function fillGradient(g:CanvasGradient,x:number,y:number,w:number,h:number){
 context.fillStyle=g;context.fillRect(x,y,w,h);
}

async function setup(){
 const [studio,logo,display,sans]=await Promise.all([
  image('/studio.png'),image('/brand/cdaily-white.svg'),
  new FontFace('Show','url(/brand/cdaily-bricolage.woff2)',{weight:'400 800'}).load(),
  new FontFace('Detail','url(/brand/cdaily-manrope.woff2)',{weight:'400 800'}).load(),
 ]);
 let reference:HeadReference|undefined;
 if(document.body.dataset.reference==='true'){
  const [response,front,vowel]=await Promise.all([fetch('/head.json'),image('/head-front.png'),image('/head-vowel.png')]);
  if(!response.ok)throw Error('Geometria del volto assente');
  const scan:HeadScan=await response.json();
  const texture=(source:HTMLImageElement)=>{
   const result=new T.Texture(source);
   result.colorSpace=T.SRGBColorSpace;result.needsUpdate=true;result.anisotropy=4;
   return result;
  };
  reference={scan,portrait:texture(front),vowel:texture(vowel)};
  gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;
 }
 const applyPose=createAlexStudio(scene,reference);
 document.fonts.add(display);document.fonts.add(sans);
 let editorial:TgManifest,sequence:ReturnType<typeof dailyRenderSequence>;
 let portrait=false,w=1280,h=720,scale=1,storyStart=0,closeAt=0,title='',editionDate='',section='';
 let actor:RobotPose|undefined,previous=-Infinity;

 function studioPlate(){
  if(portrait){
   const iw=studio.naturalWidth*h/studio.naturalHeight;
   context.drawImage(studio,(w-iw)*.80,0,iw,h);
   fillGradient(gradient(0,0,0,h,[[0,'#030816ef'],[.28,'#050b1840'],[.64,'#040c171a'],[1,'#040812f2']]),0,0,w,h);
  }else{
   const iw=h*studio.naturalWidth/studio.naturalHeight;
   context.drawImage(studio,(w-iw)*.5,0,iw,h);
   fillGradient(gradient(0,0,w,0,[[0,'#020513ed'],[.36,'#060c1ac9'],[.65,'#060b1830'],[1,'#07112316']]),0,0,w,h);
  }
  const light=context.createRadialGradient(w*.72,h*.36,10,w*.72,h*.49,w*.58);
  light.addColorStop(0,'#4764d81a');light.addColorStop(1,'#0511230e');
  fillGradient(light,0,0,w,h);
 }

 function performer(t:number,closing:boolean,body:boolean){
  const box=portrait?{y:105,w:720,h:824}:{y:0,w:1280,h:720};
  const drift=body?ease((t-storyStart)/13):0;
  const azimuth=reference
   ? portrait?(closing?.14:.08+drift*.09):closing?.24:.19+drift*.10
   : portrait?(closing?.16:.09):closing?.22:.34;
  const radius=portrait?10.25-drift*.30:10.7-drift*.44;
  camera.position.set(Math.sin(azimuth)*radius,reference?2.71:2.37,Math.cos(azimuth)*radius);
  camera.lookAt(portrait?.02:-.05,1.61+(closing?.045:drift*.10),.37);
  camera.setViewOffset(box.w,box.h,portrait?0:-315,0,box.w,box.h);
  const aw=Math.round(box.w*scale),ah=Math.round(box.h*scale);
  if(gl.domElement.width!==aw||gl.domElement.height!==ah)gl.setSize(aw,ah,false);
  gl.render(scene,camera);
  context.drawImage(gl.domElement,0,box.y,box.w,box.h);
 }

 function masthead(){
  const x=portrait?54:67,y=portrait?52:46,lw=portrait?123:147;
  context.drawImage(logo,x,y,lw,lw*logo.naturalHeight/logo.naturalWidth);
  if(portrait){
   font(24,700,'Detail');
   const width=context.measureText(editionDate).width;
   write(editionDate,w-54-width,y+4,24,faint,700,'Detail');
   frame(x,y+65,w-108,1,'#7896bc51');
  }else{
   write(editionDate,x,y+62,19,faint,680,'Detail');
   frame(x,y+93,66,2,accent);
  }
 }

 function wordsBlock(titleText:string,x:number,y:number,width:number,height:number,size:number,color=ink){
  const fit=measure(titleText,size,width,height);
  fit.rows.forEach((row,i)=>write(row,x,y+i*fit.size*1.03,fit.size,color,760));
  return fit.rows.length*fit.size*1.03;
 }
 function editLayer(t:number){
  const opening=t<storyStart,closing=t>=closeAt,body=!opening&&!closing;
  const after=t-closeAt;
  const label=opening?'EDIZIONE ITALIA':closing?(after<3.95?'LA TUA DOMANDA':'LE FONTI'):section;
  const text=opening?'Meno rumore.\nPiù contesto.':closing?(after<3.95?'Scrivicelo\nnei commenti.':'daily.conclavia.me'):title;
  const split=body?text.lastIndexOf(', '):-1;
  const main=split>0?text.slice(0,split):text;
  const qualifier=split>0?text.slice(split+2):'';
  const headline=!body||t-storyStart<5.8;
  const words=body?tgPromoFrameAt(sequence,t,portrait).caption:'';
  const x=portrait?54:68;
  if(portrait){
   // The picture has room to breathe until the lower third starts.
   fillGradient(gradient(0,815,0,h,[[0,'#03091400'],[.19,'#050b18d9'],[.40,'#060d1bf3'],[1,'#050a15']]),0,815,w,465);
   const y=875;
   frame(x,y+9,25,3,accent);
   write(label,x+40,y,23,faint,760,'Detail');
   if(headline){
    const next=wordsBlock(main,x,y+50,612,qualifier?143:228,body?56:67);
    if(qualifier)wordsBlock(qualifier,x,y+66+next,612,81,33,faint);
   }
   else if(words)wordsBlock(words,x,y+68,604,192,55);
  }else{
   frame(x,213,30,3,accent);
   write(label,x+43,204,20,faint,760,'Detail');
   const next=wordsBlock(main,x,258,551,qualifier?224:320,body?69:opening?82:73);
   if(qualifier)wordsBlock(qualifier,x,278+next,523,100,31,faint);
   if(body&&words){
    frame(x,618,31,1,'#7295c89c');
    wordsBlock(words,x,641,535,56,27);
   }
  }
  masthead();
 }

 Object.assign(window,{redesign:{
  prepare(manifest:TgManifest,timing:{version:number;words:{text:string;start:number;end:number}[]},vertical:boolean,pixels:number){
   editorial=manifest;
   sequence=dailyRenderSequence(manifest,dailyProductionRenderOptions(manifest,timing));
   sequence.words=timing.words;
   storyStart=manifest.cues.find(c=>c.storyId===manifest.stories[0]?.id)!.start;
   closeAt=manifest.bookends!.closingStart;
   title=manifest.stories[0].headline;
   section=categoryLabel[manifest.stories[0].category];
   editionDate=new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(manifest.date+'T12:00:00Z'));
   portrait=vertical;w=portrait?720:1280;h=portrait?1280:720;scale=pixels;
   canvas.width=w*scale;canvas.height=h*scale;actor=undefined;previous=-Infinity;
  },
  frame(t:number,capture=true){
   if(!editorial)throw Error('Dati della prova assenti');
   const now=tgPromoFrameAt(sequence,t,portrait);
   const skips=t<previous||t-previous>.25;
   if(skips)actor=undefined;
   // The source word timing also drives the new three-dimensional character.
   actor=advanceRobotPose(actor,now.speaker,t,skips?0:t-previous,false,'desk','spatial');
   applyPose(actor);previous=t;
   context.setTransform(scale,0,0,scale,0,0);
   studioPlate();
   performer(t,t>=closeAt,t>=storyStart&&t<closeAt);
   editLayer(t);
   return capture?canvas.toDataURL('image/jpeg',.95).split(',')[1]:'';
  },
 }});
}
void setup().catch(error=>{document.body.dataset.error=String(error);throw error;});
