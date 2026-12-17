import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {bindMaQuindiSelection,maQuindiCandidates,maQuindiProduct,selectMaQuindi,type MaQuindiInput} from '../../src/lib/tg/ma-quindi-editorial';
import {maQuindiCut,maQuindiEpisodeId} from '../../src/lib/tg/ma-quindi-media';
import {runMaQuindi,type MaQuindiRuntime} from '../../src/lib/tg/ma-quindi';
import {maQuindiCopy,maQuindiCopyInputDigest,maQuindiCopyIsApproved} from '../../src/lib/tg/ma-quindi-publication';
import {validExplainerSeconds,validMasterClock} from '../../src/lib/tg/media-contract';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {freshnessFixture} from './freshness-fixture';
import {reviewFixture,scriptReviewFixture} from './fixtures';
import type {TgManifest,TgScript} from '../../src/lib/tg/types';

const date='2026-12-03',now=new Date(date+'T09:00:00Z'),publicationKey='a'.repeat(64);
const storyId='biblioteca',question='Come funziona il prestito della biblioteca?';
const sources=[
 {id:'a',publisher:'Fonte istituzionale',url:'https://www.governo.it/fixture/bando',title:'Bando',evidence:'Il prestito sperimentale partirà dopo la delibera',publishedAt:date+'T07:00:00Z',independentGroup:'governo.it'},
 {id:'b',publisher:'Testata',url:'https://www.ansa.it/fixture/avviso',title:'Avviso',evidence:'La delibera deve ancora essere approvata',publishedAt:date+'T07:10:00Z',independentGroup:'ansa'},
];
const item={id:storyId,headline:'Una proposta per il prestito della biblioteca',category:'culture' as const,importance:4,
 changedSinceYesterday:'Presentata la proposta.',whyItMatters:'Il prestito riguarda gli iscritti.',uncertainty:'Delibera attesa.',
 sourceIds:['a','b'],facts:[{text:'La delibera deve ancora essere approvata.',sourceIds:['a','b']}]};
const research={stories:[item],sources,collectedAt:date+'T07:20:00Z',searchCalls:0,warnings:[]};
const base={mood:'attention' as const,intensity:.5,intent:'explain' as const,voice:{tone:'engaged' as const,pace:'measured' as const},sourceIds:['a','b']};
const spoken='Il servizio potrà partire dopo la delibera. L’avviso indica che possono partecipare gli iscritti alla biblioteca.';
const script:TgScript={title:item.headline,description:'Il servizio potrà partire dopo la delibera.',headlines:[{storyId,title:item.headline}],
 sentences:[{...base,speaker:0,storyId,text:spoken}]};
const archive={date,publicationKey,research,script,highlights:[]};
const input:MaQuindiInput={date,now,archives:[archive],previous:[]};
const never=async()=>{throw Error('Percorso costoso indetto per errore');};
const response={code:'selected' as const,reason:'Spiega la sequenza della procedura con un esempio concreto.',
 episode:{candidateId:date+'/'+storyId,question,topic:'Prestito',description:'Puntata sul prestito.',clipThrough:4,
  segments:[{...base,text:question},...Array.from({length:18},()=>({...base,text:spoken}))]}};

test('the measured 148.1-second episode is accepted by the speech and master checks',()=>{
 const manifest={product:maQuindiProduct,date,seconds:148.1,fps:50,speech:{provider:'elevenlabs'},
  lipSync:'word-anchored-estimate',cues:[{alignment:'word' as const}]} as TgManifest;
 assert.equal(validExplainerSeconds(manifest.seconds),true);
 assert.equal(validMasterClock(maQuindiProduct,manifest),true);
 for(const seconds of [0,301,Infinity])assert.equal(validExplainerSeconds(seconds),false);
});

test('one approved recent candidate needs independent sources and duplicate questions are skipped',()=>{
 assert.equal(maQuindiCandidates(input).length,1);
 assert.deepEqual(maQuindiCandidates({...input,now:new Date('2027-01-03T09:00:00Z')}),[]);
 assert.deepEqual(maQuindiCandidates({...input,archives:[{...archive,research:{...research,sources:[sources[0]]}}]}),[]);
 assert.equal(bindMaQuindiSelection(response,input).state,'selected');
 assert.equal(bindMaQuindiSelection(response,{...input,previous:[{date:'2026-12-02',topic:'Prestito',question,answer:spoken}]}).state,'absent');
 assert.throws(()=>bindMaQuindiSelection({...response,episode:{...response.episode,candidateId:'inesistente'}},input),/confini/);
});

