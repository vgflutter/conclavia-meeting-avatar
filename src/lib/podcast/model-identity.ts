import type {StudioModelIdentity} from '@conclavia/avatar-kit/studio';
import type {TalkRunMessageResponse} from '@/types/podcast-run';
import type {LlmProvider} from './llm-models';

export const podcastProviderNames:Record<LlmProvider,string>={openai:'OpenAI',claude:'Claude',gemini:'Gemini'};
type RecordedModel=Pick<TalkRunMessageResponse,'origin'|'speakerType'|'participantIndex'|'provider'> & {providerModel?:string};

/** A label for the operator's current configuration, never turn provenance. */
export function podcastConfiguredModel(provider:LlmProvider,value:string|null|undefined):StudioModelIdentity|undefined{
 if(!Object.hasOwn(podcastProviderNames,provider)||typeof value!=='string')return;
 const model=value.trim();
 if(!model||model.length>120||!/^[A-Za-z0-9][A-Za-z0-9._:/+-]*$/u.test(model))return;
 const native=provider==='openai'?/^(?:gpt-|chatgpt-|o[1-9](?:-|$)|codex-)/u:
  provider==='claude'?/^claude-/u:/^(?:models\/)?gemini-/u;
 if(!native.test(model))return;
 return {provider:podcastProviderNames[provider],model};
}

/** Only provider-returned provenance is eligible for an on-air model badge.
 * Selectors and today's environment cannot identify an older generated turn. */
export function podcastRecordedModel(message:RecordedModel|undefined):StudioModelIdentity|undefined{
 if(message?.origin!=='ai'||message.speakerType!=='participant'||!message.provider)return;
 return podcastConfiguredModel(message.provider,message.providerModel);
}

export function podcastParticipantModel(index:number,messages:readonly TalkRunMessageResponse[]|undefined,current?:TalkRunMessageResponse):StudioModelIdentity|undefined{
 const own=(message:TalkRunMessageResponse)=>message.origin==='ai'&&message.speakerType==='participant'&&message.participantIndex===index;
 // An actively played voice is the most precise provenance. If its old record
 // lacks model metadata, do not borrow another turn's model to fill that gap.
 const belongs=current&&(!messages||messages.some(message=>message.sequence===current.sequence&&message.createdAt===current.createdAt&&message.content===current.content&&own(message)));
 if(current&&belongs&&own(current))return podcastRecordedModel(current);
 return podcastRecordedModel(messages?.findLast(own));
}
