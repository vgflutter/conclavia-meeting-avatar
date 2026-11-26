import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {buildScriptReviewRequest} from '../../src/lib/tg/agents';
import {scriptDigest} from '../../src/lib/tg/editorial';
import {classifyEditorialFindings} from '../../src/lib/tg/editorial-recovery';
import {sourceReviewContract,applySourceEditorReview,EDITORIAL_CONTENT_FROM,evidenceConflictEnabled,EVIDENCE_CONFLICT_POLICY} from '../../src/lib/tg/selection-review';
import {applyNarrativeRevision,narrativeRevisionRequest,prepareNarrativeRevision,selectiveAttributionEnabled} from '../../src/lib/tg/narrative-revision';
import {dossierReviewReferences,dossierReviewEnabled,scriptReviewIsCurrent,onlyWriterCompletenessFailure,validateScriptReview} from '../../src/lib/tg/script-review';
import {evidenceSourceDigest} from '../../src/lib/tg/evidence-cache';
import {writingEvidence,reviewEvidence,DAILY_DETAIL_RESOLUTION_POLICY,NUMERICAL_EVIDENCE_POLICY} from '../../src/lib/tg/narrative-policy';
import type {TgProduct,TgResearch,TgScript} from '../../src/lib/tg/types';
const f=JSON.parse(readFileSync(new URL('./fixtures/content-contract-20261110.json',import.meta.url),'utf8')) as {date:string;product:TgProduct;research:TgResearch;script:TgScript};
const at=new Date('2026-11-10T05:52:04.136Z');
function verdict(script=f.script,original:TgScript|undefined=f.script){return {reviewedSentenceCount:script.sentences.length,summary:'Confrontate fedeltà alla bozza e completezza sostanziale rispetto alle prove, senza richiedere statistiche accessorie.',findings:[],...(original?{originalScriptSha256:scriptDigest(original),substantialOmissions:[] as {storyId:string;missingInformation:string;reason:string}[]}:{}),dossierChecks:Object.fromEntries(f.research.stories.map(s=>[s.id,{omissions:[] as {missingInformation:string;reason:string;sourceRefs:string[]}[]}]))};}
test('B checks each dossier independently of contentPlan and rejects missing or unscoped receipts',()=>{
 assert.equal(EDITORIAL_CONTENT_FROM,undefined);assert.ok(f.research.stories.every(s=>!s.contentPlan));
 const q=buildScriptReviewRequest(f.product,f.date,f.research,f.script,f.script,{dossierReview:true});assert.ok(q.schema.properties.dossierChecks);assert.equal(q.maxOutputTokens,3000);assert.equal(q.openai.model,'gpt-6.1-sol');
 assert.throws(()=>validateScriptReview({...verdict(),dossierChecks:undefined},f.product,f.date,f.research,f.script,'fixture',at,f.script,{dossierReview:true}),/dossier\/bozza/u);
 const good=validateScriptReview(verdict(),f.product,f.date,f.research,f.script,'fixture',at,f.script,{dossierReview:true});assert.equal(good.passed,true);assert.deepEqual(good.dossierPreservation!.reviewedStoryIds,f.research.stories.map(s=>s.id));
});
test('writer completeness reaches local recovery while a lost draft fact remains a revision regression',()=>{
 const raw=verdict(),id=f.research.stories[0].id,ref=Object.entries(dossierReviewReferences(f.research)).find(([,v])=>v.storyIds.includes(id))![0];
 raw.dossierChecks[id].omissions=[{missingInformation:'La proporzione di entrate permanenti che spiega la copertura futura.',reason:'La misura manca già nella bozza e il solo aggettivo non conserva il confronto sostanziale documentato.',sourceRefs:[ref]}];
 const report=validateScriptReview(raw,f.product,f.date,f.research,f.script,'fixture',at,f.script,{dossierReview:true});assert.equal(report.passed,false);assert.equal(onlyWriterCompletenessFailure(report),true);assert.equal(report.preservation!.substantialOmissions.length,0);
 const findings=classifyEditorialFindings({script:f.script,research:f.research,scriptReview:report});assert.ok(findings.every(f=>f.kind==='local-text'));assert.ok(findings.some(f=>f.storyIds.includes(id)));
 const regression=verdict();regression.substantialOmissions!.push({storyId:id,missingInformation:'La qualifica vincolante delle offerte.',reason:'La bozza la conteneva ma la revisione la perde alterando il grado di impegno.'});
 const rejected=validateScriptReview(regression,f.product,f.date,f.research,f.script,'fixture',at,f.script,{dossierReview:true});assert.equal(rejected.passed,false);assert.equal(onlyWriterCompletenessFailure(rejected),false);
 raw.dossierChecks[id].omissions[0].sourceRefs=['not-a-source'];assert.throws(()=>validateScriptReview(raw,f.product,f.date,f.research,f.script,'fixture',at,f.script,{dossierReview:true}),/prove pertinenti/u);
});
test('sparse editing preserves unselected text and metadata exactly, and accepts no edits',()=>{
 assert.deepEqual(applyNarrativeRevision({edits:[]},f.product,f.research,f.script,{selective:true}),f.script);
 const i=f.script.sentences.findIndex(s=>s.text.includes('Quotidiano Sanità riporta un altro rilievo della Corte:')),line=f.script.sentences[i];assert.ok(i>=0);
 const url=f.research.sources.find(s=>s.publisher==='Quotidiano Sanità')!.url;
 const edit={target:`sentence_${i}`,before:'Quotidiano Sanità riporta un altro rilievo della Corte:',after:'La Corte segnala:',reason:'L’istituzione responsabile resta esplicita; la testata è solo il tramite della stessa valutazione documentata.',evidenceUrls:[url]};
 const s=applyNarrativeRevision({edits:[edit]},f.product,f.research,f.script,{selective:true});assert.equal(s.sentences[i].text,line.text.replace(edit.before,edit.after));const locked=structuredClone(s);locked.sentences[i].text=line.text;assert.deepEqual(locked,f.script);
 assert.ok(narrativeRevisionRequest(f.product,f.research,f.script,{selective:true}).schema.properties.edits);
 assert.throws(()=>applyNarrativeRevision({edits:[{...edit,evidenceUrls:['https://example.org']} ]},f.product,f.research,f.script,{selective:true}),/pertinenti/u);
 assert.throws(()=>applyNarrativeRevision({edits:[edit,edit]},f.product,f.research,f.script,{selective:true}),/sovrapposte/u);
 assert.throws(()=>applyNarrativeRevision({edits:[{...edit,before:'inesistente'}]},f.product,f.research,f.script,{selective:true}),/univoca/u);
});
test('conflicts preserve competing source-bound accounts without automatically preferring an official or newer source',()=>{
 const research=structuredClone(f.research),data=research.dossier!,c=sourceReviewContract(research,{data,sources:data.flatMap(d=>d.sources),webByStory:{}},at,{conflicts:true});
 const decisions=Object.fromEntries(research.stories.map(s=>{const check=research.selectionReport!.candidates.find(c=>c.id===s.id)!.check!;return [s.id,{decision:'admit',scope:check.scope,reason:'',evidenceRefs:check.sourceUrls.map(url=>Number(Object.entries(c.material.references).find(([,r])=>r.url===url)![0])),evidenceConflicts:[] as {fact:string;accounts:{quote:string;ref:number}[];resolution:string;preferredRefs:number[];reason:string}[]}];}));
 const story=research.stories[0],refs=c.material.candidates[0].refs.slice(0,2);assert.equal(refs.length,2);
 const conflict={fact:'Due versioni di una misura da valutare per periodo e provenienza.',accounts:refs.map(ref=>({ref,quote:c.material.references[String(ref)].title})),resolution:'unresolved',preferredRefs:[] as number[],reason:'Le citazioni sono conservate senza inventare una correzione o una precedenza fra gli aggiornamenti.'};decisions[story.id].evidenceConflicts=[conflict];
 const checked=c.validate({checks:decisions}),after=applySourceEditorReview(research,checked.checks,f.product);
 assert.deepEqual(after.stories.map(s=>[s.id,s.importance]),research.stories.map(s=>[s.id,s.importance]));assert.equal(after.stories[0].evidenceAssessment!.conflicts[0].resolution,'unresolved');
 assert.ok(writingEvidence(after).stories[0].evidenceAssessment);assert.equal(evidenceSourceDigest(after,story.id),evidenceSourceDigest(research,story.id));
 conflict.resolution='resolved';conflict.preferredRefs=[refs[1]];assert.deepEqual(c.validate({checks:decisions}).checks[story.id].evidenceAssessment!.conflicts[0].preferredSourceUrls,[c.material.references[String(refs[1])].url]);
 conflict.accounts[0].quote='Un numero mai presente nella fonte';const rejected=c.validate({checks:decisions});assert.equal(rejected.checks[story.id].coreSupported,false);assert.match(rejected.checks[story.id].reason,/Citazione del conflitto assente/u);assert.equal(rejected.checks[research.stories[1].id].coreSupported,true,'A bad quotation must not suppress the valid sibling.');
});

