import {ProviderResponseError,type ProviderResponseUsage} from '../podcast/provider-failure';
import type {SourceEditorCheck} from './selection-review';

export const CORROBORATION_INPUT_ANOMALY='daily_corroboration_input_anomaly';
export const CORROBORATION_MAX_ATTEMPTS=100;

export class CorroborationInputAnomaly extends ProviderResponseError {
 constructor(usage:ProviderResponseUsage,dossierBytes:number,candidateCount:number){
  super(`Corroborazione OpenAI anomala: ${usage.inputTokens} token per un dossier di ${dossierBytes} byte e ${candidateCount} candidate senza riscontri distinti`,usage,CORROBORATION_INPUT_ANOMALY,{kind:'transient',retryable:true,statusCode:200,code:CORROBORATION_INPUT_ANOMALY});
 }
}

/** The 20 November response counted almost only its schema. This deliberately
 * requires both a gross size mismatch and a uniform, uncited refusal. */
export function assertCorroborationInput(usage:ProviderResponseUsage,dossierBytes:number,checks:Record<string,SourceEditorCheck>){
 const {inputTokens}=usage;
 if(inputTokens===undefined||inputTokens>1024||dossierBytes<128*1024)return;
 const results=Object.values(checks),reason=results[0]?.reason;
 if(results.length>1&&reason&&results.every(c=>!c.coreSupported&&c.coherentSources&&c.fresh&&!c.sourceUrls.length&&c.reason===reason)){
  throw new CorroborationInputAnomaly(usage,dossierBytes,results.length);
 }
}
