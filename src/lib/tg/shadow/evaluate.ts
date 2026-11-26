import type {TgSource} from '../types';
import {buildShadowIndex} from './index';
export interface ShadowPairLabel {a:string;b:string;expected:'same-event'|'same-development'|'new-development'|'thematically-related'|'uncertain'|'different-event'}
export interface ShadowFixture {name:string;date:string;split:'development'|'evaluation';synthetic:boolean;categories:string[];articles:TgSource[];pairs:ShadowPairLabel[];provenance:string}
/** Labels are consumed here only, never by the grouper. Pair metrics, not a population estimate. */
export function evaluateFixture(fixture:ShadowFixture){
 const index=buildShadowIndex(fixture.articles),ref=new Map(index.articles.map(a=>[a.sourceId,a.ref]));
 const results=fixture.pairs.map(label=>{
  const a=ref.get(label.a),b=ref.get(label.b);if(!a||!b)throw Error('Fixture label source missing');
  const relation=index.relations.find(r=>[r.left,r.right].includes(a)&&[r.left,r.right].includes(b));
  const expectedEvent=['same-event','same-development','new-development'].includes(label.expected);
  const mergedEvent=index.events.some(e=>e.articleRefs.includes(a)&&e.articleRefs.includes(b));
  const mergedDevelopment=index.events.some(e=>e.developments.some(d=>d.articleRefs.includes(a)&&d.articleRefs.includes(b)));
  return {...label,predicted:relation?.kind??'no-link',rule:relation?.rule??'no-identity',falseEventMerge:mergedEvent&&!expectedEvent,missedEventLink:!mergedEvent&&expectedEvent,falseDevelopmentMerge:mergedDevelopment&&label.expected!=='same-development',missedSameDevelopment:!mergedDevelopment&&label.expected==='same-development',missedNewDevelopment:relation?.kind!=='new-development'&&label.expected==='new-development'};
 });
 return {name:fixture.name,date:fixture.date,split:fixture.split,synthetic:fixture.synthetic,categories:fixture.categories,provenance:fixture.provenance,articles:fixture.articles.length,labeledPairs:results.length,expectedEventLinks:results.filter(r=>['same-event','same-development','new-development'].includes(r.expected)).length,expectedNonEventPairs:results.filter(r=>!['same-event','same-development','new-development'].includes(r.expected)).length,falseEventMerges:results.filter(r=>r.falseEventMerge).length,missedEventLinks:results.filter(r=>r.missedEventLink).length,falseDevelopmentMerges:results.filter(r=>r.falseDevelopmentMerge).length,missedSameDevelopments:results.filter(r=>r.missedSameDevelopment).length,missedNewDevelopments:results.filter(r=>r.missedNewDevelopment).length,articlesLost:fixture.articles.filter(a=>!ref.has(a.id)).length,results};
}