test('pipeline routes a writer completeness failure without undoing the narrative revision',async()=>{
 const {produceTg}=await import('../../src/lib/tg/pipeline');const {freshnessFixture}=await import('./freshness-fixture');
 const {prepareNarrativeRevision}=await import('../../src/lib/tg/narrative-revision');
 const {scriptReviewEvidenceDigest,dossierReviewDigest}=await import('../../src/lib/tg/script-review');
 const original=structuredClone(f.script),candidate=structuredClone(f.script);const line=candidate.sentences.find(s=>s.text.includes('Quotidiano Sanità riporta un altro rilievo della Corte:'))!;line.text=line.text.replace('Quotidiano Sanità riporta un altro rilievo della Corte:','La Corte segnala:');
 const job:import('../../src/lib/tg/types').TgJob={id:'c'.repeat(24),edition:'it',date:f.date,state:'verifying',product:{...f.product,productionMode:'editorial'},research:structuredClone(f.research),script:candidate,narrativeRevision:{...prepareNarrativeRevision(original),status:'applied',outputSha256:scriptDigest(candidate)},assets:[],issues:[],events:[],attempts:1,createdAt:at.toISOString(),updatedAt:at.toISOString(),deliveries:[]};let calls=0;
 const ports:import('../../src/lib/tg/pipeline').TgProductionPorts={now:()=>at,editorialOnly:true,editorialRecovery:true,research:async()=>f.research,write:async()=>assert.fail('No new writer'),verifyPair:async(r,s,original)=>{
  calls++;const raw=verdict(s,original),id=r.stories[0].id,ref=Object.entries(dossierReviewReferences(r)).find(([,v])=>v.storyIds.includes(id))![0];raw.dossierChecks[id].omissions=[{missingInformation:'Un confronto sostanziale già mancante dalla bozza.',reason:'Il rapporto è documentato nel dossier e la lacuna precede l’editing narrativo.',sourceRefs:[ref]}];
  const b=validateScriptReview(raw,job.product,job.date,r,s,'fixture-B',at,original,{dossierReview:true});assert.equal(b.dossierPreservation!.onlyWriterOmissions,true);assert.equal(b.dossierPreservation!.documentedContextSha256,scriptReviewEvidenceDigest(r));assert.equal(b.dossierPreservation!.protocolSha256,dossierReviewDigest());
  return {audit:{passed:true,issues:[],scriptSha256:scriptDigest(s),checkedAt:at.toISOString(),evidence:'Independent synthetic factual verdict for recovery routing.',checkedFacts:s.sentences.length,sources:[],freshness:freshnessFixture(r,s,at)},scriptReview:b};
 },audit:async()=>assert.fail('Pair only'),reviewScript:async()=>assert.fail('Pair only'),voice:async()=>assert.fail('No media'),render:async()=>assert.fail('No media'),checkpoint:async(state,data)=>{Object.assign(job,data,{state});}};
 await produceTg(structuredClone(job),'[]',ports);assert.equal(calls,1);assert.equal(job.narrativeRevision!.status,'applied');assert.deepEqual(job.script,candidate);assert.equal(job.state,'blocked','Without a recovery port the completeness finding must block, never approve.');
});

