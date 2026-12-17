import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {classifyEditorialFindings,composeStoryRecovery,recoveryState,usableReserves,editorialBlockNotice} from '../../src/lib/tg/editorial-recovery';
import {applyEditorialPatch,patchRequestTargets,TgPatchValidationError} from '../../src/lib/tg/editorial-patch';
import {scriptDigest,validateScript} from '../../src/lib/tg/editorial';
import {scoredNarration,validateScriptReview} from '../../src/lib/tg/script-review';
import {produceTg,type TgProductionPorts} from '../../src/lib/tg/pipeline';
import {scriptReviewFixture} from './fixtures';
import {validateFreshness} from '../../src/lib/tg/freshness';
import type {TgJob,TgResearch,TgScript,TgAudit,TgScriptReview} from '../../src/lib/tg/types';
import {applySourceEditorReview} from '../../src/lib/tg/selection-review';
import mongoose from 'mongoose';
import {randomBytes} from 'node:crypto';
import {TgRunModel} from '../../src/models/tg/TgRun';
import {claimJob,checkpoint,serializeJob} from '../../src/lib/tg/store';
import {buildScriptReviewRequest,patchEdition} from '../../src/lib/tg/agents';
import {classifyProviderFailure} from '../../src/lib/podcast/provider-failure';

const capture=JSON.parse(readFileSync(new URL('./fixtures/editorial-recovery-20261028.json',import.meta.url),'utf8')) as {provenance:{scriptSha256:string};job:TgJob};
const base=()=>structuredClone(capture.job),now=new Date('2026-10-28T07:23:14Z');
const gimbe='c_02982a7bb9e4aa1a60f51b28',lancet='c_690f73923dd87e0953c19a66';
const forbidden=async():Promise<never>=>{throw Error('Real provider, media or complete rewrite forbidden');};
function verdicts(j:TgJob,r:TgResearch,s:TgScript):{audit:TgAudit;scriptReview:TgScriptReview}{
 const web=Object.fromEntries(r.stories.map(story=>[story.id,r.sources.filter(source=>story.sourceIds.includes(source.id)).map(v=>v.url)]));
 const checks=Object.fromEntries(r.stories.map(story=>[story.id,{status:'new',eventDate:'2026-10-28',development:story.changedSinceYesterday,evidence:'Prova esplicitamente sintetica per il solo collaudo tecnico.',sourceIds:story.sourceIds,webUrls:web[story.id].slice(0,4),previousStoryKeys:[],latest:{status:'current',evidence:'Confronto sintetico aggiornato: nessun nuovo dato nella fixture.',webUrls:web[story.id].slice(0,4),supersededText:'',replacementText:''}}]));
 return {audit:{...capture.job.audit!,passed:true,issues:[],checks:[],checkedAt:now.toISOString(),scriptSha256:scriptDigest(s),freshness:validateFreshness({checks},r,s,[],web,now)},scriptReview:scriptReviewFixture(j.product,j.date,r,s,now)};
}
function ports(j:TgJob):TgProductionPorts{return {editorialRecovery:true,maximumEditorialRepairs:3,editorialOnly:true,now:()=>now,research:forbidden,write:forbidden,audit:forbidden,reviewScript:forbidden,voice:forbidden,render:forbidden,editorialReady:async()=>{},checkpoint:async(state,data)=>{Object.assign(j,structuredClone(data),{state});}};}
/** Explicit counterfactual fixture: the captured real job above is never reset or saved.
 * Synthetic padding tests orchestration/clock gates, not journalistic quality or model behaviour. */
