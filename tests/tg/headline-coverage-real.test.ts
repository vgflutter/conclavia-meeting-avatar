import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parseFeed,TG_FEEDS,independentOrigins} from '../../src/lib/tg/sources';
import {requireSourcePair} from '../../src/lib/tg/editorial';

type Decision={title:string;originalUrl:string;originalDate:string;reason:string};
const fixture=JSON.parse(readFileSync(new URL('./fixtures/headline-coverage-20261031.json',import.meta.url),'utf8')) as {snapshots:{jobId:string;feeds:{feedId:string;at:string;days:number;decisions:Decision[]}[]}[]};
const escape=(s:string)=>s.replace(/&/gu,'&amp;').replace(/</gu,'&lt;').replace(/>/gu,'&gt;');
const item=(d:Decision,extra='')=>`<rss><channel><item><title>${escape(d.title)}</title><link>${escape(d.originalUrl)}</link><pubDate>${escape(d.originalDate)}</pubDate>${extra}</item></channel></rss>`;

test('real rejected 30/31 October RSS titles remain explicitly headline-only, with original URLs and dates',()=>{
 let recovered=0;
 for(const snapshot of fixture.snapshots){
  assert.ok(snapshot.feeds.length);
  for(const f of snapshot.feeds){
   const feed=TG_FEEDS.find(v=>v.id===f.feedId)!;assert.ok(feed);
   for(const d of f.decisions){
    assert.equal(d.reason,'missing-evidence');
    const [s]=parseFeed(item(d),feed,new Date(f.at),f.days);
    assert.ok(s,`${snapshot.jobId}/${d.title}`);recovered++;
    assert.equal(s.evidence,`HEADLINE ONLY; no article body retrieved: ${s.title}`);
    assert.equal(s.publishedAt,new Date(d.originalDate).toISOString());
    assert.equal(new URL(s.url).hostname,new URL(d.originalUrl).hostname);
   }
  }
 }
 assert.equal(recovered,fixture.snapshots.reduce((n,s)=>n+s.feeds.reduce((v,f)=>v+f.decisions.length,0),0));
});

test('headline fallback does not replace actual excerpts or relax URL/date/title safety',()=>{
 const f=fixture.snapshots.at(-1)!.feeds[0],feed=TG_FEEDS.find(v=>v.id===f.feedId)!,d=f.decisions[0],at=new Date(f.at);
 const excerpt='Solo estratto sintetico: non aggiunge fatti alla notizia.';
 assert.equal(parseFeed(item(d,`<description>${excerpt}</description>`),feed,at,f.days)[0].evidence,excerpt);
 for(const changed of [{...d,title:''},{...d,originalUrl:'http://127.0.0.1/private'},{...d,originalDate:'data ignota'},{...d,originalDate:new Date(at.getTime()+3600000).toISOString()},{...d,originalDate:'2020-01-01T00:00:00Z'}])assert.equal(parseFeed(item(changed),feed,at,f.days).length,0);
});

test('two title-only syndicated copies still count as one origin, never a validated source pair',()=>{
 const f=fixture.snapshots.at(-1)!.feeds[0],d=f.decisions[0],at=new Date(f.at),ansa=TG_FEEDS.find(f=>f.id==='ansa')!,qn=TG_FEEDS.find(f=>f.id==='qn')!;
 const a=parseFeed(item({...d,originalUrl:'https://www.ansa.it/archived-test-a'},'<source>ANSA</source>'),ansa,at,f.days)[0];
 const b=parseFeed(item({...d,originalUrl:'https://www.quotidiano.net/archived-test-b'},'<source>ANSA</source>'),qn,at,f.days)[0];
 assert.equal(independentOrigins(a,b),false);
 assert.throws(()=>requireSourcePair({first:a.id,second:b.id},[a,b],at));
});
