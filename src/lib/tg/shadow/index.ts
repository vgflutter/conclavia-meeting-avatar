import {digest,assertJson} from './compact';
import type {TgSource} from '../types';
import type {ShadowIndex,ShadowArticle,ShadowRelation} from './types';
const norm=(s:string)=>s.replace(/&#(?:x([0-9a-f]+)|(\d+));/giu,(_,hex,dec)=>String.fromCodePoint(parseInt(hex??dec,hex?16:10))).replace(/&(?:quot|apos);/gu,' ').replace(/&amp;/gu,'&').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9/]+/gu,' ').trim();
const stop=new Set('oggi ieri domani nuovo nuova nuovi nuove prima primo ultime ultimi notizie news video foto anno anni ore dopo tutti tutte questo questa quella quello della delle degli dello alla alle allo dagli nelle nella negli sono come anche contro senza sulla dalle nei dei del nel che con per una uno gli il lo la le da di in un e a the and with from today new'.split(' '));
const words=(s:string)=>new Set(norm(s).split(' ').filter(w=>w.length>2&&!stop.has(w)));
const intersection=(a:Set<string>,b:Set<string>)=>[...a].filter(x=>b.has(x));
interface Features {keys:string[];family:string;phase:string;phaseOrder:number;claim:string;numbers:string[];terms:Set<string>;anchors:Set<string>;topic:string}
const actions:[RegExp,string,string,number][]=[
 [/non rispond|facolta di non rispond/iu,'judicial','refusal-to-answer',4],
 [/richiest[aoe].{0,70}(?:arrest|domiciliar|carcer)|chied\w*.{0,70}(?:arrest|domiciliar)|chiest\w*.{0,70}(?:arrest|domiciliar)/iu,'judicial','custody-request',1],
 [/dispost\w*.{0,50}(?:arrest|domiciliar)|convalid\w*.{0,40}(?:arrest|fermo)/iu,'judicial','custody-ordered',5],
 [/udienza|interrogatorio|davanti al gip/iu,'judicial','hearing',3],
 [/approvat\w*|adottat\w*|approved|adopted/iu,'decision','approved',3],
 [/annullat\w*|revocat\w*|cancelled|revoked/iu,'decision','revoked',4],
 [/propost\w*|propon\w*|proposal|proposed/iu,'decision','proposed',1],
 [/risultat\w*.{0,30}definitiv|final results/iu,'election','final-result',4],
 [/affluenza|turnout/iu,'election','turnout',2],
 [/seggi aperti|urne aperte|al voto|polls open/iu,'election','polls-open',1],
 [/esodo volontario|esodi volontari|uscit\w* volontari|voluntary exit/iu,'employment','voluntary-exit',1],
 [/licenziament|licenzia|layoffs/iu,'employment','layoffs',2],
 [/orario|probabili formazioni|dove vederla/iu,'sport','preview',1],
 [/vince|vittoria|ha battuto|defeated/iu,'sport','result',2],
 [/studio|trial|rapporto|bollettino|report/iu,'document','publication',1],
];
function features(source:TgSource):Features{
 const text=`${source.title}. ${source.evidence}`,normalized=norm(text),title=norm(source.title),keys:string[]=[];
 const issuer=text.match(/\b(?:Tribunale|Comune|Regione|Ministero|Court|Municipality)\s+(?:di|of)\s+([A-Z][\p{Ll}]+(?:\s+[A-Z][\p{Ll}]+)*)/u)?.[1];
 // Explicit document/case identity is required. No matching on a person's name alone.
 if(issuer)for(const match of text.matchAll(/\b(procedimento|sentenza|delibera|decreto|protocollo|ordinanza|case|docket)\s+(?:n(?:umero)?\.?\s*)?([0-9]{1,8}[/-][0-9]{2,4})\b/giu))keys.push(`document:${norm(issuer)}:${norm(match[1])}:${match[2]}`);
 for(const match of text.matchAll(/\b(?:[Ss]tudio|[Tt]rial|[Ss]tudy)\s+([A-Z][A-Za-z0-9]{2,}(?:-[A-Z0-9]+)*-[A-Z]?\d{2,})\b/gu))keys.push(`trial:${match[1].toLowerCase()}`);
 if(issuer)for(const match of text.matchAll(/\b(?:[Rr]apporto|[Rr]eport|[Bb]ollettino)\s+([A-Z][A-Za-z]{2,}(?:\s+[A-Z][A-Za-z]{2,})?)\s+(20\d{2})\b/gu))keys.push(`report:${norm(issuer)}:${norm(match[1])}:${match[2]}`);
 // Opponents and explicit calendar date define a fixture; a recurring TV template does not.
 const match=source.title.match(/\b([\p{L}][\p{L}']{2,}(?:\s+[\p{L}][\p{L}']{2,})?)\s*[-–]\s*([\p{L}][\p{L}']{2,})\b/u);
 const date=normalized.match(/\b(20\d{2})[ /](\d{1,2})[ /](\d{1,2})\b/u);
 if(match&&date&&/partita|calcio|serie a|match|formazioni|gol/iu.test(text))keys.push(`match:${[norm(match[1]),norm(match[2])].sort().join(':')}:${date.slice(1).join('-')}`);
 const predicate=title||norm(source.evidence.split(/[.!?]/u)[0]);
 const action=/\b(?:non|potrebbe|sarebbe|would|might)\b/u.test(predicate)&&!/non rispond/u.test(predicate)?undefined:actions.find(([pattern])=>pattern.test(predicate));
 const anchors=new Set([...text.matchAll(/\b(?:[A-Z][\p{Ll}]{2,}(?:\s+[A-Z][\p{Ll}]{2,})*|[A-Z]{2,})\b/gu)].flatMap(m=>norm(m[0]).split(' ')).filter(w=>!stop.has(w)&&!['italia','italiano','italiana','italiani','europa','europe','roma','milano','governo','presidente','ministro','ottobre','novembre','martedi','mercoledi','secondo'].includes(w)));
 const topic=/meteo|pioggia|temporale|weather/u.test(title)?'weather':/oroscopo|zodiaco|astrology/u.test(title)?'astrology':action?.[1]??'';
 // Exact attributed text is document identity, not a fuzzy similarity threshold.
 if(!keys.length&&norm(text).length>=140&&words(text).size>=12)keys.push(`verbatim:${digest(norm(text)).slice(0,24)}`);
 return {keys:[...new Set(keys)].sort(),family:action?.[1]??'',phase:action?.[2]??'',phaseOrder:action?.[3]??0,claim:norm(`${source.title}. ${source.evidence}`),numbers:[...normalized.matchAll(/\b\d+(?:[ /]\d+)*\b/gu)].map(m=>m[0]).sort(),terms:words(text),anchors,topic};
}
function classify(a:ShadowArticle,b:ShadowArticle,x:Features,y:Features):ShadowRelation|undefined{
 const base={left:a.ref,right:b.ref,identityKeys:x.keys.filter(k=>y.keys.includes(k))};
 const shared=intersection(x.terms,y.terms),anchors=intersection(x.anchors,y.anchors);
 if(base.identityKeys.length){
  const mixed=x.keys.length>1||y.keys.length>1;
  if(mixed)return {...base,kind:'same-event',rule:'shared-explicit-identity-multiple-developments-preserved'};
  if(x.claim===y.claim)return {...base,kind:'same-development',rule:'explicit-identity-and-identical-attributed-claim'};
  if(x.phase&&y.phase&&x.family===y.family&&x.phase!==y.phase){
   if(x.family==='employment')return {...base,kind:'same-event',rule:'material-qualification-conflict',conflict:true};
   // A change of procedural state is observable; article timestamps alone never establish novelty.
   const newer=x.phaseOrder!==y.phaseOrder?(x.phaseOrder>y.phaseOrder?a.ref:b.ref):undefined;
   if(newer)return {...base,kind:'new-development',rule:'explicit-identity-and-material-state-transition-unverified',newer};
  }
  return {...base,kind:'same-event',rule:'explicit-identity-with-different-or-unresolved-claims',...(JSON.stringify(x.numbers)!==JSON.stringify(y.numbers)?{conflict:true}:{})};
 }
 if(x.keys.some(k=>!k.startsWith('verbatim:'))&&y.keys.some(k=>!k.startsWith('verbatim:'))&&shared.length>=2)return {...base,kind:'thematically-related',rule:'distinct-explicit-episode-identities'};
 if(x.topic&&y.topic&&x.topic!==y.topic&&shared.length>=2)return {...base,kind:'thematically-related',rule:'incompatible-event-types-no-merge'};
 if(anchors.length&&shared.length>=3||anchors.length>=2&&shared.length>=2)return {...base,kind:'uncertain',rule:'shared-actors-or-language-without-episode-identity'};
 if(x.topic&&x.topic===y.topic&&shared.length>=4)return {...base,kind:'thematically-related',rule:'shared-topic-only-no-merge'};
 return undefined;
}
/** Pure offline index. Never drops articles, ranks importance or authorizes publication. */
export function buildShadowIndex(current:readonly TgSource[],previous:readonly TgSource[]=[]):ShadowIndex{
 assertJson(current);assertJson(previous);
 if(new Set(current.map(s=>s.id)).size!==current.length)throw Error('Duplicate current source IDs');
 const articles:ShadowArticle[]=[];
 for(const [list,isCurrent] of [[previous,false],[current,true]] as const)for(const source of list){
  for(const key of ['id','title','evidence','url','publisher','independentGroup','publishedAt'] as const)if(typeof source[key]!=='string')throw Error(`Invalid article ${key}`);
  const sha256=digest(source),ref=`a_${sha256.slice(0,24)}`,existing=articles.find(a=>a.ref===ref);
  if(existing){existing.current||=isCurrent;existing.previouslySeen||=!isCurrent;continue;}articles.push({ref,sourceId:source.id,sha256,current:isCurrent,previouslySeen:!isCurrent,source:structuredClone(source)});
 }
 articles.sort((a,b)=>a.ref.localeCompare(b.ref));
 const f=articles.map(a=>features(a.source)),relations:ShadowRelation[]=[];
 for(let i=0;i<articles.length;i++)for(let j=i+1;j<articles.length;j++){const r=classify(articles[i],articles[j],f[i],f[j]);if(r)relations.push(r);}
 const byIdentity=new Map<string,string[]>();
 articles.forEach((a,i)=>{for(const key of f[i].keys.length?f[i].keys:[`unresolved:${a.ref}`])byIdentity.set(key,[...(byIdentity.get(key)??[]),a.ref]);});
 const pair=new Map(relations.map(r=>[[r.left,r.right].sort().join('|'),r.kind]));
 const byRef=new Map(articles.map(a=>[a.ref,a]));
 const events=[...byIdentity].sort(([a],[b])=>a.localeCompare(b)).map(([identityKey,refs])=>{
  const groups:string[][]=[];
  for(const ref of refs){const compatible=groups.find(g=>g.every(other=>pair.get([ref,other].sort().join('|'))==='same-development'));if(compatible)compatible.push(ref);else groups.push([ref]);}
  const id=`e_${digest(identityKey).slice(0,20)}`;
  return {id,identityKey,articleRefs:refs,developments:groups.map(g=>({id:`d_${digest({id,claim:f[articles.findIndex(a=>a.ref===g[0])].claim}).slice(0,20)}`,articleRefs:g,previouslyKnown:g.some(ref=>byRef.get(ref)!.previouslySeen)})),declaredOrigins:[...new Set(refs.map(ref=>byRef.get(ref)!.source.independentGroup))].sort(),importance:null};
 });
 return {version:1,algorithm:'conservative-identities-v1',catalogSha256:digest(current),articles,events,relations};
}
