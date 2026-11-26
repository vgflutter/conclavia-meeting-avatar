import assert from 'node:assert/strict';
import {test} from 'node:test';
import {judgeEdition,retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import {spokenDateTargets,unprovenSpokenDates} from '../../src/lib/tg/spoken-dates';
import type {TgAuditEvidence} from '../../src/lib/tg/evidence-cache';
import type {TgScript} from '../../src/lib/tg/types';
import {editorialFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';

const now=new Date('2026-11-26T08:01:31Z');
const faulty='Le forze di Haftar minacciano una rappresaglia dopo l’attacco del 23 novembre contro navi russe a Bengasi.';
const fixed=faulty.replace(' del 23 novembre','');
const quote='The strike hit a Russian warship at Benghazi on Sunday.';
function fixture(text:string){
 const job=editorialFixture(now);
 job.script!.sentences[1].text=text;
 job.state='verifying';job.assets=[];job.audit=undefined;job.scriptReview=undefined;
 return job;
}

test('only attributable original passages can attest the raid date',()=>{
 const job=fixture(faulty),research=job.research!,script=job.script!;
 const url=research.sources[0].url;
 const proof={evidence:quote,sourceUrls:[url]};
 const searched:TgAuditEvidence={data:[],sources:[],webByStory:{}};
 Object.assign(research.sources[0],{evidence:quote,publishedAt:'2026-11-23T14:58:36Z'});
 assert.equal(unprovenSpokenDates(spokenDateTargets(script).get('sentence_1')!,proof,research,searched).length,1);
 script.sentences[1].text=faulty.replace('23','22');
 const target=spokenDateTargets(script).get('sentence_1')!;
 assert.equal(unprovenSpokenDates(target,proof,research,searched).length,0);
 assert.equal(unprovenSpokenDates(target,{...proof,sourceUrls:[]},research,searched).length,1);
 const dateline='Roma, 22 novembre 2026, ore 19:10';
 research.sources[0].evidence=dateline;
 assert.equal(unprovenSpokenDates(target,{...proof,evidence:dateline},research,searched).length,1);
});

test('the targeted lookup collects an attributable original passage for verification',async t=>{
 const job=fixture('Le nuove disposizioni entreranno in vigore il 30 novembre.');
 const story=job.research!.stories.find(s=>s.id===job.script!.sentences[1].storyId)!;
 const research={...job.research!,stories:[story]};
 const url='https://www.ansa.it/esempio/entrata-in-vigore';
 const evidence='Il decreto stabilisce che le disposizioni entreranno in vigore il 30 novembre.';
 const env={TG_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',TG_RESEARCH_TRACE_DIR:undefined};
 for(const [name,value] of Object.entries(env)){
  const previous=process.env[name];if(value===undefined)delete process.env[name];else process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const fetcher=t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body));
  assert.match(request.input,/TARGETED DATE CHECK/);
  assert.ok(request.text.format.schema.properties.sources);
  return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:[{url}]}},
   {type:'message',content:[{type:'output_text',text:JSON.stringify({brief:`Testo del provvedimento: ${url}`,sources:[
    {url,title:'Entrata in vigore',publisher:'ANSA',independentGroup:'ansa',publishedAt:now.toISOString(),evidence},
   ]})}]}]});
 });
 const result=await retrieveAuditEvidence(research,job.script!,AbortSignal.timeout(5000),undefined,'verification',undefined,[story.id],undefined,undefined,true);
 assert.equal(fetcher.mock.callCount(),1);
 assert.deepEqual(result.data.map(d=>d.storyId),[story.id]);
 assert.equal(result.data[0].sources[0].evidence,evidence);
});

