import assert from 'node:assert/strict';
import {test,type TestContext} from 'node:test';
import {bindMaQuindiSelection,planMaQuindi,selectMaQuindi,type MaQuindiAngle,type MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import type {TgResearch,TgScript} from '../../src/lib/tg/types';

const date='2026-12-09',now=new Date(date+'T10:00:00Z'),publicationKey='a'.repeat(64);
const storyId='biblioteca',question='Perché il prestito annunciato non parte subito?';
const articleMarker='FULL_ARTICLE_BRIEF_MUST_NOT_ENTER_ANGLE_SELECTION';
const base={mood:'attention' as const,intensity:.5,intent:'explain' as const,
 voice:{tone:'engaged' as const,pace:'measured' as const},sourceIds:['a','b']};
const sources=[
 {id:'a',publisher:'Comune',url:'https://www.governo.it/fixture/prestito',title:'Proposta di prestito',
  evidence:'Il prestito potrà partire dopo la delibera.',publishedAt:date+'T07:00:00Z',independentGroup:'governo.it'},
 {id:'b',publisher:'Testata',url:'https://www.ansa.it/fixture/prestito',title:'Il prestito attende la delibera',
  evidence:'La proposta del prestito riguarda gli iscritti.',publishedAt:date+'T07:10:00Z',independentGroup:'ansa'},
];
const item={id:storyId,headline:'Presentata la proposta di prestito della biblioteca',category:'culture' as const,importance:4,
 changedSinceYesterday:'Presentata la proposta.',whyItMatters:'Gli iscritti attendono il nuovo prestito.',uncertainty:'Delibera attesa.',
 sourceIds:['a','b'],facts:[{text:'Il nuovo prestito richiede la delibera comunale.',sourceIds:['a','b']}]};
const second={...item,id:'orari',headline:'Proposti nuovi orari di apertura della biblioteca',
 facts:[{text:'La proposta sugli orari riguarda gli iscritti.',sourceIds:['a','b']}]};
const research:TgResearch={stories:[item,second],sources,collectedAt:date+'T07:20:00Z',searchCalls:0,warnings:[],
 retrievedContext:[{storyId,brief:JSON.stringify({article:articleMarker.repeat(200)}),sourceUrls:sources.map(source=>source.url)}]};
const narration='Il Comune ha annunciato una proposta di prestito per gli iscritti alla biblioteca.';
const script:TgScript={title:item.headline,description:narration,headlines:[{storyId,title:item.headline}],sentences:[
 {...base,speaker:0,storyId,text:narration},
 {...base,speaker:0,storyId:second.id,text:'È stata presentata anche una proposta sui nuovi orari.'},
]};
const input:MaQuindiInput={date,now,archives:[{date,publicationKey,research,script,highlights:[]}],previous:[
 {date:'2026-12-07',topic:'Prestito della biblioteca',question:'Chi potrà usare il nuovo prestito della biblioteca?',answer:'Il prestito riguarda gli iscritti.'},
]};
const angle:MaQuindiAngle={state:'planned',candidateId:date+'/'+storyId,question,
 whyInteresting:'Chi aspetta un libro vuole sapere quando potrà usare il servizio e perché deve attendere.',
 whatAdds:'Distingue l’annuncio dalla delibera necessaria per rendere disponibile il prestito.',
 researchQuestion:'Verificare nel bando comunale quale atto permette l’avvio e quali condizioni restano aperte.'};
const planned={reason:'La domanda chiarisce agli iscritti il passaggio concreto che manca all’avvio.',code:'planned',
 angle:{candidateId:angle.candidateId,question,whyInteresting:angle.whyInteresting,whatAdds:angle.whatAdds,researchQuestion:angle.researchQuestion}};
const lines=[question,
 'L’annuncio descrive una proposta: il servizio potrà partire soltanto dopo la delibera prevista dall’avviso comunale.',
 'Per chi aspetta un libro, questo significa che l’annuncio non coincide ancora con la possibilità concreta di usare il nuovo prestito.',
 'La condizione riguarda l’attivazione del servizio, mentre gli iscritti restano il gruppo indicato nell’avviso come destinatario.',
 'Immaginiamo un’iscritta che abbia letto l’annuncio e voglia organizzare lo studio: è un esempio ipotetico.',
 'La sua domanda riguarda il momento in cui il prestito sarà effettivamente disponibile.',
 'Il documento distingue il progetto annunciato dall’atto che deve ancora essere approvato.',
 'Finché quel passaggio resta aperto, una data di avvio non può essere ricavata dal solo annuncio.',
];
const selected={code:'selected' as const,reason:'Spiega quale passaggio manca, con una conseguenza concreta per gli iscritti.',episode:{
 candidateId:angle.candidateId,question,topic:'Prestito della biblioteca',description:'Il prestito richiede ancora la delibera comunale.',
 clipThrough:3,segments:lines.map(text=>({...base,text})),
}};

type Request={instructions:string;input:string;text:{format:{name:string;schema:Record<string,unknown>}}};
function offline(t:TestContext,answers:unknown[]){
 const keys=['PODCAST_AI_ENABLED','OPENAI_API_KEY','PODCAST_OPENAI_MODEL','TG_RESEARCH_TRACE_DIR'];
 const prior=keys.map(key=>process.env[key]);
 t.after(()=>keys.forEach((key,index)=>{const value=prior[index];if(value===undefined)delete process.env[key];else process.env[key]=value;}));
 Object.assign(process.env,{PODCAST_AI_ENABLED:'true',OPENAI_API_KEY:'offline-only',PODCAST_OPENAI_MODEL:'gpt-5.4-mini'});
 delete process.env.TG_RESEARCH_TRACE_DIR;
 const requests:Request[]=[];
 t.mock.method(globalThis,'fetch',async(url:unknown,init?:RequestInit)=>{
  assert.equal(String(url),'https://api.openai.com/v1/responses');
  requests.push(JSON.parse(String(init?.body)) as Request);
  assert.ok(answers.length,'An unexpected extra provider request was attempted');
  return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(answers.shift())}]}]});
 });
 return requests;
}

