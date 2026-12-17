import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {ProviderHttpError} from '../../src/lib/podcast/provider-failure';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {maQuindiCandidates,maQuindiProduct,type MaQuindiAngle,type MaQuindiDraft,type MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import {prepareMaQuindi,type MaQuindiPreparationPorts} from '../../src/lib/tg/ma-quindi-preparation';
import {runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {reviewFixture,scriptReviewFixture} from './fixtures';

const date='2026-12-09',now=new Date(date+'T10:00:00Z'),publicationKey='a'.repeat(64),storyId='bollette';
const sources=[
 {id:'a',publisher:'Rai',url:'https://www.rainews.it/fixture/bollette',title:'Bollette',evidence:'La proposta riguarda le voci fisse.',publishedAt:date+'T07:00:00Z',independentGroup:'rainews.it'},
 {id:'b',publisher:'Ansa',url:'https://www.ansa.it/fixture/bollette',title:'Bollette',evidence:'Il provvedimento è ancora una proposta.',publishedAt:date+'T07:10:00Z',independentGroup:'ansa.it'},
];
const story={id:storyId,headline:'La proposta sulle bollette',category:'economy' as const,importance:4,
 changedSinceYesterday:'Presentata una proposta.',whyItMatters:'Riguarda la spesa delle famiglie.',uncertainty:'Il provvedimento non è approvato.',
 sourceIds:['a','b'],facts:[{text:'Il provvedimento è ancora una proposta.',sourceIds:['a','b']}]};
const line={speaker:0 as const,storyId,text:'Il provvedimento sulle bollette è ancora una proposta.',mood:'attention' as const,intensity:.5,sourceIds:['a','b']};
const script={title:story.headline,description:line.text,headlines:[{storyId,title:story.headline}],sentences:[line]};
const input:MaQuindiInput={date,now,archives:[{date,publicationKey,research:{stories:[story],sources,collectedAt:date+'T07:20:00Z',searchCalls:0,warnings:[]},script,highlights:[]}],previous:[]};
const angle:MaQuindiAngle={state:'planned',candidateId:date+'/'+storyId,question:'Se consumo meno, perché la bolletta scende meno?',
 whyInteresting:'Chiarisce una spesa che le famiglie incontrano ogni mese.',whatAdds:'Spiega la differenza fra quota fissa e consumi.',
 researchQuestion:'Verificare sulla fonte primaria come funzionano le quote fisse.'};
const enriched:MaQuindiInput={...input,archives:input.archives.map(archive=>({...archive,research:{...archive.research,
 retrievedContext:[{storyId,brief:'Una quota fissa non dipende dai consumi.',sourceUrls:[sources[0].url]}]}}))};
function draftFor(value:MaQuindiInput):MaQuindiDraft{
 const candidate=maQuindiCandidates(value)[0];
 return {state:'selected',question:angle.question,topic:'Composizione della bolletta',reason:angle.whatAdds,clipThrough:1,
  source:candidate.source,research:candidate.research,script:{...script,title:angle.question,sentences:[{...line,text:angle.question},line]}};
}
function portsFor(extra:Partial<MaQuindiPreparationPorts>={}):MaQuindiPreparationPorts{
 return {clock:()=>now,plan:async()=>angle,research:async()=>enriched,write:async value=>draftFor(value),...extra};
}
async function temporary(t:{after:(cleanup:()=>Promise<void>)=>unknown}){
 const directory=await mkdtemp(path.join(tmpdir(),'ma-preparation-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));return directory;
}
const signal=()=>new AbortController().signal;

test('preparation checkpoints the interesting question, research and constrained draft once',async t=>{
 const directory=await temporary(t),calls:string[]=[];
 const ports=portsFor({async plan(actual){calls.push('plan');assert.equal(actual,input);return angle;},
  async research(actual,selected){calls.push('research');assert.equal(actual,input);assert.deepEqual(selected,angle);
   assert.deepEqual(JSON.parse(await readFile(path.join(directory,'plan.json'),'utf8')).value,angle);return enriched;},
  async write(actual,unused,rejected,selected){calls.push('write');assert.equal(rejected,undefined);assert.deepEqual(selected,angle);
   assert.deepEqual(actual,enriched);return draftFor(actual);}});
 assert.deepEqual(await prepareMaQuindi(input,signal(),{directory},ports),draftFor(enriched));
 assert.deepEqual(await prepareMaQuindi({...input,now:new Date(now.getTime()+1000)},signal(),{directory},ports),JSON.parse(JSON.stringify(draftFor(enriched))));
 assert.deepEqual(calls,['plan','research','write']);
 for(const stage of ['plan','research','draft'])assert.equal((await stat(path.join(directory,stage+'.json'))).mode&0o777,0o600);
});

test('one transport retry preserves completed planning and records the possible uncertain charge',async t=>{
 const directory=await temporary(t);let plans=0,researches=0,writes=0;
 const ports=portsFor({async plan(){plans++;return angle;},async research(){researches++;if(researches===1)throw TypeError('fetch failed');return enriched;},
  async write(actual){writes++;return draftFor(actual);}});
 assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'selected');
 await prepareMaQuindi(input,signal(),{directory},ports);
 assert.deepEqual([plans,researches,writes],[1,2,1]);
 const record=JSON.parse(await readFile(path.join(directory,'research-requests.json'),'utf8'));
 assert.equal(record.attempts.length,2);assert.equal(record.attempts[1].uncertainCharge,true);
 assert.equal(record.attempts[0].failure.kind,'transport');
});

test('a draft transport interruption reuses research and is bounded to two submissions',async t=>{
 const directory=await temporary(t);let researches=0,writes=0;
 const ports=portsFor({async research(){researches++;return enriched;},async write(){writes++;throw TypeError('fetch failed');}});
 assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'absent');
 assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'absent');
 assert.deepEqual([researches,writes],[1,2]);
 assert.equal(JSON.parse(await readFile(path.join(directory,'draft-requests.json'),'utf8')).attempts.length,2);
});

test('an orphan research request gets one reissue without resetting its earlier request',async t=>{
 const directory=await temporary(t);
 await prepareMaQuindi(input,signal(),{directory},portsFor({research:async()=>{throw Error('simulated process exit');}}));
 const file=path.join(directory,'research-requests.json'),record=JSON.parse(await readFile(file,'utf8'));
 record.attempts[0].state='started';delete record.attempts[0].failure;
 await writeFile(file,JSON.stringify(record));
 let researches=0;
 assert.equal((await prepareMaQuindi(input,signal(),{directory},portsFor({research:async()=>{researches++;return enriched;}}))).state,'selected');
 const resumed=JSON.parse(await readFile(file,'utf8'));
 assert.deepEqual(resumed.attempts[0],record.attempts[0]);assert.equal(resumed.attempts[1].uncertainCharge,true);assert.equal(researches,1);
});

test('quota and authentication errors are recorded without a technical reissue',async t=>{
 for(const [status,code] of [[429,'insufficient_quota'],[401,'invalid_api_key'],[403,'forbidden']] as const){
  const directory=await temporary(t);let calls=0;
  const ports=portsFor({research:async()=>{calls++;throw new ProviderHttpError('OpenAI',status,{error:{code,message:'sensitive body'}});}});
  for(let retry=0;retry<2;retry++)assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'absent');
  assert.equal(calls,1);
  assert.doesNotMatch(await readFile(path.join(directory,'research-requests.json'),'utf8'),/sensitive body/u);
 }
});

