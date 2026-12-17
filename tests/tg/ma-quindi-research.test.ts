import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {retrieveAuditEvidence} from '../../src/lib/tg/agents';
import {researchMaQuindiAngle} from '../../src/lib/tg/ma-quindi-research';
import {writingEvidence} from '../../src/lib/tg/narrative-policy';
import {requireSourcePair} from '../../src/lib/tg/editorial';
import type {MaQuindiAngle,MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import type {TgSource} from '../../src/lib/tg/types';

const date='2026-12-09',now=new Date(date+'T10:00:00Z'),publicationKey='a'.repeat(64),storyId='bollette';
const primary='https://www.arera.it/consumatori/bolletta/quote';
const primarySource={url:primary,title:'Componenti della bolletta',publisher:'ARERA',publishedAt:date+'T08:00:00Z',
 independentGroup:'https://www.arera.it/',evidence:'Il documento distingue una quota fissa e una quota dipendente dai consumi.'};
const sources:TgSource[]=[
 {id:'a',publisher:'Rai',url:'https://www.rainews.it/articoli/2026/12/bollette-fixture.html',title:'Intervento bollette',
  publishedAt:date+'T07:00:00Z',independentGroup:'rai',evidence:'Il governo ha annunciato un intervento sulle bollette.'},
 {id:'b',publisher:'ANSA',url:'https://www.ansa.it/sito/notizie/economia/2026/12/bollette-fixture.html',title:'Intervento bollette',
  publishedAt:date+'T07:10:00Z',independentGroup:'ansa',evidence:'Il governo ha annunciato un intervento sulle bollette.'},
];
const story={id:storyId,headline:'Il governo annuncia un intervento sulle bollette',category:'economy' as const,importance:4,
 changedSinceYesterday:'Annunciato l’intervento.',whyItMatters:'Il costo riguarda le famiglie.',uncertainty:'Attesa la decisione.',
 sourceIds:['a','b'],facts:[{text:'Il governo ha annunciato un intervento sulle bollette.',sourceIds:['a','b']}]};
const narration={speaker:0 as const,storyId,text:'Il governo ha annunciato un intervento sulle bollette.',mood:'attention' as const,intensity:.5,sourceIds:['a','b']};
const archive={date,publicationKey,research:{stories:[story],sources,collectedAt:date+'T07:20:00Z',searchCalls:2,warnings:[]},
 script:{title:story.headline,description:story.headline,sentences:[narration]},highlights:[]};
const angle:MaQuindiAngle={state:'planned',candidateId:date+'/'+storyId,question:'Se consumo meno, perché la bolletta non scende altrettanto?',
 whyInteresting:'Riguarda la spesa concreta delle famiglie.',whatAdds:'Spiega le componenti fisse oltre all’annuncio del provvedimento.',
 researchQuestion:'Quali componenti restano fisse e quali dipendono dai consumi?'};

function setup(t:TestContext,metadata=primarySource,observed=true){
 t.mock.timers.enable({apis:['Date'],now:now.getTime()});
 const env={TG_AI_ENABLED:'true',OPENAI_API_KEY:'synthetic-offline-only',TG_RESEARCH_MODEL:'gpt-5.4-mini',TG_RESEARCH_TRACE_DIR:undefined};
 const before=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 for(const[key,value]of Object.entries(env))if(value===undefined)delete process.env[key];else process.env[key]=value;
 t.after(()=>{for(const[key,value]of Object.entries(before))if(value===undefined)delete process.env[key];else process.env[key]=value;});
 const requests:Record<string,unknown>[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses','No real provider or external network traffic');
  const request=JSON.parse(String(init?.body));requests.push(request);
  assert.equal(request.max_tool_calls,3);
  return Response.json({status:'completed',model:'gpt-5.4-mini',output:[
   {type:'web_search_call',action:observed?{type:'open_page',url:metadata.url}:{type:'search',sources:[]}},
   {type:'message',content:[{type:'output_text',text:JSON.stringify({brief:'Il documento spiega le quote della bolletta. '+metadata.url,sources:[metadata]}),
    annotations:observed?[{type:'url_citation',url:metadata.url,title:metadata.title}]:[]}]},
  ]});
 });
 const input:MaQuindiInput={date,now,archives:[structuredClone(archive)],previous:[]};
 return {input,requests,signal:new AbortController().signal};
}

test('the proposed interesting question gets one bounded lookup with a real receipt before writing',async t=>{
 const f=setup(t),original=JSON.stringify(f.input);
 const result=await researchMaQuindiAngle(f.input,angle,f.signal);
 assert.equal(f.requests.length,1);
 const enriched=result.archives[0].research;
 assert.equal(enriched.sources.length,3);
 assert.equal(enriched.stories[0].sourceIds.length,3);
 assert.deepEqual(enriched.stories[0].facts,story.facts,'Research does not manufacture approved facts');
 assert.equal(enriched.searchCalls,3);
 assert.equal(enriched.sources.at(-1)?.url,primary);
 assert.equal(enriched.sources.at(-1)?.independentGroup,'arera.it');
 assert.ok(enriched.sources.at(-1)?.id.startsWith('web_'));
 const receipt=enriched.dossier![0].retrieval!;
 assert.ok(receipt.query.includes(angle.question));
 assert.ok(receipt.query.includes(angle.researchQuestion));
 assert.match(receipt.query,/research questions, not established facts/u);
 assert.match(receipt.query,/exact pertinent primary document/u);
 assert.ok(receipt.rawOutput.length);
 assert.equal(enriched.retrievedContext![0].storyId,storyId);
 assert.equal(JSON.stringify(f.input),original,'The original Daily selection and research remain unchanged');
 assert.deepEqual(result.archives[0].script,f.input.archives[0].script);
});