function technicalFlow(){
 const j=base();j.id='f'.repeat(24);j.attempts=1;j.editorialRepairs=0;j.state='verifying';
 for(const s of j.script!.sentences)if(!['intro','outro'].includes(s.storyId)&&s.text.length<250)s.text+=' Questa frase sintetica appartiene soltanto al collaudo locale del percorso tecnico e non è destinata alla pubblicazione.';
 j.audit=undefined;j.scriptReview=undefined;
 return j;
}
function addReserve(j:TgJob){
 const sources=['a','b'].map((id,i)=>({id:`reserve-${id}`,publisher:`Editore sintetico ${id}`,independentGroup:`synthetic-origin-${id}`,url:`https://${i?'www.rainews.it':'www.ansa.it'}/test/reserve-${id}`,publishedAt:now.toISOString(),title:'Fonte esclusivamente sintetica',evidence:'Dati sintetici per il collaudo delle fonti, non una notizia reale.'}));
 const story={...structuredClone(j.research!.stories[0]),id:'synthetic-reserve',headline:'Riserva sintetica distinta',importance:73,changedSinceYesterday:'Uno sviluppo esclusivamente sintetico e distinto per la prova tecnica.',sourceIds:sources.map(s=>s.id),facts:[{text:'Fatto esclusivamente sintetico di un evento distinto.',sourceIds:sources.map(s=>s.id)}]};
 const check={coreSupported:true,coherentSources:true,fresh:true,italyFocus:true,scope:'italy',reason:'Due fonti sintetiche distinte e recenti attestano questa sola fixture tecnica.',sourceUrls:sources.map(s=>s.url)};
 const reserve={story,sources,check,checkedAt:now.toISOString()};j.research!.reservePool=[reserve];
 j.research!.selectionReport!.candidates.push({...story,decision:'reserve',kind:'composition',rules:['composition-limit'],reason:'Riserva sintetica per il test',check});
 return reserve;
}
test('real capture remains immutable: Gimbe is unusable, Lancet is a scoped text correction',()=>{
 const j=base(),before=JSON.stringify(j),f=classifyEditorialFindings(j);
 assert.equal(scriptDigest(j.script!),capture.provenance.scriptSha256);
 assert.ok(f.some(v=>v.kind==='unusable-story'&&v.storyIds.includes(gimbe)));
 assert.ok(f.some(v=>v.kind==='local-text'&&v.storyIds.includes(lancet)&&v.targets.includes('sentence_27')));
 assert.equal(f.some(v=>v.kind==='global'),false);assert.equal(JSON.stringify(j),before);
});

test('A proof requests and legacy story-bound web omissions stay local; unrelated global failures are never hidden',()=>{
 const j=base(),id=j.research!.stories[0].id;
 j.audit={...j.audit!,scriptSha256:scriptDigest(j.script!),checks:[],freshness:undefined,passed:false,issues:[`${id}: evidenze insufficienti; richiesto riscontro mirato`],researchRequired:[id]};
 delete j.scriptReview;
 let findings=classifyEditorialFindings(j);
 assert.deepEqual(findings.map(f=>({kind:f.kind,targets:f.targets,storyIds:f.storyIds})),[{kind:'local-text',targets:[],storyIds:[id]}]);
 j.audit.researchRequired=[];j.audit.issues=[`Notizia ${id}: manca un riscontro web indipendente sul fatto centrale`];
 findings=classifyEditorialFindings(j);assert.equal(findings[0].kind,'local-text');assert.deepEqual(findings[0].storyIds,[id]);
 j.audit.issues.push('Registro generale delle prove non integro');findings=classifyEditorialFindings(j);
 assert.ok(findings.some(f=>f.kind==='global'));assert.ok(findings.some(f=>f.kind==='local-text'));
 j.audit.issues=[];j.audit.researchRequired=['unknown-story'];assert.ok(classifyEditorialFindings(j).some(f=>f.kind==='global'));
});

test('a pending freshness proof is not an unusable central event; superseded copy remains a text correction',()=>{
 const j=base(),id=j.research!.stories[0].id;
 delete j.scriptReview;
 j.audit={...j.audit!,passed:false,issues:[],checks:[],researchRequired:[id],freshness:{...j.audit!.freshness!,passed:false,issues:[`${id}: dati aggiornati unverifiable — confronto da completare`],checks:[{...j.audit!.freshness!.checks[0],storyId:id,status:'new',latest:{status:'unverifiable',evidence:'Manca ancora il riscontro contemporaneo richiesto.',webUrls:[],supersededText:'',replacementText:''}}]}};
 assert.deepEqual(classifyEditorialFindings(j).map(f=>[f.kind,f.targets,f.storyIds]),[['local-text',[],[id]]]);
 j.audit.researchRequired=[];j.audit.freshness!.checks[0].status='unverifiable';
 assert.equal(classifyEditorialFindings(j)[0].kind,'unusable-story','An explicitly unverifiable central event without a pending lookup still uses reserves/exclusion');
 const check=j.audit.freshness!.checks[0];check.status='new';check.latest!.status='current';
 j.audit.freshness!.issues=[`${id}: aggiornamenti senza riscontri contemporanei: ricerca vuota e acquisizione RSS scaduta`];
 assert.deepEqual(classifyEditorialFindings(j).map(f=>[f.kind,f.targets]),[['local-text',[]]],'A missing contemporaneous receipt requires evidence, not automatic removal');
 check.latest!.status='superseded';
 const superseded=classifyEditorialFindings(j);assert.ok(superseded[0].targets.length);assert.equal(superseded[0].kind,'local-text');
});