test('a split word or a clipped question gets one targeted repair before A/B', async t => {
 const truncated = {
  ...response,
  episode: {...response.episode, segments: response.episode.segments.map((line, index) => {
   if (index === 1) return {...line, text: spoken + ' Il via libera è cond'};
   if (index === 2) return {...line, text: 'izionato alla delibera finale.'};
   return line;
  })},
 };
 assert.throws(() => bindMaQuindiSelection(truncated, input), /I segmenti 2 terminano/u);
 const cutQuestion='Dove vivi cambia le probabilità di essere operato al pancreas in un centro con più';
 assert.equal(cutQuestion.length,82);
 const incompleteQuestion={...response,episode:{...response.episode,question:cutQuestion,
  segments:[{...response.episode.segments[0],text:cutQuestion},...response.episode.segments.slice(1)]}};
 assert.throws(()=>bindMaQuindiSelection(incompleteQuestion,input),/domanda iniziale è incompleta/u);

 const keys = ['PODCAST_AI_ENABLED', 'OPENAI_API_KEY', 'PODCAST_OPENAI_MODEL', 'TG_RESEARCH_TRACE_DIR'];
 const originalEnv = keys.map(key => process.env[key]);
 t.after(() => keys.forEach((key, index) => {
  const value = originalEnv[index];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
 }));
 Object.assign(process.env, {PODCAST_AI_ENABLED: 'true', OPENAI_API_KEY: 'offline-only', PODCAST_OPENAI_MODEL: 'gpt-5.4-mini'});
 delete process.env.TG_RESEARCH_TRACE_DIR;
 const requests: {operation: string; input: string}[] = [];
 const answers = [truncated, response, response, truncated, truncated, truncated,
  {...response, episode: {...response.episode, question: 'Un’altra domanda?'}},
  incompleteQuestion,{question},incompleteQuestion,{question:'La domanda termina ancora a metà'}];
 t.mock.method(globalThis, 'fetch', async (url: unknown, init?: RequestInit) => {
  assert.equal(String(url), 'https://api.openai.com/v1/responses');
  const request = JSON.parse(String(init?.body));
  requests.push({operation: request.text.format.name, input: request.input});
  const answer = answers.shift();
  assert.ok(answer, 'Unexpected additional rewrite');
  return Response.json({status: 'completed', output: [{type: 'message', content: [{type: 'output_text', text: JSON.stringify(answer)}]}]});
 });
 const signal = new AbortController().signal;
 const corrected = await selectMaQuindi(input, signal);
 assert.deepEqual(corrected, bindMaQuindiSelection(response, input));
 assert.deepEqual(requests.map(request => request.operation), ['tg_ma_quindi_script', 'tg_ma_quindi_script_repair']);
 const repair = JSON.parse(requests[1].input);
 assert.match(repair.issue, /I segmenti 2 terminano/u);
 assert.equal(repair.candidate.id, response.episode.candidateId);
 assert.equal(repair.draft.episode.question, question);

 assert.equal((await selectMaQuindi(input, signal)).state, 'selected');
 assert.equal(requests.length, 3);
 assert.deepEqual(await selectMaQuindi(input, signal), {
  state: 'absent', code: 'review', reason: 'I segmenti 2 terminano prima della fine di una frase.',
 });
 assert.equal(requests.length, 5);
 assert.match((await selectMaQuindi(input, signal)).reason, /conservato il servizio e la domanda/u);
 assert.equal(requests.length, 7);

 const correctedQuestion=await selectMaQuindi(input,signal);
 assert.deepEqual(correctedQuestion,bindMaQuindiSelection(response,input));
 assert.deepEqual(requests.slice(7).map(request=>request.operation),['tg_ma_quindi_script','tg_ma_quindi_question_repair']);
 const openingRepair=JSON.parse(requests[8].input);
 assert.equal(openingRepair.question,cutQuestion);
 assert.deepEqual(openingRepair.answer,incompleteQuestion.episode.segments.slice(1,5).map(segment=>segment.text));
 assert.match((await selectMaQuindi(input,signal)).reason,/domanda iniziale è incompleta/u);
 assert.equal(requests.length,11);
});

