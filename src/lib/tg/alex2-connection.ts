import 'server-only';
import {setTimeout as delay} from 'node:timers/promises';

// A paid POST may have reached the provider even if no headers arrived.
// Accept only failures to resolve the host or establish the initial socket.
// In dual-stack mode every underlying connect attempt must be safe.
function beforeConnection(error:unknown):boolean{
 if(error instanceof AggregateError)return error.errors.length>0&&error.errors.every(beforeConnection);
 if(!(error instanceof Error))return false;
 const {code,syscall}=error as NodeJS.ErrnoException;
 if(syscall==='getaddrinfo')return code==='EAI_AGAIN'||code==='ENOTFOUND';
 if(syscall==='connect')return code==='ECONNREFUSED'||code==='ENETUNREACH'||code==='EHOSTUNREACH'||code==='ETIMEDOUT';
 return code==='UND_ERR_CONNECT_TIMEOUT';
}

/** Retry inside the existing attempt marker and deadline, before reading any
 * response. Never replay a redirect, stream, HTTP response or socket reset. */
export async function connectAlex2(input:Parameters<typeof fetch>[0],init:RequestInit|undefined,automatic:boolean,
 wait:(ms:number,signal:AbortSignal)=>Promise<void>=(ms,signal)=>delay(ms,undefined,{signal})){
 if(!automatic||typeof input!=='string'||init?.method!=='POST'||init.redirect!=='error'||!init.signal||
    !(typeof init.body==='string'||init.body instanceof FormData))return fetch(input,init);
 const signal=init.signal;
 const delays=[2000,5000];
 for(let attempt=0;;attempt++){
  signal.throwIfAborted();
  try{return await fetch(input,init);}
  catch(error){
   signal.throwIfAborted();
   if(attempt>=delays.length||!(error instanceof TypeError)||!beforeConnection(error.cause))throw error;
   await wait(delays[attempt],signal);
  }
 }
}