test('real Duda role finding remains blocking and authorizes only the contested current field',()=>{
 const real=JSON.parse(readFileSync(new URL('./fixtures/a-person-role-20261101.json',import.meta.url),'utf8')) as Pick<TgJob,'script'|'research'|'audit'>;
 assert.equal(scriptDigest(real.script!),real.audit!.scriptSha256);
 assert.ok(real.script!.sentences[4].text.includes('il presidente Andrzej Duda'));
 const findings=classifyEditorialFindings(real);
 assert.ok(findings.some(f=>f.kind==='local-text'&&f.targets.includes('sentence_4')));
 assert.equal(real.audit!.passed,false,'Archived negative model result is never relabelled a pass');
});
test('real composition removes Gimbe everywhere while preserving all other spoken clauses, IDs and moods',()=>{
 const j=base(),before=structuredClone(j),r=composeStoryRecovery(j.product,j.research!,j.script!,gimbe);
 assert.equal(r.research.stories.length,7);assert.deepEqual(r.script.sentences,j.script!.sentences.filter(s=>s.storyId!==gimbe));
 assert.ok(!r.script.description.includes('Gimbe'));assert.ok(!scoredNarration(r.script).scoreMarkup.includes(gimbe));
 assert.ok(!r.script.headlines?.some(s=>s.storyId===gimbe));assert.ok(!r.script.cards?.some(s=>s.storyId===gimbe));
 assert.ok(!r.research.sources.some(s=>!r.research.stories.some(story=>story.sourceIds.includes(s.id))));
 validateScript(r.script,j.product,r.research);assert.deepEqual(j,before);
 assert.equal(usableReserves(j.research!,recoveryState(j),now).length,0,'A report-only reserve is not a verified reusable slot');
});
test('real Lancet comparison can be removed by a single exact patch without rewriting the other news',()=>{
 const j=base(),s=j.script!,before=structuredClone(s),text=s.sentences[27].text;
 const corrected=applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_27',before:text,after:text.replace(' rispetto al decennio precedente','')}]},j.product,j.research!,['sentence_27']);
 assert.equal(corrected.sentences[27].text.includes('decennio precedente'),false);
 for(let i=0;i<s.sentences.length;i++)if(i!==27)assert.deepEqual(corrected.sentences[i],s.sentences[i]);
 assert.deepEqual(corrected.headlines,s.headlines);assert.deepEqual(s,before);
});
test('29 November recovery shape: a single remaining service keeps its spoken context and uncertainty in the summary',async()=>{
 const job=base();
 Object.assign(job.product,{editorialProfile:'italia-events-v3',siteFirst:true});
 const research=job.research!,script=job.script!;
 const retained=research.stories.find(story=>story.id!==gimbe)!;
 research.stories=research.stories.filter(story=>[retained.id,gimbe].includes(story.id));
 const lead='A Gaza City due addetti alla sicurezza di Medici senza frontiere sono stati uccisi venerdì sera.';
 const caveat='L’esercito israeliano afferma che i due appartenevano a Hamas. L’affiliazione resta da verificare.';
 const original=script.sentences.find(sentence=>sentence.storyId===retained.id)!;
 script.sentences=script.sentences.flatMap(sentence=>sentence===original?[{...original,text:lead},{...original,text:caveat}]
  :sentence.storyId===retained.id||!['intro','outro',gimbe].includes(sentence.storyId)?[]:[sentence]);
 script.cards=undefined;
 script.headlines=[{storyId:retained.id,title:'Gaza, uccisi due addetti di MSF'},{storyId:gimbe,title:'Il servizio escluso'}];

 const recovered=composeStoryRecovery(job.product,research,script,gimbe);
 assert.deepEqual(recovered.script.sentences.filter(s=>s.storyId===retained.id).map(s=>s.text),[lead,caveat]);
 assert.equal(recovered.script.description,`• ${lead} ${caveat}`);
 const future=buildScriptReviewRequest(job.product,'2026-11-30',recovered.research,recovered.script);
 assert.match(future.instructions,/distinguishes when the event happened from when a source reported it/u);
 assert.doesNotMatch(buildScriptReviewRequest(job.product,'2026-11-29',recovered.research,recovered.script).instructions,/Check material chronology before media/u);

 Object.assign(job,{...recovered,audit:undefined,scriptReview:undefined});
 job.script!.description='• Gaza, uccisi due addetti di MSF.';
 const steps:string[]=[];
 await assert.rejects(produceTg(job,'[]',{...ports(job),patch:async(r,s,issues)=>{
  steps.push('summary');assert.match(issues.join(' '),/description: scrivere un riassunto autonomo/u);
  return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'description',before:s.description,after:`• ${lead} ${caveat}`}]},job.product,r);
 },verifyPair:async(_research,s)=>{
  steps.push('A/B');assert.equal(s.description,`• ${lead} ${caveat}`);
  throw Error('Stop fixture at the independent review');
 }}),/Stop fixture at the independent review/u);
 assert.deepEqual(steps,['summary','A/B']);
});
test('a historical count of three does not prevent local recovery; the changed copy still requires new A/B',async()=>{
 const j=base(),attempts=j.attempts,original=structuredClone(j.script);let reviews=0;
 const needsReview=new Error('Recovered draft still requires independent review');
 await assert.rejects(produceTg(j,'', {...ports(j),verifyPair:async()=>{reviews++;throw needsReview;}}),e=>e===needsReview);
 assert.equal(j.state,'verifying');assert.equal(j.attempts,attempts);assert.equal(j.editorialRepairs,4);assert.equal(reviews,1);
 assert.deepEqual(j.script!.sentences,original!.sentences.filter(s=>s.storyId!==gimbe));
 assert.equal(j.audit,undefined);assert.equal(j.scriptReview,undefined);assert.equal(j.textApproval,undefined);
});
test('the 1 December summary failure is assigned to description by B before media on future editions',()=>{
 const job=base(),script=job.script!,research=job.research!;
 job.product.editorialProfile='italia-events-v3';
 const legacyDate='2026-12-01',date='2026-12-02',options={editorialEconomy:false,dossierReview:false};
 script.description='• Le osservazioni riguardano il prelievo sulle banche e i crediti Superbonus.\n\n• Accordo quadro per i siti italiani firmato il 30 novembre.';
 const request=buildScriptReviewRequest(job.product,date,research,script,undefined,options);
 assert.equal(JSON.parse(request.input).script.description,script.description);
 assert.ok(request.schema.required.includes('descriptionIssue'));
 assert.match(request.instructions,/Name the essential actor, event and place/u);
 assert.equal(JSON.parse(buildScriptReviewRequest(job.product,legacyDate,research,script,undefined,options).input).script.description,undefined);
 const response={reviewedSentenceCount:script.sentences.length,summary:'Revisione del testo e del contesto documentato.',findings:[]};
 const review=(raw:unknown)=>validateScriptReview(raw,job.product,date,research,script,'mock',new Date(date+'T06:00:00Z'),undefined,options);
 assert.throws(()=>review(response),/verifica del riepilogo autonomo mancante/u);
 assert.equal(review({...response,descriptionIssue:''}).passed,true);
 const issue='Il riepilogo omette la BCE come autrice delle osservazioni e STMicroelectronics come soggetto dell’accordo.';
 const checked=review({...response,descriptionIssue:issue});
 assert.equal(checked.passed,false);
 assert.ok(checked.clauses.every(clause=>clause.content));
 const findings=classifyEditorialFindings({...job,audit:undefined,scriptReview:checked});
 assert.deepEqual(findings,[{kind:'structure',reason:'description: '+issue,targets:['description'],storyIds:[]}]);
 assert.deepEqual(patchRequestTargets(script,findings.map(f=>f.reason)).map(target=>target.target),['description']);
});

