export function runMacCommand(file:string,args:string[],options?:{cwd?:string;env?:NodeJS.ProcessEnv;inherit?:boolean;timeout?:number;signal?:AbortSignal;killGraceMs?:number}):Promise<string>;
export type MacCommandFailure={kind:'exit'|'timeout'|'aborted'|'spawn';exitCode:number|null;signal:NodeJS.Signals|null;spawnCode?:string;stderr?:string;stderrTruncated:boolean};
export class MacCommandError extends Error {
 kind:MacCommandFailure['kind'];exitCode:number|null;signal:NodeJS.Signals|null;diagnostic:string;diagnosticTruncated:boolean;spawnCode?:string;
 constructor(kind:MacCommandFailure['kind'],details?:{exitCode?:number|null;signal?:NodeJS.Signals|null;stderr?:string;stderrTruncated?:boolean;spawnCode?:string});
}
export function macCommandFailure(error:unknown):MacCommandFailure|undefined;
