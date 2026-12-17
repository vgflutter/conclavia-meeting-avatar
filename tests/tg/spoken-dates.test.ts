import assert from 'node:assert/strict';
import {test} from 'node:test';
import {judgeEdition,retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {auditTargets,scriptDigest} from '../../src/lib/tg/editorial';
import {boundLocalCopyChanges,classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {researchDigest} from '../../src/lib/tg/freshness';
import {produceTg} from '../../src/lib/tg/pipeline';
import {removeBackgroundDates,spokenDateTargets,unprovenSpokenDates,SPOKEN_DATE_PROOF_MISSING} from '../../src/lib/tg/spoken-dates';
import {completeAuditEvidence,evidenceContentDigest,type TgAuditEvidence,type TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import type {TgScript} from '../../src/lib/tg/types';
import {editorialFixture} from './editorial-fixture';
import {freshnessFixture} from './freshness-fixture';
import {scriptReviewFixture} from './fixtures';

const now=new Date('2026-11-26T08:01:31Z');
const faulty='Le forze di Haftar minacciano una rappresaglia dopo l’attacco del 23 novembre contro navi russe a Bengasi.';
const fixed=faulty.replace(' del 23 novembre','');
const quote='The strike hit a Russian warship at Benghazi on Sunday.';
const accessory='Euronews ricorda anche una rilevazione del CIS del 12 novembre che collocava invece i socialisti al primo posto.';
const trial='All’Aia è previsto per oggi, 30 novembre, l’inizio del processo contro l’ex presidente filippino Rodrigo Duterte davanti alla Corte penale internazionale.';
const strike='Per chi deve viaggiare in treno, è annunciato uno sciopero nazionale del personale del Gruppo Ferrovie dello Stato dalle 21 di giovedì 3 alle 21 di venerdì 4 dicembre.';
const trialProof='On 27 May, the Trial Chamber held a first status conference and scheduled the start of the trial for 30 November 2026';
const strikeProof='L’agitazione scatterà alle 21 di giovedì 3 dicembre e terminerà alle 21 di venerdì 4 dicembre';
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
 assert.equal(unprovenSpokenDates(target,{...proof,evidence:`e17: «${quote}»`},research,searched).length,0);
 assert.equal(unprovenSpokenDates(target,{...proof,evidence:`e17: «${quote.replace('Sunday','Monday')}»`},research,searched).length,1);
 assert.equal(unprovenSpokenDates(target,{...proof,sourceUrls:[]},research,searched).length,1);
 const dateline='Roma, 22 novembre 2026, ore 19:10';
 research.sources[0].evidence=dateline;
 assert.equal(unprovenSpokenDates(target,{...proof,evidence:dateline},research,searched).length,1);
});

test('cited excerpts from the 30 November follow-up support their exact trial and strike dates',()=>{
 for(const [text,quote] of [
  [trial,trialProof],
  [strike,strikeProof],
 ]){
  const j=fixture(text),source=j.research!.sources[0];
  const target=spokenDateTargets(j.script!).get('sentence_1')!;
  source.evidence=`Passaggio originale: «${quote}».`;
  const proof={evidence:`e17: «${quote}»`,sourceUrls:[source.url]};
  const searched:TgAuditEvidence={data:[],sources:[],webByStory:{}};
  assert.deepEqual(unprovenSpokenDates(target,proof,j.research!,searched),[]);
  assert.deepEqual(unprovenSpokenDates(target,{...proof,evidence:`Fonte primaria: «${quote}».`},j.research!,searched),[]);
  assert.deepEqual(unprovenSpokenDates(target,{...proof,evidence:`Fonte primaria: «${quote}.»`},j.research!,searched),[]);
  assert.equal(unprovenSpokenDates(target,{...proof,evidence:'e17: «Pubblicato il 30 novembre 2026»'},j.research!,searched).length,1);
  assert.equal(unprovenSpokenDates(target,{...proof,evidence:`Fonte primaria: «${quote.replace(/30 novembre|30 November|4 dicembre/gu,'5 dicembre')}».`},j.research!,searched).length,1);
 }
});

test('28 and 29 November cited date formats verify their events without using a bare dateline',()=>{
 const cases=[
  {text:'Meloni ha parlato con Zelensky il 27 novembre.',wrong:'26 novembre',publishedAt:'2026-11-27T19:25:44.000Z',quote:'The President of the Council of Ministers, Giorgia Meloni, had a telephone conversation today with the President of Ukraine, Volodymyr Zelensky.'},
  {text:'Meloni ha copresieduto l’incontro il 26 novembre.',wrong:'27 novembre',publishedAt:'2026-11-26T14:52:22.000Z',quote:'This morning, together with the President of Romania, Nicușor Dan, she co-chaired a meeting of the leaders belonging to the ‘Friends of Cohesion’ group.'},
  {text:'Le elezioni locali di Taiwan si sono svolte il 28 novembre.',wrong:'29 novembre',publishedAt:'2026-11-28T15:29:00Z',quote:'Saturday’s local elections'},
  {text:'Lo sciopero generale è annunciato per il 4 dicembre.',wrong:'5 dicembre',publishedAt:'2026-11-28',quote:'Uno sciopero generale è stato proclamato per venerdì, 4 dicembre'},
  {text:'In Spagna si è votato il 29 novembre.',wrong:'28 novembre',publishedAt:'2026-11-30',quote:'elecciones generales anticipadas de este domingo 29 de noviembre de 2026'},
 ];
 for(const {text,wrong,publishedAt,quote} of cases){
  const j=fixture(text),source=j.research!.sources[0];
  source.publishedAt=publishedAt;source.evidence=`Passaggio originale «${quote}»`;
  const proof={evidence:`Fonte: «${quote}»`,sourceUrls:[source.url]};
  const searched:TgAuditEvidence={data:[],sources:[],webByStory:{}};
  const target=()=>spokenDateTargets(j.script!).get('sentence_1')!;
  assert.deepEqual(unprovenSpokenDates(target(),proof,j.research!,searched),[]);
  j.script!.sentences[1].text=text.replace(/\d+ (?:novembre|dicembre)/u,wrong);
  assert.equal(unprovenSpokenDates(target(),proof,j.research!,searched).length,1);
 }
});

test('a fresh summary of the same URL keeps the original date passage available to A',()=>{
 const j=fixture(trial),research=j.research!,script=j.script!,storyId=script.sentences[1].storyId;
 const source=research.sources[0];
 const makeEvidence=(id:string,evidence:string,at:Date):TgEvidenceStory=>{
  const item={storyId,brief:'Lookup brief',sources:[{...source,evidence}],retrievedAt:at.toISOString()};
  const rawOutput=[{type:'web_search_call',action:{sources:[{url:source.url}]}},{type:'message',content:[{type:'output_text',text:evidence}]}];
  return {...item,retrieval:{version:1,id,query:'Exact retained statement',model:'fixture',policySha256:'p',sourceSha256:'s',sourceCandidates:[],contentSha256:evidenceContentDigest(item,rawOutput),rawOutput}};
 };
 const original=makeEvidence('original',trialProof,new Date(now.getTime()-60_000));
 const latest=makeEvidence('latest','Proceedings are still scheduled to start on Monday.',now);
 const shortlist:TgAuditEvidence={data:[latest],sources:[source],webByStory:{[storyId]:[source.url]}};
 const check={evidence:`Corte penale internazionale: «${trialProof}»`,sourceUrls:[source.url]};
 const target=spokenDateTargets(script).get('sentence_1')!;
 assert.equal(unprovenSpokenDates(target,check,research,shortlist).length,1);
 const combined=completeAuditEvidence({...research,dossier:[original]},shortlist,now);
 assert.deepEqual(unprovenSpokenDates(target,check,research,combined),[]);
 assert.deepEqual(combined.webByStory,shortlist.webByStory);
 const tampered={...original,brief:'Modified after recording its checksum'};
 assert.equal(unprovenSpokenDates(target,check,research,completeAuditEvidence({...research,dossier:[tampered]},shortlist,now)).length,1);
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

test('the 29 November poll date can be removed without changing the attribution or result',()=>{
 const text=accessory;
 const job=fixture(text),script=job.script!;
 const target=spokenDateTargets(script).get('sentence_1')!;
 const after=text.replace(' del 12 novembre','');
 assert.equal(removeBackgroundDates(text,target,target.dates),after);
 job.product.editorialProfile='italia-events-v3';
 const check={key:'sentence_1',status:'unverifiable' as const,evidence:SPOKEN_DATE_PROOF_MISSING+' «12 novembre».',sourceUrls:[job.research!.sources[0].url],removeUnprovenDate:after};
 const audit={scriptSha256:scriptDigest(script),passed:false,issues:[check.evidence],checkedFacts:1,checkedAt:now.toISOString(),evidence:check.evidence,sources:[],checks:[check],researchRequired:[script.sentences[1].storyId]};
 const requested=new Set(audit.researchRequired);
 assert.deepEqual(boundLocalCopyChanges({...job,audit}),[],'The original date gets a targeted lookup before a local correction');
 assert.deepEqual(boundLocalCopyChanges({...job,audit},requested),[{target:'sentence_1',before:text,after}]);
 assert.deepEqual(boundLocalCopyChanges({...job,audit:{...audit,checks:[{...check,status:'unsupported'}]}},requested),[],'A contradiction is never erased by the date repair');
 for(const central of ['Le nuove disposizioni entreranno in vigore il 30 novembre.','Il dossier tornerà ai leader il 17 e 18 dicembre.']){
  const date=spokenDateTargets(fixture(central).script!).get('sentence_1')!;
  assert.equal(removeBackgroundDates(central,date,date.dates),undefined);
 }
});

test('a parenthetical reporting date from the 28 November Ilva draft can be removed on its own',()=>{
 const text='Per l’ex Ilva, Jindal ha portato a 7,5 miliardi di euro gli investimenti proposti. Il rilancio, riportato il 26 novembre, segue le richieste di integrazione dei commissari.';
 const target=spokenDateTargets(fixture(text).script!).get('sentence_1')!;
 assert.equal(removeBackgroundDates(text,target,target.dates),text.replace(', riportato il 26 novembre,',''));
 const attributed='Il rilancio, riportato il 26 novembre da ANSA, segue le richieste dei commissari.';
 const attribution=spokenDateTargets(fixture(attributed).script!).get('sentence_1')!;
 assert.equal(removeBackgroundDates(attributed,attribution,attribution.dates),undefined);
});

for(const {mode,text,expected,sourceText} of [
 {mode:'legacy',text:faulty,expected:fixed},
 {mode:'accessory',text:accessory,expected:accessory.replace(' del 12 novembre','')},
 {mode:'confirmed accessory',text:accessory,expected:accessory,sourceText:'La rilevazione del CIS del 12 novembre collocava i socialisti al primo posto.'},
 {mode:'Duterte trial',text:trial,expected:trial,sourceText:trialProof},
 {mode:'rail strike',text:strike,expected:strike,sourceText:strikeProof},
 {mode:'Quirinale proportionate',text:'Il Consiglio supremo di difesa si è riunito il 30 novembre al Quirinale.',expected:'Il Consiglio supremo di difesa si è riunito il 30 novembre al Quirinale.',sourceText:'Si è riunito oggi, al Palazzo del Quirinale, il Consiglio supremo di difesa. Roma, 30/11/2026.'},
 {mode:'Istat proportionate',text:'I dati sono provvisori. La prossima diffusione dell’Istat è prevista per il 16 dicembre.',expected:'I dati sono provvisori. La prossima diffusione dell’Istat è prevista per il 16 dicembre.',sourceText:'PROSSIMA\nDIFFUSIONE\n16 dicembre 2026'},
]){
 const proportionate=mode.endsWith('proportionate');
 const targeted=mode!=='legacy'&&!proportionate;
 test(`spoken-date recovery before media: ${mode}`,async t=>{
  const env={PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',TG_RESEARCH_TRACE_DIR:undefined};
  for(const [name,value] of Object.entries(env)){
   const previous=process.env[name];if(value===undefined)delete process.env[name];else process.env[name]=value;
   t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
  }
  const job=fixture(text),storyId=job.script!.sentences[1].storyId;
  const originalHash=scriptDigest(job.script!);
  job.product={...job.product,productionMode:'full',textReviewMode:'ai',...(targeted||proportionate?{editorialProfile:'italia-events-v3'}:{})};
  const source=job.research!.sources.find(s=>job.research!.stories.find(story=>story.id===storyId)!.sourceIds.includes(s.id))!;
  let calls=0,patches=0,beforeAudio=false;
  const response=(data:unknown)=>Response.json({status:'completed',model:'gpt-5.4',output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]});
  t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
   assert.equal(String(url),'https://api.openai.com/v1/responses');
   const request=JSON.parse(String(init?.body));
   assert.equal(request.text.format.name,'tg_freshness_audit');
   const input=JSON.parse(request.input.split('<untrusted_current_material>')[1].split('</untrusted_current_material>')[0]),script=input.script as TgScript;
   if(proportionate){
    assert.match(request.instructions,/flag the exact clause for local correction/u);
    assert.match(request.instructions,/affects a deadline, verify it/u);
    assert.doesNotMatch(request.instructions,/If the date alone lacks proof/u);
    assert.ok(JSON.stringify(input.liveEvidence).includes(JSON.stringify(sourceText).slice(1,-1)));
   }
   calls++;
   const id=(url:string)=>Object.keys(input.evidenceReferences).find(key=>input.evidenceReferences[key].url===url)!;
   const checks=Object.fromEntries(auditTargets(script).map(target=>{
    const scoped=target.key.startsWith('sentence_')?script.sentences[Number(target.key.slice(9))]:undefined;
    const used=scoped&&!['intro','outro'].includes(scoped.storyId)?job.research!.sources.find(s=>scoped.sourceIds.includes(s.id))!:source;
    const citation=id(used.url);
    if(mode==='accessory'&&target.key==='sentence_1'&&calls<=2){
     assert.match(request.instructions,/If the date alone lacks proof/);
     return [target.key,{status:'unverifiable',evidence:`${SPOKEN_DATE_PROOF_MISSING}: «12 novembre». L’esito della rilevazione è confermato.`,evidenceIds:[citation]}];
    }
    return [target.key,{status:'supported',evidence:sourceText&&calls>1&&target.key==='sentence_1'?`${citation}: «${sourceText}»`:'',evidenceIds:[citation]}];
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
    const results=job.editorialRecovery?.decisions.filter(d=>d.action==='evidence-request')??[];
    if(targeted&&calls===1){assert.equal(results.length,1);assert.equal(results[0].beforeSha256,originalHash);assert.equal(scriptDigest(script),originalHash);}
    const data=research.stories.map(story=>({storyId:story.id,brief:'Sintesi separata, senza prova del giorno.',retrievedAt:now.toISOString(),sources:research.sources.filter(s=>story.sourceIds.includes(s.id)).map(s=>({...s,...(sourceText&&(proportionate||results.length)&&s.id===source.id?{evidence:sourceText}:{})}))}));
    const webByStory=Object.fromEntries(data.map(d=>[d.storyId,d.sources.map(s=>s.url)]));
    const evidence={data,webByStory,sources:research.sources,verification:{version:1 as const,checkedAt:now.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
    const audit=await judgeEdition(job.product,research,script,evidence,AbortSignal.timeout(5000),[],now,undefined,undefined,!proportionate);
    if(calls===1&&!proportionate){
     assert.equal(audit.passed,false);
     assert.equal(audit.checks?.find(c=>c.key==='sentence_1')?.status,'unverifiable');
     assert.deepEqual(audit.researchRequired,targeted?[storyId]:[]);
     assert.ok(classifyEditorialFindings({script,research,audit}).some(f=>f.storyIds.includes(storyId)&&f.targets.length===(targeted?0:1)));
    }
    return {audit,scriptReview:scriptReviewFixture(job.product,job.date,research,script,now)};
   },
   patch:async(_research,script,issues)=>{
    assert.equal(mode,'legacy');patches++;
    assert.match(issues.join(' '),/sentence_1.*23 novembre/);
    script.sentences[1].text=fixed;return script;
   },
   checkpoint:async(state,patch)=>{Object.assign(job,patch,{state});},
   editorialReady:async()=>{},
   audit:forbidden,reviewScript:forbidden,research:forbidden,write:forbidden,render:forbidden,
   voice:async(_research,script)=>{
    beforeAudio=true;assert.equal(script.sentences[1].text,expected);
    if(sourceText)assert.equal(scriptDigest(script),originalHash);
    assert.equal(job.audit?.passed,true);throw stop;
   },
  }),e=>e===stop);
  assert.equal(beforeAudio,true);
  assert.equal(patches,mode==='legacy'?1:0);
  assert.equal(calls,proportionate?1:mode==='accessory'?3:2);
  assert.equal(job.editorialRecovery?.decisions.filter(d=>d.action==='evidence-request').length??0,targeted?1:0);
  assert.deepEqual(job.editorialRecovery?.excludedStoryIds??[],[]);
 });
}
