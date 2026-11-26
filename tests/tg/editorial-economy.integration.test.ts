import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cp,mkdtemp,readFile,writeFile,symlink,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {tmpdir} from 'node:os';

test('isolated rollout preserves archives, binds the future protocol, deduplicates recovery and retains mandatory fallback/manual gates',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'cdaily-editorial-economy-')),project=process.cwd(),fixtures=path.join(project,'tests/tg/fixtures');
 try{await cp(path.join(project,'src'),path.join(root,'src'),{recursive:true});for(const f of ['package.json','tsconfig.json'])await cp(path.join(project,f),path.join(root,f));await symlink(path.join(project,'node_modules'),path.join(root,'node_modules'),'dir');const moduleFilePath=path.join(root,'src/lib/tg/editorial-economy.ts'),base=await readFile(moduleFilePath,'utf8'),marker=base.match(/^export const EDITORIAL_ECONOMY_FROM:string\|undefined=.*;$/mu)?.[0];assert.ok(marker);
 for(const scenario of ['archives','recovery','fallback']){const from=scenario==='archives'?'2026-11-15':'2026-11-14';await writeFile(moduleFilePath,base.replace(marker,`export const EDITORIAL_ECONOMY_FROM:string|undefined='${from}';`));const out=execFileSync(process.execPath,['--conditions=react-server','--import','tsx',path.join(fixtures,'editorial-economy-contract-runner.mjs'),fixtures,scenario],{cwd:root,env:{...process.env,OPENAI_API_KEY:'offline-only',TG_PUBLISH_ENABLED:'false',PODCAST_SPEECH_ENABLED:'false',MONGODB_URI:'mongodb://127.0.0.1:27018/conclavia_e2e_economy_offline'},encoding:'utf8',timeout:30000});const proof=JSON.parse(out.trim().split('\n').at(-1)!);assert.equal(proof.providerCalls,0);t.diagnostic(JSON.stringify(proof));}
 }finally{await rm(root,{recursive:true,force:true});}
});