test('13 November primary 3778 and agency 3788 stay visible to writer and factual review with an unresolved conflict',()=>{
 const sample=JSON.parse(readFileSync(new URL('./fixtures/evidence-discordance-20261113.json',import.meta.url),'utf8')) as {research:TgResearch;product:TgProduct};
 const r=sample.research,c=sourceReviewContract(r,{data:[],sources:[],webByStory:{}},new Date('2026-11-13T05:52:00Z'),{conflicts:true}),refs=Object.entries(c.material.references),government=refs.find(([,v])=>v.url.includes('governo.it'))!,agency=refs.find(([,v])=>v.url.includes('ansa.it'))!,id=r.stories[0].id;
 assert.match(government[1].excerpt!,/3\.778/u);assert.match(agency[1].title,/3\.788/u);
 const wire={checks:{[id]:{decision:'admit',scope:'italy',reason:'',evidenceRefs:[Number(government[0]),Number(agency[0])],evidenceConflicts:[{fact:'Numero provvisorio delle scuole raggiunte dalle minacce nella giornata del 12 novembre.',accounts:[{quote:'Oggi le scuole raggiunte da minacce via e-mail sono state 3.778, secondo i dati provvisori.',ref:Number(government[0])},{quote:agency[1].title,ref:Number(agency[0])}],resolution:'unresolved',preferredRefs:[] as number[],reason:'Le fonti riportano valori incompatibili per lo stesso perimetro; nei passaggi forniti manca una rettifica esplicita che risolva la discordanza.'}]}}};
 const checked=c.validate(wire),after=applySourceEditorReview(r,checked.checks,sample.product),conflict=after.stories[0].evidenceAssessment!.conflicts[0];assert.equal(conflict.resolution,'unresolved');assert.deepEqual(conflict.preferredSourceUrls,[]);
 assert.match(JSON.stringify(writingEvidence(after)),/3\.778/u);assert.match(JSON.stringify(writingEvidence(after)),/3\.788/u);assert.deepEqual(reviewEvidence(after).stories[0].evidenceAssessment,after.stories[0].evidenceAssessment);
 wire.checks[id].evidenceConflicts[0].preferredRefs=[Number(government[0])];const invalid=c.validate(wire).checks[id];assert.equal(invalid.coreSupported,false);assert.match(invalid.reason,/non attestata/u,'An unresolved conflict cannot secretly prefer the official figure.');
});


