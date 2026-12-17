import type {TgProduct,TgResearch,TgSentence} from './types';
import {AMBRA_DAILY_BOOKENDS,usesBriefAlexAudio,type DailyBookendRevision} from './bookend-revision';

/** New output contracts only: archived editions retain copy and media digests. */
export function dailyEditorialQualityEnabled(product:Pick<TgProduct,'productionStandard'|'programme'>,date:string){
 return product.programme==='ma-quindi'||product.productionStandard==='cdaily-v1'&&date>='2026-11-12';
}

/** Approved programme copy, owned by the application rather than the writer. */
export const DAILY_FIXED_OPENING:TgSentence[]=[
 {text:'Ciao, sono Alex.',mood:'agreement',intensity:.5,intent:'acknowledge',storyId:'intro',speaker:0,sourceIds:[]},
 {text:'Questo è Conclavia Daily: le notizie del giorno, spiegate per capire cosa succede e perché ci riguarda.',mood:'curiosity',intensity:.5,intent:'explain',storyId:'intro',speaker:0,sourceIds:[]},
];
export const DAILY_FIXED_CLOSING:TgSentence[]=[
 {text:'Quale notizia vorresti approfondire?',mood:'curiosity',intensity:.5,intent:'question',storyId:'outro',speaker:0,sourceIds:[]},
 {text:'Scrivicelo nei commenti.',mood:'curiosity',intensity:.6,intent:'point-down',gestureWord:'commenti',storyId:'outro',speaker:0,sourceIds:[]},
 {text:'Trovi le fonti su daily.conclavia.me.',mood:'attention',intensity:.45,intent:'explain',storyId:'outro',speaker:0,sourceIds:[]},
 {text:'Grazie di essere stato con noi.',mood:'agreement',intensity:.45,intent:'acknowledge',storyId:'outro',speaker:0,sourceIds:[]},
];
export const BRIEF_DAILY_CLAIM='Le notizie che contano, spiegate bene.';
export const BRIEF_DAILY_OPENING:TgSentence[]=[
 {...DAILY_FIXED_OPENING[0]},
 {...DAILY_FIXED_OPENING[1],text:`Questo è Conclavia Daily. ${BRIEF_DAILY_CLAIM}`},
];
export const BRIEF_DAILY_CLOSING=DAILY_FIXED_CLOSING.slice(0,3);
export const AMBRA_DAILY_OPENING:TgSentence[]=[
 {...BRIEF_DAILY_OPENING[0],text:'Ciao, sono Ambra.'},
 {...BRIEF_DAILY_OPENING[1]},
];
/** Resolve the score by the recorded revision. The old boolean API refers
 * to the original short Alex recording, including on later replay dates. */
export function dailyBookendCopy(revision:DailyBookendRevision|boolean){
 if(revision===AMBRA_DAILY_BOOKENDS)return {opening:AMBRA_DAILY_OPENING,closing:BRIEF_DAILY_CLOSING};
 if(revision===true||revision!==false&&usesBriefAlexAudio(revision))return {opening:BRIEF_DAILY_OPENING,closing:BRIEF_DAILY_CLOSING};
 return {opening:DAILY_FIXED_OPENING,closing:DAILY_FIXED_CLOSING};
}
export function hasDailyFixedBookends(sentences:TgSentence[],revision:DailyBookendRevision|boolean=false){
 const {opening,closing}=dailyBookendCopy(revision);
 const identity=(s:TgSentence)=>JSON.stringify([s.text,s.storyId,s.speaker,s.mood,s.intensity,s.intent,s.gestureWord??null,s.sourceIds]);
 return sentences.length>opening.length+closing.length
  && opening.every((s,i)=>identity(s)===identity(sentences[i]))
  && closing.every((s,i)=>identity(s)===identity(sentences[sentences.length-closing.length+i]));
}

// Bounded Daily overrides: other JSON callers keep the existing low defaults.
export const DAILY_SELECTION_GENERATION={model:'gpt-6.1-sol',reasoningEffort:'low'} as const;
export const DAILY_WRITER_GENERATION={reasoningEffort:'low',verbosity:'medium',timeoutMs:240_000} as const;
/** Explicit overrides for the two calls of the automatic, source-based Daily. */
export const SOURCE_BASED_GENERATION={
 selection:{...DAILY_SELECTION_GENERATION,model:'gpt-6.2-sol'},
 writer:{...DAILY_WRITER_GENERATION,model:'gpt-6.3-astra'},
} as const;
// Keep the transport setting outside the paid shortlist's identity. Only a
// private comparison reusing an identical prompt opts into automatic caching.
export function sourceBasedGeneration(stage:keyof typeof SOURCE_BASED_GENERATION,repeatPrompt=false){
 return {...SOURCE_BASED_GENERATION[stage],...(!repeatPrompt&&{promptCache:'off' as const})};
}
export const DAILY_REVIEW_GENERATION={reasoningEffort:'low',verbosity:'low',timeoutMs:240_000} as const;
export const DAILY_SCRIPT_REVIEW_GENERATION={...DAILY_REVIEW_GENERATION,model:'gpt-6.1-sol'} as const;

