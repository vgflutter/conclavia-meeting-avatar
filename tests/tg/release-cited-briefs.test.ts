import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewFixture} from './fixtures';
import {completeAuditEvidence,evidenceContentDigest,evidenceSourceDigest,evidenceView,retainReleaseCitations,verificationEvidenceIsCurrent,type TgAuditEvidence,type TgEvidenceStory} from '../../src/lib/tg/evidence-cache';
import {auditTargets,scriptDigest,validateAudit} from '../../src/lib/tg/editorial';
import {auditCitationScopes} from '../../src/lib/tg/audit-context';
import {researchDigest} from '../../src/lib/tg/freshness';

const now=new Date('2026-12-12T14:00:00Z'),oldAt='2026-12-12T08:00:00Z',baseline=Date.parse('2026-12-12T08:10:00Z');
function fixture(){
 const job=reviewFixture(now),research=job.research!,script=job.script!,storyId=research.stories[0].id;
 research.stories=research.stories.filter(story=>story.id===storyId);
 research.sources=research.sources.filter(source=>research.stories[0].sourceIds.includes(source.id));
 script.sentences=script.sentences.filter(sentence=>sentence.storyId===storyId);script.headlines=script.headlines?.filter(headline=>headline.storyId===storyId);script.cards=script.cards?.filter(card=>card.storyId===storyId);
 const url=research.sources[0].url,currentUrl='https://www.rainews.it/synthetic-current';
 const sign=(entry:TgEvidenceStory,id:string)=>{
  const rawOutput=[{type:'web_search_call',action:{sources:entry.sources.map(source=>({url:source.url,title:source.title}))}}];
  entry.retrieval={version:1,id,query:'Synthetic exact source lookup',model:'offline-model',policySha256:'offline-policy',sourceSha256:evidenceSourceDigest(research,storyId),sourceCandidates:research.sources,rawOutput,contentSha256:evidenceContentDigest(entry,rawOutput)};
  return entry;
 };
 const old=sign({storyId,brief:`Synthetic dated report: 50 coalition votes plus eight external votes. [Original](${url})`,sources:[{url,title:'Synthetic dated source',evidence:''}],retrievedAt:oldAt},'original-receipt');
 const latest=sign({storyId,brief:'Synthetic current lookup does not reproduce the old detailed vote split.',sources:[{url:currentUrl,title:'Synthetic fresh source'}],retrievedAt:now.toISOString(),latestSourceUrls:[currentUrl]},'current-receipt');
 research.dossier=[old];
 const current:TgAuditEvidence={data:[latest],sources:latest.sources,webByStory:{[storyId]:[currentUrl]},verification:{version:1,checkedAt:now.toISOString(),researchSha256:researchDigest(research),scriptSha256:scriptDigest(script)}};
 const citations=new Map([[storyId,new Set([url])]]);
 return{research,script,storyId,url,currentUrl,old,latest,current,citations,sign};
}
type DatedBrief={brief:string;retrievedAt:string;receiptId:string;receiptSha256:string;sourceUrls:string[];verbatim:boolean;freshnessEvidence:boolean;independentConfirmation:boolean};
type ReleaseView={currentCheck:unknown;priorCitedBriefs?:DatedBrief[];priorCitedPassages?:unknown[]};

test('release retains the cited intact dated brief separately when its quote field is empty',()=>{
 const f=fixture(),before=JSON.stringify(f),kept=retainReleaseCitations(f.current,[f.old],f.citations,baseline,f.research),view=kept.data[0].brief as ReleaseView;
 assert.equal(view.currentCheck,f.latest.brief);assert.equal(view.priorCitedPassages,undefined);assert.equal(view.priorCitedBriefs!.length,1);
 assert.deepEqual(view.priorCitedBriefs![0],{brief:f.old.brief,retrievedAt:oldAt,receiptId:'original-receipt',receiptSha256:f.old.retrieval!.contentSha256,sourceUrls:[f.url],verbatim:false,freshnessEvidence:false,independentConfirmation:false});
 assert.equal(kept.data[0].sources.find(source=>source.url===f.url)!.evidence,'','A retrieval summary is never rewritten as a verbatim quote');
 assert.equal(JSON.stringify(f),before);assert.equal('passed'in kept,false);assert.ok(JSON.stringify(evidenceView(kept.data)).includes('priorCitedBriefs'));
});

