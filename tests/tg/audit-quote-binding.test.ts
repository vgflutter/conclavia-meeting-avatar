import assert from 'node:assert/strict';
import {test} from 'node:test';
import {judgeEdition,type TgAuditRequestCache} from '../../src/lib/tg/agents';
import {mismatchedAuditQuotes} from '../../src/lib/tg/audit-context';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {researchDigest} from '../../src/lib/tg/freshness';
import {technicalRetryDecision} from '../../src/lib/tg/technical-retry';
import {editorialFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';

const now=new Date('2026-11-26T08:33:56Z');
const quoted='Restano da precisare nel testo le categorie di crediti coinvolte e le modalità del loro utilizzo';
const finding={status:'unverifiable',evidence:`"${quoted}" non è direttamente attestato dalle fonti fornite.`};
function fixture(at=now){
 const job=editorialFixture(at);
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

for(const mode of ['valid','wrong-once','always-wrong','wrong-retriable'] as const){
 test(`A ${mode}: cache only a report bound to the cited passage`,async t=>{
  const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline',TG_RESEARCH_TRACE_DIR:undefined};
  for(const [key,value] of Object.entries(env)){
   const prior=process.env[key];if(value===undefined)delete process.env[key];else process.env[key]=value;
   t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
  }
  const at=mode==='wrong-retriable'?new Date('2026-12-04T08:33:56Z'):now;
  const {product,research,script}=fixture(at);
  if(mode==='wrong-retriable')Object.assign(product,{productionMode:'full',siteFirst:true,textReviewMode:'ai'});
  const data=research!.stories.map(s=>({storyId:s.id,brief:'Fixture locale',retrievedAt:at.toISOString(),sources:research!.sources.filter(x=>s.sourceIds.includes(x.id))}));
  const webByStory=Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]));
  const searched={data,webByStory,sources:research!.sources,verification:{version:1 as const,checkedAt:at.toISOString(),researchSha256:researchDigest(research!),scriptSha256:scriptDigest(script!)}};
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
   const wrong=mode==='always-wrong'||mode==='wrong-retriable'||mode==='wrong-once'&&calls===1;
   const checks=Object.fromEntries(auditTargets(script!).map(target=>{
    const s=target.key.startsWith('sentence_')?script!.sentences[Number(target.key.slice(9))]:undefined;
    const source=research!.sources.find(r=>s?.sourceIds.includes(r.id))??research!.sources[0];
    return [target.key,{...(target.key===(wrong?'sentence_1':'sentence_5')?finding:{status:'supported',evidence:''}),evidenceIds:[ref(source.url)]}];
   }));
   const freshness=freshnessFixture(research!,script!,at);
   return Response.json({status:'completed',model:'gpt-5.4',output:[{content:[{type:'output_text',text:JSON.stringify({checks,issues:[],researchRequired:[],freshness:{checks:Object.fromEntries(freshness.checks.map(c=>[c.storyId,{
    ...c,webUrls:c.webUrls.map(ref),latest:{...c.latest!,webUrls:c.latest!.webUrls.map(ref)},
   }]))}})}]}]});
  });
  const run=()=>judgeEdition(product,research!,script!,searched,AbortSignal.timeout(5000),[],at,async(_key,generate)=>{
   const result=await generate();stored++;return result;
  });
  if(mode==='always-wrong'||mode==='wrong-retriable'){
   await assert.rejects(run(),(error:unknown)=>{
    assert.match(String(error),/citazioni assegnate a passaggi errati/u);
    const retry=technicalRetryDecision(error,4,at,true);
    assert.equal(retry.failure.code,'tg_audit_quote_mismatch');
    assert.equal(retry.retry,mode==='wrong-retriable');
    return true;
   });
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

test('only the current automatic Italian pre-media audit targets ancillary claims for early repair',async t=>{
 const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline',TG_RESEARCH_TRACE_DIR:undefined};
 for(const [key,value] of Object.entries(env)){
  const prior=process.env[key];if(value===undefined)delete process.env[key];else process.env[key]=value;
  t.after(()=>{if(prior===undefined)delete process.env[key];else process.env[key]=prior;});
 }
 const claims=[
  {index:1,text:'Il vento ha anche strappato tende.',excerpt:'Pioggia e vento hanno danneggiato le tende.'},
  {index:5,text:'Secondo fonti governative, la proposta peggiorerebbe il saldo italiano di oltre 20 miliardi.',excerpt:'Fonti governative stimano un peggioramento di circa 20 miliardi.'},
  {index:9,text:'Gli Stati Uniti conducono missioni per ostacolare il controllo di Teheran sullo Stretto.',excerpt:'Le cause dell’incidente restano sotto indagine.'},
 ];
 const at=new Date('2026-12-05T22:59:44Z');
 const {product,research,script}=fixture(at);
 Object.assign(product,{productionMode:'full',siteFirst:true,textReviewMode:'ai',timezone:'Europe/Rome'});
 for(const claim of claims)script!.sentences[claim.index].text=claim.text;
 const data=research!.stories.map(story=>({storyId:story.id,retrievedAt:at.toISOString(),
  brief:claims.find(claim=>script!.sentences[claim.index].storyId===story.id)?.excerpt??'Dossier test',
  sources:research!.sources.filter(source=>story.sourceIds.includes(source.id))}));
 const webByStory=Object.fromEntries(data.map(item=>[item.storyId,item.sources.map(source=>source.url)]));
 const searched={data,sources:research!.sources,webByStory,verification:{version:1 as const,checkedAt:at.toISOString(),
  researchSha256:researchDigest(research!),scriptSha256:scriptDigest(script!)}};
 const received:string[]=[];
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{
  const request=JSON.parse(String(init?.body));
  assert.equal(request.text.format.name,'tg_freshness_audit');
  received.push(request.instructions);
  const input=JSON.parse(request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]);
  const ref=(url:string)=>Object.keys(input.evidenceReferences).find(id=>input.evidenceReferences[id].url===url)!;
  const checks=Object.fromEntries(auditTargets(script!).map(target=>{
   const line=target.key.startsWith('sentence_')?script!.sentences[Number(target.key.slice(9))]:undefined;
   const source=research!.sources.find(s=>line?.sourceIds.includes(s.id))??research!.sources[0];
   const claim=claims.find(claim=>target.key===`sentence_${claim.index}`);
   if(claim){assert.equal(target.text,claim.text);assert.ok(request.input.includes(claim.excerpt));}
   return [target.key,{status:claim?'unsupported':'supported',evidence:claim?`«${claim.text}» va precisato usando la fonte citata.`:'',evidenceIds:[ref(source.url)]}];
  }));
  const freshness=freshnessFixture(research!,script!,at);
  return Response.json({status:'completed',model:'gpt-5.4',output:[{content:[{type:'output_text',text:JSON.stringify({checks,issues:[],researchRequired:[],
   freshness:{checks:Object.fromEntries(freshness.checks.map(check=>[check.storyId,{...check,webUrls:check.webUrls.map(ref),latest:{...check.latest!,webUrls:check.latest!.webUrls.map(ref)}}]))}})}]}]});
 });
 const signal=new AbortController().signal;
 const cacheKeys:string[]=[];
 const cache:TgAuditRequestCache=async(key,generate)=>{cacheKeys.push(key);return generate();};
 const baseline=await judgeEdition(product,research!,script!,searched,signal,[],at,cache);
 assert.deepEqual(baseline.checks!.filter(check=>check.status==='unsupported').map(check=>check.key),['sentence_1','sentence_5','sentence_9']);
 assert.deepEqual(baseline.researchRequired,[]);
 await judgeEdition(product,research!,script!,searched,signal,[],at,undefined,baseline);
 await judgeEdition({...product,textReviewMode:'manual'},research!,script!,searched,signal,[],at);
 await judgeEdition(product,research!,script!,searched,signal,[],new Date('2026-12-05T23:00:00Z'),cache);
 assert.equal(received.length,4);
 assert.match(received[0],/Before voice, check specific claims about the extent of damage, cause or purpose, and conditional estimates/u);
 assert.match(received[0],/short verbatim passage.*cite its evidenceIds/u);
 assert.match(received[0],/verify its claimant, comparison, precision and conditions without requiring an independent calculation/u);
 assert.match(received[0],/mark only the affected fields unsupported.*Preserve the supported event/u);
 assert.match(received[1],/RELEASE POLICY/u);
 assert.doesNotMatch(received[1],/Before voice, check specific claims/u);
 assert.doesNotMatch(received[2],/Before voice, check specific claims/u);
 assert.doesNotMatch(received[3],/Before voice, check specific claims/u);
 assert.notEqual(cacheKeys[0],cacheKeys[1]);
});