/** The source editor fixes this before writing. No labels are inferred here. */
export function editorialContent(research:TgResearch){
 return research.stories.flatMap(story=>story.contentPlan?[{storyId:story.id,...story.contentPlan}]:[]);
}
export const WRITER_CONTENT_CONTRACT=`For stories with contentPlan, compose the account from that structured content, not the selector's article summaries. Claim text identifies the topic; the associated references retain the actual source passages and titles. A generic plan summary must not replace a decisive numerical relationship or legal qualifier found in its cited passage. Preserve the essential meaning with its figures/units/comparators, legal/economic status, conditions, negations and uncertainty; do not recite every accessory statistic. facts may be told directly, even when a verification origin is recorded; statements retain their documented responsible speaker; reconstructions retain their necessary reporting origin. Supporting sources document verification and are not automatically spoken attributions. Use their passages to check and explain the selected content, not to add lateral news. Do not copy article-by-article reporting formulas or replace them with impersonal scaffolding. Existing independent A/B still assess the claims; these labels do not override contrary evidence.`;

/** Select context by its contribution to this event, never by an explanation quota. */
export const DAILY_CONTEXT_POLICY = `Treat listeners as informed general adults, without assuming specialist knowledge. Prioritize context that changes their understanding of this particular development: an essential actor's relevant role, the documented origin of a dispute, the decision or stake at issue, a meaningful comparison, or the limit of what is established. These are possible editorial choices, not a checklist or a required sequence; not every item needs all of them.
Choose context by a removal test: would omitting this passage leave a material misunderstanding about this news, its significance, its actors or its certainty? Give the sourced explanation needed to resolve that gap; brevity is not a reason to omit the actors, object or documented stakes of the event. Do not mistake explaining an obvious everyday concept or a generic textbook rule for useful journalistic context. Explain an unfamiliar term only when understanding this event depends on it, preferably within the account of the concrete situation rather than a detached dictionary aside. Neither more definitions, more words nor more technical detail automatically means better context.
Each passage should contribute a fact, a necessary relationship, a material qualification or a useful narrative function. Remove tautologies, repeated explanations and sentences that only announce significance without supplying information. Brief spoken connectors, expressive phrasing and the registered programme bookends can serve a real narrative function; do not mechanically delete them because they contain no new fact. Replace dispensable explanation with missing indispensable sourced context when available, not with additional commentary or a compulsory recap. If essential context is not supported by the evidence, identify the specific gap for the existing editorial correction rather than inventing it. Do not fabricate causal links, political interpretations or audience consequences to make an item feel important.`;

