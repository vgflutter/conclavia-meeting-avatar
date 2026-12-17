import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import {execFile} from 'node:child_process';
import {recordSelectionArtifact,selectionArtifactsEnabled} from '../podcast/provider-telemetry';
import type { TgEdition, TgSource } from './types';
export const TG_FEEDS = [
  { id: 'ansa', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/topnews/topnews_rss.xml' },
  { id: 'rai', name: 'Rai News', group: 'rai', edition: 'it', url: 'https://www.rainews.it/rss/tutti' },
  { id: 'euronews-it', name: 'Euronews Italia', group: 'euronews', edition: 'it', url: 'https://it.euronews.com/rss' },
  { id: 'adnkronos', name: 'Adnkronos', group: 'adnkronos', edition: 'it', url: 'https://www.adnkronos.com/RSS_PrimaPagina.xml' },
  { id: 'agi', name: 'AGI', group: 'agi', edition: 'it', url: 'https://www.agi.it/cronaca/rss.xml' },
  { id: 'sole24ore-it', name: 'Il Sole 24 Ore', group: 'ilsole24ore.com', edition: 'it', url: 'https://www.ilsole24ore.com/rss/italia.xml' },
  { id: 'istat', name: 'Istat', group: 'istat.it', edition: 'it', url: 'https://www.istat.it/feed/' },
  // Verified against publisher endpoints on 25 October. ANSA channels remain
  // ONE origin; additional feeds increase coverage, never independence counts.
  { id: 'ansa-home', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/ansait_rss.xml' },
  { id: 'ansa-cronaca', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/cronaca/cronaca_rss.xml' },
  { id: 'ansa-politica', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/politica/politica_rss.xml' },
  { id: 'ansa-economia', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/economia/economia_rss.xml' },
  { id: 'ansa-scienza', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/canale_scienza_tecnica/notizie/scienzaetecnica_rss.xml' },
  { id: 'ansa-salute', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/canale_saluteebenessere/notizie/saluteebenessere_rss.xml' },
  { id: 'ansa-tecnologia', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/canale_tecnologia/notizie/tecnologia_rss.xml' },
  { id: 'repubblica', name: 'la Repubblica', group: 'repubblica.it', edition: 'it', url: 'https://www.repubblica.it/rss/homepage/rss2.0.xml' },
  { id: 'tgcom24', name: 'TGcom24', group: 'mediaset.it', edition: 'it', url: 'https://www.tgcom24.mediaset.it/rss/homepage.xml' },
  { id: 'open', name: 'Open', group: 'open.online', edition: 'it', url: 'https://www.open.online/feed/' },
  { id: 'governo', name: 'Governo italiano', group: 'governo.it', edition: 'it', url: 'https://www.governo.it/it/rss.xml' },
  // Additional endpoints fetched and parsed on 25 October; sections retain their publisher origin.
  { id: 'ilfatto', name: 'Il Fatto Quotidiano', group: 'ilfattoquotidiano.it', edition: 'it', url: 'https://www.ilfattoquotidiano.it/feed/' },
  { id: 'today', name: 'Today', group: 'citynews.it', edition: 'it', url: 'https://www.today.it/rss' },
  { id: 'manifesto', name: 'il manifesto', group: 'ilmanifesto.it', edition: 'it', url: 'https://cms.ilmanifesto.it/feed' },
  { id: 'domani', name: 'Domani', group: 'editorialedomani.it', edition: 'it', url: 'https://www.editorialedomani.it/rss' },
  { id: 'libero', name: 'Libero', group: 'liberoquotidiano.it', edition: 'it', url: 'https://www.liberoquotidiano.it/rss.xml' },
  { id: 'qn', name: 'Quotidiano Nazionale', group: 'quotidiano.net', edition: 'it', url: 'https://www.quotidiano.net/rss' },
  { id: 'messaggero', name: 'Il Messaggero', group: 'ilmessaggero.it', edition: 'it', url: 'https://www.ilmessaggero.it/rss/home.xml' },
  { id: 'punto-informatico', name: 'Punto Informatico', group: 'punto-informatico.it', edition: 'it', url: 'https://www.punto-informatico.it/feed/' },
  { id: 'quotidiano-sanita', name: 'Quotidiano Sanità', group: 'quotidianosanita.it', edition: 'it', url: 'https://www.quotidianosanita.it/feed/' },
  { id: 'hdblog', name: 'HDblog', group: 'hdblog.it', edition: 'it', url: 'https://www.hdblog.it/feed/' },
  { id: 'ansa-sport', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/sport/sport_rss.xml' },
  { id: 'ansa-cultura', name: 'ANSA', group: 'ansa', edition: 'it', url: 'https://www.ansa.it/sito/notizie/cultura/cultura_rss.xml' },
  { id: 'sole24ore-economia', name: 'Il Sole 24 Ore', group: 'ilsole24ore.com', edition: 'it', url: 'https://www.ilsole24ore.com/rss/economia.xml' },
  { id: 'corriere', name: 'Corriere della Sera', group: 'corriere.it', edition: 'it', url: 'https://xml2.corriereobjects.it/feed-hp/homepage-restyle-2025.xml' },
  { id: 'lastampa', name: 'La Stampa', group: 'lastampa.it', edition: 'it', url: 'https://www.lastampa.it/rss/copertina.xml' },
  { id: 'sole24ore-home', name: 'Il Sole 24 Ore', group: 'ilsole24ore.com', edition: 'it', url: 'https://www.ilsole24ore.com/rss/homepage.xml' },
  { id: 'bbc-world', name: 'BBC News', group: 'bbc', edition: 'world', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  { id: 'guardian-world', name: 'The Guardian', group: 'guardian', edition: 'world', url: 'https://www.theguardian.com/world/rss' },
  { id: 'npr-world', name: 'NPR', group: 'npr', edition: 'world', url: 'https://feeds.npr.org/1004/rss.xml' },
  { id: 'aljazeera-world', name: 'Al Jazeera', group: 'aljazeera', edition: 'world', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
  { id: 'france24-world', name: 'France 24', group: 'france24', edition: 'world', url: 'https://www.france24.com/en/rss' },
  { id: 'ecb', name: 'European Central Bank', group: 'eu', edition: 'world', url: 'https://www.ecb.europa.eu/rss/press.html', headlineOnly:true },
  { id: 'nasa', name: 'NASA', group: 'nasa.gov', edition: 'world', url: 'https://www.nasa.gov/news-release/feed/' },
] as const;
export const TG_SEARCH_DOMAINS = ['ilfattoquotidiano.it','today.it','ilmanifesto.it','editorialedomani.it','liberoquotidiano.it','quotidiano.net','ilmessaggero.it','punto-informatico.it','quotidianosanita.it','hdblog.it','ansa.it', 'adnkronos.com', 'rainews.it', 'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'theguardian.com', 'npr.org', 'euronews.com', 'aljazeera.com', 'dw.com', 'france24.com', 'un.org', 'who.int', 'europa.eu', 'ecb.europa.eu', 'istat.it', 'bancaditalia.it', 'nasa.gov', 'regjeringen.no', 'arpal.liguria.it', 'pmi.it',
 // Dated primary/regional sources used by the 23 October edition. Restrict to
 // verified public hosts; a current local bulletin can supersede an older wire.
 'focustaiwan.tw','en.yna.co.kr','ons.gov.uk','gov.uk','consiglio.regione.umbria.it','unc.mil','mit.gov.it',
 // Direct evidence for the Italy-focused pilot. Bank host carries the MEF PDF,
 // not an extra independent confirmation of that same press release.
 'agenas.gov.it','pne.agenas.it','i-com.it','regione.puglia.it','ingv.it','regione.sicilia.it','protezionecivile.it','protezionecivilesicilia.it','bancobpm.it','dt.mef.gov.it',
 'agi.it','corriere.it','lastampa.it','ilsole24ore.com','repubblica.it','tgcom24.mediaset.it','open.online','governo.it',
 'mef.gov.it','inps.it','inail.it','cgiamestre.com',
 // Primary evidence endpoints, not additional wire/publisher independence.
 'gazzettaufficiale.it','arera.it','internazionale.it','srbija.gov.rs','tse.jus.br','formula1.com','esmo.org','nejm.org','dana-farber.org',
 'romacinemafest.it','fidal.it','european-athletics.com','swiss-athletics.ch'];
const parser = new XMLParser({ ignoreAttributes: false, parseTagValue: false, processEntities: false });
export function plain(value: unknown, max = 800): string {
  const s = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  let decoded = s;
  for (let i = 0; i < 2; i++) decoded = decoded.replace(/&(amp|lt|gt|quot|apos);/gu, (_, key: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[key] ?? '');
  return decoded.replace(/<[^>]*>/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max);
}
export function publicSourceUrl(value: unknown): string | undefined {
  try { const u = new URL(String(value).replace(/&amp;/gu, '&'));  if (u.protocol !== 'https:' || u.username || u.password || u.port && u.port !== '443' || !TG_SEARCH_DOMAINS.some(d => u.hostname === d || u.hostname.endsWith('.' + d))) return; u.hash = ''; for (const key of [...u.searchParams.keys()]) if (/^(?:utm_|at_)/u.test(key) || ['gclid','fbclid'].includes(key)) u.searchParams.delete(key); return u.toString(); } catch { return; }
}
export function independentGroup(url: string) {
  const host = new URL(url).hostname;
  if(host==='today.it'||host.endsWith('.today.it'))return 'citynews.it';
  if(host==='ansa.it'||host.endsWith('.ansa.it'))return 'ansa';
  if(host==='rainews.it'||host.endsWith('.rainews.it'))return 'rai';
  if(host==='agi.it'||host.endsWith('.agi.it'))return 'agi';
  if(host==='adnkronos.com'||host.endsWith('.adnkronos.com'))return 'adnkronos';
  if(host==='pne.agenas.it'||host.endsWith('.pne.agenas.it')||host==='agenas.gov.it'||host.endsWith('.agenas.gov.it'))return 'agenas.gov.it';
  if(host==='euronews.com'||host.endsWith('.euronews.com'))return 'euronews';
  if(host==='mediaset.it'||host.endsWith('.mediaset.it'))return 'mediaset.it';
  if (host.includes('bbc.')) return 'bbc';
  if (host.endsWith('europa.eu')) return 'eu';
  return TG_SEARCH_DOMAINS.find(d => host === d || host.endsWith('.' + d)) ?? host;
}
/** Original reporting origin AND publisher family must differ. Declaring two
 * different labels cannot make two URLs from the same publisher independent. */
export function independentOrigins(a:Pick<TgSource,'url'|'independentGroup'>,b:Pick<TgSource,'url'|'independentGroup'>){
 return a.independentGroup!==b.independentGroup&&independentGroup(a.url)!==independentGroup(b.url);
}
/** Some Italian publishers localise RFC-style month/day names. Keep the
 * original timezone and reject invalid dates; never substitute collection time. */
export function parseFeedDate(value:unknown){
 const raw=String(value??'').trim();
 const direct=new Date(raw);if(Number.isFinite(direct.getTime()))return direct;
 const months:Record<string,string>={gen:'Jan',feb:'Feb',mar:'Mar',apr:'Apr',mag:'May',giu:'Jun',lug:'Jul',ago:'Aug',set:'Sep',ott:'Oct',nov:'Nov',dic:'Dec'};
 const cleaned=raw.replace(/^(lun|mar|mer|gio|ven|sab|dom),?\s+/iu,'').replace(/\b(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)\b/iu,m=>months[m.toLowerCase()]);
 return new Date(cleaned);
}
export interface FeedParseHealth {rawItems:number;limitDropped:number;filteredItems:number}
export interface FeedHealth {parse?:FeedParseHealth;id:string;publisher:string;group:string;status:'ok'|'empty-or-stale'|'unavailable';articles:number;within24Hours:number;within36Hours:number}
export interface FeedCollectionHealth {frontPagesRead?:number;rawItems?:number;limitDropped?:number;filteredItems?:number;urlDuplicates?:number;collectedAt:string;feeds:FeedHealth[];articles:number;origins:number;within24Hours:number}
export interface FeedItemDecision {index:number;originalUrl:string;originalDate:string;title:string;evidence:string;sourceId?:string;decision:'accepted'|'filtered';reason:string}
export function parseFeed(xml: string, feed: typeof TG_FEEDS[number], now: Date, days = 1,health?:FeedParseHealth,decisions?:FeedItemDecision[]): TgSource[] {
  if (Buffer.byteLength(xml) > 1_000_000 || /<!DOCTYPE|<!ENTITY/iu.test(xml)) throw new Error('Feed XML non consentito');
  const data = parser.parse(xml);
  const raw = data?.rss?.channel?.item ?? data?.feed?.entry;
  const entries: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  // The existing byte/XML bounds protect parsing. Feed order is not an
  // editorial decision: validate every item before the catalog budget.
  const admitted=entries.flatMap((item,index) => {
    const links = Array.isArray(item.link) ? item.link : [item.link];
    const link = links.find(x => typeof x === 'string' || x?.['@_rel'] === 'alternate') ?? links[0];
    const originalLink=typeof link === 'object' && link ? link['@_href'] : link;
    const url = publicSourceUrl(originalLink);
    const title = plain(item.title, 240), summary=plain(item.description ?? item.summary ?? item['content:encoded'],900);
    // Any feed can supply only a title and date. Preserve the exact
    // scope of that evidence; never invent an abstract or unseen article body.
    const evidence=summary||(title?`HEADLINE ONLY; no article body retrieved: ${title}`:'');
    const feedSource=typeof item.source==='object'&&item.source?(item.source as Record<string,unknown>)['#text']:item.source;
    const author = [plain(item['dc:creator'] ?? item.author,100),plain(feedSource,100),plain(item['dc:publisher'],100)].join(' ');
    const group = /Associated Press|\bAP\b/iu.test(author) ? 'apnews.com' : /Reuters/iu.test(author) ? 'reuters.com' : /ANSA/iu.test(author) ? 'ansa' : /Adnkronos/iu.test(author) ? 'adnkronos' : /\bAGI\b/iu.test(author)?'agi':feed.group;
    const originalDate=item.pubDate ?? item.published ?? item.updated,date = parseFeedDate(originalDate);
    const reason=!url?'invalid-url':!title?'missing-title':!evidence?'missing-evidence':!Number.isFinite(date.getTime())?'invalid-date':date.getTime()>now.getTime()+5*60_000?'future-date':date.getTime()<now.getTime()-days*86400_000?'outside-collection-window':undefined;
    const id=url?createHash('sha256').update(url).digest('hex').slice(0,20):undefined;
    if(decisions){
      let originalUrl=String(originalLink??'');
      // Retain original public URLs, including tracking, but never URL credentials.
      try{const safe=new URL(originalUrl);if(safe.username||safe.password){safe.username='';safe.password='';originalUrl=safe.toString();}for(const key of [...safe.searchParams.keys()])if(/token|api.?key|password|secret|signature/iu.test(key)){safe.searchParams.set(key,'[REDACTED]');originalUrl=safe.toString();}}catch{/* Invalid URLs are still rejected by the unchanged URL validator. */}
      decisions.push({index,originalUrl,originalDate:String(originalDate??''),title,evidence,...(id?{sourceId:id}:{}),decision:reason?'filtered':'accepted',reason:reason??'valid-feed-item'});
    }
    if(reason)return [];
    return [{ id:id!, publisher: feed.name, independentGroup: group, url:url!, title, evidence, publishedAt: date.toISOString(),feedId:feed.id }];
  });
  if(health)Object.assign(health,{rawItems:entries.length,limitDropped:0,filteredItems:entries.length-admitted.length});
  return admitted;
}
/** Preserve different sections within one publisher without counting them as
 * independent origins. Recent evidence precedes background from the past week. */
export function balancedSourceLedger(sources:TgSource[],now:Date,maximum=240,perPublisher=24){
 const roundRobin=(groups:TgSource[][],limit:number)=>Array.from({length:Math.max(0,...groups.map(g=>g.length))},(_,i)=>groups.flatMap(g=>g[i]?[g[i]]:[])).flat().slice(0,limit);
 const publishers=[...new Set(sources.map(s=>s.publisher))].map(p=>{
  const own=sources.filter(s=>s.publisher===p),feeds=[...new Set(own.map(s=>s.feedId??p))];
  return roundRobin(feeds.map(f=>own.filter(s=>(s.feedId??p)===f).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt))),perPublisher);
 });
 const ledger=roundRobin(publishers,maximum);
 return [...ledger.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-36*3600000),...ledger.filter(s=>Date.parse(s.publishedAt)<now.getTime()-36*3600000)];
}
/** A repeated URL is one source, not another independent confirmation. Keep
 * its newest fetched record; preserve every alternate record for provenance.
 * Feed/network ordering never decides which dated claim survives. */
export function canonicalSources(items:readonly TgSource[]){
 const digest=(s:TgSource)=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
 const ordered=[...items].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||b.evidence.length-a.evidence.length||digest(a).localeCompare(digest(b)));
 const byUrl=new Map<string,TgSource>(),sourceVariants:TgSource[]=[];
 for(const item of ordered){if(byUrl.has(item.url))sourceVariants.push(item);else byUrl.set(item.url,item);}
 return {sources:[...byUrl.values()],...(sourceVariants.length?{sourceVariants}:{})};
}
/** Conservative episode hints, never corroboration or verified developments.
 * Require a dated combination of actors/places, action and substantial shared
 * content. Complete-link groups prevent a broad article bridging two events. */
export function sourceEvents(sources:readonly TgSource[]){
 const decoded=(text:string)=>text.replace(/&#(?:x([0-9a-f]+)|(\d+));/giu,(_,hex,dec)=>{const n=parseInt(hex??dec,hex?16:10);return n>=0&&n<=0x10ffff?String.fromCodePoint(n):' ';});
 const normalized=(text:string)=>decoded(text).normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const stop=new Set('oggi ieri domani nuovo nuova nuovi nuove prima primo ultime ultimi notizie news video foto anno anni ore dopo tutti tutte questo questa quella quello della delle degli dello alla alle allo dagli nelle nella negli sono come anche contro senza sulla dalle nei dei del nel che con per una uno gli il lo la le da di in un e a ed al ai agli dal sul sui si non tra fra oltre fonti secondo donna uomo giovane'.split(' '));
 const words=(text:string)=>new Set(normalized(text).split(' ').filter(w=>w.length>2&&!stop.has(w)));
 const common=(a:Set<string>,b:Set<string>)=>[...a].filter(w=>b.has(w));
 const features=new Map(sources.map(s=>{
  const text=decoded(s.title+' '+s.evidence),title=words(s.title);
  const entities=new Set([...text.matchAll(/\b(?:[A-ZÀ-Ý][\p{Ll}]{2,}|[A-Z]{2,})\b/gu)].map(m=>normalized(m[0])).filter(w=>!stop.has(w)));
  // The headline must name the action: a long liveblog's background cannot
  // turn shared actors/countries into identity of the leading event.
  const actions=[/elezion|rielett|riconferm|confermato segretario|ballottagg|congress|\bvot/iu,/attacc|colpisc|colpit|dron|bombard/iu,/arrest|fermat|indagat|accus|omicidi|femminicid|procura|denunc|violent/iu,/firm|dpcm|approv|decret|deliber|stanzi|rinvi/iu,/inciden|scontr|precipit|schiant/iu].map(p=>p.test(decoded(s.title)));
  const match=decoded(s.title).match(/\b([A-Z][\p{L}]{2,})\s*[-–]\s*([A-Z][\p{L}]{2,})\b/u);
  const opponents=match?[normalized(match[1]),normalized(match[2])].sort().join('|'):undefined,sport=/serie\s+a|partita|calcio|gol|rigore|campionat/iu.test(text);
  const dates=[...normalized(text).matchAll(/\b\d{1,2} (?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre) 20\d{2}\b/gu)].map(m=>m[0]);
  return [s.id,{title,entities,actions,opponents,sport,dates,terms:words(text)}] as const;
 }));
 if(new Set(sources.map(s=>s.id)).size!==sources.length)throw Error('Identificativi fonte duplicati nel catalogo eventi');
 const byId=new Map(sources.map(s=>[s.id,s]));
 const compatible=(a:TgSource,b:TgSource)=>{
  const first=Date.parse(a.publishedAt),second=Date.parse(b.publishedAt);
  if(!Number.isFinite(first)||!Number.isFinite(second)||Math.abs(first-second)>86400000)return false;
  const x=features.get(a.id)!,y=features.get(b.id)!;
  if(x.dates.length&&y.dates.length&&!x.dates.some(d=>y.dates.includes(d)))return false;
  if(x.opponents&&y.opponents&&x.opponents!==y.opponents)return false;
  if(x.opponents&&x.opponents===y.opponents&&x.sport&&y.sport)return a.publishedAt.slice(0,10)===b.publishedAt.slice(0,10);
  const sameTitle=normalized(a.title)===normalized(b.title);
  if(sameTitle&&normalized(a.title).split(' ').length>=8&&normalized(a.title).length>=50)return true;
  const sharedTitle=common(x.title,y.title).length,sharedEntities=common(x.entities,y.entities).length,shared=common(x.terms,y.terms).filter(w=>!/^[0-9]+$/u.test(w)).length;
  return sharedEntities>=2&&sharedTitle>=3&&shared>=5&&x.actions.some((v,i)=>v&&y.actions[i]);
 };
 const groups:{id:string;sourceIds:string[];developments:{id:string;sourceIds:string[];status:'unverified-claim-variant'}[]}[]=[];
 for(const source of [...sources].sort((a,b)=>a.publishedAt.localeCompare(b.publishedAt)||a.id.localeCompare(b.id))){
  const title=normalized(source.title),key=title.length>=50&&title.split(' ').length>=8?title:`article:${source.id}`;
  const group=groups.find(g=>g.sourceIds.every(id=>compatible(source,byId.get(id)!)));
  const event=group??{id:`e_${createHash('sha256').update(key+'|'+source.id).digest('hex').slice(0,20)}`,sourceIds:[],developments:[]};
  if(!group)groups.push(event);
  event.sourceIds.push(source.id);
  // A changed headline can contain the only new fact in a headline-only RSS
  // item. Never collapse such developments because their empty excerpts match.
  const claim=createHash('sha256').update(normalized(source.title)+'|'+normalized(source.evidence)).digest('hex').slice(0,20),development=event.developments.find(d=>d.id===claim);
  if(development)development.sourceIds.push(source.id);else event.developments.push({id:claim,sourceIds:[source.id],status:'unverified-claim-variant'});
 }
 return groups;
}
/** Selection-only table; full immutable records (URLs, attribution, dates and
 * excerpts) remain in eventCatalog.sources and are restored BEFORE corroboration.
 * A blank excerpt supplies headline evidence only, never an unseen article body. */
export function eventCatalogView(ledger:readonly TgSource[],excerptLimit:number,grouped=true){
 const groups=[...new Set(ledger.map(s=>s.independentGroup))].sort();
 const handles=new Map(ledger.map((s,i)=>[s.id,`s${i}`]));
 const byId=new Map(ledger.map(s=>[s.id,s]));
 return {columns:['sourceId','originIndex','publishedAt','title','excerpt'],origins:groups,
  // Preserve the catalog's existing current-first, publisher-interleaved order.
  // The matcher's chronological traversal must not promote old background.
  events:(grouped?sourceEvents(ledger).sort((a,b)=>Math.min(...a.sourceIds.map(id=>Number(handles.get(id)!.slice(1))))-Math.min(...b.sourceIds.map(id=>Number(handles.get(id)!.slice(1))))):ledger.map(s=>({sourceIds:[s.id]}))).map(e=>e.sourceIds.map(id=>{const s=byId.get(id)!;return [handles.get(id),groups.indexOf(s.independentGroup),s.publishedAt,s.title,s.evidence.slice(0,excerptLimit)];})),
  limitations:'Conservative episode hints, not corroboration or verified developments; unresolved singletons remain. An empty excerpt is HEADLINE ONLY. Source URLs and full text remain in the immutable local catalog and are resolved from sourceId before factual review.'};
}
/** Every available RSS description reaches selection, within the existing
 * 550-character per-source bound. Legacy arguments remain compatible with
 * saved snapshots; table allocation must not turn real evidence into blanks. */
export function eventCatalogText(ledger:readonly TgSource[],_excerptLimit:number,_now:Date,fullCollectedEvidence=false,groupedPrefix=ledger.length){
 return encodeCatalog(ledger,fullCollectedEvidence,groupedPrefix,0);
}

function encodeCatalog(ledger:readonly TgSource[],fullCollectedEvidence:boolean,groupedPrefix:number,omitExcerptsBefore:number){
 const view=eventCatalogView(ledger.slice(0,groupedPrefix),0,!fullCollectedEvidence&&omitExcerptsBefore===0);
 const groups=view.events.map(group=>group.map(row=>Number(String(row[0]).slice(1))));
 // Additional references must not regroup, reorder or renumber any of the
 // original rows. Keep them as independent rows, including new publishers.
 for(let i=groupedPrefix;i<ledger.length;i++){
  groups.push([i]);
  if(!view.origins.includes(ledger[i].independentGroup))view.origins.push(ledger[i].independentGroup);
 }
 const norm=(text:string)=>text.normalize('NFKC').replace(/\s+/gu,' ').trim().toLocaleLowerCase('it');
 const common=(values:string[],reverse=false)=>{let value=values[0]??'';for(const text of values)while(!(reverse?text.endsWith(value):text.startsWith(value)))value=reverse?value.slice(1):value.slice(0,-1);return value;};
 const prefix=common(ledger.map(s=>s.publishedAt));let suffix=common(ledger.map(s=>s.publishedAt),true);
 if(prefix.length+suffix.length>(ledger[0]?.publishedAt.length??0))suffix='';
 const header={columns:view.columns,origins:view.origins,publishedAtPrefix:prefix,publishedAtSuffix:suffix,encoding:fullCollectedEvidence?'TAB-separated rows from the complete collected catalog, not event admission or corroboration. Backslash/TAB/CR/LF escaped as \\/\\t/\\r/\\n. publishedAt = prefix + cell + suffix. Each excerpt preserves the entire already-collected RSS description; the RSS capture may itself be incomplete, and is not proof of full article access. Empty excerpt means headline evidence only. Publication dates and original source bindings are retained; no publisher or later timestamp automatically settles conflicting claims.':'TAB-separated rows; blank lines preserve the existing conservative grouping hints, not verified events. Backslash/TAB/CR/LF escaped as \\/\\t/\\r/\\n. publishedAt = prefix + cell + suffix. Each available RSS description is a verbatim prefix up to 550 characters, possibly incomplete; do not infer the missing continuation. Empty excerpt = RSS contains no text beyond its title, still eligible as HEADLINE ONLY. Excerpts are not importance, source independence or corroboration judgments. Full original URLs, attribution and text remain in the local immutable ledger.'};
 const encode=(value:unknown)=>String(value).replace(/\\/gu,'\\\\').replace(/\t/gu,'\\t').replace(/\r/gu,'\\r').replace(/\n/gu,'\\n');
 return JSON.stringify(header)+'\n'+groups.map(group=>group.map(i=>{
  const source=ledger[i],text=i<omitExcerptsBefore?'':norm(source.evidence),excerpt=text&&!text.startsWith('headline only;')&&text!==norm(source.title)?(fullCollectedEvidence?source.evidence:source.evidence.slice(0,550)):'';
  return [`s${i}`,view.origins.indexOf(source.independentGroup),source.publishedAt.slice(prefix.length,source.publishedAt.length-suffix.length||undefined),source.title,excerpt].map(encode).join('\t');
 }).join('\n')).join('\n\n');
}
/** Preserve the existing headline/reference admission bound and event coverage.
 * Descriptions then use the existing 550-character per-source bound; the
 * unchanged provider consumption guard owns total request/token/cost limits. */
export function eventSourceCatalog(collected:readonly TgSource[],now:Date,maximum=240,supplementSince?:number,variants:readonly TgSource[]=[]){
 // Reuse the spare reference budget for the extra press feeds. Their older
 // backlog must not displace the existing bulletin, even on a crowded day.
 const pressIds=new Set(['corriere','lastampa','sole24ore-home']);
 // A newer homepage copy can win deduplication without removing a section's URL.
 const originalIds=new Set(variants.filter(s=>!pressIds.has(s.feedId??'')).map(s=>s.id));
 const isExtra=(s:TgSource)=>pressIds.has(s.feedId??'')&&!originalIds.has(s.id);
 const split=supplementSince!==undefined&&collected.some(s=>!isExtra(s)&&Date.parse(s.publishedAt)>=supplementSince);
 const sources=split?collected.filter(s=>!isExtra(s)):collected;
 const press=split?collected.filter(isExtra):[];
 const events=sourceEvents(sources),byId=new Map(sources.map(s=>[s.id,s])),fresh=(s:TgSource)=>Date.parse(s.publishedAt)>=now.getTime()-36*3600000;
 const compare=(a:TgSource,b:TgSource)=>Number(fresh(b))-Number(fresh(a))||b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id);
 const copies=new Set<string>();
 const members=events.map(event=>{
  const sorted=event.sourceIds.map(id=>byId.get(id)!).sort(compare),seen=new Set<string>();
  const articles=sorted.filter(s=>{const variant=event.developments.find(d=>d.sourceIds.includes(s.id))!.id,key=s.independentGroup+'|'+variant;if(seen.has(key)){copies.add(s.id);return false;}seen.add(key);return true;});
  return {event,articles};
 }).sort((a,b)=>compare(a.articles[0],b.articles[0]));
 const origins=[...new Set(members.map(g=>g.articles[0].independentGroup))].sort(),queues=origins.map(origin=>members.filter(g=>g.articles[0].independentGroup===origin));
 const turns=Array.from({length:Math.max(0,...queues.map(q=>q.length))},(_,i)=>queues.flatMap(q=>q[i]?[q[i]]:[])).flat();
 const order=[...turns.filter(g=>fresh(g.articles[0])),...turns.filter(g=>!fresh(g.articles[0]))];
 const baseline=balancedSourceLedger([...sources].sort((a,b)=>a.id.localeCompare(b.id)),now,maximum,24*Math.max(1,maximum/240));
 const baselineBytes=Buffer.byteLength(JSON.stringify(baseline.map((s,i)=>({...s,id:`s${i}`,evidence:s.evidence.slice(0,550)}))));
 // Preserve the established headline/reference coverage; this byteLimit is
 // admission metadata, not a reason to erase available RSS descriptions.
 const byteLimit=Math.max(2048,Math.floor(baselineBytes*.8));
 let ledger:TgSource[]=[];
 const denied=new Map<string,string>();
 // Singleton serialization is a conservative byte bound and avoids rerunning
 // the matcher for every tentative prefix; grouping only removes delimiters.
 const add=(articles:TgSource[])=>{const next=[...ledger,...articles],reason=next.length>980?'schema-reference-limit':Buffer.byteLength(JSON.stringify(eventCatalogView(next,0,false)))>byteLimit?'context-byte-limit':undefined;if(reason)articles.forEach(s=>denied.set(s.id,reason));else ledger=next;};
 const extras:TgSource[][]=[];
 for(const group of order){
  const first=group.articles[0],second=group.articles.find(s=>s.independentGroup!==first.independentGroup),core=[first,...(second?[second]:[])];
  add(core);extras.push(group.articles.filter(s=>!core.includes(s)));
 }
 for(let i=0;i<Math.max(0,...extras.map(g=>g.length));i++)for(const group of extras)if(group[i])add([group[i]]);
 const groupedPrefix=ledger.length;
 if(supplementSince!==undefined&&groupedPrefix<980){
  // Only the automatic source-based Daily uses this spare space. The original
  // admission budget counts headlines and metadata. Charge each additional
  // row in full, including its RSS text. Singleton encoding bounds all groups.
  const extra=[...denied].filter(([,reason])=>reason==='context-byte-limit')
   .map(([id])=>byId.get(id)!).filter(s=>Date.parse(s.publishedAt)>=supplementSince&&Date.parse(s.publishedAt)<=now.getTime()+300_000)
   .sort(compare);
  if(press.length)extra.push(...balancedSourceLedger(press.filter(s=>Date.parse(s.publishedAt)>=supplementSince),now,980,980));
  let admitted=0,upper=Math.min(extra.length,980-groupedPrefix);
  while(admitted<upper){
   const count=upper===extra.length?upper:Math.ceil((admitted+upper)/2);
   const expanded=ledger.concat(extra.slice(0,count));
   if(Buffer.byteLength(encodeCatalog(expanded,false,groupedPrefix,groupedPrefix))<=byteLimit)admitted=count;
   else upper=count-1;
  }
  ledger=ledger.concat(extra.slice(0,admitted));
 }
 if(press.length)events.push(...sourceEvents(press));
 const shown=new Set(ledger.map(s=>s.id));
 return {ledger,...(ledger.length>groupedPrefix?{groupedPrefix}:{}),excerptLimit:550,byteLimit,baselineBytes,events:events.map(event=>({...event,presentedSourceIds:event.sourceIds.filter(id=>shown.has(id)),decision:event.sourceIds.some(id=>shown.has(id))?'presented' as const:'not-presented-budget' as const,rule:'event-headlines-first-with-available-rss-descriptions',articles:event.sourceIds.map(id=>({sourceId:id,decision:shown.has(id)?'presented':copies.has(id)?'duplicate-claim-same-origin':'not-presented-budget',reason:shown.has(id)?'admitted-to-selector-context':copies.has(id)?'identical-claim-same-origin':denied.get(id)??'context-byte-limit'}))}))};
}
async function boundedBody(response:Response,limit:number){
 if(!response.ok||!response.body)throw Error('Risorsa non disponibile');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];
 let bytes=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)return Buffer.concat(chunks);
   if((bytes+=value.byteLength)>limit)throw Error('Risorsa troppo grande');
   chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
}

function recognizePages(scans:string[],signal:AbortSignal){
 return new Promise<string[]>((resolve,reject)=>{
  const child=execFile('/usr/bin/swift',['scripts/tg/press-headlines.swift'],{signal,killSignal:'SIGKILL'},(error,stdout)=>{
   if(error)return reject(error);
   try{resolve(JSON.parse(stdout));}catch(e){reject(e);}
  });
  child.stdin?.on('error',reject).end(JSON.stringify(scans));
 });
}

/** Optional salience hints from today's existing Rai feed. No new citation
 * handles, stored images or separate job. A missing scan never costs a story. */
export async function readFrontPages(sources:TgSource[],date:string,parent:AbortSignal,fetcher=fetch,recognize=recognizePages){
 parent.throwIfAborted();
 const day=new Date(date).toLocaleDateString('it-IT',{day:'numeric',month:'long',timeZone:'UTC'});
 const gallery=sources.find(s=>s.independentGroup==='rai'&&/prime pagine/iu.test(s.title)
  &&(' '+s.title.toLowerCase()+' ').includes(' '+day+' ')&&s.url.startsWith('https://www.rainews.it/photogallery/'+date.slice(0,4)+'/'));
 if(!gallery)return [];
 const signal=AbortSignal.any([parent,AbortSignal.timeout(15_000)]);
 const downloads=AbortSignal.any([signal,AbortSignal.timeout(5_000)]);
 const get=async(url:string)=>boundedBody(await fetcher(url,{signal:downloads,redirect:'error'}),1_500_000);
 try{
  const html=(await get(gallery.url)).toString();
  const data=html.match(/<rainews-photogallery\b[^>]*?\bdata=(["'])([\s\S]*?)\1/u)?.[2];
  if(!data)return [];
  const images:{title:string;image:string}[]=JSON.parse(data.replaceAll('&quot;','"').replaceAll('&amp;','&')).images;
  const pages=images.filter(p=>typeof p?.title==='string'&&typeof p.image==='string'&&/^\/dl\/img\/\d{4}\/\d{2}\/\d{2}\/[\w.-]+\.jpe?g$/iu.test(p.image)).slice(0,10);
  const scans=await Promise.all(pages.map(p=>get('https://www.rainews.it'+p.image).then(b=>b.toString('base64'),()=>'')));
  if(!scans.some(Boolean))return [];
  const titles=await recognize(scans,signal);
  parent.throwIfAborted();
  return pages.flatMap((p,i)=>scans[i]&&titles[i]?[plain(p.title,50)+' — '+plain(titles[i],200)]:[]);
 }catch{
  parent.throwIfAborted();
  return [];
 }
}

export async function collectFeeds(edition: TgEdition, now: Date, signal: AbortSignal, days = 1, fetcher = fetch) {
  const results = await Promise.allSettled(TG_FEEDS.filter(feed => feed.edition === edition).map(async feed => {
    let httpStatus:number|undefined;
    try{
    const response = await fetcher(feed.url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]), redirect: 'error', headers: { 'User-Agent': 'ConclaviaTG/1.0 (+https://conclavia.me)' } });
    httpStatus=response.status;
    const body=await boundedBody(response,1_000_000);
    const parse:FeedParseHealth={rawItems:0,limitDropped:0,filteredItems:0};
    const decisions=selectionArtifactsEnabled()?[] as FeedItemDecision[]:undefined;
    const items=parseFeed(body.toString('utf8'), feed, now, days,parse,decisions);
    await recordSelectionArtifact('rss-feed',{edition,collectedAt:now.toISOString(),days,feed,httpStatus,parse,decisions,items});
    return {items,parse};
    }catch(error){await recordSelectionArtifact('rss-feed',{edition,collectedAt:now.toISOString(),days,feed,httpStatus,status:'unavailable',reason:'fetch-or-parse-error'});throw error;}
  }));
  const {sources,sourceVariants}=canonicalSources(results.flatMap(r=>r.status==='fulfilled'?r.value.items:[]));
  const feeds:FeedHealth[]=results.map((r,i)=>{
    const feed=TG_FEEDS.filter(f=>f.edition===edition)[i],items=r.status==='fulfilled'?r.value.items:[];
    return {...(r.status==='fulfilled'?{parse:r.value.parse}:{}),id:feed.id,publisher:feed.name,group:feed.group,status:r.status==='rejected'?'unavailable':items.length?'ok':'empty-or-stale',articles:items.length,within24Hours:items.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-86400000).length,within36Hours:items.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-36*3600000).length};
  });
  const counts=feeds.reduce((n,f)=>({rawItems:n.rawItems+(f.parse?.rawItems??0),limitDropped:n.limitDropped+(f.parse?.limitDropped??0),filteredItems:n.filteredItems+(f.parse?.filteredItems??0),urlDuplicates:0}),{rawItems:0,limitDropped:0,filteredItems:0,urlDuplicates:0});counts.urlDuplicates=feeds.reduce((n,f)=>n+f.articles,0)-sources.length;
  const diagnostics:FeedCollectionHealth={...counts,collectedAt:now.toISOString(),feeds,articles:sources.length,origins:new Set(sources.map(s=>s.independentGroup)).size,within24Hours:sources.filter(s=>Date.parse(s.publishedAt)>=now.getTime()-86400000).length};
  await recordSelectionArtifact('rss-collection',{edition,days,diagnostics,sources,sourceVariants:sourceVariants??[],deduplicationRule:'newest-published-at-then-longest-evidence-then-record-sha256-per-url'});
  return {sources,...(sourceVariants?{sourceVariants}:{}),diagnostics,warnings:feeds.flatMap(f=>f.status==='unavailable'?[`Feed ${f.publisher} non disponibile`]:f.status==='empty-or-stale'?[`Feed ${f.publisher} (${f.id}): nessun articolo datato nella finestra di raccolta`]:[])};
}
