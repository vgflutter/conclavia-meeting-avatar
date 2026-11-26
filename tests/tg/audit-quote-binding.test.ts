import assert from 'node:assert/strict';
import {test} from 'node:test';
import {judgeEdition} from '../../src/lib/tg/agents';
import {mismatchedAuditQuotes} from '../../src/lib/tg/audit-context';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {editorialFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';

const now=new Date('2026-11-26T08:33:56Z');
const quoted='Restano da precisare nel testo le categorie di crediti coinvolte e le modalità del loro utilizzo';
const finding={status:'unverifiable',evidence:`"${quoted}" non è direttamente attestato dalle fonti fornite.`};
function fixture(){
 const job=editorialFixture(now);
 job.script!.sentences[1].text='Le forze della Libia orientale minacciano una rappresaglia contro Kiev dopo l’attacco a Bengasi.';
 job.script!.sentences[5].text='Sul Superbonus è ancora in discussione una modifica da apportare alla manovra. '+quoted+'.';
 return job;
}
test('quoted words have to match the assigned spoken target',()=>{
 const {script}=fixture();
 assert.deepEqual(mismatchedAuditQuotes(script!,{sentence_1:finding}),['sentence_1 (quotation belongs to sentence_5)']);
 assert.deepEqual(mismatchedAuditQuotes(script!,{sentence_5:finding}),[]);
 assert.deepEqual(mismatchedAuditQuotes(script!,{sentence_1:{...finding,evidence:'«Una frase inventata che manca da tutto il copione» priva di riscontro.'}}),['sentence_1']);
 assert.deepEqual(mismatchedAuditQuotes(script!,{sentence_1:{...finding,evidence:'La fonte scrive “un passaggio del documento esterno” e contesta il resoconto.'}}),[]);
});

for(const mode of ['valid','wrong-once','always-wrong'] as const){
 test(`A ${mode}: cache only a report bound to the cited passage`,async t=>{
  const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline',TG_RESEARCH_TRACE_DIR:undefined};
  for(const [key,value] of Object.entries(env)){
   const prior=process.env[key];if(value===undefined)delete process.env[key];else process.env[key]=value;
   t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const {product,research,script}=fixture();
  const data=research!.stories.map(s=>({storyId:s.id,brief:'Fixture locale',retrievedAt:now.toISOString(),sources:research!.sources.filter(x=>s.sourceIds.includes(x.id))}));
  const webByStory=Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]));
  const searched={data,webByStory,sources:research!.sources,verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(research!),scriptSha256:scriptDigest(script!)}};
  let calls=0,stored=0,input:string;
  t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   assert.equal(String(url),'https://api.openai.com/v1/responses');
   const request=JSON.parse(String(init?.body));
   assert.equal(request.text.format.name,'tg_freshness_audit');
   if(calls++){
    assert.equal(request.input,input);
    assert.match(request.instructions,/sentence_1 \(quotation belongs to sentence_5\)/u);
   }else input=request.input;
   const material=JSON.parse(request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
   const ref=(url:string)=>Object.keys(material.evidenceReferences).find(id=>material.evidenceReferences[id].url===url)!;
   const wrong=mode==='always-wrong'||mode==='wrong-once'&&calls===1;
   const checks=Object.fromEntries(auditTargets(script!).map(target=>{
    const s=target.key.startsWith('sentence_')?script!.sentences[Number(target.key.slice(9))]:undefined;
    const source=research!.sources.find(r=>s?.sourceIds.includes(r.id))??research!.sources[0];
    return [target.key,{...(target.key===(wrong?'sentence_1':'sentence_5')?finding:{status:'supported',evidence:''}),evidenceIds:[ref(source.url)]}];
   }));
   const freshness=freshnessFixture(research!,script!,now);
   return Response.json({status:'completed',model:'gpt-5.4',output:[{content:[{type:'output_text',text:JSON.stringify({checks,issues:[],researchRequired:[],freshness:{checks:Object.fromEntries(freshness.checks.map(c=>[c.storyId,{
    ...c,webUrls:c.webUrls.map(ref),latest:{...c.latest!,webUrls:c.latest!.webUrls.map(ref)},
   }]))}})}]}]});
  });
  const run=()=>judgeEdition(product,research!,script!,searched,AbortSignal.timeout(5000),[],now,async(_key,generate)=>{
   const result=await generate();stored++;return result;
  });
  if(mode==='always-wrong'){
   await assert.rejects(run(),/citazioni assegnate a passaggi errati/u);
   assert.equal(stored,0);
  }else{
   const report=await run();
   assert.equal(report.checks?.find(c=>c.key==='sentence_1')?.status,'supported');
   const current=report.checks?.find(c=>c.key==='sentence_5');
   assert.equal(current?.status,'unverifiable');
   assert.ok(current!.sourceUrls.every(url=>webByStory[script!.sentences[5].storyId].includes(url)));
   assert.equal(stored,1);
  }
  assert.equal(calls,mode==='valid'?1:2);
 });
}
