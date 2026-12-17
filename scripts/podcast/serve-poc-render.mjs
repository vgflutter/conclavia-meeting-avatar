/** Isolated local render surface. No app server, environment, DB or provider access. */
import {createServer} from 'node:http';
import {build} from 'esbuild';
import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const root=process.cwd(),port=Number(process.argv.find(arg=>arg.startsWith('--port='))?.slice(7)??3108);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local preview port');
const compiled=await build({absWorkingDir:root,entryPoints:['scripts/podcast/render-poc-surface.ts'],bundle:true,write:false,metafile:true,format:'iife',platform:'browser',target:'es2022',tsconfig:'tsconfig.json'});
const digest=value=>createHash('sha256').update(value).digest('hex');
const sourceHashes={};for(const file of Object.keys(compiled.metafile.inputs))sourceHashes[file]=digest(await readFile(path.resolve(root,file)));
const buildReceipt={schema:1,bundleSha256:digest(compiled.outputFiles[0].text),sourceHashes};
const allowed=new Map([['/podcast/pilot-bitcoin/audio.json','application/json'],['/podcast/pilot-bitcoin/audio.wav','audio/wav']]);
const server=createServer(async(request,response)=>{
 try{
  const url=new URL(request.url,'http://127.0.0.1:'+port);
  if(url.pathname==='/podcast/lab'||url.pathname==='/'){
   response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
   response.end('<!doctype html><html lang="it"><meta charset="utf-8"><title>Conclavia · Render locale</title><style>html,body{margin:0;background:#101817;overflow:hidden}canvas{display:block;width:100vw;height:100vh;object-fit:contain}</style><canvas></canvas><script>window.__PODCAST_POC_BUILD__='+JSON.stringify({bundleSha256:buildReceipt.bundleSha256})+'</script><script src="/poc-render.js"></script></html>');return;
  }
  if(url.pathname==='/poc-render.js'){response.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});response.end(compiled.outputFiles[0].text);return;}
  const type=allowed.get(url.pathname);if(!type){response.writeHead(404);response.end();return;}
  const bytes=await readFile(path.join(root,'public',url.pathname));response.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'});response.end(bytes);
 }catch{response.writeHead(500);response.end('Local programme asset unavailable');}
});
const privateRoot=path.join(root,'.local/podcast-poc/20261210');await mkdir(privateRoot,{recursive:true,mode:0o700});
await writeFile(path.join(privateRoot,'render-surface-build.json'),JSON.stringify(buildReceipt,null,2)+'\n',{mode:0o600});
const pidFile=path.join(privateRoot,'render-surface.pid');
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
await writeFile(pidFile,String(process.pid),{mode:0o600});console.log(JSON.stringify({state:'ready',url:`http://127.0.0.1:${port}/podcast/lab?render=1&direction=salon&shot=auto`,source:'canonical shared engine',providerCalls:0}));
const close=()=>{server.close(()=>{void unlink(pidFile).catch(()=>{}).finally(()=>process.exit(0));});};process.once('SIGTERM',close);process.once('SIGINT',close);