test('an unobserved source cannot acquire a citation ID even when the model declares its URL',async t=>{
 const f=setup(t,primarySource,false);
 const result=await researchMaQuindiAngle(f.input,angle,f.signal);
 assert.equal(f.requests.length,1);
 assert.deepEqual(result.archives[0].research.sources,sources);
 assert.deepEqual(result.archives[0].research.stories[0].sourceIds,story.sourceIds);
 assert.equal(result.archives[0].research.dossier?.length,1,'Keep the negative/incomplete lookup receipt');
 assert.deepEqual(result.archives[0].research.retrievedContext?.[0].sourceUrls,[]);
});

test('a consulted dated Inail primary page receives its own citation and remains visible to the writer',async t=>{
 const source={url:'https://www.inail.it/portale/it/inail-comunica/comunicati-stampa/comunicato-stampa.2026.12.denunce-di-infortuni-e-malattie-professionali-i-dati-inail-di-ottobre.html',
  title:'Denunce di infortuni e malattie professionali, i dati Inail di ottobre',publisher:'Inail',
  publishedAt:'2026-12-07T16:00:00+01:00',independentGroup:'https://www.inail.it/',
  evidence:'Il comunicato distingue il conteggio delle denunce dall’incidenza rapportata agli occupati.'};
 const f=setup(t,source);
 const result=await researchMaQuindiAngle(f.input,angle,f.signal);
 assert.equal(f.requests.length,1);
 const research=result.archives[0].research,registered=research.sources.find(item=>item.url===source.url);
 assert.ok(registered,'The actual hosted-tool response must pass the primary-host admission');
 assert.equal(registered.publisher,'Inail');
 assert.equal(registered.independentGroup,'inail.it');
 assert.equal(registered.publishedAt,source.publishedAt);
 assert.ok(research.stories[0].sourceIds.includes(registered.id));
 const writing=writingEvidence(research);
 assert.ok(JSON.stringify(writing).includes(source.evidence),'The new passage survives the writing view after catalog enrichment');
 assert.ok(JSON.stringify(writing.retrievedContext).includes(registered.id),'The primary excerpt carries the registered source ID');
 assert.deepEqual(research.stories[0].facts,story.facts);
});

test('undated primary background receives credit without borrowing a publication date or qualifying as current evidence',async t=>{
 const f=setup(t,{...primarySource,publishedAt:''});
 const result=await researchMaQuindiAngle(f.input,angle,f.signal);
 assert.equal(f.requests.length,1);
 const research=result.archives[0].research,background=research.sources.at(-1)!;
 assert.equal(research.sources.length,3);
 assert.equal(background.publishedAt,'');
 assert.equal(background.url,primary);
 assert.match(background.evidence,/Contesto senza data di pubblicazione verificata; non prova attualità/u);
 assert.ok(background.evidence.includes(primarySource.evidence));
 assert.equal(research.dossier?.[0].sources[0].publishedAt,'');
 assert.deepEqual(research.stories[0].facts,story.facts);
 assert.deepEqual(requireSourcePair({first:'a',second:'b'},research.sources,now,story.facts),['a','b']);
 assert.throws(()=>requireSourcePair({first:'a',second:background.id},research.sources,now),/indipendenti e attuali/u);
 assert.ok(JSON.stringify(writingEvidence(research).retrievedContext).includes(background.id));
});

test('invalid or future nonempty publication dates are not admitted as background',async t=>{
 for(const publishedAt of ['not-a-date','2027-01-01T08:00:00Z'])await t.test(publishedAt,async child=>{
  const f=setup(child,{...primarySource,publishedAt});
  const result=await researchMaQuindiAngle(f.input,angle,f.signal);
  assert.deepEqual(result.archives[0].research.sources,sources);
  assert.equal(f.requests.length,1);
  assert.equal(result.archives[0].research.dossier?.[0].sources[0].publishedAt,publishedAt);
 });
});

test('a known source is reused without replacing its source identity or date',async t=>{
 const f=setup(t);
 const existing={id:'existing-primary',...primarySource,independentGroup:'arera.it'};
 f.input.archives[0].research.sources.push(existing);
 const result=await researchMaQuindiAngle(f.input,angle,f.signal);
 assert.equal(result.archives[0].research.sources.length,3);
 assert.deepEqual(result.archives[0].research.sources.at(-1),existing);
 assert.deepEqual(result.archives[0].research.stories[0].sourceIds,['a','b','existing-primary']);
 assert.equal(f.requests.length,1);
});

test('tampered retrieval output cannot be promoted into writer evidence',async t=>{
 const f=setup(t);
 await assert.rejects(researchMaQuindiAngle(f.input,angle,f.signal,{
  clock:()=>now,
  async retrieve(...args){const result=await retrieveAuditEvidence(...args);result.data[0].brief='Invented replacement after retrieval';return result;},
 }),/Ricevuta/u);
 assert.equal(f.requests.length,1,'No retry for a bad receipt');
 assert.deepEqual(f.input.archives[0].research.sources,sources);
});

test('an unknown candidate or an aborted task starts no research request',async t=>{
 const f=setup(t);
 await assert.rejects(researchMaQuindiAngle(f.input,{...angle,candidateId:date+'/unknown'},f.signal),/servizio approvato/u);
 const controller=new AbortController();controller.abort();
 await assert.rejects(researchMaQuindiAngle(f.input,angle,controller.signal));
 assert.equal(f.requests.length,0);
});
