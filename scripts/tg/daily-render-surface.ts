import {loadTgPromoAssets,TgPromoRenderer,tgPromoFrameAt,type TgPromoAssets} from '@conclavia/avatar-kit/formats/tg';
import {dailyVideoIdentity} from '../../src/components/tg/daily-video-identity';
import {dailyStudioVideoIdentity} from '../../src/components/tg/daily-studio-video-identity';
import {dailyAlexStudioVideoIdentity,usesAlexStudio} from '../../src/components/tg/daily-alex-studio-video-identity';
import {dailyCopperStudioVideoIdentity,usesCopperStudio} from '../../src/components/tg/daily-copper-studio-video-identity';
import {dailyAmbraStudioVideoIdentity,usesAmbraStudio} from '../../src/components/tg/daily-ambra-studio-video-identity';
import {dailySeatedStudioVideoIdentity,dailySeatedStudioYaw} from '../../src/components/tg/daily-seated-studio-video-identity';
import {dailyApprovedAvatar} from '../../src/components/tg/daily-avatar-preset';
import {dailyRenderSequence} from '../../src/lib/tg/daily-render-sequence';
import {DAILY_RENDER_PROFILE} from '../../src/lib/tg/daily-render-profile';
import {DAILY_SEATED_STUDIO_STYLE,programmeStudioStyle} from '../../src/lib/tg/bookend-revision';
import type {TgManifest} from '../../src/lib/tg/types';
const canvas=document.querySelector('canvas')!;
const state=window as unknown as {conclaviaTgRender?:unknown;conclaviaTgRenderError?:string};
const config={...dailyVideoIdentity,palette:{...dailyVideoIdentity.palette,...dailyApprovedAvatar}};
void loadTgPromoAssets(config).then(assets=>{
 let renderer=new TgPromoRenderer(canvas,assets),selectedAssets=assets,studioAssets:Promise<TgPromoAssets>|undefined,seatedAssets:Promise<TgPromoAssets>|undefined;
 let ambraAssets:Promise<TgPromoAssets>|undefined,alexAssets:Promise<TgPromoAssets>|undefined,copperAssets:Promise<TgPromoAssets>|undefined;
 let sequence:ReturnType<typeof dailyRenderSequence>,portrait=false,cameraYaw=0,historicalDate:string|undefined;
 state.conclaviaTgRender={
  prepare(manifest:TgManifest,vertical:boolean,options?:Parameters<typeof dailyRenderSequence>[1]){
   const style=programmeStudioStyle(manifest);
   const apply=(next:TgPromoAssets)=>{
    if(next!==selectedAssets){renderer.dispose();renderer=new TgPromoRenderer(canvas,next);selectedAssets=next;}
    sequence=dailyRenderSequence(manifest,options);portrait=vertical;
    cameraYaw=style===DAILY_SEATED_STUDIO_STYLE?dailySeatedStudioYaw:0;
    historicalDate=manifest.historicalRehearsal?.kind==='historical-private'&&manifest.historicalRehearsal.publicationEligible===false?manifest.date:undefined;
    canvas.width=portrait?1080:1920;canvas.height=portrait?1920:1080;renderer.reset();
    return {profile:options?.direction==='adaptive'&&options.performance==='conversational'?DAILY_RENDER_PROFILE:'legacy',...(style?{styleReference:style}:{})};
   };
   if(!style)return apply(assets);
   studioAssets??=loadTgPromoAssets(dailyStudioVideoIdentity);
   if(usesCopperStudio(manifest)){
    copperAssets??=studioAssets.then(next=>({...next,config:dailyCopperStudioVideoIdentity}));
    return copperAssets.then(apply);
   }
   if(usesAlexStudio(manifest)){
    alexAssets??=studioAssets.then(next=>({...next,config:dailyAlexStudioVideoIdentity}));
    return alexAssets.then(apply);
   }
   if(usesAmbraStudio(manifest)){
    ambraAssets??=studioAssets.then(next=>({...next,config:dailyAmbraStudioVideoIdentity}));
    return ambraAssets.then(apply);
   }
   if(style===DAILY_SEATED_STUDIO_STYLE){
    seatedAssets??=studioAssets.then(next=>({...next,config:dailySeatedStudioVideoIdentity}));
    return seatedAssets.then(apply);
   }
   return studioAssets.then(apply);
  },
  frame(seconds:number,capture=true){if(!sequence)throw Error('Missing approved sequence');const frame=tgPromoFrameAt(sequence,seconds,portrait);renderer.render(seconds,frame,false,cameraYaw);if(historicalDate)paintHistoricalLabel(canvas,historicalDate,portrait,Boolean(frame.scene.chapter));return capture?canvas.toDataURL('image/jpeg',selectedAssets===assets ? .93 : .96).split(',')[1]:'';},
  sample(){return renderer.sample();},
 };
}).catch(()=>{state.conclaviaTgRenderError='Approved renderer assets unavailable';});

/** Product-only historical disclosure, in output pixels rather than the
 * renderer's scaled studio coordinates. Restore all state for the next frame. */
function paintHistoricalLabel(canvas:HTMLCanvasElement,date:string,portrait:boolean,chapter:boolean){
 const ctx=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
 const besideLogo=portrait&&chapter;
 const x=Math.round(w*(besideLogo?.28:portrait?.07:.52)),y=Math.round(h*(besideLogo?.027:portrait?.105:.07));
 const width=Math.round(w*(besideLogo?.66:portrait?.86:.43)),height=portrait?48:44;
 ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
 ctx.fillStyle='rgba(24,47,59,.92)';ctx.fillRect(x,y,width,height);
 ctx.font=`600 ${portrait?24:22}px "CDaily Editorial", sans-serif`;
 ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(`PROVA STORICA · NON PUBBLICABILE · ${date}`,x+width/2,y+height/2,width-32);
 ctx.restore();
}
