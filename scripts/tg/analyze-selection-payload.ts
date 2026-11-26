// Offline only: reconstruct a request from archived private traces, never loads env or calls a provider.
import {readFile} from 'node:fs/promises';
import {buildSelectionRequest} from '../../src/lib/tg/selection-request';
import {selectionPayloadMetrics} from '../../src/lib/podcast/request-metrics';
import {dailyStoryRange} from '../../src/lib/tg/format';
import {BROAD_ITALIA_SCOPE} from '../../src/lib/tg/editorial-profile';
import {balancedSourceLedger} from '../../src/lib/tg/sources';
import type {TgJob,TgSource} from '../../src/lib/tg/types';
const arg=(key:string)=>process.argv.find(a=>a.startsWith(`--${key}=`))?.slice(key.length+3);
async function main(){
const traceFile=arg('trace'),jobFile=arg('job'),historyFile=arg('history');
if(!traceFile||!jobFile)throw Error('Required: --trace=private-catalog.json --job=private-job.json [--history=archive.json] [--model=model]');
const trace=JSON.parse(await readFile(traceFile,'utf8')) as {ledger:TgSource[]};
const job=JSON.parse(await readFile(jobFile,'utf8')) as TgJob;
const state=job.coverageRecovery,last=state?.rounds.at(-1);
if(!state||!last)throw Error('Coverage state required for faithful feedback reconstruction');
const now=new Date(last.at),missing=Math.max(0,dailyStoryRange(job.product).min-state.retained.stories.length);
const feedback=JSON.stringify({instruction:'Return ONLY new, distinct developments. The controller retains valid stories; do not return those again. do not repeat unchanged rejected candidates or relabel yesterday news. Broaden Italian economy, work, services, society, science, culture and sport before using global exceptions.',missing,previousRounds:state.rounds.slice(0,-1),retained:state.retained.stories});
const previous=historyFile?await readFile(historyFile,'utf8'):'[]',model=arg('model')??'unspecified-offline';
const measure=(ledger:TgSource[],round:number)=>selectionPayloadMetrics(buildSelectionRequest(job.product,now,previous,feedback,ledger,{target:round===1?14:Math.max(6,missing+4),allowPartial:true}),model);
const archived=measure(trace.ledger,last.round),withoutFeedId=trace.ledger.map(source=>{const copy={...source};delete copy.feedId;return copy;});
console.log(JSON.stringify({offline:true,exactOriginalRequestAvailable:false,limitations:['Archived ledger is exact; selection timestamp approximated by round start; original full wire body was not saved.','Default history [] is valid only when the archived published history was empty.','240 comparison is a controlled subset of the archived 480 catalog, not the unarchived timed-out request.','Bytes/characters are exact for this reconstruction; token attribution is unavailable without the original provider tokenizer.'],archived,sameRound240Comparison:measure(balancedSourceLedger(trace.ledger,now,240,24),1),proposalsOnly:{omitFeedIdWireBytesSaved:archived.wireUtf8Bytes-measure(withoutFeedId,last.round).wireUtf8Bytes,repeatedScopePolicyUtf8Bytes:Buffer.byteLength(BROAD_ITALIA_SCOPE)}},null,2));

}
void main().catch(error=>{console.error(error instanceof Error?error.message: String(error));process.exitCode=1;});