test('local rundown recovery keeps the identity of every retained service in the social summary',()=>{
 const job=base(),script=job.script!,research=job.research!;
 job.product.editorialProfile='italia-events-v3';
 const retained=research.stories.find(story=>story.id!==gimbe)!;
 const headline=script.headlines!.find(item=>item.storyId===retained.id)!;
 const card=script.cards!.find(item=>item.storyId===retained.id)!;
 headline.title='La BCE segnala rischi per il credito';
 card.context='Le osservazioni riguardano il prelievo sulle banche.';
 card.change='La disciplina resta in revisione.';
 const recovered=composeStoryRecovery(job.product,research,script,gimbe);
 assert.match(recovered.script.description,/• La BCE segnala rischi per il credito\. Le osservazioni riguardano il prelievo sulle banche\. La disciplina resta in revisione\./u);
 assert.deepEqual(recovered.script.sentences,script.sentences.filter(sentence=>sentence.storyId!==gimbe));
});
test('truncated card copy is replaced before another A/B without asking for a patch or changing narration',async()=>{
 const job=technicalFlow();
 job.product.editorialProfile='italia-events-v3';
 const card=job.script!.cards![0],index=job.script!.sentences.findIndex(s=>s.storyId===card.storyId);
 const complete='Il decreto resta all’esame delle commissioni.';
 job.script!.sentences[index].text=complete+' La decisione definitiva spetta al Parlamento.';
 card.context='Il decreto resta all’esame delle commiss.';
 card.change='La decisione definitiva spetta al Parlam.';
 const before=structuredClone(job.script!.sentences);
 let reviews=0;
 await produceTg(job,'[]',{...ports(job),patch:forbidden,verifyPair:async(r,s)=>{
  reviews++;
  const pair=verdicts(job,r,s);
  if(reviews===1){
   const source=r.sources.find(item=>s.sentences[index].sourceIds.includes(item.id))!.url;
   pair.audit.checks=[{key:`sentence_${index}`,status:'supported',sourceUrls:[source],evidence:'Verificato nella fonte della stessa notizia.'},
    ...['context_0','change_0'].map(key=>({key,status:'unsupported' as const,sourceUrls:[source],evidence:'Il campo è troncato.'}))];
   pair.audit.issues=['context_0: Il campo è troncato.','change_0: Il campo è troncato.'];
   pair.audit.passed=false;
  }
  return pair;
 }});
 assert.equal(job.state,'editorial_ready');
 assert.equal(reviews,2);
 assert.equal(job.script!.cards![0].context,complete);
 assert.equal(job.script!.cards![0].change,'');
 assert.deepEqual(job.script!.sentences,before);
 assert.equal(job.editorialRecovery!.patchRequests,0);
});
test('offline technical replay excludes the stale slot, patches only the comparison, then reruns both checks on the final hash',async()=>{
 const j=technicalFlow(),original=structuredClone(j.script!);let rounds=0,patches=0;const hashes:string[]=[];
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{
  rounds++;hashes.push(scriptDigest(s));const pair=verdicts(j,r,s);
  if(rounds===1){pair.audit.passed=false;pair.audit.issues=[`${gimbe}: Gimbe fuori finestra`];const c=pair.audit.freshness!.checks.find(c=>c.storyId===gimbe)!;c.status='stale';pair.audit.freshness!.passed=false;pair.audit.freshness!.issues=[`${gimbe}: Gimbe fuori finestra`];}
  const i=s.sentences.findIndex(v=>v.storyId===lancet&&v.text.includes('decennio precedente'));
  if(i>=0){pair.scriptReview.passed=false;pair.scriptReview.clauses[i].content=false;pair.scriptReview.clauses[i].reason='Confronto numerico non corroborato';pair.scriptReview.issues=['Confronto non corroborato'];}
  return pair;
 },patch:async(r,s,issues)=>{patches++;assert.ok(issues.some(v=>v.includes('Confronto numerico')));const i=s.sentences.findIndex(v=>v.text.includes('decennio precedente'));return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:`sentence_${i}`,before:s.sentences[i].text,after:s.sentences[i].text.replace(' rispetto al decennio precedente','')}]},j.product,r);}});
 assert.equal(j.state,'editorial_ready');assert.equal(j.research!.stories.length,7);assert.equal(patches,1);assert.equal(rounds,3);assert.notEqual(hashes[0],hashes[1]);assert.notEqual(hashes[1],hashes[2]);
 assert.equal(j.audit!.scriptSha256,j.scriptReview!.scriptSha256);assert.equal(j.editorialRepairs,2);assert.equal(j.textApproval,undefined);assert.equal(j.approvedAt,undefined);assert.deepEqual(j.assets,[]);
 for(const s of original.sentences.filter(v=>v.storyId!==gimbe&&!v.text.includes('decennio precedente')))assert.ok(j.script!.sentences.some(v=>JSON.stringify(v)===JSON.stringify(s)));
});
test('bad format does not consume a content repair; the second invalid patch stops persistently',async()=>{
 const j=technicalFlow();j.audit=undefined;j.scriptReview=undefined;let calls=0;
 const run={...ports(j),verifyPair:async(r:TgResearch,s:TgScript)=>{const v=verdicts(j,r,s);v.scriptReview.passed=false;v.scriptReview.clauses[2].form=false;v.scriptReview.clauses[2].reason='Formulazione da correggere';v.scriptReview.issues=['Rilievo locale'];return v;},patch:async()=>{calls++;throw new TgPatchValidationError('headline_0 oltre 82 caratteri');}};
 await produceTg(j,'',run);assert.equal(j.state,'blocked');assert.equal(j.editorialRepairs,0);assert.equal(calls,2);assert.equal(j.editorialRecovery!.invalidPatches,2);assert.equal(j.editorialRecovery!.patchRequests,2);
 await produceTg(j,'',run);assert.equal(calls,2);assert.equal(j.editorialRepairs,0);
});
test('fewer stories cannot breach minimum, Italian majority or turn an unscoped failure into an exclusion',()=>{
 const j=base(),r=composeStoryRecovery(j.product,j.research!,j.script!,gimbe);
 const six=composeStoryRecovery(j.product,r.research,r.script,r.research.stories[0].id);
 const five=composeStoryRecovery(j.product,six.research,six.script,six.research.stories[0].id);
 assert.throws(()=>composeStoryRecovery(j.product,five.research,five.script,five.research.stories[0].id),/prevalenza|richiede/);
 const unknown=classifyEditorialFindings({...j,audit:{...j.audit!,freshness:undefined,checks:undefined,issues:['Incoerenza generale']},scriptReview:undefined});
 assert.equal(unknown[0].kind,'global');
 const notice=editorialBlockNotice(j,classifyEditorialFindings(j),new Date('2026-10-28T08:00:00Z'));
 assert.equal(notice.secondsRemaining,0);assert.equal(notice.recoverable,false);
});