test('expired historical proof is release-only context and never becomes fresh or a second independent origin',()=>{
 const f=fixture(),ordinary=completeAuditEvidence(f.research,f.current,now);assert.strictEqual(ordinary.data[0],f.latest,'Expired old retrieval stays outside ordinary current evidence');
 const kept=retainReleaseCitations(ordinary,[f.old],f.citations,baseline,f.research);
 assert.deepEqual(kept.verification,f.current.verification);assert.equal(kept.data[0].retrievedAt,now.toISOString());
 assert.deepEqual(kept.data[0].latestSourceUrls,[f.currentUrl]);assert.deepEqual(kept.webByStory,f.current.webByStory);assert.equal(kept.webByStory[f.storyId].includes(f.url),false);
 assert.equal(verificationEvidenceIsCurrent(kept,f.research,f.script,now),true,'Currentness belongs to the new lookup, not the historical brief');
 assert.equal((kept.data[0].brief as ReleaseView).priorCitedBriefs![0].retrievedAt,oldAt);
 assert.equal(verificationEvidenceIsCurrent(kept,f.research,f.script,new Date(+now+2*60*60_000)),false,'Old context cannot renew an expired current check');
});

test('the most recent qualifying original receipt is retained once, without sending every historical brief again',()=>{
 const f=fixture(),later=f.sign({...structuredClone(f.old),brief:'Synthetic later dated report retaining the original detail.',retrievedAt:'2026-12-12T08:05:00Z'},'later-original');
 const kept=retainReleaseCitations(f.current,[f.old,later,structuredClone(later),f.old],f.citations,baseline,f.research),briefs=(kept.data[0].brief as ReleaseView).priorCitedBriefs!;
 assert.equal(briefs.length,1);assert.equal(briefs[0].receiptId,'later-original');assert.equal(briefs[0].brief,later.brief);assert.equal(kept.data[0].sources.filter(source=>source.url===f.url).length,1);
});

test('digest, story, baseline URL, original clock and provider-observed source binding are required',()=>{
 const cases=['digest','story','baseline-url','late-clock','unobserved','no-receipt','empty-brief'] as const;
 for(const fault of cases){
  const f=fixture(),old=structuredClone(f.old);
  if(fault==='digest')old.brief='Altered without updating its original receipt';
  if(fault==='story')old.storyId='another-story';
  if(fault==='baseline-url')f.citations.set(f.storyId,new Set(['https://www.ansa.it/another-event']));
  if(fault==='late-clock')old.retrievedAt='2026-12-12T08:11:00Z';
  if(fault==='unobserved'){old.retrieval!.rawOutput=[];old.retrieval!.contentSha256=evidenceContentDigest(old,[]);}
  if(fault==='no-receipt')delete old.retrieval;
  if(fault==='empty-brief'){old.brief=' ';old.retrieval!.contentSha256=evidenceContentDigest(old,old.retrieval!.rawOutput);}
  const kept=retainReleaseCitations(f.current,[old],f.citations,baseline,f.research);assert.strictEqual(kept.data[0],f.latest,fault);
 }
});

test('existing verbatim quote evidence keeps its established representation without a redundant prior brief',()=>{
 const f=fixture(),old=structuredClone(f.old);old.sources[0].evidence='Synthetic exact source passage already preserved as a quote.';f.sign(old,'quoted-original');
 const view=retainReleaseCitations(f.current,[old],f.citations,baseline,f.research).data[0].brief as ReleaseView;
 assert.equal(view.priorCitedBriefs,undefined);assert.equal(view.priorCitedPassages!.length,1);
});

test('a new documented contradiction remains visible and its factual negative still blocks despite the old brief',()=>{
 const f=fixture();f.latest.brief='Synthetic new primary correction explicitly contradicts the earlier detailed count.';f.sign(f.latest,'current-contradiction');
 const kept=retainReleaseCitations(f.current,[f.old],f.citations,baseline,f.research),view=kept.data[0].brief as ReleaseView;
 assert.equal(view.currentCheck,f.latest.brief);assert.equal(view.priorCitedBriefs!.length,1);assert.deepEqual(kept.webByStory,f.current.webByStory);
 const scopes=auditCitationScopes(f.research,f.script,kept),checks=Object.fromEntries(auditTargets(f.script).map(target=>[target.key,{status:'supported',evidence:'Synthetic scoped check only.',sourceUrls:target.factual?[scopes[target.key][0]]:[]}]));
 checks.sentence_0={status:'unsupported',evidence:'The newer observed primary source explicitly contradicts this exact asserted detail.',sourceUrls:[f.currentUrl]};
 const audit=validateAudit({issues:[],checks},f.script,[...f.research.sources,...kept.sources],now,scopes);
 assert.equal(audit.passed,false);assert.equal(audit.checks!.find(check=>check.key==='sentence_0')!.status,'unsupported');assert.ok(audit.issues.length>0);
});