test('native B outputs preserve the two omission categories without a writer content plan',()=>{
 const raw=JSON.parse(readFileSync(new URL('./fixtures/independent-editorial-live-20261114.json',import.meta.url),'utf8'));
 const bad=structuredClone(f.script);for(const s of bad.sentences)s.text=s.text.replace('circa il trenta per cento delle entrate è permanente','una parte delle entrate è permanente').replace('offerte vincolanti','offerte');
 const writer=validateScriptReview(raw.writerNegative,f.product,f.date,f.research,bad,'gpt-6.1-sol',at,bad,{dossierReview:true});
 assert.equal(writer.passed,false);assert.equal(writer.dossierPreservation!.writerOmissions.length,2);assert.equal(onlyWriterCompletenessFailure(writer),true);assert.deepEqual(writer.preservation!.substantialOmissions,[]);
 const revision=validateScriptReview(raw.revisionNegative,f.product,f.date,f.research,bad,'gpt-6.1-sol',at,f.script,{dossierReview:true});
 assert.equal(revision.passed,false);assert.equal(revision.preservation!.substantialOmissions.length,2);assert.deepEqual(revision.dossierPreservation!.writerOmissions,[]);assert.equal(onlyWriterCompletenessFailure(revision),false);
 const edited=applyNarrativeRevision(raw.healthEdit,f.product,f.research,f.script,{selective:true});
 assert.notEqual(scriptDigest(edited),scriptDigest(f.script));assert.match(edited.sentences.map(s=>s.text).join(' '),/trenta per cento.*2,4 miliardi.*138 milioni.*offerte vincolanti/u);
});

