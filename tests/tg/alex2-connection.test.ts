import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connectAlex2} from '../../src/lib/tg/alex2-connection';

const url='https://offline.invalid/voice';
const request=(body:string|FormData='{}',signal=new AbortController().signal):RequestInit=>
 ({method:'POST',redirect:'error',signal,body});
const network=(code:string,syscall?:string)=>Object.assign(new Error(),{code,syscall});
const failed=(cause:unknown)=>new TypeError('fetch failed',{cause});
const offline=network('EAI_AGAIN','getaddrinfo');
const reset=network('ECONNRESET','read');

test('DNS and refused connections retry only inside the same paid request deadline',async t=>{
 const form=new FormData();form.append('file',new Blob(['sample']),'voice.wav');
 const init=request(form),delays:number[]=[];let calls=0;
 t.mock.method(globalThis,'fetch',async(input:unknown,options:RequestInit)=>{
  assert.equal(input,url);assert.equal(options,init);
  if(++calls===1)throw failed(offline);
  if(calls===2)throw failed(new AggregateError([network('ENETUNREACH','connect'),network('ECONNREFUSED','connect')]));
  return new Response('ok');
 });
 const result=await connectAlex2(url,init,true,async(ms,signal)=>{assert.equal(signal,init.signal);delays.push(ms);});
 assert.equal(await result.text(),'ok');assert.equal(calls,3);assert.deepEqual(delays,[2000,5000]);
});

test('connect timeout is bounded and does not create a new logical request',async t=>{
 const error=failed(network('UND_ERR_CONNECT_TIMEOUT'));let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw error;});
 await assert.rejects(connectAlex2(url,request(),true,async()=>{}),e=>e===error);
 assert.equal(calls,3);
});

test('unknown outcome, mixed socket failures, manual calls and redirects cannot trigger a second send',async t=>{
 let calls=0,cause:unknown;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw failed(cause);});
 for(const failure of [reset,network('ETIMEDOUT','read'),network('UND_ERR_HEADERS_TIMEOUT'),new AggregateError([offline,reset]),null]){
  cause=failure;
  await assert.rejects(connectAlex2(url,request(),true,async()=>assert.fail()),/fetch failed/);
 }
 cause=offline;
 await assert.rejects(connectAlex2(url,request(),false,async()=>assert.fail()),/fetch failed/);
 await assert.rejects(connectAlex2(url,{...request(),redirect:'follow'},true,async()=>assert.fail()),/fetch failed/);
 assert.equal(calls,7);
});

test('any provider response passes once to existing refusal and receipt handling',async t=>{
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:[429,503,401][calls++]}));
 for(const status of [429,503,401])assert.equal((await connectAlex2(url,request(),true,async()=>assert.fail())).status,status);
 assert.equal(calls,3);
});

test('cancellation during the wait prevents every subsequent send',async t=>{
 const controller=new AbortController();let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw failed(offline);});
 await assert.rejects(connectAlex2(url,request('{}',controller.signal),true,async()=>controller.abort()),{name:'AbortError'});
 assert.equal(calls,1);
});