test('an interesting question is planned compactly before one constrained writing request',async t=>{
 const requests=offline(t,[planned,selected]),signal=new AbortController().signal;
 const result=await planMaQuindi(input,signal);
 assert.deepEqual(result,angle);
 if(result.state!=='planned')assert.fail('A documented useful question was not planned');
 const draft=await selectMaQuindi(input,signal,undefined,result);
 assert.equal(draft.state,'selected');
 if(draft.state==='selected'){
  assert.equal(draft.question,question);
  assert.equal(draft.source.storyId,storyId);
 }
 assert.deepEqual(requests.map(request=>request.text.format.name),['tg_ma_quindi_angle','tg_ma_quindi_script']);
 const planInput=JSON.parse(requests[0].input);
 assert.ok(planInput.coverage.daily.length);
 assert.deepEqual(planInput.coverage.previousEpisodes,input.previous);
 for(const candidate of planInput.candidates as {id:string;spokenForThisStory:string[]}[]){
  const candidateStoryId=candidate.id.slice(candidate.id.indexOf('/')+1);
  assert.deepEqual(candidate.spokenForThisStory,script.sentences.filter(sentence=>sentence.storyId===candidateStoryId).map(sentence=>sentence.text));
 }
 assert.match(requests[0].instructions,/spokenForThisStory/u);
 assert.ok(requests[0].input.includes(item.headline));
 assert.ok(requests[0].input.includes(second.headline));
 assert.ok(requests[0].input.includes(item.facts[0].text));
 assert.ok(requests[0].input.includes(second.facts[0].text));
 assert.ok(!requests[0].input.includes(articleMarker));
 assert.ok(requests[0].input.length<15000,'The planner should receive a compact editorial pool');
 assert.ok(!JSON.stringify(requests[0].text.format.schema).includes('interestScore'));
 const writerInput=JSON.parse(requests[1].input);
 assert.deepEqual(writerInput.plannedAngle,angle);
 assert.equal(writerInput.candidates.length,1);
 assert.equal(writerInput.candidates[0].id,angle.candidateId);
 assert.ok(requests[1].input.includes(angle.whyInteresting));
 assert.ok(requests[1].input.includes(angle.whatAdds));
});