/** Shared writing criteria, not a story template or a new pipeline stage. */
export const DAILY_NARRATIVE_POLICY = `Write for listening, for curious nonexperts. Alex is a young, friendly, relaxed, credible and expressive host: a prepared person telling listeners what happened and helping them understand it, rather than reading agency dispatches or press releases. Use conversational Italian/English, connected thoughts, everyday diction and varied sentence lengths, without an institutional announcer cadence, influencer patter, artificial emphasis, forced banter or sensationalism.
Research selection rationales and editorial notes are planning material, not independent factual evidence. Ground every spoken detail and explanation in the cited excerpts; do not promote a reason for selecting a story into a causal claim or an opinion presented as fact.
Introduce the concrete event and who or what is affected before institutional reactions or specialist terminology. Develop the documented change, background and consequences that make this event understandable to a general listener. A meaningful before/after comparison or the terms of an agreement can explain more than another declaration of its importance: retain the evidenced units, limits and voluntary/mandatory distinctions. Proposed facts are leads, not an exhaustive outline. Use what happened, why it matters and what may happen next as internal questions, NOT mandatory sections, sentence counts or an ordered checklist. Each story follows its evidence; omit unnecessary names and procedural lists, not the information that explains the actual change. Explain essential jargon in plain words. A consequence or next step belongs only when documented and useful; never invent one, force a prediction, or end every item with an uncertainty formula.
${DAILY_CONTEXT_POLICY}
Give the most consequential, currently relevant and well-supported development appropriate prominence within the edition's configured audience scope. A major international story may lead an Italy edition while preserving the configured audience scope without manufacturing an Italian connection. Usually give the first two or three leading stories more room for useful supported context, while secondary items may be short. The edition clock and word target are indicative resources, not a length to fill or equal story quotas. Finish when the useful verified account is complete. A listener should grasp the event, its documented significance and any concrete consequence, background or next development that genuinely helps; never force all three into each story.
Do not narrate selection, verification or editorial procedure. Avoid stock introductions, repeated cautionary framing and a final summary that merely restates the opening. Transitions can be a direct change of subject. Do not force synonyms, rhetorical questions or different constructions just for variety. Every passage should add a fact, necessary context or a material qualification; consolidate repeated qualifications without deleting their substance. Do not add an evaluative closing about why an item deserves coverage, why its implications are huge or what the audience should follow. State the concrete sourced information instead. Before returning, reread the entire narration as speech: remove redundant ending clauses and audit-language scaffolding, keeping the qualifications themselves at the point where they matter. Reallocate freed words to supported explanation, not commentary or synonyms.
Keep full source provenance in metadata and state established facts directly. Preserve in speech the claimant and qualifications that determine the meaning of allegations, estimates, disputed or provisional figures and interpretations. Retain the documented original attribution through intermediary reports; if the passages do not identify the origin, do not invent it. A reported practical target must not become an unconditional legal prerequisite. State the material qualification where the claim occurs rather than append a generic disclaimer or repeat it at the story's end. Smoothing prose must not turn a reported claim into an established fact.
Preserve the exact ordered text/source/score contract. Acting segments are semantic boundaries, not a number of sentences or narrative steps. Choose the visible attitude of EACH passage as deliberately as its words. Journalistic impartiality concerns claims and attribution; it does not require an emotionally blank presenter. The eight moods describe delivery, not the host's political opinions or confidence in a source:
attention is direct, composed statement of a fact; curiosity is interested explanation of a mechanism, context or meaningful comparison, without requiring a question; empathy is restrained human concern when speaking about people affected or suffering, without judging responsibility; doubt is thoughtful openness about a genuinely unresolved outcome, not disbelief in a verified fact; agreement is warm acknowledgement or shared understanding, not endorsement of an actor; disagreement is composed emphasis on a documented contrast, not taking sides; surprise is a contained response to a genuinely unexpected established development, not routine hype; amusement is lightness only when the actual material supports it, never over suffering.
Do not use attention as a universal synonym for factual accuracy, seriousness or neutrality, or let a separately chosen voice tone replace the visual attitude. An impartial factual broadcast can move naturally between concern, engaged explanation, reflection and composed statement. Keep a mood while the passage retains that attitude; change at a meaningful punctuation boundary when its delivery changes. No required mood count, fixed sequence, topic-to-emotion lookup or theatrical reaction. Intensity controls readable visible involvement, not factual certainty: restraint does not require suppressing every passage to a low intensity. Preserve Alex's youthful warmth and natural engagement. Do not name or schedule physical gestures; the existing planner and measured word alignment own them.
For every new spoken body segment return voice:{tone,pace}, independently of the visual mood. Tone describes vocal colour (engaged, warm, serious, thoughtful, firm, curious or light); pace describes connected phrasing (flowing, measured or brisk). Direct the actual passage: keep a straightforward development moving, give a dense explanation or meaningful contrast room, and convey respectful seriousness or genuine interest where appropriate. A visual attention mood does not require one neutral vocal tone or identical cadence throughout the edition. Retain a direction while it fits and change it at natural semantic/punctuation boundaries when the account needs a different delivery, not by a repeating pattern or topic-based emotion. Do not split every sentence just to add directions. These are non-spoken metadata for the same connected take: no new words, dramatic pauses, artificial speed targets, partisan endorsement, excitement over suffering or theatrical performance. Local text patches preserve the existing voice score; they do not authorize another voice generation or a new delivery pass.`;