test('source editor preserves complete qualified reserves and never promotes rejected evidence to a reserve',()=>{
 const j=base(),reserve=addReserve(j),pool={...j.research!,stories:[...j.research!.stories,reserve.story],sources:[...j.research!.sources,...reserve.sources]};
 const checks=Object.fromEntries(pool.stories.map(s=>[s.id,pool.selectionReport!.candidates.find(c=>c.id===s.id)!.check!]));
 const accepted=applySourceEditorReview(pool,checks,j.product);const saved=accepted.reservePool!.find(r=>r.story.id===reserve.story.id)!;
 assert.deepEqual(saved.story,reserve.story);assert.deepEqual(saved.sources,reserve.sources);assert.deepEqual(saved.check,reserve.check);
 const rejected=applySourceEditorReview(pool,{...checks,[reserve.story.id]:{...reserve.check,coreSupported:false}},j.product);
 assert.equal(rejected.reservePool!.some(r=>r.story.id===reserve.story.id),false);
});
test('reserves require full records, two actual origins and current corroboration, not a report label',()=>{
 const j=base(),reserve=addReserve(j),state=recoveryState(j);assert.equal(usableReserves(j.research!,state,now).length,1);
 for(const mutate of [()=>{reserve.sources[1].independentGroup=reserve.sources[0].independentGroup;},()=>{reserve.check.coreSupported=false;},()=>{reserve.checkedAt='2026-10-28T06:00:00Z';}]){
  const copy=structuredClone(reserve);mutate();assert.equal(usableReserves(j.research!,state,now).length,0);Object.assign(reserve,copy);
 }
 const notItaly=structuredClone(j.research!);for(const c of notItaly.selectionReport!.candidates)c.check={...c.check!,italyFocus:false,scope:'major-world'};
 assert.throws(()=>composeStoryRecovery(j.product,notItaly,j.script!,gimbe),/prevalenza italiana/);
});
test('a verified reserve replaces only one slot, and the new final snapshot must pass A/B again',async()=>{
 const j=technicalFlow(),reserve=addReserve(j),before=structuredClone(j.script!);let rounds=0,writes=0;
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{rounds++;const v=verdicts(j,r,s);if(rounds===1){v.audit.passed=false;v.audit.issues=[`${gimbe}: stale — fuori finestra`];v.audit.freshness!.issues=[...v.audit.issues];v.audit.freshness!.passed=false;v.audit.freshness!.checks.find(c=>c.storyId===gimbe)!.status='stale';}return v;},writeReplacement:async(r,id)=>{
  writes++;assert.equal(r.stories.length,1);assert.equal(id,reserve.story.id);
  return {sentences:Array.from({length:3},()=>({storyId:id,text:'Questo segmento sintetico verifica soltanto la sostituzione dello slot con dati di prova e origini distinte. Non è una notizia reale e non sarà pubblicato.',sourceIds:reserve.story.sourceIds,speaker:0,mood:'attention',intensity:.5,intent:'explain'})),headline:reserve.story.headline,context:'Contesto esclusivamente sintetico della riserva.',change:'Nuovo sviluppo esclusivamente sintetico.'};
 }});
 assert.equal(j.state,'editorial_ready');assert.equal(writes,1);assert.equal(rounds,2);assert.equal(j.research!.stories.length,8);assert.ok(j.research!.stories.some(s=>s.id===reserve.story.id));
 for(const s of before.sentences.filter(s=>s.storyId!==gimbe))assert.ok(j.script!.sentences.some(v=>JSON.stringify(v)===JSON.stringify(s)));
 assert.equal(j.editorialRecovery!.reserveRequests,1);assert.equal(j.editorialRepairs,1);assert.equal(j.textApproval,undefined);
});
for(const failed of ['A','B'])test(`a final negative ${failed} never becomes editorial_ready when the same finding persists after a patch`,async()=>{
 const j=technicalFlow();j.editorialRepairs=2;
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{const v=verdicts(j,r,s);if(failed==='A'){v.audit.passed=false;v.audit.issues=['sentence_2 non corroborata'];v.audit.checks=[{key:'sentence_2',status:'unsupported',evidence:'Rilievo della fixture',sourceUrls:[]}];}else{v.scriptReview.passed=false;v.scriptReview.issues=['Formula innaturale'];v.scriptReview.clauses[2].form=false;v.scriptReview.clauses[2].reason='Formula innaturale';}return v;},patch:async(r,s)=>applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_2',before:s.sentences[2].text,after:s.sentences[2].text+' Verifica.'}]},j.product,r)});
 assert.equal(j.state,'blocked');assert.equal(j.editorialRepairs,3);assert.equal(j.approvedAt,undefined);assert.deepEqual(j.assets,[]);
});