test('the same topic may answer a new question but an exact previous question is excluded',async t=>{
 const requests=offline(t,[planned,planned]),signal=new AbortController().signal;
 assert.equal((await planMaQuindi(input,signal)).state,'planned');
 const duplicate=await planMaQuindi({...input,previous:[...input.previous,{date:'2026-12-08',topic:'Prestito',
  question:question.toLocaleUpperCase('it'),answer:'La delibera deve ancora essere approvata.'}]},signal);
 assert.equal(duplicate.state,'absent');
 if(duplicate.state==='absent')assert.equal(duplicate.code,'already-explained');
 assert.equal(requests.length,2);
});

test('an empty approved pool is skipped without contacting a provider',async t=>{
 const requests=offline(t,[]);
 const result=await planMaQuindi({...input,archives:[]},new AbortController().signal);
 assert.equal(result.state,'absent');
 if(result.state==='absent')assert.equal(result.code,'no-evidence');
 assert.equal(requests.length,0);
});

test('unknown candidates and malformed planned questions never advance to writing',async t=>{
 const invalid=[{...planned,angle:{...planned.angle,candidateId:date+'/missing'}},
  {...planned,angle:{...planned.angle,question:'Una domanda senza punto interrogativo'}},
  {...planned,angle:{...planned.angle,whyInteresting:''}}];
 const requests=offline(t,[...invalid]),signal=new AbortController().signal;
 for(let index=0;index<invalid.length;index++){
  const result=await planMaQuindi(input,signal);
  assert.equal(result.state,'absent');
  if(result.state==='absent')assert.equal(result.code,'review');
 }
 assert.equal(requests.length,invalid.length);
});

test('the writer cannot change the planned service or question',async t=>{
 const changedService={...selected,episode:{...selected.episode,candidateId:date+'/'+second.id}};
 const changedQuestion='Quando sarà approvata la proposta della biblioteca?';
 const changedAnswer={...selected,episode:{...selected.episode,question:changedQuestion,
  segments:[{...selected.episode.segments[0],text:changedQuestion},...selected.episode.segments.slice(1)]}};
 const requests=offline(t,[changedService,changedAnswer]),signal=new AbortController().signal;
 for(let index=0;index<2;index++){
  const result=await selectMaQuindi(input,signal,undefined,angle);
  assert.equal(result.state,'absent');
  if(result.state==='absent')assert.equal(result.code,'review');
 }
 assert.equal(requests.length,2);
});

test('a complete shorter explanation is accepted while clip and maximum length remain bounded',()=>{
 const count=(sentences:{text:string}[])=>sentences.map(sentence=>sentence.text).join(' ').split(/\s+/u).length;
 assert.ok(count(selected.episode.segments)<290);
 const clip=count(selected.episode.segments.slice(0,selected.episode.clipThrough+1));
 assert.ok(clip>=56&&clip<=145);
 assert.equal(bindMaQuindiSelection(selected,input).state,'selected');
 const tooLong={...selected,episode:{...selected.episode,segments:[selected.episode.segments[0],
  ...Array.from({length:31},()=>selected.episode.segments[2])]}};
 assert.throws(()=>bindMaQuindiSelection(tooLong,input),/minutaggio/u);
 const tooShortClip={...selected,episode:{...selected.episode,clipThrough:1}};
 assert.throws(()=>bindMaQuindiSelection(tooShortClip,input),/minutaggio/u);
});