/** Map narrative quality onto the existing B fields; factual checks stay exhaustive. */
export const DAILY_NARRATIVE_REVIEW = `Read the complete narration as one broadcast, distinguishing merely correct copy from a clear, engaging account worth hearing through. Independently assess naturalness, clarity, rhythm, repetition, information value and impartiality. Notice repeated information even across consecutive clauses or different wording, items compressed beyond understanding, unexplained indispensable specialist knowledge, press-release phrasing, and forced or missing connections where a listener needs orientation. Do not require a connector between every item. Do not repeat A's factual verification, retrieve sources, impose a template, per-story word counts or demand textbook definitions. Only materially misleading comprehension, a missing essential qualification, serious incoherence, material repetition that obscures the news or partisan presentation can block. Ordinary stylistic preferences, stiff phrases, minor repetition, indicative length and accessory social copy are advisory: suggest a concrete improvement without withholding approval for taste alone. Identify the exact clauses and explain the actual misunderstanding or impartiality problem for a blocking finding. Factual accuracy remains A's responsibility, never approve an unsupported fact on stylistic grounds. Preserve Alex's young, warm, conversational, credible and expressive personality, existing mood/intent score and semantics. Return one concise summary, explicitly confirm all supplied sentences were read, and list only actual problems, separating blocking findings from advisory suggestions. No positive per-clause explanations.`;


export const DAILY_REVIEW_SCOPE = `Judge only the CURRENT supplied narration and score. The ordered story IDs identify coverage, not another version of the facts. Do not infer a missing fact from an absent research document: factual support, source independence, dates and latest updates belong to A, whose verdict you do not receive. Judge referents in the spoken account itself: an entire news item with no intelligible protagonist or event is substantive comprehension, as is literal serialization debris in place of narration; use blocking for that actual defect, not advisory. A title or card outside the narration cannot supply its missing subject. An elliptical segment remains valid when its referent is clear in the surrounding narration. Distinguish this from a preference for a different explanation or a merely hypothetical misreading. Use blocking only with comprehension or impartiality; naturalness, rhythm, repetition and informationValue are advisory criteria. A repetition or omission serious enough to change understanding must be described as comprehension, with its actual consequence.
For a contradiction quote ALL conflicting premises verbatim in passages, not just the ending; never invent a premise or describe text absent from the narration. A hypothetical misreading must be explained as a hypothetical, not asserted as something the host said. The supplied registered opening/closing are programme identity and audience interaction, not additional news claims or editable story text. A future invitation does not itself assert a current event, and formula style alone cannot veto the edition. If they materially contradict the body, identify the actual contradictory body text as well. Read the complete context before alleging ambiguity, preserving the scope, attribution and uncertainty that are already explicit.`;

/** Keep a selector's relevance rationale out of the spoken-facts payload.
 * The complete research remains unchanged for A/B, storage and provenance. */
export function reviewEvidence(research:TgResearch){
 const evidence={...research};delete evidence.selectionReport;delete evidence.reservePool;delete evidence.retrievedContext;delete evidence.dossier;
 return {...evidence,stories:research.stories.map(({facts,contentPlan,...story})=>{void contentPlan;return {...story,proposedFacts:facts};})};
}
export function writingEvidence(research:TgResearch){
 // Operational reports, warnings and reserve dossiers are not spoken evidence.
 const ids=new Set(research.stories.map(s=>s.id));
 const contexts=(research.dossier&&[...new Map(research.dossier.map(d=>[d.retrieval?.id??d.acquisition?.id??JSON.stringify([d.storyId,d.retrievedAt,d.brief,d.sources]),d])).values()].filter(d=>ids.has(d.storyId)).sort((a,b)=>Date.parse(b.retrievedAt??'')-Date.parse(a.retrievedAt??'')).map(d=>({storyId:d.storyId,brief:d.brief,retrievedAt:d.retrievedAt,receiptId:d.retrieval?.id??d.acquisition?.id,sources:d.sources.map(source=>{
  const registered=research.sources.find(s=>s.url===source.url);
  // A source-bound passage remains evidence to assess, never an approved claim.
  // Avoid repeating an identical RSS passage; retain its URL/source binding.
  return {...source,...(registered?{sourceId:registered.id}:{}),...(registered?.evidence===source.evidence?{evidence:undefined}:{}),...(source.title===source.url?{title:undefined}:{})};
 })})))??research.retrievedContext;
 const evidence={sources:research.sources,...(contexts?{retrievedContext:contexts}:{})};
 return {...evidence,stories:research.stories.map(s=>{
  const check=research.selectionReport?.candidates.find(c=>c.id===s.id)?.check;
  return {
  id:s.id,proposedHeadline:s.headline,category:s.category,importance:s.importance,
  sourceIds:s.sourceIds,...(s.evidenceAssessment?{evidenceAssessment:s.evidenceAssessment}:{}),proposedFacts:s.contentPlan?[]:s.facts,
  proposedDevelopment:s.contentPlan?'':s.changedSinceYesterday,
  proposedUncertainty:s.contentPlan?'':s.uncertainty,
  ...(s.contentPlan?{contentPlan:{version:1,references:s.contentPlan.references,
   facts:s.contentPlan.claims.filter(c=>c.kind==='fact'),
   statements:s.contentPlan.claims.filter(c=>c.kind==='statement'),
   reconstructions:s.contentPlan.claims.filter(c=>c.kind==='reconstruction'),
  }}:{}),
  ...(check?{corroboration:{coreSupported:check.coreSupported,coherentSources:check.coherentSources,fresh:check.fresh,reason:check.reason,...(check.sources?{sourceIds:check.sources.map(source=>source.id)}:{})}}:{}),
 };})};
}