test('a source-window failure can recover its single slot before paying for the reviewers',async()=>{
 const j=technicalFlow();let checks=0;
 const ids=new Set(j.research!.stories.find(s=>s.id===gimbe)!.sourceIds);for(const s of j.research!.sources)if(ids.has(s.id))s.publishedAt='2026-10-25T00:00:00Z';
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{checks++;assert.equal(r.stories.some(s=>s.id===gimbe),false);return verdicts(j,r,s);}});
 assert.equal(j.state,'editorial_ready');assert.equal(checks,1);assert.equal(j.editorialRepairs,1);
});
test('an invalid patch followed by a valid local correction consumes two requests but only one content repair',async()=>{
 const j=technicalFlow();let checks=0,patches=0;
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{const v=verdicts(j,r,s);if(checks++===0){v.scriptReview.passed=false;v.scriptReview.issues=['Frase locale'];v.scriptReview.clauses[2].form=false;v.scriptReview.clauses[2].reason='Frase locale';}return v;},patch:async(r,s)=>{if(patches++===0)throw new TgPatchValidationError('Titolo troppo lungo');return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_2',before:s.sentences[2].text,after:s.sentences[2].text+' Correzione sintetica.'}]},j.product,r);}});
 assert.equal(j.state,'editorial_ready');assert.equal(j.editorialRepairs,1);assert.equal(j.editorialRecovery!.patchRequests,2);assert.equal(j.editorialRecovery!.invalidPatches,1);
});
test('global impartiality failure blocks the programme without dropping an otherwise recoverable story',async()=>{
 const j=technicalFlow(),original=structuredClone(j.research);let patches=0;
 await produceTg(j,'',{...ports(j),verifyPair:async(r,s)=>{const v=verdicts(j,r,s);v.audit.passed=false;v.audit.issues=['Gimbe fuori finestra'];v.audit.freshness!.checks.find(c=>c.storyId===gimbe)!.status='stale';v.scriptReview.passed=false;v.scriptReview.checks.impartiality=false;v.scriptReview.issues=['Problema generale'];return v;},patch:async()=>{patches++;return forbidden();}});
 assert.equal(j.state,'blocked');assert.equal(patches,0);assert.equal(j.editorialRepairs,0);assert.deepEqual(j.research,original);assert.deepEqual(j.editorialRecovery!.notice!.uncontestedStoryIds,[]);
});

test('recovery request counters and accepted repairs persist separately under the real Mongo lease',
 {skip:process.env.TG_INTEGRATION_TESTS!=='true'},async()=>{
 if(process.env.MONGODB_URI!=='mongodb://127.0.0.1:27018'||!process.env.MONGODB_DB_NAME?.startsWith('conclavia_e2e_'))throw Error('Isolated Mongo required');
 const id=randomBytes(12).toString('hex'),j=technicalFlow();j.id=id;j.attempts=0;j.state='queued';let checks=0,requests=0;
 try{
  await mongoose.connect(process.env.MONGODB_URI,{dbName:process.env.MONGODB_DB_NAME});await TgRunModel.create({...j,_id:id});const claimed=await claimJob(new Date(),id);assert.ok(claimed);
  await produceTg(serializeJob(claimed.run.toObject()),'',{...ports(j),checkpoint:(state,data,detail)=>checkpoint(id,claimed.owner,state,data,detail),verifyPair:async(r,s)=>{const v=verdicts(j,r,s);if(checks++===0){v.scriptReview.passed=false;v.scriptReview.issues=['Rilievo della fixture'];v.scriptReview.clauses[2].form=false;v.scriptReview.clauses[2].reason='Rilievo locale';}return v;},patch:async(r,s)=>{if(requests++===0)throw new TgPatchValidationError('Titolo non valido');return applyEditorialPatch(s,{baseSha256:scriptDigest(s),changes:[{target:'sentence_2',before:s.sentences[2].text,after:s.sentences[2].text+' Corretto.'}]},j.product,r);}});
  const saved=serializeJob(await TgRunModel.findById(id).lean().orFail());assert.equal(saved.state,'editorial_ready');assert.equal(saved.attempts,1);assert.equal(saved.editorialRepairs,1);assert.equal(saved.editorialRecovery!.patchRequests,2);assert.equal(saved.editorialRecovery!.invalidPatches,1);assert.equal(saved.audit!.scriptSha256,saved.scriptReview!.scriptSha256);assert.equal(saved.textApproval,undefined);
 }finally{if(mongoose.connection.readyState===1)await TgRunModel.deleteOne({_id:id});await mongoose.disconnect();}
});

test('the actual patch adapter classifies malformed JSON as format while quota remains a technical stop',async t=>{
 const keys=['OPENAI_API_KEY','PODCAST_AI_ENABLED','PODCAST_OPENAI_MODEL'],old=keys.map(k=>process.env[k]);
 Object.assign(process.env,{OPENAI_API_KEY:'synthetic-fixture-only',PODCAST_AI_ENABLED:'true',PODCAST_OPENAI_MODEL:'fixture-model'});let calls=0,quota=false;
 t.mock.method(globalThis,'fetch',async(_url:unknown,init?:RequestInit)=>{calls++;const body=JSON.parse(String(init?.body));const targets=body.text.format.schema.properties.changes.items.anyOf.map((v:{properties:{target:{enum:string[]}}})=>v.properties.target.enum[0]);assert.deepEqual(targets,['sentence_2']);return quota?Response.json({error:{code:'insufficient_quota',message:'You have no credits remaining'}},{status:429}):Response.json({status:'completed',output:[{content:[{type:'output_text',text:'{invalid-json'}]}]});});
 try{
  const j=base(),run=()=>patchEdition(j.product,j.research!,j.script!,['sentence_2: formulazione locale'],AbortSignal.timeout(1000),j.date);
  await assert.rejects(run(),TgPatchValidationError);assert.equal(calls,1);quota=true;
  await assert.rejects(run(),e=>classifyProviderFailure(e).kind==='credits_exhausted'&&!(e instanceof TgPatchValidationError));assert.equal(calls,2);
 }finally{keys.forEach((key,i)=>old[i]===undefined?delete process.env[key]:process.env[key]=old[i]);}
});