test('independent rollouts are active for new 14 November editions and keep archived contracts',()=>{
 for(const date of ['2026-11-10','2026-11-13']){assert.equal(dossierReviewEnabled(f.product,date),false);assert.equal(evidenceConflictEnabled(f.product,date),false);assert.equal(selectiveAttributionEnabled(f.product,date),false);}
 const world:TgProduct={...f.product,edition:'world',language:'en',editorialProfile:undefined};assert.equal(evidenceConflictEnabled(world,'2026-11-14'),true);assert.equal(dossierReviewEnabled(world,'2026-11-14'),true);assert.equal(selectiveAttributionEnabled(world,'2026-11-14'),true);assert.equal(evidenceConflictEnabled({...f.product,productionStandard:undefined},'2026-11-14'),false);
 assert.equal(dossierReviewEnabled(f.product,'2026-11-14'),true);assert.equal(evidenceConflictEnabled(f.product,'2026-11-14'),true);assert.equal(selectiveAttributionEnabled(f.product,'2026-11-14'),true);assert.equal(EDITORIAL_CONTENT_FROM,undefined);
 assert.ok(buildScriptReviewRequest(f.product,'2026-11-14',f.research,f.script,f.script).schema.properties.dossierChecks);
 assert.ok(!buildScriptReviewRequest(f.product,'2026-11-13',f.research,f.script,f.script).schema.properties.dossierChecks);
 const futureResearch={...f.research,collectedAt:'2026-11-14T05:45:00Z'};
 assert.ok(narrativeRevisionRequest(f.product,futureResearch,f.script).schema.properties.edits);
 assert.ok(narrativeRevisionRequest(f.product,f.research,f.script).schema.properties.passages);
 // Receipt enforcement only: independent factual A remains mandatory.
 const now=new Date('2026-11-14T05:52:00Z'),positive=validateScriptReview(verdict(),f.product,'2026-11-14',f.research,f.script,'fixture',now,f.script);
 const job={product:f.product,date:'2026-11-14',research:f.research,script:f.script,scriptReview:positive,narrativeRevision:{...prepareNarrativeRevision(f.script),status:'applied' as const,outputSha256:scriptDigest(f.script)}};
 assert.equal(scriptReviewIsCurrent(job,now),true);const old=structuredClone(job);delete old.scriptReview.dossierPreservation;assert.equal(scriptReviewIsCurrent(old,now),false,'A cached old B cannot bypass the new dossier check.');
});


test('an unresolved immaterial count does not automatically veto a faithful shared approximation',()=>{
 const sample=JSON.parse(readFileSync(new URL('./fixtures/evidence-discordance-20261113.json',import.meta.url),'utf8')) as {research:TgResearch;product:TgProduct};
 const research=structuredClone(sample.research),story=research.stories[0],official=research.sources.find(s=>s.url.includes('governo.it'))!,agency=research.sources.find(s=>s.url.includes('ansa.it'))!;
 story.evidenceAssessment={version:1,conflicts:[{fact:'Scuole raggiunte dalle minacce nella stessa giornata.',accounts:[{text:'3.778 scuole, secondo i dati provvisori.',sourceUrls:[official.url]},{text:'3.788 scuole',sourceUrls:[agency.url]}],resolution:'unresolved',preferredSourceUrls:[],reason:'I due conteggi restano discordanti e la formulazione comune non sceglie quale sia esatto.'}]};
 const script=structuredClone(f.script),template=script.sentences.find(s=>s.storyId!=='intro'&&s.storyId!=='outro')!;
 const text='Quasi 3.800 scuole hanno ricevuto minacce di bomba.';
 script.sentences=[...script.sentences.filter(s=>s.storyId==='intro'),{...template,storyId:story.id,text,sourceIds:[...story.sourceIds]},...script.sentences.filter(s=>s.storyId==='outro')];
 script.title='Minacce alle scuole';script.description=text;script.cards=[{storyId:story.id,context:text,change:''}];script.headlines=[{storyId:story.id,title:script.title}];
 const request=buildScriptReviewRequest(sample.product,'2026-11-14',research,script,script);
 assert.ok(request.instructions.includes(NUMERICAL_EVIDENCE_POLICY));assert.ok(EVIDENCE_CONFLICT_POLICY.includes(NUMERICAL_EVIDENCE_POLICY));assert.ok(DAILY_DETAIL_RESOLUTION_POLICY.includes(NUMERICAL_EVIDENCE_POLICY));
 const input=JSON.parse(request.input);assert.equal(input.script.sentences.find((s:{storyId:string})=>s.storyId===story.id).text,text);assert.match(JSON.stringify(input.evidenceAssessments),/3\.778/u);assert.match(JSON.stringify(input.evidenceAssessments),/3\.788/u);
 // Controlled semantic judgement: proves transport/validator behaviour, not a new LLM verdict.
 const raw={reviewedSentenceCount:script.sentences.length,summary:'La formulazione approssimata conserva ordine di grandezza e significato; entrambe le versioni rimangono nel dossier.',findings:[],originalScriptSha256:scriptDigest(script),substantialOmissions:[],dossierChecks:{[story.id]:{omissions:[]}}};
 const report=validateScriptReview(raw,sample.product,'2026-11-14',research,script,'offline-fixture',at,script);
 assert.equal(report.passed,true);assert.deepEqual(report.dossierPreservation!.writerOmissions,[]);assert.equal(story.evidenceAssessment.conflicts[0].resolution,'unresolved');assert.deepEqual(story.evidenceAssessment.conflicts[0].preferredSourceUrls,[]);
});