/** Contextual judgement shared by the existing source/writer/A/B/patch calls.
 * No numerical tolerance or automatic rounding is computed in application code. */
export const NUMERICAL_EVIDENCE_POLICY=`Retain conflicting numbers and their provenance in the dossier. Assess editorial materiality by context and actual meaning, never by a fixed numerical tolerance. For the same indicator, population, period and unit, prefer an approximate spoken formulation supported by every credible pertinent version when it preserves scale, essential comparisons and meaning. This is faithful synthesis, not a settled exact value or a substantive omission. With that faithful wording, the immaterial residual discrepancy alone must not reject the story, fail A/B or require exact reconciliation; do not narrate the verification dispute unnecessarily. Do not present an unresolved exact value as settled. Never average incompatible values, invent totals, mix measures, hide material contradictions, cross a decisive threshold or lose important conditions or legal qualifications. Exact precision remains necessary when it determines understanding or outcome.`;

/** New Italian editions only. Prior approved reviews keep their policy identity. */
export function disputedNumbersPolicy(product:Pick<TgProduct,'edition'|'productionStandard'>,date:string){
 return product.edition==='it'&&product.productionStandard==='cdaily-v1'&&date>='2026-12-03'
  ?'When a tally lacks reliable support or the sources give irreconcilable figures, omit that tally and tell the verified event using other supported facts. Apply this to narration, titles, summary and cards. Omit attributed versions of the disputed tally, numerical stand-ins and unsupported live caveats such as “the toll remains uncertain”. When sources agree that people died, report the confirmed deaths without a toll where the number is disputed. Keep reliably supported figures, including explicit preliminary releases with their original attribution, period and scope. If a disputed number determines a claim about the outcome or scale, state only what the evidence establishes. Apply the same rule to optional dates and other details: a recent event can be placed in a supported broad timeframe, or an exact day omitted, unless the missing precision changes its meaning. Keep deadlines, qualifications and attributions that change the meaning of the event. Give the reported date or source where needed instead of claiming an unverified state at the time of broadcast.'
  :'';
}

/** Shared by writer and local patch; no new review stage or story-specific rule. */
export const DAILY_DETAIL_RESOLUTION_POLICY = `Separate the corroborated central development from a disputed operational detail. When sources conflict on a nonessential detail, preserve the verified story and omit that detail or state only the uncertainty actually supported by the evidence. Attribution alone does not make a disputed operational claim safe to present as the settled current position. Do not keep defending or reintroducing a contested description, invent a resolution, or discard the whole story solely because that detail is unresolved. If the central event, its current state or essential facts are themselves unverifiable, retain the blocking finding rather than hiding the gap with vague wording.
${NUMERICAL_EVIDENCE_POLICY}
Proposed headlines/facts are selection hypotheses, not verified wording to copy. Read the actual sourced statements and qualifications in the corroboration brief: a generic positive label cannot override its concrete actions, actors, objects, numbers or chronology. Establish the spoken account first. Then derive all accessory fields from that same account, not independently from the proposed headline or facts. Before returning, compare action/actor/object, attribution, date, number, direction of change and uncertainty across speech, headline, summary and card; shortening must not change those relationships. If the precise relationship will not fit, use a narrower supported statement instead of collapsing different operations into one.
Headlines, social summary and information cards must only condense claims in the corresponding spoken text, preserving attribution, dates, units and uncertainty. Do not introduce extra factual definitions, explanations, consequences or operational details in accessory copy. Correct all implicated fields together when speech changes; keep already consistent fields untouched. For a contested nonessential card detail, remove it or replace it with a short fact already supported in the same story's speech. An optional change field may be empty. Never introduce a new fact to fill an accessory field. Existing source bindings, score and unrelated metadata remain locked; final independent A/B still validate the complete corrected copy.`;
