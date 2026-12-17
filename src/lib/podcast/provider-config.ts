import 'server-only';
import {getLlmModel,LLM_MODELS,type LlmModelId,type LlmProvider} from './llm-models';

type Environment=Readonly<Record<string,string|undefined>>;
type Missing='credential'|'model';
export interface PodcastProviderDetail {configured:boolean;ready:boolean;model:string|null;missing:Missing[]}
export interface PodcastAiConfiguration {
 enabled:boolean;ready:boolean;providers:Record<LlmProvider,boolean>;
 models:Record<LlmProvider,string|null>;details:Record<LlmProvider,PodcastProviderDetail>;
 selections:Record<LlmModelId,PodcastProviderDetail&{provider:LlmProvider}>;
}
/** Model identities may be shown to the operator. Credentials never leave here. */
export function configuredPodcastModel(provider:LlmProvider,environment:Environment=process.env):string|undefined{
 if(provider==='openai')return environment.PODCAST_OPENAI_MODEL?.trim()||environment.OPENAI_MEETING_MODEL?.trim()||'gpt-5.4-mini';
 return (provider==='claude'?environment.PODCAST_CLAUDE_MODEL:environment.PODCAST_GEMINI_MODEL)?.trim()||undefined;
}
export function resolvedPodcastModel(selection:LlmModelId,environment:Environment=process.env){
 const model=getLlmModel(selection);
 return model.apiModel??configuredPodcastModel(model.provider,environment);
}
export function podcastAiConfiguration(environment:Environment=process.env):PodcastAiConfiguration{
 const enabled=environment.PODCAST_AI_ENABLED==='true';
 const detail=(provider:LlmProvider,selection?:LlmModelId):PodcastProviderDetail=>{
  const key=provider==='openai'?environment.OPENAI_API_KEY:provider==='claude'?environment.ANTHROPIC_API_KEY:environment.GEMINI_API_KEY;
  const model=(selection?resolvedPodcastModel(selection,environment):configuredPodcastModel(provider,environment))??null;
  const missing:Missing[]=[...(!key?.trim()?['credential' as const]:[]),...(!model?['model' as const]:[])];
  return {configured:missing.length===0,ready:enabled&&missing.length===0,model,missing};
 };
 const details={openai:detail('openai'),claude:detail('claude'),gemini:detail('gemini')};
 const providers={openai:details.openai.ready,claude:details.claude.ready,gemini:details.gemini.ready};
 const selections=Object.fromEntries(LLM_MODELS.map(model=>[model.id,{provider:model.provider,...detail(model.provider,model.id)}])) as PodcastAiConfiguration['selections'];
 return {enabled,ready:providers.openai,providers,models:{openai:details.openai.model,claude:details.claude.model,gemini:details.gemini.model},details,selections};
}
