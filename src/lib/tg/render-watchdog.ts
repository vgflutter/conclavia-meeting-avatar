import 'server-only';
import {localEditionDate,sourceBasedDailyProduct} from './schedule';
import type {TgManifest} from './types';

export const RENDER_IDLE_MS=3*60_000;

/** The worker alone opts in to full-bundle recovery for today's automatic job. */
export function renderWatchdogEnabled(manifest:TgManifest,workerRecovery:boolean,now=new Date()){
  return workerRecovery&&sourceBasedDailyProduct(manifest.product)&&!manifest.demo&&!manifest.historicalRehearsal
    &&manifest.date===localEditionDate(now,manifest.product.timezone);
}

/** Each operation gets a fresh idle interval. A local timeout leaves the worker
 * lease intact so its catch can record a technical retry from the saved master. */
export function renderWatchdog(parent:AbortSignal,enabled:boolean,idleMs=RENDER_IDLE_MS){
  const timeout=(step:string)=>new DOMException(`Render Daily senza progresso per ${idleMs/1000} s (${step})`,'TimeoutError');

  // Playwright evaluate and a blocked stdin cannot reliably cancel themselves.
  // Throw into the renderer's existing encoder shutdown and browser finally.
  async function wait<T>(step:string,start:()=>Promise<T>):Promise<T>{
    if(!enabled)return start();
    parent.throwIfAborted();
    let stop!:()=>void,timer!:ReturnType<typeof setTimeout>;
    const interrupted=new Promise<never>((_,reject)=>{
      stop=()=>reject(parent.reason);
      parent.addEventListener('abort',stop,{once:true});
      timer=setTimeout(()=>reject(timeout(step)),idleMs);
    });
    try{return await Promise.race([interrupted,start()]);}
    finally{clearTimeout(timer);parent.removeEventListener('abort',stop);}
  }

  // command() owns its subprocess. Signal it and await actual close, including
  // its TERM/KILL grace, before letting another attempt touch the same files.
  async function child<T>(step:string,start:(signal:AbortSignal)=>Promise<T>):Promise<T>{
    if(!enabled)return start(parent);
    parent.throwIfAborted();
    const local=new AbortController(),signal=AbortSignal.any([parent,local.signal]);
    const timer=setTimeout(()=>local.abort(timeout(step)),idleMs);
    try{
      const result=await start(signal);
      signal.throwIfAborted();
      return result;
    }catch(error){parent.throwIfAborted();signal.throwIfAborted();throw error;}
    finally{clearTimeout(timer);}
  }
  return {wait,child};
}
