import {scriptDigest} from './editorial';
import {dominantProviderError} from '../podcast/provider-failure';
import type {TgResearch,TgScript,TgAudit,TgScriptReview} from './types';
function freeze<T>(v:T):T{if(v&&typeof v==='object'){Object.freeze(v);for(const child of Object.values(v))freeze(child);}return v;}
/** Each reviewer sees only the frozen copy/evidence, never the sibling verdict. */
export async function verifyEditorialPair<E>(research:TgResearch,script:TgScript,ports:{evidence:(r:TgResearch,s:TgScript)=>Promise<E>;audit:(r:TgResearch,s:TgScript,e:E)=>Promise<TgAudit>;review:(r:TgResearch,s:TgScript,e:E)=>Promise<TgScriptReview>;preservePartial?:(reports:{audit?:TgAudit;scriptReview?:TgScriptReview})=>Promise<void>}){
 const r=freeze(structuredClone(research)),s=freeze(structuredClone(script)),digest=scriptDigest(s),e=freeze(await ports.evidence(r,s));
 const outcomes=await Promise.allSettled([ports.audit(r,s,e),ports.review(r,s,e)]);
 const failures=outcomes.filter((o):o is PromiseRejectedResult=>o.status==='rejected').map(o=>o.reason);
 if(failures.length){
  const audit=outcomes[0].status==='fulfilled'&&outcomes[0].value.scriptSha256===digest?outcomes[0].value:undefined;
  const scriptReview=outcomes[1].status==='fulfilled'&&outcomes[1].value.scriptSha256===digest?outcomes[1].value:undefined;
  // Persist only a completed verdict on this immutable version, without giving
  // it to the sibling reviewer or replacing the original technical failure.
  if(scriptDigest(s)===digest&&(audit||scriptReview)&&ports.preservePartial)await ports.preservePartial({audit,scriptReview}).catch(()=>undefined);
  throw dominantProviderError(failures);
 }
 const audit=(outcomes[0] as PromiseFulfilledResult<TgAudit>).value,scriptReview=(outcomes[1] as PromiseFulfilledResult<TgScriptReview>).value;
 if(audit.scriptSha256!==digest||scriptReview.scriptSha256!==digest||scriptDigest(s)!==digest)throw Error('A/B snapshot mismatch');
 return {audit,scriptReview};
}