test('the cut uses speech boundaries with rebased captions and rejects unsafe cuts',()=>{
 const manifest={product:maQuindiProduct,date,fps:50,seconds:170,cues:[
  {storyId,start:1,end:30.2,text:'Come funziona?'},
  {storyId,start:30.5,end:40.2,text:'Serve una delibera.'},
  {storyId,start:40.5,end:95,text:'Continuiamo.'},
 ]} as TgManifest;
 const words=[{text:'Come',start:1,end:1.2},{text:'funziona?',start:29.9,end:30.2},
  {text:'Serve',start:30.5,end:30.7},{text:'una',start:30.8,end:31},{text:'delibera.',start:40,end:40.2},
  {text:'Continuiamo.',start:40.5,end:95}];
 const {selection,captions,evidence}=maQuindiCut(manifest,1,words);
 assert.deepEqual(selection,{storyId,start:.9,end:40.38});
 assert.match(captions,/00:00:00\.100/u);
 assert.doesNotMatch(captions,/Continuiamo/u);
 assert.equal(evidence.words,5);
 const overlapping={...manifest,cues:manifest.cues.map((cue,i)=>i===2?{...cue,start:40.19}:cue)};
 assert.throws(()=>maQuindiCut(overlapping,1,words),/taglio completo/);
});

test('a recorded skip survives a transport error and never re-runs selection or media production',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'ma-quindi-test-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 let selections=0,transfers=0;
 const runtime:MaQuindiRuntime={root,origin:'https://daily.conclavia.me',clock:()=>now,input:async()=>input,preview:true,
  async select(){selections++;return {state:'absent',code:'already-explained',reason:'Il servizio risponde già integralmente alla domanda.'};},
  review:never,reviewCopy:never,freshen:never,synthesize:never,render:never,inspect:never,files:never,
  async deliver(pack){transfers++;if(transfers===2)throw Error('trasferimento interrotto');return pack.status;},
 };
 await assert.rejects(runMaQuindi({date,publicationKey},runtime),/trasferimento interrotto/);
 const resumed=await runMaQuindi({date,publicationKey},runtime);
 assert.equal(resumed.state,'absent');
 const again=await runMaQuindi({date,publicationKey},runtime);
 assert.equal(again.state,'absent');
 assert.equal('reused' in again&&again.reused,true);
 assert.equal(selections,1);
 assert.equal(transfers,3);
 const saved=JSON.parse(await readFile(path.join(root,date,'delivered.json'),'utf8'));
 assert.equal(saved.status.episodeId,maQuindiEpisodeId(date));
});

test('Ma quindi checks and repairs the published descriptions before requesting audio',async t=>{
 const root=await mkdtemp(path.join(tmpdir(),'ma-quindi-copy-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const draft=bindMaQuindiSelection(response,input);
 assert.equal(draft.state,'selected');
 if(draft.state!=='selected')throw Error('Missing selected fixture');
 const original=draft.script.description,scriptSha256=scriptDigest(draft.script);
 const reviews={scriptSha256,audit:{...reviewFixture(now).audit!,scriptSha256,
  freshness:freshnessFixture(draft.research,draft.script,now)},
  scriptReview:scriptReviewFixture(maQuindiProduct,date,draft.research,draft.script,now)};
 const calls:string[]=[];
 const runtime:MaQuindiRuntime={root,origin:'https://daily.conclavia.me',clock:()=>now,input:async()=>input,preview:true,
  select:async()=>draft,review:async()=>reviews,freshen:never,render:never,inspect:never,files:never,
  async reviewCopy(approved,copy){
   assert.equal(scriptDigest(approved.script),scriptSha256);
   assert.match(copy.description,/ANSA|Testata/u);
   assert.match(copy.clipDescription,/Fonti:/u);
   assert.match(copy.clipDescription,/https:\/\/www\.ansa\.it\/fixture\/avviso/u);
   const first=copy.description.startsWith(original);
   calls.push(first?'initial':'repair');
   return {passed:!first,issues:first?['Manca la risposta.']:[],model:'fixture'};
  },
  async synthesize(job){
   assert.deepEqual(calls,['initial','repair']);
   assert.equal(scriptDigest(job.script!),scriptSha256);
   throw Error('Audio reached only after publication review');
  },
  async deliver(pack){return pack.status;},
 };
 for(let i=0;i<2;i++)await assert.rejects(runMaQuindi({date,publicationKey},runtime),/Audio reached only after publication review/u);
 assert.deepEqual(calls,['initial','repair']);
 const copy=maQuindiCopy(draft,true),inputSha256=maQuindiCopyInputDigest(draft,copy);
 const bound={copy,inputSha256,passed:true,issues:[],model:'fixture'};
 assert.equal(maQuindiCopyIsApproved(draft,bound),true);
 assert.equal(maQuindiCopyIsApproved(draft,{...bound,copy:{...copy,description:'Testo diverso'}}),false);
});
