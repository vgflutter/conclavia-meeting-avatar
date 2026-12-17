/** Bounded known-article acquisition; the current Daily profile calls it before web research. */
import 'server-only';
import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {isIP} from 'node:net';
import {createHash,randomUUID} from 'node:crypto';
import {parse,type DefaultTreeAdapterTypes as Html} from 'parse5';
import {publicSourceUrl,independentGroup} from './sources';
import type {TgResearch,TgSource} from './types';
import type {TgEvidenceStory} from './evidence-cache';
export const ARTICLE_LIMITS={perStory:2,total:16,concurrent:4,redirects:2,bytes:2_000_000,timeoutMs:12000,inputCharacters:20000} as const;
export interface ArticleDocument {
 id:string;sourceId:string;requestedUrl:string;canonicalUrl:string;finalUrl:string;headline:string;publisher:string;author:string;publishedAt?:string;modifiedAt?:string;acquiredAt:string;
 htmlSha256:string;textSha256:string;passages:{text:string;startOffset:number;endOffset:number}[];omittedParagraphs:number;
}
export interface ArticleAcquisition {version:1;kind:'http-article';id:string;sourceId:string;requestedUrl:string;canonicalUrl:string;acquiredAt:string;htmlSha256:string;textSha256:string;contentSha256:string}
export interface ArticleAttempt {storyId:string;url:string;startedAt:string;finishedAt:string;elapsedMs:number;requests:number;bytes:number;status?:number;error?:string;receiptId?:string}
type Address={address:string;family:number};
interface ArticleResponse {status:number;location?:string;contentType:string;encoding?:string;body:Buffer}
export interface ArticlePorts {resolve:(hostname:string)=>Promise<Address[]>;open:(url:URL,address:Address,signal:AbortSignal)=>Promise<ArticleResponse>}
const hash=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
export function publicArticleAddress(ip:string){
 if(isIP(ip)===4){const[a,b,c]=ip.split('.').map(Number);return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===2||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);}
 if(isIP(ip)!==6)return false;
 // Normalize compressed/zero-padded forms before rejecting transition,
 // special-purpose and documentation ranges; never follow embedded IPv4.
 const [first,second]=new URL(`https://[${ip}]/`).hostname.slice(1,-1).split(':').map(v=>parseInt(v||'0',16));
 return first>=0x2000&&first<0x4000&&!(first===0x2001&&(second<0x200||second===0xdb8))&&first!==0x2002&&first!==0x3fff;
}
export function knownArticleLeads(sources:TgSource[],factIds:readonly string[]=[]){
 // Prioritize the central fact before choosing one page per publisher. Only
 // reorder this story's existing sources, leaving the ledger and IDs intact.
 const order=new Map([...new Set(factIds)].map((id,index)=>[id,index]));
 const ranked=order.size?[...sources].sort((a,b)=>(order.get(a.id)??order.size)-(order.get(b.id)??order.size)):sources;
 const groups=new Set<string>();
 return ranked.filter(s=>{
  const url=publicSourceUrl(s.url);
  if(!url)return false;
  const group=independentGroup(url);
  if(groups.has(group))return false;
  groups.add(group);
  return true;
 }).slice(0,ARTICLE_LIMITS.perStory);
}
const element=(n:Html.Node):n is Html.Element=>'tagName'in n;
const attr=(n:Html.Element,name:string)=>n.attrs.find(a=>a.name===name)?.value??'';
const children=(n:Html.Node)=>'childNodes'in n?n.childNodes:[];
const nodeText=(n:Html.Node):string=>'value'in n?n.value:children(n).map(nodeText).join(' ');
const plain=(s:string)=>s.replace(/\s+/gu,' ').trim();
const ancestors=(n:Html.Node)=>{const result:Html.Element[]=[];for(let p:Html.ParentNode|null=('parentNode'in n)?n.parentNode:null;p;p=('parentNode'in p)?p.parentNode:null)if(element(p))result.push(p);return result;};
export function extractKnownArticle(html:string,requestedUrl:string){
 if(Buffer.byteLength(html)>ARTICLE_LIMITS.bytes)throw Error('Article byte limit exceeded');
 const tree=parse(html,{sourceCodeLocationInfo:true}),nodes:Html.Element[]=[],stack:{n:Html.Node;depth:number}[]=[{n:tree,depth:0}];let visited=0;
 while(stack.length){const{n,depth}=stack.pop()!;if(++visited>50000||depth>128)throw Error('Article structure limit exceeded');if(element(n))nodes.push(n);for(const c of [...children(n)].reverse())stack.push({n:c,depth:depth+1});}
 const canonical=nodes.find(n=>n.tagName==='link'&&attr(n,'rel').toLowerCase()==='canonical'),url=canonical&&publicSourceUrl(new URL(attr(canonical,'href'),requestedUrl).href);
 if(!url||url!==publicSourceUrl(requestedUrl))throw Error('Missing/different canonical; no article equivalence inferred');
 const metas:Record<string,unknown>[]=[];function walk(v:unknown,depth=0){if(depth>40)return;if(Array.isArray(v))v.forEach(x=>walk(x,depth+1));else if(v&&typeof v==='object'){const d=v as Record<string,unknown>,t=d['@type'];if((Array.isArray(t)?t:[t]).some(x=>['NewsArticle','Article','ReportageNewsArticle'].includes(String(x))))metas.push(d);Object.values(d).forEach(x=>walk(x,depth+1));}}
 for(const n of nodes.filter(n=>n.tagName==='script'&&attr(n,'type').toLowerCase()==='application/ld+json'))try{walk(JSON.parse(nodeText(n)));}catch{/* Unavailable metadata stays absent. */}
 const meta=metas[0]??{};if(meta.isAccessibleForFree===false||meta.isAccessibleForFree==='false')throw Error('Publisher marks protected content; no access bypass');
 const h1=nodes.find(n=>n.tagName==='h1'),main=h1&&ancestors(h1).find(n=>n.tagName==='article')||h1&&ancestors(h1).find(n=>n.tagName==='main');
 const explicit=nodes.find(n=>attr(n,'itemprop').split(/\s+/u).includes('articleBody'));
 const container=explicit??main;if(!container||!h1)throw Error('No identifiable article body and headline');
 const blocked=new Set(['script','style','noscript','aside','nav','footer','form','a','button','template']);
 const paragraphs=nodes.filter(n=>n.tagName==='p'&&ancestors(n).includes(container)&&!ancestors(n).some(a=>blocked.has(a.tagName)||a.tagName==='article'&&main&&a!==main||/paywall|subscri|consent|cookie|newsletter|premium|login|registration|related|recommend|advert/iu.test([attr(a,'class'),attr(a,'id'),attr(a,'role')].join(' ')))).map(n=>({text:plain(nodeText(n)),startOffset:n.sourceCodeLocation?.startOffset??-1,endOffset:n.sourceCodeLocation?.endOffset??-1})).filter(p=>p.text.length>=50&&p.startOffset>=0&&p.endOffset>p.startOffset);
 const unique=[...new Map(paragraphs.map(p=>[p.text,p])).values()];if(unique.reduce((n,p)=>n+p.text.length,0)<180)throw Error('Insufficient accessible article paragraphs');
 let count=0;const passages=unique.filter(p=>{if(count+p.text.length>ARTICLE_LIMITS.inputCharacters)return false;count+=p.text.length;return true;});
 const name=(v:unknown):string=>typeof v==='string'?plain(v):Array.isArray(v)?v.map(name).filter(Boolean).join('; '):v&&typeof v==='object'&&'name'in v?name(v.name):'';
 const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}(?:T.*)?$/u.test(v)&&Number.isFinite(Date.parse(v))?v:undefined;
 return {canonicalUrl:url,headline:typeof meta.headline==='string'?plain(meta.headline):plain(nodeText(h1)),publisher:name(meta.publisher),author:name(meta.author),publishedAt:date(meta.datePublished),modifiedAt:date(meta.dateModified),passages,omittedParagraphs:unique.length-passages.length};
}
const defaults:ArticlePorts={resolve:hostname=>lookup(hostname,{all:true}),open:(url,address,signal)=>new Promise((resolve,reject)=>{
 const req=request(url,{method:'GET',signal,headers:{'User-Agent':'ConclaviaResearch/1.0','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'},lookup:(_host,options,cb)=>{if(typeof options==='object'&&options.all)cb(null,[address]);else cb(null,address.address,address.family);}},res=>{
  const status=res.statusCode??0,contentType=String(res.headers['content-type']??''),location=res.headers.location,encoding=String(res.headers['content-encoding']??'identity');
  if(status!==200||!/^text\/html|^application\/xhtml\+xml/iu.test(contentType)){res.destroy();resolve({status,contentType,location,encoding,body:Buffer.alloc(0)});return;}
  if(Number(res.headers['content-length']??0)>ARTICLE_LIMITS.bytes){res.destroy();reject(Error('Article content-length exceeds limit'));return;}
  let bytes=0;const chunks:Buffer[]=[];res.on('error',reject);res.on('data',(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>ARTICLE_LIMITS.bytes){req.destroy(Error('Article byte limit exceeded'));return;}chunks.push(chunk);});res.on('end',()=>resolve({status,contentType,location,encoding,body:Buffer.concat(chunks)}));
 });req.on('error',reject);req.end();
})};
/** A slot covers DNS and HTTP, including the response body. Queue by the
 * actual destination's publisher family, not an untrusted feed label. */