for(const essential of [false,true]){
 test(essential?'an essential date requests the existing targeted lookup before any patch':'a false positive for Benghazi is patched before the voice port',async t=>{
  const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',TG_RESEARCH_TRACE_DIR:undefined};
  for(const [name,value] of Object.entries(env)){
   const previous=process.env[name];if(value===undefined)delete process.env[name];else process.env[name]=value;
   t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
  }
  const essentialText='Le nuove disposizioni entreranno in vigore il 30 novembre, come stabilito nel provvedimento.';
  const job=fixture(essential?essentialText:faulty),storyId=job.script!.sentences[1].storyId;
  job.product={...job.product,productionMode:'full',textReviewMode:'ai'};
  const source=job.research!.sources.find(s=>job.research!.stories.find(story=>story.id===storyId)!.sourceIds.includes(s.id))!;
  let calls=0,patches=0,beforeAudio=false;
  const sourceText='Le nuove disposizioni entreranno in vigore il 30 novembre, come stabilito nel provvedimento.';
  const response=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4',output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   assert.equal(String(url),'https://api.openai.com/v1/responses');
   const request=JSON.parse(String(init?.body));
   assert.equal(request.text.format.name,'tg_freshness_audit');
   const input=JSON.parse(request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]),script=input.script as TgScript;
   calls++;
   const id=(url:string)=>Object.keys(input.evidenceReferences).find(key=>input.evidenceReferences[key].url===url)!;
   const checks=Object.fromEntries(auditTargets(script).map(target=>{
    const scoped=target.key.startsWith('sentence_')?script.sentences[Number(target.key.slice(9))]:undefined;
    const used=scoped&&!['intro','outro'].includes(scoped.storyId)?job.research!.sources.find(s=>scoped.sourceIds.includes(s.id))!:source;
    return [target.key,{status:'supported',evidence:essential&&calls>1&&target.key==='sentence_1'?sourceText:'',evidenceIds:[id(used.url)]}];
   }));
   const freshness=freshnessFixture(job.research!,script,now);
   return response({issues:[],checks,researchRequired:[],freshness:{checks:Object.fromEntries(freshness.checks.map(c=>[c.storyId,{
    ...c,webUrls:c.webUrls.map(id),latest:{...c.latest!,webUrls:c.latest!.webUrls.map(id)},
   }]))}});
  });
  const forbidden=async():Promise<never>=>assert.fail('No unrelated step expected');
  const stop=Error('Voice boundary reached offline');
  await assert.rejects(produceTg(job,'[]',{
   now:()=>now,editorialRecovery:true,maximumEditorialRepairs:3,
   verifyPair:async(research,script)=>{
    const data=research.stories.map(story=>({storyId:story.id,brief:'Sintesi separata, senza prova del giorno.',retrievedAt:now.toISOString(),sources:research.sources.filter(s=>story.sourceIds.includes(s.id)).map(s=>({...s,...(essential&&calls>0&&s.id===source.id?{evidence:sourceText}:{})}))}));
    const webByStory=Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]));
    const evidence={data,webByStory,sources:research.sources,verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
    const audit=await judgeEdition(job.product,research,script,evidence,AbortSignal.timeout(5000),[],now,undefined,undefined,true);
    if(calls===1){
     assert.equal(audit.passed,false);
     assert.equal(audit.checks?.find(c=>c.key==='sentence_1')?.status,'unverifiable');
     assert.deepEqual(audit.researchRequired,essential?[storyId]:[]);
     assert.ok(classifyEditorialFindings({script,research,audit}).some(f=>f.storyIds.includes(storyId)&&f.targets.length===(essential?0:1)));
    }
    return {audit,scriptReview:scriptReviewFixture(job.product,job.date,research,script,now)};
   },
   patch:async(_research,script,issues)=>{
    assert.equal(essential,false);patches++;
    assert.match(issues.join(' '),/sentence_1.*23 novembre/);
    script.sentences[1].text=fixed;return script;
   },
   checkpoint:async(state,patch)=>{Object.assign(job,patch,{state});},
   editorialReady:async()=>{},
   audit:forbidden,reviewScript:forbidden,research:forbidden,write:forbidden,render:forbidden,
   voice:async(_research,script)=>{
    beforeAudio=true;assert.equal(script.sentences[1].text,essential?essentialText:fixed);
    assert.equal(job.audit?.passed,true);throw stop;
   },
  }),e=>e===stop);
  assert.equal(beforeAudio,true);
  assert.equal(patches,essential?0:1);
  assert.equal(calls,2);
  assert.equal(job.editorialRecovery?.decisions.filter(d=>d.action==='evidence-request').length,essential?1:0);
 });
}
