/** Deterministic local programme frames + the measured pilot audio; no provider or DB access. */
import {chromium} from '@playwright/test';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const flags=process.argv.slice(2);
const flag=(name,fallback)=>flags.find(value=>value.startsWith(name+'='))?.slice(name.length+1)??fallback;
const url=new URL(flag('--url','http://127.0.0.1:3107/podcast/lab?render=1&direction=salon&shot=auto'));
if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password)throw Error('Only the local podcast preview can be exported');
const name=flag('--name',url.searchParams.get('direction')??'salon');
if(!/^[a-z0-9-]{1,50}$/u.test(name))throw Error('Invalid output name');
const fps=Number(flag('--fps','30'));
if(![12,24,25,30].includes(fps))throw Error('Use an explicitly supported frame rate');
const output=path.resolve(flag('--out','public/podcast/pilot-bitcoin'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const local=(file,args)=>{const result=spawnSync(file,args,{encoding:'utf8',maxBuffer:5_000_000});if(result.status!==0)throw Error('Local '+file+' verification failed');return result.stdout;};
const manifest=JSON.parse(await readFile(path.resolve(flag('--audio-manifest',path.join(output,'audio.json'))),'utf8'));
const legacy=output===path.resolve('public/podcast/pilot-bitcoin');
const episodeId=manifest.episodeId??manifest.id;
if(typeof episodeId!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(episodeId))throw Error('Invalid episode identity');
const privateRoot=path.resolve(flag('--private-root',legacy?'.local/podcast-poc/20261210':'.local/podcast-episodes/'+episodeId));
const assetBase=flag('--asset-base',path.posix.dirname(manifest.audioUrl??''));
if(!/^\/podcast\/[a-z0-9/_-]+$/u.test(assetBase)||assetBase.includes('..')||manifest.audioUrl!==assetBase+'/audio.wav')throw Error('Invalid episode asset base');
const filePrefix=flag('--file-prefix',legacy?'conclavia-bitcoin':'conclavia-'+episodeId);
if(!/^[a-z0-9-]{1,100}$/u.test(filePrefix))throw Error('Invalid export file prefix');
if(manifest.episodeId){
 const episodeBytes=await readFile(path.join(output,'episode.json'));
 if(manifest.episodeSha256!==sha(episodeBytes)||JSON.parse(episodeBytes.toString()).id!==manifest.episodeId||manifest.programmeUrl!==assetBase+'/episode.json')throw Error('Episode document differs from the measured audio identity');
}
if(manifest.schema!==1||!Number.isFinite(manifest.seconds)||manifest.seconds<=0||manifest.seconds>1800)throw Error('Bounded measured audio manifest required');
const start=Number(flag('--start','0')),seconds=Number(flag('--seconds',String(manifest.seconds-start)));
if(!Number.isFinite(start)||!Number.isFinite(seconds)||start<0||seconds<=0||start+seconds>manifest.seconds+.001)throw Error('Invalid measured excerpt range');
if((start>0||seconds<manifest.seconds-.01)&&!flags.some(value=>value.startsWith('--name=')))throw Error('Give an explicit excerpt name so it cannot replace the full master');
const excerpt=start>0||seconds<manifest.seconds-.01;
if(fps===12&&!excerpt&&!flags.includes('--stills'))throw Error('Twelve fps is reserved for short visual auditions, not the full master');
if(excerpt&&(start>0&&!manifest.turns.some(turn=>Math.abs(turn.start-start)<.001)
 ||!manifest.turns.some(turn=>Math.abs(turn.end-(start+seconds))<.001)))throw Error('Audiovisual excerpts must begin/end at measured complete turn boundaries');
const audio=await readFile(path.join(output,'audio.wav'));
if(audio.length!==manifest.audio?.bytes||sha(audio)!==manifest.audio?.sha256)throw Error('Audio integrity differs from the manifest');
await mkdir(output,{recursive:true});await mkdir(privateRoot,{recursive:true,mode:0o700});
let subtitleFile=path.join(output,'captions.vtt'),captionsUrl=manifest.captionsUrl;
if(excerpt){
 const parse=value=>{const [h,m,s]=value.split(':').map(Number);return h*3600+m*60+s;};
 const clock=value=>{const ms=Math.round(Math.max(0,value)*1000);return `${String(Math.floor(ms/3600000)).padStart(2,'0')}:${String(Math.floor(ms/60000)%60).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
 const source=await readFile(subtitleFile,'utf8'),cues=[];
 for(const block of source.trim().split(/\n\s*\n/u)){
  const lines=block.split('\n'),index=lines.findIndex(line=>line.includes(' --> '));if(index<0)continue;
  const [from,to]=lines[index].split(' --> ').map(parse);if(to<=start||from>=start+seconds)continue;
  cues.push(`${cues.length+1}\n${clock(Math.max(0,from-start))} --> ${clock(Math.min(seconds,to-start))}\n${lines.slice(index+1).join('\n')}\n`);
 }
 subtitleFile=path.join(output,`${name}-captions.vtt`);captionsUrl=`${assetBase}/${name}-captions.vtt`;
 await writeFile(subtitleFile,'WEBVTT\n\n'+cues.join('\n'));
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
let encoder,encoderDone;
try{
 const context=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,reducedMotion:'no-preference'});
 const external=[];await context.route('**/*',route=>{
  const target=new URL(route.request().url());
  if(target.origin===url.origin||['data:','blob:'].includes(target.protocol))return route.continue();
  external.push(target.hostname);return route.abort();
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.name));
 await page.goto(url.toString(),{waitUntil:'networkidle',timeout:60_000});
 await page.waitForFunction(()=>window.__PODCAST_POC__?.ready===true,undefined,{timeout:60_000});
 const initial=await page.evaluate(()=>{
  const api=window.__PODCAST_POC__,canvas=api.canvas();
  return {duration:api.duration,width:canvas.width,height:canvas.height,diagnostics:api.diagnostics()};
 });
 if(!Number.isFinite(initial.duration)||Math.abs(initial.duration-manifest.seconds)>.1||initial.width<640||initial.height<360||initial.width>4096||initial.height>4096||initial.width%2||initial.height%2)throw Error('Programme canvas or audio clock differs from the measured manifest');
 if(manifest.episodeId&&(initial.diagnostics?.episodeId!==manifest.episodeId||initial.diagnostics?.episodeSha256!==manifest.episodeSha256))throw Error('GUI programme identity differs from the recorded episode');
 let renderBuild;
 if(initial.diagnostics?.build?.bundleSha256){
  renderBuild=JSON.parse(await readFile(path.join(privateRoot,'render-surface-build.json'),'utf8'));
  if(renderBuild.bundleSha256!==initial.diagnostics.build.bundleSha256)throw Error('The local render page differs from its recorded bundle');
  for(const [file,digest] of Object.entries(renderBuild.sourceHashes)){
   if(sha(await readFile(path.resolve(file)))!==digest)throw Error('A render source changed: restart the local render surface before export');
  }
 }
 const capture=times=>page.evaluate(async times=>{
  const api=window.__PODCAST_POC__,frames=[];
  for(const at of times){await api.seek(at);const canvas=api.canvas();frames.push(canvas.toDataURL('image/jpeg',.95).split(',')[1]);}
  return frames;
 },times);
 const stillsAt=[.35,.6,.86].map(fraction=>start+seconds*fraction);
 const stills=await capture(stillsAt);
 for(let index=0;index<stills.length;index++)await writeFile(path.join(output,`${name}-frame-${index+1}.jpg`),Buffer.from(stills[index],'base64'));
 const cover=excerpt?undefined:await page.evaluate(()=>window.__PODCAST_POC__.cover?.());
 const thumbnailBytes=Buffer.from(cover?.split(',')[1]??stills[0],'base64');
 const thumbnail={url:`${assetBase}/${name}-thumbnail.jpg`,bytes:thumbnailBytes.length,sha256:sha(thumbnailBytes)};
 await writeFile(path.join(output,`${name}-thumbnail.jpg`),thumbnailBytes);
 if(flags.includes('--stills')){
  console.log(JSON.stringify({state:'stills',name,seconds,sourceOffset:start,...initial,frames:stills.length}));
 }else{
  // Comparison stills must not leave camera/pose interpolation at the final
  // sampled shot before the actual programme starts at its first frame.
  await page.reload({waitUntil:'networkidle',timeout:60_000});
  await page.waitForFunction(()=>window.__PODCAST_POC__?.ready===true,undefined,{timeout:60_000});
  const target=path.join(output,`${filePrefix}-${name}.mp4`),temporary=path.join(privateRoot,`${filePrefix}-${name}.partial.mp4`);
  encoder=spawn('ffmpeg',['-y','-nostdin','-v','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
   '-ss',String(start),'-i',path.join(output,'audio.wav'),'-i',subtitleFile,'-map','0:v:0','-map','1:a:0','-map','2:s:0',
   '-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-ac','2','-b:a','192k',
   '-c:s','mov_text','-metadata:s:s:0','language=ita','-t',String(seconds),'-movflags','+faststart',temporary],{stdio:['pipe','ignore','pipe']});
  let encodeError='';encoder.stderr.on('data',bytes=>{encodeError=(encodeError+String(bytes)).slice(-1500);});encoderDone=once(encoder,'close');
  encoder.stdin.on('error',()=>{});
  const frames=Math.ceil(seconds*fps),started=Date.now();
  for(let first=0;first<frames;first+=6){
   const positions=Array.from({length:Math.min(6,frames-first)},(_,offset)=>start+(first+offset)/fps),images=await capture(positions);
   for(const image of images){if(encoder.exitCode!==null)throw Error('Video encoding ended early');if(!encoder.stdin.write(Buffer.from(image,'base64')))await Promise.race([once(encoder.stdin,'drain'),encoderDone.then(()=>{throw Error('Video encoding ended before accepting its frames');})]);}
   if(first%300===0)console.log(JSON.stringify({state:'rendering',name,frame:first,total:frames,elapsedSeconds:Math.round((Date.now()-started)/1000)}));
  }
  encoder.stdin.end();const [code]=await encoderDone;if(code!==0)throw Error('Local video encoding failed: '+encodeError.replace(/[\r\n]+/gu,' ').slice(0,120));
  const probe=JSON.parse(local('ffprobe',['-v','error','-show_entries','format=duration:stream=index,codec_type,codec_name,width,height,duration','-of','json',temporary]));
  const video=probe.streams.find(stream=>stream.codec_type==='video'),sound=probe.streams.find(stream=>stream.codec_type==='audio');
  if(video?.codec_name!=='h264'||sound?.codec_name!=='aac'||video.width!==initial.width||video.height!==initial.height||Math.abs(Number(probe.format.duration)-seconds)>.15)throw Error('Encoded media failed programme verification');
  await rename(temporary,target);const bytes=await readFile(target);
  const diagnostics=await page.evaluate(()=>window.__PODCAST_POC__.diagnostics());
  const proof={schema:1,name,filePrefix,episodeId:manifest.episodeId,episodeSha256:manifest.episodeSha256,assetBase,rendererUrl:url.toString(),fps,frames,seconds,sourceOffset:start,sourceDuration:manifest.seconds,width:initial.width,height:initial.height,
   bytes:bytes.length,sha256:sha(bytes),audioSha256:manifest.audio.sha256,probe,initial:initial.diagnostics,final:diagnostics,
   thumbnail,renderBuild,pageErrors:errors,blockedExternalHosts:[...new Set(external)],providerCalls:0,publication:false};
  await writeFile(path.join(privateRoot,`export-${name}.json`),JSON.stringify(proof,null,2)+'\n',{mode:0o600});
  await writeFile(path.join(output,`${name}-export.json`),JSON.stringify({schema:1,name,episodeId:manifest.episodeId,episodeSha256:manifest.episodeSha256,fps,frames,seconds,sourceOffset:start,width:initial.width,height:initial.height,
   video:{url:`${assetBase}/${path.basename(target)}`,bytes:bytes.length,sha256:sha(bytes)},thumbnail,audio:{url:manifest.audioUrl,...manifest.audio},captions:captionsUrl,disclosure:manifest.disclosure},null,2)+'\n');
  console.log(JSON.stringify({state:'exported',name,video:target,seconds,sourceOffset:start,bytes:bytes.length,sha256:sha(bytes),pageErrors:errors.length,providerCalls:0,published:false}));
 }
}finally{
 if(encoder&&encoder.exitCode===null)encoder.kill('SIGTERM');
 await browser.close();
}
