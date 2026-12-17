/** Recheck a local export against its recorded master; no network/provider access. */
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import path from 'node:path';

const flag=(key,fallback)=>process.argv.find(arg=>arg.startsWith(key+'='))?.slice(key.length+1)??fallback;
const name=flag('--name');
if(!name||!/^[a-z0-9-]{1,50}$/u.test(name))throw Error('Supply the recorded local export name');
const assets=path.resolve(flag('--out','public/podcast/pilot-bitcoin'));
const manifest=JSON.parse(await readFile(path.join(assets,'audio.json'),'utf8'));
const legacy=assets===path.resolve('public/podcast/pilot-bitcoin'),episodeId=manifest.episodeId??manifest.id;
if(typeof episodeId!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(episodeId))throw Error('Invalid recorded episode identity');
const root=path.resolve(flag('--private-root',legacy?'.local/podcast-poc/20261210':'.local/podcast-episodes/'+episodeId));
const proof=JSON.parse(await readFile(path.join(root,`export-${name}.json`),'utf8'));
const sha=value=>createHash('sha256').update(value).digest('hex');
const wav=await readFile(path.join(assets,'audio.wav'));
if(wav.length!==manifest.audio.bytes||sha(wav)!==manifest.audio.sha256||proof.audioSha256!==manifest.audio.sha256)throw Error('Master audio integrity mismatch');
function pcmChunk(wave){
 if(wave.toString('ascii',0,4)!=='RIFF'||wave.toString('ascii',8,12)!=='WAVE')throw Error('Expected the recorded WAV');
 for(let index=12;index+8<=wave.length;){
  const size=wave.readUInt32LE(index+4);if(wave.toString('ascii',index,index+4)==='data')return wave.subarray(index+8,index+8+size);
  index+=8+size+(size%2);
 }
 throw Error('WAV has no recorded PCM');
}
const prefix=flag('--file-prefix',proof.filePrefix??(legacy?'conclavia-bitcoin':'conclavia-'+episodeId));
if(!/^[a-z0-9-]{1,100}$/u.test(prefix))throw Error('Invalid export file prefix');
if(manifest.episodeId&&(proof.episodeId!==manifest.episodeId||proof.episodeSha256!==manifest.episodeSha256||sha(await readFile(path.join(assets,'episode.json')))!==manifest.episodeSha256))throw Error('Recorded episode binding differs from the export');
const media=path.join(assets,`${prefix}-${name}.mp4`),video=await readFile(media);
if(video.length!==proof.bytes||sha(video)!==proof.sha256)throw Error('Export video integrity mismatch');
const decode=spawnSync('ffmpeg',['-nostdin','-v','error','-i',media,'-vn','-ac','1','-ar',String(manifest.sampleRate),'-f','s16le','pipe:1'],{maxBuffer:30_000_000});
if(decode.status!==0)throw Error('Cannot decode the recorded programme audio');
const source=pcmChunk(wav),decoded=decode.stdout,rate=manifest.sampleRate,offset=Math.round(proof.sourceOffset*rate);
const first=rate,last=Math.min(Math.floor((proof.seconds-1)*rate),rate*10);
if(last-first<rate)throw Error('Export is too short for an independent alignment check');
function correlation(lag,stride,from=first,to=last){
 let sx=0,sy=0,xx=0,yy=0,xy=0,count=0;
 for(let i=from;i<to;i+=stride){
  const index=i+lag;if(index<0||index*2+1>=decoded.length)continue;
  const x=source.readInt16LE((i+offset)*2),y=decoded.readInt16LE(index*2);sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;count++;
 }
 return (xy-sx*sy/count)/Math.sqrt((xx-sx*sx/count)*(yy-sy*sy/count));
}
const span=last-first,end=Math.floor((proof.seconds-1)*rate);
const starts=[...new Set([first,Math.max(first,Math.floor((end-span)/2)),Math.max(first,end-span)])];
const checks=starts.map(from=>{
 const to=from+span;let lag=0,best=-Infinity;
 // Independent ±100 ms search at the beginning, middle and end catches drift.
 for(let candidate=-2400;candidate<=2400;candidate+=24){const score=correlation(candidate,24,from,to);if(score>best){lag=candidate;best=score;}}
 const coarse=lag;best=-Infinity;
 for(let candidate=coarse-23;candidate<=coarse+23;candidate++){const score=correlation(candidate,4,from,to);if(score>best){lag=candidate;best=score;}}
 const exact=correlation(lag,1,from,to);
 if(!Number.isFinite(exact)||Math.abs(lag)>1||exact<.995)throw Error('Encoded audio differs from the measured source clock');
 return {sourceRange:[proof.sourceOffset+from/rate,proof.sourceOffset+to/rate],correlation:exact,offsetSamples:lag};
});
const lag=checks.reduce((current,check)=>Math.abs(check.offsetSamples)>Math.abs(current)?check.offsetSamples:current,0);
const report={schema:1,name,sourceAudioSha256:manifest.audio.sha256,correlation:Math.min(...checks.map(check=>check.correlation)),decodedAudioOffsetSamples:lag,
 sampleRate:rate,offsetSeconds:lag/rate,checkedSourceRange:checks[0].sourceRange,checks,
 bytes:video.length,sha256:proof.sha256,providerCalls:0};
await writeFile(path.join(root,`export-${name}-audio-sync.json`),JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(report));