function articleSlots(){
 const active=new Set<string>(),waiting:{group:string;start:()=>void}[]=[];
 function dispatch(){
  while(active.size<ARTICLE_LIMITS.concurrent){
   const index=waiting.findIndex(job=>!active.has(job.group));
   if(index<0)return;
   const [job]=waiting.splice(index,1);
   active.add(job.group);
   job.start();
  }
 }
 return (group:string)=>new Promise<()=>void>(resolve=>{
  waiting.push({group,start:()=>resolve(()=>{active.delete(group);dispatch();})});
  dispatch();
 });
}

export function articleExcerpt(doc:ArticleDocument){
 return [doc.author,doc.publisher,doc.publishedAt??'',...doc.passages.map(p=>p.text)]
  .reduce((s,p)=>s.length+p.length+1<=1600?s+p+'\n':s,'');
}

export async function retrieveKnownArticles(research:TgResearch,parent:AbortSignal,ports:ArticlePorts=defaults,options:{prioritizeFacts?:boolean;concurrent?:boolean}={}){
 parent.throwIfAborted();
 const leads=research.stories.flatMap(story=>knownArticleLeads(
   research.sources.filter(s=>story.sourceIds.includes(s.id)),
   options.prioritizeFacts?story.facts.flatMap(fact=>fact.sourceIds):undefined,
  ).map(source=>({story,source}))).slice(0,ARTICLE_LIMITS.total);
 const acquire=options.concurrent?articleSlots():undefined;
 const dossier:TgEvidenceStory[]=[],attempts:ArticleAttempt[]=[],artifacts:{document:ArticleDocument;html:string}[]=[];
 async function download({story,source}:typeof leads[number],index:number){
  let current=publicSourceUrl(source.url)!,group=independentGroup(current);
  let release=await acquire?.(group);
  const started=performance.now(),attempt:ArticleAttempt={storyId:story.id,url:source.url,startedAt:new Date().toISOString(),finishedAt:'',elapsedMs:0,requests:0,bytes:0};
  const signal=AbortSignal.any([parent,AbortSignal.timeout(ARTICLE_LIMITS.timeoutMs)]);
  try{
   for(let hop=0;hop<=ARTICLE_LIMITS.redirects;hop++){
    // Release the old slot before waiting for a cross-domain redirect.
    // Opposing redirects must never hold one another's slots.
    if(acquire&&group!==independentGroup(current)){
     release?.();
     group=independentGroup(current);
     release=await acquire(group);
    }
    signal.throwIfAborted();const url=new URL(current),addresses=await new Promise<Address[]>((resolve,reject)=>{const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});ports.resolve(url.hostname).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});
    signal.throwIfAborted();if(!addresses.length||addresses.some(a=>!publicArticleAddress(a.address)))throw Error('Unsafe DNS address rejected');const address=addresses.find(a=>a.family===4)??addresses[0];attempt.requests++;
    const response=await ports.open(url,address,signal);attempt.status=response.status;attempt.bytes+=response.body.length;if(response.body.length>ARTICLE_LIMITS.bytes)throw Error('Article byte limit exceeded');
    if([301,302,303,307,308].includes(response.status)){if(hop===ARTICLE_LIMITS.redirects||!response.location)throw Error('Redirect limit exceeded');const next=publicSourceUrl(new URL(response.location,current).href);if(!next)throw Error('Unsafe redirect target');current=next;continue;}
    if(response.status!==200)throw Error(`Article HTTP ${response.status}; no retry`);if(!/^text\/html|^application\/xhtml\+xml/iu.test(response.contentType)||response.encoding&&response.encoding!=='identity')throw Error('Unsupported article content type/encoding');
    const html=response.body.toString('utf8'),extracted=extractKnownArticle(html,source.url),doc:ArticleDocument={...extracted,id:randomUUID(),sourceId:source.id,requestedUrl:source.url,finalUrl:current,acquiredAt:new Date().toISOString(),htmlSha256:hash(response.body),textSha256:hash(JSON.stringify(extracted.passages))};
    const item:TgEvidenceStory={storyId:story.id,retrievedAt:doc.acquiredAt,brief:JSON.stringify({kind:'dated-article-snapshot-not-a-current-verdict',document:doc}),sources:[{url:doc.canonicalUrl,title:doc.headline,publisher:doc.publisher,publishedAt:doc.publishedAt,independentGroup:source.independentGroup,evidence:articleExcerpt(doc)}],acquisition:{version:1,kind:'http-article',id:doc.id,sourceId:source.id,requestedUrl:doc.requestedUrl,canonicalUrl:doc.canonicalUrl,acquiredAt:doc.acquiredAt,htmlSha256:doc.htmlSha256,textSha256:doc.textSha256,contentSha256:''}};
    item.acquisition!.contentSha256=articleEvidenceDigest(item);dossier[index]=item;artifacts[index]={document:doc,html};attempt.receiptId=doc.id;break;
   }
  }catch(error){parent.throwIfAborted();attempt.error=error instanceof Error?error.message:'Article acquisition failed';}finally{attempt.finishedAt=new Date().toISOString();attempt.elapsedMs=performance.now()-started;attempts[index]=attempt;release?.();}
 }
 if(acquire)await Promise.all(leads.map(download));
 else for(const [index,lead] of leads.entries())await download(lead,index);
 parent.throwIfAborted();
 // Failed pages leave holes. Completion order never decides the evidence order.
 return {dossier:dossier.filter(Boolean),attempts,artifacts:artifacts.filter(Boolean)};
}
export function articleEvidenceDigest(item:TgEvidenceStory){return hash(JSON.stringify({storyId:item.storyId,retrievedAt:item.retrievedAt,brief:item.brief,sources:item.sources,acquisition:item.acquisition?{...item.acquisition,contentSha256:undefined}:undefined}));}
/** Dated factual context only: never a replacement for a live check or A. */
export function acquiredArticleIsIntact(item:TgEvidenceStory,research:TgResearch,now:Date){
 const a=item.acquisition,source=a&&research.sources.find(s=>s.id===a.sourceId),story=research.stories.find(s=>s.id===item.storyId),at=Date.parse(a?.acquiredAt??'');
 return !!(a&&a.version===1&&a.kind==='http-article'&&source&&story?.sourceIds.includes(source.id)&&source.url===a.requestedUrl&&publicSourceUrl(a.requestedUrl)===a.canonicalUrl&&a.canonicalUrl&&item.retrievedAt===a.acquiredAt&&Number.isFinite(at)&&at<=now.getTime()&&/^[a-f0-9]{64}$/u.test(a.htmlSha256)&&/^[a-f0-9]{64}$/u.test(a.textSha256)&&item.sources.length===1&&item.sources[0].url===a.canonicalUrl&&a.contentSha256===articleEvidenceDigest(item));
}
