import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,lstat,utimes,symlink,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {stageSiteAsset} from '../../src/lib/tg/site-upload-staging';

const approved=(body:string)=>({name:'landscape.mp4' as const,bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')});
async function fixture(t:{after:(callback:()=>Promise<void>)=>void}){
 const root=await mkdtemp(path.join(tmpdir(),'daily-staging-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const source=path.join(root,'source.mp4'),destination=path.join(root,'staged.mp4'),body='approved synthetic media';
 await writeFile(source,body);
 return {root,source,destination,body,asset:approved(body)};
}

test('an exact staged asset is hash-verified and reused without another copy',async t=>{
 const f=await fixture(t);
 assert.equal((await stageSiteAsset(f.source,f.destination,f.asset)).reused,false);
 const saved=new Date('2000-01-01T00:00:00Z');await utimes(f.destination,saved,saved);
 assert.equal((await stageSiteAsset(f.source,f.destination,f.asset)).reused,true);
 assert.equal((await lstat(f.destination)).mtimeMs,saved.getTime());
 assert.equal(await readFile(f.destination,'utf8'),f.body);
});

test('a corrupt staged copy is atomically replaced and a newly approved identity does not reuse old bytes',async t=>{
 const f=await fixture(t);await writeFile(f.destination,'x'.repeat(f.asset.bytes));
 assert.equal((await stageSiteAsset(f.source,f.destination,f.asset)).reused,false);
 assert.equal(await readFile(f.destination,'utf8'),f.body);
 const revised='new exact approved synthetic media';await writeFile(f.source,revised);
 assert.equal((await stageSiteAsset(f.source,f.destination,approved(revised))).reused,false);
 assert.equal(await readFile(f.destination,'utf8'),revised);
 assert.ok((await readdir(f.root)).every(name=>!name.endsWith('.partial')));
});

test('a good cached copy cannot conceal changed or unapproved source media',async t=>{
 const f=await fixture(t);await stageSiteAsset(f.source,f.destination,f.asset);
 await writeFile(f.source,'changed source bytes');
 await assert.rejects(stageSiteAsset(f.source,f.destination,f.asset),/differs from approval/u);
 assert.equal(await readFile(f.destination,'utf8'),f.body);
 await assert.rejects(stageSiteAsset(f.source,f.destination,{...f.asset,sha256:'unknown'}),/Invalid approved/u);
});

test('staging refuses source or destination symlinks without touching their targets',async t=>{
 const f=await fixture(t),link=path.join(f.root,'linked.mp4');await symlink(f.source,link);
 await assert.rejects(stageSiteAsset(link,f.destination,f.asset),/Regular asset required/u);
 await symlink(f.source,f.destination);
 await assert.rejects(stageSiteAsset(f.source,f.destination,f.asset),/Regular staged asset required/u);
 assert.equal(await readFile(f.source,'utf8'),f.body);
 assert.equal((await lstat(f.destination)).isSymbolicLink(),true);
});
