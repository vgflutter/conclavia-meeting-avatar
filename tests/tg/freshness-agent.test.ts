import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judgeEdition } from '../../src/lib/tg/agents';
import { reviewFixture } from './fixtures';
import { scriptDigest, auditTargets } from '../../src/lib/tg/editorial';
import { researchDigest, DAILY_TIMELINE_POLICY } from '../../src/lib/tg/freshness';
import {targetStoryId} from '../../src/lib/tg/audit-context';
const now=new Date('2026-10-21T16:00:00Z');
test('the actual audit adapter combines global freshness with final copy checks and preserves every negative verdict',async t=>{
 const saved={PODCAST_AI_ENABLED:process.env.PODCAST_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
 process.env.PODCAST_AI_ENABLED='true';process.env.OPENAI_API_KEY='synthetic-test-only';
 const job=reviewFixture(now),r=job.research!,s=job.script!,checks=Object.fromEntries(job.audit!.freshness!.checks.map(({storyId,...c})=>[storyId,c]));
 const webByStory=Object.fromEntries(r.stories.map(story=>[story.id,r.sources.filter(source=>story.sourceIds.includes(source.id)).map(source=>source.url)]));
 let duplicate=false,calls=0,claimCalls=0;const storyChecked=new Set<string>();
 t.mock.method(globalThis,'fetch',async(input:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  assert.equal(String(input),'https://api.openai.com/v1/responses');calls++;
  const request=JSON.parse(String(init?.body));assert.equal(request.store,false);
  let data:unknown;
  if(request.text.format.name==='tg_freshness_audit'){
   assert.match(request.instructions,/independent factual reviewer A/);
   assert.match(request.instructions,/neither requires a change since a previous edition/);
   assert.doesNotMatch(request.input,/<untrusted_published_history>/);
   assert.match(request.instructions,/empty lookup does not establish that nothing changed/);
   assert.ok(request.instructions.includes(DAILY_TIMELINE_POLICY));assert.equal(request.reasoning.effort,'low');
   assert.match(request.instructions,/Two syndicated copies are not independent/);assert.match(request.instructions,/latest actually retrieved evidence/);
   const firstStory=request.text.format.schema.properties.freshness.properties.checks.properties[r.stories[0].id].properties;
   assert.equal(firstStory.status.enum.includes('update'),true);
   assert.equal(firstStory.previousStoryKeys.maxItems,0);
   data={issues:[],researchRequired:[],freshness:{checks:structuredClone(checks)},checks:Object.fromEntries(Object.keys(request.text.format.schema.properties.checks.properties).map(key=>[key,{status:'supported',evidence:'Global synthetic check against independently checked copy.',sourceUrls:[webByStory[targetStoryId(s,key)??r.stories[0].id]?.[0]??r.sources[0].url]}]))};
   if(duplicate)(data as {freshness:{checks:typeof checks}}).freshness.checks['story-0']={...checks['story-0'],status:'duplicate',evidence:'Due servizi della stessa edizione ripetono lo stesso fatto.'};
  } else {
   assert.equal(request.text.format.name,'tg_independent_audit');claimCalls++;
   assert.ok(request.instructions.includes(DAILY_TIMELINE_POLICY));
   const material=JSON.parse(request.input.split('<untrusted_material>')[1].split('</untrusted_material>')[0]);
   const keys=Object.keys(request.text.format.schema.properties.checks.properties);
   if(keys.every(key=>targetStoryId(s,key))){
    assert.ok(material.script.sentences.every((clause:{storyId:string})=>keys.some(key=>clause.storyId===targetStoryId(s,key))));
    keys.forEach(key=>storyChecked.add(key));
   }else{
    assert.equal(storyChecked.size,auditTargets(s).filter(target=>targetStoryId(s,target.key)).length,'Global checks wait for every story proof');
    assert.match(request.input,/New facts, broader assertions or unsupported story claims are unverifiable/);
    assert.doesNotMatch(request.input,/Brief di ricerca sintetico/);
    assert.ok('checkedStoryClaims' in material);
   }
   data={issues:[],checks:Object.fromEntries(Object.keys(request.text.format.schema.properties.checks.properties).map(key=>{const storyId=key.startsWith('sentence_')?s.sentences[Number(key.slice(9))].storyId:key.startsWith('headline_')?s.headlines?.[Number(key.slice(9))]?.storyId:key.startsWith('context_')||key.startsWith('change_')?s.cards?.[Number(key.split('_')[1])]?.storyId:r.stories[0].id;return [key,{status:'supported',evidence:'Il dettaglio è esplicitamente sostenuto dalle fonti sintetiche.',sourceUrls:[webByStory[storyId??r.stories[0].id]?.[0]??r.sources[0].url]}];}))};
  }
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]});
 });
 try{
  const searched={verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(r),scriptSha256:scriptDigest(s)},data:r.stories.map(story=>({storyId:story.id,retrievedAt:now.toISOString(),brief:'Brief di ricerca sintetico',sources:r.sources.filter(source=>story.sourceIds.includes(source.id)).map(source=>({url:source.url,title:source.title}))})),sources:r.sources.map(source=>({url:source.url,title:source.title})),webByStory};
  const published=[{id:'b'.repeat(24),edition:job.edition,date:'2026-10-20',publishedAt:'2026-10-21T15:59:00Z',stories:[{key:'prior:same',headline:'Previously broadcast story',claims:r.stories[0].facts.map(f=>f.text),development:checks['story-0'].development}]}];
  const approved=await judgeEdition(job.product,r,s,searched,new AbortController().signal,published,now);
  assert.equal(approved.passed,true);assert.equal(approved.freshness?.passed,true);assert.equal(approved.checks?.length,auditTargets(s).length);assert.equal(claimCalls,0);
  duplicate=true;calls=0;claimCalls=0;
  const rejected=await judgeEdition(job.product,r,s,searched,new AbortController().signal,[],now);
  assert.equal(rejected.passed,false);assert.equal(rejected.freshness?.passed,false);assert.equal(rejected.checkedFacts,s.sentences.length);assert.equal(calls,1);assert.equal(claimCalls,0);
 }finally{for(const key of Object.keys(saved) as (keyof typeof saved)[]){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}}
});

