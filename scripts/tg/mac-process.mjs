import {spawn} from 'node:child_process';

const stderrLimit=65536,diagnosticLimit=8000;

/** Child output is private diagnostic material, never the public error message.
 * Known credentials are removed before the bounded diagnostic is exposed. */
function privateDiagnostic(value,env,truncated){
 let text=value;
 if(truncated){const newline=text.indexOf('\n');text=newline<0?'':text.slice(newline+1);}
 if(/-----[A-Z ]*PRIVATE KEY-----/u.test(text))return '[REDACTED_PRIVATE_KEY_OUTPUT]';
 const secrets=Object.entries(env??process.env).filter(([key,value])=>value&&value.length>=4&&/(?:key|token|secret|password|credential|authorization|cookie|uri|database_url)/iu.test(key))
  .map(([,value])=>value).sort((a,b)=>b.length-a.length);
 for(const secret of secrets)text=text.split(secret).join('[REDACTED]');
 text=text.replace(/\b(?:https?|mongodb(?:\+srv)?):\/\/[^\s/@:]+:[^\s/@]+@/giu,match=>match.slice(0,match.indexOf('://')+3)+'[REDACTED]@')
  .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9+\/=._-]+/giu,'[REDACTED_AUTH]')
  .replace(/((?:["']?)(?:authorization|proxy-authorization|x-api-key|xi-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|cookie)(?:["']?)\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}\]&]+)/giu,'$1[REDACTED]')
  .replace(/\bsk-[A-Za-z0-9_-]{5,}/gu,'[REDACTED_API_KEY]')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu,'');
 if(text.length>diagnosticLimit){text=text.slice(-diagnosticLimit);const newline=text.indexOf('\n');text=newline<0?'[Diagnostic line omitted: too long]':text.slice(newline+1);}
 return text.trim();
}

/** Stable, non-secret failure metadata; callers may persist it privately. */
export class MacCommandError extends Error {
 constructor(kind,{exitCode=null,signal=null,stderr='',stderrTruncated=false,spawnCode}={}){
  const message=kind==='spawn'?'Prerequisito non disponibile':kind==='aborted'?'Produttore interrotto; comando non completato':
   kind==='timeout'?'Comando non completato entro il limite':`Comando non completato${exitCode===null?'':` (uscita ${exitCode})`}; consultare lo stato privato`;
  super(message);this.name='MacCommandError';this.kind=kind;this.exitCode=exitCode;this.signal=signal;
  this.diagnostic=stderr;this.diagnosticTruncated=stderrTruncated;
  if(spawnCode)this.spawnCode=spawnCode;
 }
}

export function macCommandFailure(error){
 if(!(error instanceof MacCommandError))return;
 return {kind:error.kind,exitCode:error.exitCode,signal:error.signal,...(error.spawnCode?{spawnCode:error.spawnCode}:{}),
  ...(error.diagnostic?{stderr:error.diagnostic}:{}),stderrTruncated:error.diagnosticTruncated};
}

/** Stop the whole owned worker tree on deadline or LaunchAgent shutdown. */
export function runMacCommand(file,args,{cwd,env,inherit=false,timeout=0,signal,killGraceMs=5000}={}) {
 return new Promise((ok,fail)=>{
  if(signal?.aborted){fail(new MacCommandError('aborted'));return;}
  if(!Number.isSafeInteger(killGraceMs)||killGraceMs<0||killGraceMs>30000){fail(TypeError('Invalid command termination grace'));return;}
  const grouped=process.platform!=='win32';
  const child=spawn(file,args,{cwd,env,detached:grouped,stdio:['ignore',inherit?'inherit':'pipe','pipe']});
  let out='',stderr='',stderrTruncated=false,stopped=false,stopReason,killTimer;
  const signalOwned=value=>{try{if(grouped&&child.pid)process.kill(-child.pid,value);else child.kill(value);}catch{}};
  const stop=reason=>{
   if(stopped)return;
   stopped=true;stopReason=reason;signalOwned('SIGTERM');
   killTimer=setTimeout(()=>signalOwned('SIGKILL'),killGraceMs);killTimer.unref();
  };
  const abort=()=>stop('aborted');
  const timer=timeout?setTimeout(()=>stop('timeout'),timeout):undefined;
  signal?.addEventListener('abort',abort,{once:true});
  const cleanup=()=>{
   // The direct child can exit before its descendants; terminate any survivors.
   if(stopped)signalOwned('SIGKILL');
   clearTimeout(timer);clearTimeout(killTimer);signal?.removeEventListener('abort',abort);
  };
  child.stdout?.on('data',bytes=>{out=(out+String(bytes)).slice(-100000);});
  child.stderr?.on('data',bytes=>{const next=stderr+String(bytes);stderrTruncated||=next.length>stderrLimit;stderr=next.slice(-stderrLimit);});
  const diagnostic=()=>({stderr:privateDiagnostic(stderr,env,stderrTruncated),stderrTruncated:stderrTruncated||stderr.length>diagnosticLimit});
  child.once('error',error=>{cleanup();fail(new MacCommandError('spawn',{...diagnostic(),spawnCode:/^[A-Z0-9_]+$/u.test(error.code??'')?error.code:undefined}));});
  child.once('close',(code,exitSignal)=>{cleanup();if(code===0&&!stopped)ok(out.trim());else fail(new MacCommandError(stopReason??'exit',{exitCode:code,signal:exitSignal,...diagnostic()}));});
 });
}
