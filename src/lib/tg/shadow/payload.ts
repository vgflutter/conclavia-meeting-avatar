import {buildSelectionRequest} from '../selection-request';
import {openAiJsonPayload} from '../../podcast/request-metrics';
import type {TgProduct,TgSource} from '../types';
import {encodeCatalog,decodeCatalog,digest} from './compact';
import type {ShadowIndex} from './types';
/** Compare exact wire bytes on the same existing prompt/schema. Does not call an LLM. */
export function compareShadowPayload(product:TgProduct,sources:TgSource[],index:ShadowIndex,at:Date){
 const request=buildSelectionRequest(product,at,'[]',undefined,sources,{target:14,allowPartial:true});
 const baseline=openAiJsonPayload(request,'configured-model-not-invoked');
 const selectionView=sources.map((s,i)=>({...s,id:`s${i}`,evidence:s.evidence.slice(0,550)}));
 const packed=encodeCatalog(selectionView),decoded=decodeCatalog(packed);
 if(digest(decoded)!==digest(selectionView))throw Error('Selection view roundtrip mismatch');
 const refs=new Map(index.articles.filter(a=>a.current).map(a=>[a.ref,a.sourceId]));
 const rows=new Map(sources.map((s,i)=>[s.id,i]));
 const events=index.events.map((e,n)=>[`e${n}`,e.articleRefs.filter(r=>refs.has(r)).map(r=>rows.get(refs.get(r)!)),e.developments.map(d=>d.articleRefs.filter(r=>refs.has(r)).map(r=>rows.get(refs.get(r)!))).filter(g=>g.length)]).filter(e=>(e[1] as number[]).length);
 const original=JSON.stringify(selectionView);
 const compactInput=baseline.input.replace(`<untrusted_source_ledger>${original}</untrusted_source_ledger>`,`<untrusted_source_ledger>${JSON.stringify({catalog:packed,eventColumns:['id','articleRows','developmentRows'],events,relationshipStatus:'shadow-unverified-not-corroboration'})}</untrusted_source_ledger>`);
 if(compactInput===baseline.input)throw Error('Catalog replacement failed');
 const bytes=Buffer.byteLength(JSON.stringify(baseline)),compactBytes=Buffer.byteLength(JSON.stringify({...baseline,input:compactInput}));
 const estimates=(n:number)=>({method:'Illustrative 3–4 HTTP bytes per input token, not tokenizer or provider usage',range:[Math.round(n/4),Math.round(n/3)],actualTokens:null});
 return {samePromptAndOutputSchema:true,baselineWireBytes:bytes,compactWithIndexWireBytes:compactBytes,bytesSaved:bytes-compactBytes,percentSaved:100*(bytes-compactBytes)/bytes,baselineTokenEstimate:estimates(bytes),compactTokenEstimate:estimates(compactBytes),roundtrip:true,comparisonOnly:'New input representation has not been evaluated by an LLM; history=[] and feedback omitted in both variants.'};
}
