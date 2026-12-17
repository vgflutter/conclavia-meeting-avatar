import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

export function editorialAlertMessage(result){
 const n=result.editorialNotice;if(!n||!['blocked','failed'].includes(result.state))return undefined;
 return `Daily ${result.date}: ${n.reason.slice(0,220)}\n${n.uncontestedStoryIds.length} notizie non contestate (non approvate). Recupero: ${n.recoverable?'possibile':'non disponibile'}. Residuo: ${n.secondsRemaining===null?'nessuna scadenza oraria':Math.floor(n.secondsRemaining/60)+' min'}${n.attemptsRemaining===null?'':`, ${n.attemptsRemaining} tentativi tecnici`}.`;
}
/** Local notification to the Mac owner, once per distinct blocking verdict. No external dispatch. */
export async function notifyEditorialStop(result,stateDir,notify=(message)=>execFileSync('/usr/bin/osascript',['-e','on run argv\ndisplay notification (item 1 of argv) with title "Conclavia Daily · attenzione"\nend run',message],{stdio:'ignore'})){
 const message=editorialAlertMessage(result);if(!message)return {sent:false};
 const key=createHash('sha256').update(JSON.stringify({date:result.date,notice:result.editorialNotice})).digest('hex'),file=join(stateDir,'mac-last-editorial-alert.json');
 try{const previous=JSON.parse(await readFile(file,'utf8'));if(previous.key===key&&previous.sent===true)return {sent:false,duplicate:true};}catch{}
 let sent=false;try{await notify(message);sent=true;}catch{}
 await mkdir(stateDir,{recursive:true,mode:0o700});
 await writeFile(file,JSON.stringify({key,at:new Date().toISOString(),sent,...(!sent?{issue:'Notifica macOS non disponibile; consultare dossier e redazione'}:{})})+'\n',{mode:0o600});
 return {sent};
}
