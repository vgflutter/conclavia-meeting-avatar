import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, rename, stat, writeFile, unlink } from 'node:fs/promises';
import { constants, createReadStream } from 'node:fs';
import path from 'node:path';
import type { TgAsset } from './types';
import type { TgReleaseFreshness } from './release-freshness';
// Runtime-mounted media are not application bundle dependencies.
export function artifactRoot() { return path.resolve(/* turbopackIgnore: true */ process.env.TG_ARTIFACT_DIR || path.join(process.cwd(), '.tg-artifacts')); }
export function jobDirectory(id: string) { if (!/^[a-f\d]{24}$/u.test(id)) throw new Error('Id TG non valido'); return path.join(artifactRoot(), id); }
/** Immutable, private JSON beside existing artifacts; never a publishable asset. */
export async function writePrivateSelectionArtifact(id:string,kind:import('../podcast/provider-telemetry').SelectionArtifactKind,value:unknown){
  if(!/^[a-z-]+$/u.test(kind))throw Error('Tipo artefatto non valido');
  const secrets=Object.entries(process.env).filter(([key,value])=>/(?:API_KEY|TOKEN|PASSWORD|SECRET)$/u.test(key)&&value&&value.length>=8).map(([,value])=>value!);
  let redacted=false;
  const redact=(key:string,item:unknown):unknown=>{
    if(/^(?:authorization|api[_-]?key|password|secret|cookie|access[_-]?token|refresh[_-]?token)$/iu.test(key)){redacted=true;return '[REDACTED]';}
    if(key==='bodyText'&&typeof item==='string')try{const parsed=JSON.parse(item),safe=JSON.stringify(parsed,redact);if(safe!==JSON.stringify(parsed))return safe;}catch{/* Unreadable provider bodies remain useful diagnostics. */}
    if(typeof item==='string'){let text=item;for(const secret of secrets)if(text.includes(secret)){redacted=true;text=text.split(secret).join('[REDACTED]');}return text;}
    return item;
  };
  const data=JSON.stringify(value,redact);
  const name=`selection-trace/${Date.now()}-${randomUUID()}-${kind}.json`,file=path.join(jobDirectory(id),name),temporary=file+'.partial';
  await mkdir(path.dirname(file),{recursive:true,mode:0o700});
  try{await writeFile(temporary,data,{mode:0o600,flag:'wx'});await rename(temporary,file);}finally{await unlink(temporary).catch(()=>undefined);}
  return {name,bytes:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex'),redacted};
}
export async function writeArtifact(id: string, name: TgAsset['name'], data: Buffer | string, duration?: number): Promise<TgAsset> {
  const dir = jobDirectory(id); await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, name), temporary = file + '.partial';
  await writeFile(temporary, data, { mode: 0o600 }); await rename(temporary, file);
  return inspectArtifact(id, name, duration);
}
export async function inspectArtifact(id: string, name: TgAsset['name'], duration?: number): Promise<TgAsset> {
  return inspectFile(path.join(jobDirectory(id), name), name, duration);
}

async function inspectFile(file:string, name:TgAsset['name'], duration?:number):Promise<TgAsset> {
  const before = await stat(file), hash = createHash('sha256');
  let bytes=0;
  // The worker and web process must not buffer whole HD episodes to verify them.
  for await (const chunk of createReadStream(file)) { hash.update(chunk);bytes+=chunk.length; }
  const after=await stat(file);
  if(bytes!==before.size||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ino!==after.ino)throw new Error('Artifact cambiato durante il controllo');
  return { name, bytes, sha256: hash.digest('hex'), ...(duration === undefined ? {} : { duration }) };
}

/** Save the checked files before recovery can overwrite the working render. */
export async function archiveRejectedRelease(id:string, receipt:TgReleaseFreshness) {
  const previous=receipt.previous;
  if((receipt.status!=='changed'&&!receipt.copyCorrection?.claimedAt)||!previous) return;
  if(!/^[a-f\d]{64}$/u.test(receipt.inputSha256)) throw Error('Identità del rilascio precedente non valida');
  const names=['landscape.mp4','portrait.mp4','audio.mp3','captions.vtt','manifest.json'];
  if(previous.assets.length!==names.length||names.some(name=>previous.assets.filter(asset=>asset.name===name).length!==1))throw Error('Pacchetto del rilascio precedente incompleto');
  const source=jobDirectory(id);
  const archive=path.join(source,'release-recovery',receipt.inputSha256);
  const verify=async(directory:string)=>{
    for(const asset of previous.assets){
      const actual=await inspectFile(path.join(directory,asset.name),asset.name);
      if(actual.sha256!==asset.sha256||actual.bytes!==asset.bytes)throw Error('File del rilascio precedente non corrispondente alla ricevuta');
    }
  };
  try{await verify(archive);return;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  const staging=archive+'.partial';
  await mkdir(staging,{recursive:true,mode:0o700});
  for(const {name} of previous.assets){
    await copyFile(path.join(source,name),path.join(staging,name),constants.COPYFILE_FICLONE);
  }
  await verify(staging);
  await writeFile(path.join(staging,'receipt.json'),JSON.stringify(receipt),{mode:0o600});
  await rename(staging,archive);
}
