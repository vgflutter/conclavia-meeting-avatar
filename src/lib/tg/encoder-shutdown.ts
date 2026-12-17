import type {ChildProcess} from 'node:child_process';
import type {Writable} from 'node:stream';

export interface DailyEncoderExit{code:number|null;signal:NodeJS.Signals|null}
/** 'error' may precede 'close'; only the latter proves the process was reaped. */
export function observeDailyEncoder(encoder:ChildProcess){
 let fail!:(error:Error)=>void;
 const failed=new Promise<never>((_resolve,reject)=>{fail=reject;});
 encoder.once('error',fail);
 // A failed pipe is emitted on stdin independently of the child's error.
 // It can arrive between batches or while the sibling encoder is still busy.
 encoder.stdin?.on?.('error',fail);
 const closed=new Promise<DailyEncoderExit>(resolve=>encoder.once('close',(code,signal)=>{
  encoder.stdin?.off?.('error',fail);encoder.off('error',fail);resolve({code,signal});
 }));
 const completed=Promise.race([closed,failed]);
 // A render batch may still be awaiting Chromium when ffmpeg fails.
 void completed.catch(()=>undefined);
 return{closed,completed};
}

/** Keep a bounded number of listeners through thousands of frames. Closing
 * the pipe on abort/timeout also releases any waiter left by the watchdog. */
export function waitForEncoderDrain(pipe:Writable){
 return new Promise<void>((resolve,reject)=>{
  const cleanup=()=>{pipe.off('drain',ready);pipe.off('close',closed);pipe.off('error',failed);};
  const ready=()=>{cleanup();resolve();};
  const failed=(error:Error)=>{cleanup();reject(error);};
  const closed=()=>failed(Error('Encoder TG interrotto durante il rendering'));
  if(pipe.destroyed||pipe.writableEnded)return closed();
  pipe.once('drain',ready);pipe.once('close',closed);pipe.once('error',failed);
 });
}

/** A failed render cannot wait forever for ffmpeg to honour SIGTERM. */
export async function shutdownDailyEncoder(encoder:ChildProcess,closed:Promise<DailyEncoderExit>,graceMs=1500){
 // Close the pipe first: ffmpeg must not keep waiting for another JPEG.
 try{encoder.stdin?.destroy();}catch{/* Still terminate the owned encoder. */}
 if(encoder.exitCode!==null||encoder.signalCode!==null){await closed;return;}
 const force=setTimeout(()=>{try{encoder.kill('SIGKILL');}catch{/* close remains the authoritative completion. */}},graceMs);
 try{
  try{encoder.kill('SIGTERM');}catch{/* The hard deadline still applies. */}
  await closed;
 }finally{clearTimeout(force);}
}