test('research cannot replace the originating Daily or its approved story facts',async t=>{
 for(const invalid of [{...enriched,date:'2026-12-08'},{...enriched,archives:enriched.archives.map(a=>({...a,research:{...a.research,stories:a.research.stories.map(s=>({...s,facts:[]}))}}))}]){
  const directory=await temporary(t);let writes=0,researches=0;
  const result=await prepareMaQuindi(input,signal(),{directory},portsFor({research:async()=>{researches++;return invalid;},write:async value=>{writes++;return draftFor(value);}}));
  assert.equal(result.state,'absent');assert.deepEqual([researches,writes],[1,0]);
 }
});

test('the writer cannot change the selected question or source binding',async t=>{
 for(const invalid of [{...draftFor(enriched),question:'Una domanda diversa?'},{...draftFor(enriched),source:{...draftFor(enriched).source,publicationKey:'b'.repeat(64)}}]){
  const directory=await temporary(t);let writes=0;
  const ports=portsFor({write:async()=>{writes++;return invalid;}});
  assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'absent');
  assert.equal((await prepareMaQuindi(input,signal(),{directory},ports)).state,'absent');assert.equal(writes,1);
 }
});

test('a changed input cannot reset earlier request counters or reuse a different plan',async t=>{
 const directory=await temporary(t);await prepareMaQuindi(input,signal(),{directory},portsFor());
 const binding=await readFile(path.join(directory,'binding.json'),'utf8');let calls=0;
 const changed={...input,previous:[{date:'2026-12-08',question:'Una domanda?',topic:'Una risposta',answer:'Una risposta già data.'}]};
 assert.equal((await prepareMaQuindi(changed,signal(),{directory},portsFor({plan:async()=>{calls++;return angle;}}))).state,'absent');
 assert.equal(calls,0);assert.equal(await readFile(path.join(directory,'binding.json'),'utf8'),binding);
});

test('altered checkpoint content is rejected before another provider call',async t=>{
 const directory=await temporary(t);await prepareMaQuindi(input,signal(),{directory},portsFor());
 const file=path.join(directory,'draft.json'),saved=JSON.parse(await readFile(file,'utf8'));
 saved.value.reason='Una motivazione modificata dopo la risposta.';
 await writeFile(file,JSON.stringify(saved));let calls=0;
 const forbidden=async()=>{calls++;return angle;};
 assert.equal((await prepareMaQuindi(input,signal(),{directory},portsFor({plan:forbidden}))).state,'absent');assert.equal(calls,0);
});

test('the normal rubric entry still requires A and B before voice after preparing the question',async t=>{
 const root=await temporary(t),calls:string[]=[];
 const ports=portsFor({plan:async()=>{calls.push('plan');return angle;},research:async()=>{calls.push('research');return enriched;},
  write:async value=>{calls.push('write');return draftFor(value);}});
 const forbidden=async()=>assert.fail('Speech or another expensive stage was reached');
 const runtime:MaQuindiRuntime={root,origin:'https://daily.conclavia.me',clock:()=>now,input:async()=>input,
  select:value=>prepareMaQuindi(value,signal(),{directory:path.join(root,date,'preparation','initial')},ports),
  async review(draft){calls.push('A/B');const sha=scriptDigest(draft.script),fixture=reviewFixture(now);
   return {scriptSha256:sha,audit:{...fixture.audit!,scriptSha256:sha,passed:false,issues:['La domanda non offre una spiegazione sufficientemente utile.']},
    scriptReview:scriptReviewFixture(maQuindiProduct,date,draft.research,draft.script,now)};},
  reviewCopy:forbidden,freshen:forbidden,synthesize:forbidden,render:forbidden,inspect:forbidden,files:forbidden,deliver:async pack=>pack.status};
 const result=await runMaQuindi({date,publicationKey},runtime);
 assert.equal(result.state,'absent');assert.deepEqual(calls,['plan','research','write','A/B']);
 await runMaQuindi({date,publicationKey},runtime);assert.deepEqual(calls,['plan','research','write','A/B']);
});
