/** Offline, file-only entrypoint. Never imported by worker/controller/publication. */
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import path from 'node:path';
import {compareShadowCoverage,referenceCoverage} from '../../src/lib/tg/shadow/coverage';
import {encodeCatalog,decodeCatalog,digest} from '../../src/lib/tg/shadow/compact';
import {compareShadowPayload} from '../../src/lib/tg/shadow/payload';
import {evaluateFixture,type ShadowFixture} from '../../src/lib/tg/shadow/evaluate';
import type {TgSource} from '../../src/lib/tg/types';
const arg=(key:string)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3);
async function load(file:string){
 if(path.extname(file)!=='.json')throw Error('Only local JSON archives accepted; private environment files are not inputs');
 const raw=await readFile(file);if(raw.length>20_000_000)throw Error('Shadow input exceeds 20MB');
 try{return JSON.parse(raw.toString('utf8'));}catch{throw Error('Invalid JSON input; contents are not logged');}
}
async function main(){
 const started=performance.now();
 globalThis.fetch=async()=>{throw Error('Network and providers forbidden in shadow experiment');};
 const allowed=new Set(['snapshot','at','previous','job','fixture-dir','out','decisions','coverage-reference']);
 for(const value of process.argv.slice(2))if(!value.startsWith('--')||!allowed.has(value.slice(2).split('=')[0]))throw Error('Unsupported shadow argument; no publication or provider options exist');
 const file=arg('snapshot'),time=arg('at');if(!file||!time)throw Error('Required: --snapshot=local.json --at=ISO [--previous=local.json] [--job=local.json] [--fixture-dir=local-directory]');
 const input=await load(file),articles:TgSource[]=Array.isArray(input)?input:input.ledger??input.sources??input.articles;
 if(!Array.isArray(articles)||articles.length>2000)throw Error('Expected at most 2000 archived articles');
 const prior=arg('previous'),previous=prior?await load(prior):[];
 const decisions=arg('decisions');
 const comparison=compareShadowCoverage(articles,new Date(time),{previous:Array.isArray(previous)?previous:previous.ledger??previous.sources,...(decisions?{observedSelection:await load(decisions)}:{})});
 const packed=encodeCatalog(articles);if(digest(decodeCatalog(packed))!==digest(articles))throw Error('Full archive roundtrip failed');
 const jobFile=arg('job'),job=jobFile?await load(jobFile):undefined;
 const reference=arg('coverage-reference');
 const fixtureDir=arg('fixture-dir'),evaluation=[];
 if(fixtureDir){const {readdir}=await import('node:fs/promises');for(const name of (await readdir(fixtureDir)).filter(n=>n.endsWith('.json')).sort()){const fixture=await load(path.join(fixtureDir,name)) as ShadowFixture;evaluation.push(evaluateFixture(fixture));}}
 const base=path.resolve('.tg-artifacts/shadow');await mkdir(base,{recursive:true,mode:0o700});const realBase=await realpath(base);
 const out=path.resolve(arg('out')??path.join(base,new Date().toISOString().replace(/[:.]/gu,'-')));
 if(!out.startsWith(base+path.sep))throw Error('Shadow output must be inside .tg-artifacts/shadow');
 await mkdir(out,{recursive:true,mode:0o700});if(!(await realpath(out)).startsWith(realBase+path.sep))throw Error('Shadow output symlink escapes private artifact root');
 const report={...comparison,referenceCoverage:reference?referenceCoverage(articles,new Date(time),await load(reference)):null,compact:{version:1,originalCatalogBytes:Buffer.byteLength(JSON.stringify(articles)),compactCatalogBytes:Buffer.byteLength(JSON.stringify(packed)),roundtrip:true},payload:job?compareShadowPayload(job.product,articles,comparison.index,new Date(time)):null,evaluation,providerCalls:0,publicationAllowed:false,localAnalysisMs:performance.now()-started};
 for(const [name,value] of [['report.json',report],['compact-catalog.json',packed]] as const)await writeFile(path.join(out,name),JSON.stringify(value,null,2),{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({out,summary:report.summary,compact:report.compact,payload:report.payload,evaluation:evaluation.map(({results,...r})=>({...r,labeledResults:results.length})),providerCalls:0,publicationAllowed:false},null,2));
}
void main().catch(error=>{console.error(error instanceof Error?error.message:'Shadow experiment failed');process.exitCode=1;});
