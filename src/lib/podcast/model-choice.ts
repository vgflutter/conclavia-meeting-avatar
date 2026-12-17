import {getLlmModel,type LlmModelId,type LlmProvider} from './llm-models';

export interface PodcastModelCapability {
 enabled:boolean;ready:boolean;
 providers?:Partial<Record<LlmProvider,boolean>>;
 models?:Partial<Record<LlmProvider,string|null>>;
 details?:Partial<Record<LlmProvider,{missing:Array<'credential'|'model'>}>>;
 selections?:Partial<Record<LlmModelId,{configured:boolean;ready:boolean;model:string|null;missing:Array<'credential'|'model'>;provider:LlmProvider}>>;
}

/** Resolve one saved selector. A pinned model must never inherit readiness or
 * a version label from a different, provider-wide default. */
export function podcastModelChoice(model:LlmModelId,capability?:PodcastModelCapability){
 const choice=getLlmModel(model),provider=choice.provider,pinned=!model.endsWith('-default');
 const selection=capability?.selections?.[model];
 const legacyLabel=provider==='openai'?'ChatGPT / OpenAI':provider==='claude'?'Claude / Anthropic':'Gemini / Google';
 const apiModel='apiModel' in choice&&typeof choice.apiModel==='string'?choice.apiModel:undefined;
 return {
  provider,
  label:pinned?choice.label:legacyLabel,
  model:selection?.model??(pinned?apiModel:capability?.models?.[provider]),
  ready:selection?Boolean(capability?.enabled&&selection.ready):pinned?undefined:capability?
   capability.enabled&&Boolean(capability.providers?.[provider]??(provider==='openai'&&capability.ready)):undefined,
  missing:selection?.missing??(pinned?capability?.details?.[provider]?.missing.filter(issue=>issue==='credential'):capability?.details?.[provider]?.missing)??[],
 };
}
