import {ProviderResponseError,type ProviderResponseUsage} from '../podcast/provider-failure';

export const CORROBORATION_INPUT_ANOMALY='daily_corroboration_input_anomaly';
export const CORROBORATION_MAX_ATTEMPTS=100;
export const EDITORIAL_PATCH_INPUT_ANOMALY='daily_patch_input_anomaly';

export class CorroborationInputAnomaly extends ProviderResponseError {
 constructor(usage:ProviderResponseUsage,dossierBytes:number){
  super(`Corroborazione OpenAI anomala: ${usage.inputTokens} token per un dossier di ${dossierBytes} byte`,usage,CORROBORATION_INPUT_ANOMALY,{kind:'transient',retryable:true,statusCode:200,code:CORROBORATION_INPUT_ANOMALY});
 }
}

function hasShortInputUsage(usage:ProviderResponseUsage,bytes:number){
 return usage.inputTokens!==undefined&&usage.inputTokens<=1024&&bytes>=128*1024;
}

export function assertEditorialPatchInput(usage:ProviderResponseUsage,inputBytes:number){
 if(!hasShortInputUsage(usage,inputBytes))return;
 const code=EDITORIAL_PATCH_INPUT_ANOMALY;
 throw new ProviderResponseError(`Patch editoriale OpenAI anomala: ${usage.inputTokens} token per ${inputBytes} byte di input`,usage,code,{kind:'transient',retryable:true,statusCode:200,code});
}

/** Detect missing input before decoding or trusting any editorial decision. */
export function assertCorroborationInput(usage:ProviderResponseUsage,dossierBytes:number){
 if(hasShortInputUsage(usage,dossierBytes))throw new CorroborationInputAnomaly(usage,dossierBytes);
}