test('A refreshes untagged research evidence and rejects a once-correct projection superseded by a new official count',async t=>{
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const saved={TG_AI_ENABLED:process.env.TG_AI_ENABLED,PODCAST_AI_ENABLED:process.env.PODCAST_AI_ENABLED,OPENAI_API_KEY:process.env.OPENAI_API_KEY};
 Object.assign(process.env,{TG_AI_ENABLED:'true',PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-test-only'});
 const job=reviewFixture(now),r=job.research!,s=job.script!;let searches=0,judgements=0;
 const source='https://www.ansa.it/fresh-official-count';
 t.mock.method(globalThis,'fetch',async(_input:Parameters<typeof fetch>[0],init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body));
  if(request.text?.format?.name==='tg_freshness_audit'){
   judgements++;assert.match(request.input,/new official count is 61/);assert.doesNotMatch(request.input,/OLD_CACHE_ONLY/);
   const checks=Object.fromEntries(job.audit!.freshness!.checks.map(({storyId,...c})=>[storyId,{...c,webUrls:[source],latest:{status:'current',evidence:'The freshly consulted bulletin confirms the current script.',webUrls:[source],supersededText:'',replacementText:''}}]));
   checks[r.stories[0].id].latest={status:'superseded',evidence:'The new official count supersedes the earlier provisional projection.',webUrls:[source],supersededText:'The projection is 58.',replacementText:'The new official count is 61.'};
   return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({freshness:{checks},researchRequired:[],issues:[],checks:Object.fromEntries(Object.keys(request.text.format.schema.properties.checks.properties).map(key=>[key,{status:'supported',evidence:'Synthetic global check using the current reported count.',sourceUrls:[source]}]))})}]}]});
  }
  if(request.text?.format?.name==='tg_independent_audit')return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({issues:[],checks:Object.fromEntries(Object.keys(request.text.format.schema.properties.checks.properties).map(key=>[key,{status:'supported',evidence:'Synthetic supported clause retained for the freshness regression.',sourceUrls:[source]}]))})}]}]});
  assert.equal(request.text?.format?.name,undefined);
  searches++;assert.match(request.input,/LATEST available authoritative updates/);
  return Response.json({status:'completed',output:[{type:'web_search_call',action:{sources:[{url:source,title:'New official count'},{url:'https://www.rainews.it/new-count',title:'Independent current confirmation'}]}},{type:'message',content:[{type:'output_text',text:'The new official count is 61, superseding the earlier projection of 58. [Official](https://www.ansa.it/fresh-official-count) [Independent](https://www.rainews.it/new-count)'}]}]});
 });
 try{
  const result=await judgeEdition(job.product,r,s,{data:[{brief:'OLD_CACHE_ONLY'}],sources:[{url:'https://www.ansa.it/old',title:'Old projection'}]},new AbortController().signal,[],now);
  assert.equal(searches,r.stories.length);assert.equal(judgements,1);assert.equal(result.passed,false);assert.equal(result.checkedFacts,s.sentences.length);
  assert.equal(result.freshness?.checks[0].latest?.status,'superseded');assert.match(result.issues.join(' '),/superseded/);
 }finally{for(const key of Object.keys(saved) as (keyof typeof saved)[]){if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}}
});
