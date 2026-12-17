// Recovered from vgflutter/conclavia @ 5d4746f900a106defe1377131bce7ebbc5b69ca3.
// Namespaced podcast feature; existing Meeting records and runtime stay separate.
import "server-only";
import {observeOpenAi,observeProvider,recordSelectionArtifact,selectionArtifactsEnabled} from "./provider-telemetry";
import {ProviderHttpError,ProviderResponseError,providerResponseUsage,type ProviderFailure,type ProviderResponseUsage} from "./provider-failure";
import {openAiJsonPayload,selectionPayloadMetrics} from './request-metrics';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {resolvedPodcastModel,podcastAiConfiguration} from './provider-config';

import {
  getLlmModel,
  type LlmModelId,
  type LlmProvider,
} from "@/lib/podcast/llm-models";

const PROVIDER_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 900;

export interface GenerationRequest {
  model: LlmModelId;
  instructions: string;
  input: string;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

type OpenAiJsonModel = 'gpt-5.4' | 'gpt-5.4-mini' | 'gpt-6.1-sol' | 'gpt-6.1-terra' | 'gpt-6.2-sol' | 'gpt-6.2-astra' | 'gpt-6.3-astra';

interface JsonGenerationRequest extends GenerationRequest {
  /** Opt-in single retry of a positively identified truncated response.
   * Each attempt passes the same telemetry/budget gate; no partial text is used. */
  incompleteOutputLimit?: number;
  schemaName: string;
  schema: Record<string, unknown>;
  /** Per-call JSON controls; omitted keeps the existing provider defaults. */
  openai?: {
    model?: OpenAiJsonModel;
    reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
    verbosity?: 'low' | 'medium' | 'high';
    promptCache?: 'off';
    timeoutMs?: number;
    checkInputUsage?: (usage: ProviderResponseUsage) => void;
  };
}

export interface GenerationResult {
  content: string;
  provider: LlmProvider;
  model: LlmModelId;
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
  providerModel?: string;
}

export class ProviderError extends ProviderResponseError {
  constructor(
    public readonly provider: LlmProvider,
    message: string,
    providerUsage:ProviderResponseUsage={},
    code?:string,
    failure?:ProviderFailure,
  ) {
    super(message,providerUsage,code,failure);
    this.name = "ProviderError";
  }
}

function configuredModel(model: LlmModelId,override?:OpenAiJsonModel): string {
  if(override){if(getLlmModel(model).provider!=='openai')throw new ProviderError('openai','OpenAI model override on another provider');return override;}
  const provider=getLlmModel(model).provider,value=resolvedPodcastModel(model);
  if (!value) throw new ProviderError(provider, provider==='claude'?"PODCAST_CLAUDE_MODEL is not configured":"PODCAST_GEMINI_MODEL is not configured");
  return value;
}

function requireEnabled(): void {
  if (process.env.PODCAST_AI_ENABLED !== "true") {
    throw new ProviderError("openai", "Podcast AI is disabled. Set PODCAST_AI_ENABLED=true to enable paid generation explicitly.");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function integer(value: unknown): number | undefined {
  return Number.isInteger(value) && (value as number) >= 0
    ? (value as number)
    : undefined;
}

/** Spoken turns and the transcript-only editorial desk keep their existing
 * response caps. Research, Daily and other operations retain their defaults. */
function usesBoundedPodcastReasoning(request: GenerationRequest): boolean {
  return 'schemaName' in request && (request.schemaName === 'podcast_turn_performance'
    || request.schemaName === 'conclavia_editorial_review');
}

/** Gemini reports generated candidate and thinking tokens separately. Both are output. */
function geminiUsage(payload:unknown){
  const usage=isRecord(payload)&&isRecord(payload.usageMetadata)?payload.usageMetadata:undefined;
  const candidates=integer(usage?.candidatesTokenCount),reasoningTokens=integer(usage?.thoughtsTokenCount);
  return {
    inputTokens:integer(usage?.promptTokenCount),
    outputTokens:candidates===undefined?undefined:candidates+(reasoningTokens??0),
    cachedInputTokens:integer(usage?.cachedContentTokenCount),reasoningTokens,
    providerModel:isRecord(payload)&&typeof payload.modelVersion==='string'?payload.modelVersion:undefined,
  };
}

function providerSignal(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function parseJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function extractOpenAiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.output)) return "";

  return payload.output
    .flatMap((item) =>
      isRecord(item) && Array.isArray(item.content) ? item.content : [],
    )
    .filter(
      (part) =>
        isRecord(part) &&
        part.type === "output_text" &&
        typeof part.text === "string",
    )
    .map((part) => (part as Record<string, unknown>).text as string)
    .join("\n")
    .trim();
}

function extractGeminiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) return "";

  const candidate = payload.candidates.find(isRecord);
  if (
    !candidate ||
    !isRecord(candidate.content) ||
    !Array.isArray(candidate.content.parts)
  ) {
    return "";
  }

  return candidate.content.parts
    .filter(
      (part) =>
        isRecord(part) &&
        part.thought !== true &&
        typeof part.text === "string",
    )
    .map((part) => (part as Record<string, unknown>).text as string)
    .join("");
}

async function* readServerSentEvents(
  response: Response,
): AsyncGenerator<unknown> {
  if (!response.body) throw new Error("Streaming response has no body");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const blocks = buffer.split(/\r?\n\r?\n/u);
    buffer = blocks.pop() ?? "";

    for (const block of blocks) {
      const data = block
        .split(/\r?\n/u)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      try {
        yield JSON.parse(data) as unknown;
      } catch {
        // Ignore non-JSON keep-alive events emitted by a provider.
      }
    }

    if (done) break;
  }
}

async function generateOpenAiStream(
  request: GenerationRequest,
  onDelta?: (delta: string) => void | Promise<void>,
): Promise<GenerationResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new ProviderError("openai", "OPENAI_API_KEY is not configured");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: configuredModel(request.model),
      instructions: request.instructions,
      input: request.input,
      reasoning: { effort: "low" },
      text: { verbosity: "low" },
      max_output_tokens:
        request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
      store: false,
      stream: true,
    }),
    signal: providerSignal(request.signal),
  });

  if (!response.ok) {
    throw new ProviderHttpError("OpenAI",response.status,await parseJson(response),response.headers.get("retry-after"));
  }

  let content = "";
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;
  let providerModel:string|undefined;

  for await (const event of readServerSentEvents(response)) {
    if (!isRecord(event)) continue;
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      content += event.delta;
      await onDelta?.(event.delta);
    }
    if (event.type === "response.completed" && isRecord(event.response)) {
      if(typeof event.response.model==='string')providerModel=event.response.model;
      const usage = isRecord(event.response.usage) ? event.response.usage : undefined;
      inputTokens = integer(usage?.input_tokens);
      outputTokens = integer(usage?.output_tokens);
      if (!content) content = extractOpenAiText(event.response);
    }
    if (event.type === "error") {
      const message = typeof event.message === "string" ? event.message : "stream failed";
      throw new ProviderError("openai", `OpenAI API: ${message}`);
    }
  }

  content = content.trim();
  if (!content) throw new ProviderError("openai", "OpenAI returned no text output");
  return {
    content,
    provider: "openai",
    model: request.model,
    inputTokens,
    outputTokens,
    providerModel,
  };
}

async function generateGeminiStream(
  request: GenerationRequest,
  onDelta?: (delta: string) => void | Promise<void>,
): Promise<GenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ProviderError("gemini", "GEMINI_API_KEY is not configured");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      configuredModel(request.model),
    )}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: request.instructions }] },
        contents: [{ role: "user", parts: [{ text: request.input }] }],
        generationConfig: {
          maxOutputTokens:
            request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
        },
      }),
      signal: providerSignal(request.signal),
    },
  );

  if (!response.ok) {
    throw new ProviderHttpError("Gemini",response.status,await parseJson(response),response.headers.get('retry-after'));
  }

  let content = "";
  const observed:Record<string,unknown>={usageMetadata:{}};

  for await (const chunk of readServerSentEvents(response)) {
    const delta = extractGeminiText(chunk);
    if (delta) {
      content += delta;
      await onDelta?.(delta);
    }
    if(isRecord(chunk)){
      if(typeof chunk.modelVersion==='string')observed.modelVersion=chunk.modelVersion;
      if(isRecord(chunk.usageMetadata))Object.assign(observed.usageMetadata as object,chunk.usageMetadata);
    }
  }

  content = content.trim();
  if (!content) throw new ProviderError("gemini", "Gemini returned no text output");
  return {
    content,
    provider: "gemini",
    model: request.model,
    ...geminiUsage(observed),
  };
}

async function generateOpenAiJson(
  request: JsonGenerationRequest,
  model: string,
  signal: AbortSignal,
): Promise<GenerationResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new ProviderError("openai", "OPENAI_API_KEY is not configured");
  }

  const requestBody=openAiJsonPayload(request,model);
  const serialized=JSON.stringify(requestBody);
  const enrichment=request.schemaName==='tg_editorial_enrichment';
  const selectionTrace=(request.schemaName==='tg_source_selection'||enrichment)&&selectionArtifactsEnabled()?randomUUID():undefined;
  if(selectionTrace)await recordSelectionArtifact(enrichment?'enrichment-request':'selector-request',{selectionTrace,body:requestBody});
  // This path is an optional runtime output, never a build-time input glob.
  const trace=process.env.TG_RESEARCH_TRACE_DIR&&request.schemaName.startsWith('tg_')
    ?path.join(/* turbopackIgnore: true */ process.env.TG_RESEARCH_TRACE_DIR,`${Date.now()}-${request.schemaName}-${randomUUID()}`):undefined;
  if(trace){await mkdir(path.dirname(trace),{recursive:true,mode:0o700});await writeFile(trace+'.request.json',serialized,{mode:0o600});}

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: serialized,
    signal,
  });
  const responseText=selectionTrace?await response.clone().text().catch(()=>undefined):undefined;
  const payload = await parseJson(response);
  if(response.ok&&payload===undefined)signal.throwIfAborted();
  const observedUsage=providerResponseUsage(payload);
  if(selectionTrace)await recordSelectionArtifact(enrichment?'enrichment-response':'selector-response',{selectionTrace,httpStatus:response.status,requestId:response.headers.get('x-request-id'),bodyText:responseText,payload});

  if(trace)await writeFile(trace+'.response.json',JSON.stringify({httpStatus:response.status,requestId:response.headers.get('x-request-id'),payload}),{mode:0o600}).catch(()=>{
    throw new ProviderError('openai','Impossibile conservare la risposta privata del provider',observedUsage,'response_trace_io');
  });

  if (!response.ok) {
    throw new ProviderHttpError("OpenAI",response.status,payload,response.headers.get("retry-after"));
  }

  request.openai?.checkInputUsage?.(observedUsage);
  const usage = isRecord(payload) && isRecord(payload.usage) ? payload.usage : undefined;
  if (isRecord(payload) && typeof payload.status === "string" && payload.status !== "completed") {
    const detail=isRecord(payload.incomplete_details)?payload.incomplete_details.reason:undefined;
    const reason=detail==='max_output_tokens'||detail==='content_filter'?`: ${detail}`:'';
    throw new ProviderError('openai',`OpenAI did not complete the structured response${reason}`,observedUsage,detail==='max_output_tokens'||detail==='content_filter'?detail:'incomplete_response');
  }
  const refused = isRecord(payload) && Array.isArray(payload.output) && payload.output.some((item) =>
    isRecord(item) && Array.isArray(item.content) && item.content.some((part) =>
      isRecord(part) && part.type === "refusal"));
  if (refused) throw new ProviderError("openai", "OpenAI declined the structured response",observedUsage);
  const content = extractOpenAiText(payload);
  if (!content) throw invalidStructuredOutput("openai","OpenAI returned no JSON output",observedUsage,request.schemaName.startsWith('tg_'));
  return {
    content,
    provider: "openai",
    model: request.model,
    inputTokens: integer(usage?.input_tokens),
    outputTokens: integer(usage?.output_tokens),
    providerModel:isRecord(payload)&&typeof payload.model==='string'?payload.model:undefined,
    cachedInputTokens:isRecord(usage?.input_tokens_details)?integer(usage.input_tokens_details.cached_tokens):undefined,
    cacheWriteTokens:isRecord(usage?.input_tokens_details)?integer(usage.input_tokens_details.cache_write_tokens):undefined,
    reasoningTokens:isRecord(usage?.output_tokens_details)?integer(usage.output_tokens_details.reasoning_tokens):undefined,
  };
}

async function generateGeminiJson(
  request: JsonGenerationRequest,
): Promise<GenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ProviderError("gemini", "GEMINI_API_KEY is not configured");
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      configuredModel(request.model),
    )}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: request.instructions }] },
        contents: [{ role: "user", parts: [{ text: request.input }] }],
        generationConfig: {
          maxOutputTokens: request.maxOutputTokens ?? 4_000,
          ...(usesBoundedPodcastReasoning(request) && ['gemini-4-carbon','gemini-4-neon'].includes(request.model)
            ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
          responseFormat: {
            text: {
              mimeType: "TYPE_APPLICATION_JSON",
              schema: request.schema,
            },
          },
        },
      }),
      signal: providerSignal(request.signal),
    },
  );
  const payload = await parseJson(response);

  if (!response.ok) {
    throw new ProviderHttpError("Gemini",response.status,payload,response.headers.get('retry-after'));
  }

  const candidate = isRecord(payload) && Array.isArray(payload.candidates)
    ? payload.candidates.find(isRecord) : undefined;
  const observed=geminiUsage(payload);
  if ((candidate && typeof candidate.finishReason === "string" && candidate.finishReason !== "STOP") ||
    (isRecord(payload) && isRecord(payload.promptFeedback) && payload.promptFeedback.blockReason)) {
    throw new ProviderError("gemini", "Gemini did not complete the structured response",observed);
  }
  const content = extractGeminiText(payload).trim();
  if (!content) throw new ProviderError("gemini", "Gemini returned no JSON output",observed);
  return {
    content,
    provider: "gemini",
    model: request.model,
    ...observed,
  };
}

function invalidStructuredOutput(provider:LlmProvider,message:string,usage:ProviderResponseUsage|undefined,retryable:boolean){
  const code='invalid_structured_output';
  return new ProviderError(provider,message,usage,code,retryable?{kind:'transient',retryable:true,statusCode:200,code}:undefined);
}

function parseGeneratedJson<T>(content: string, provider: LlmProvider,usage?:ProviderResponseUsage,requireObject=false,retryable=false): T {
  const normalized = content
    .replace(/^```(?:json)?\s*/u, "")
    .replace(/\s*```$/u, "")
    .trim();
  try {
    const data=JSON.parse(normalized);
    if(!requireObject||isRecord(data))return data as T;
  } catch {
    // Both invalid JSON and a non-object where the schema requires one are unusable.
  }
  throw invalidStructuredOutput(provider,"The provider returned invalid structured output",usage,retryable);
}

/** Claude accepts a smaller schema subset; original constraints are still validated locally. */
function claudeSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(claudeSchema);
  if (!isRecord(value)) return value;
  const constraints = ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "pattern"];
  const result = Object.fromEntries(Object.entries(value).filter(([key]) => !constraints.includes(key)).map(([key, item]) => [key, claudeSchema(item)]));
  const limits = constraints.filter(key => key in value).map(key => `${key}: ${String(value[key])}`);
  if (limits.length) result.description = [result.description, ...limits].filter(Boolean).join(". ");
  return result;
}

async function generateClaude(request: GenerationRequest, schema?: Record<string, unknown>): Promise<GenerationResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new ProviderError("claude", "ANTHROPIC_API_KEY is not configured");
  const outputConfig = {
    ...(usesBoundedPodcastReasoning(request) && ['claude-fable-5-2','claude-opus-5-5'].includes(request.model) ? { effort: 'low' } : {}),
    ...(schema ? { format: { type: 'json_schema', schema: claudeSchema(schema) } } : {}),
  };
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: configuredModel(request.model), system: request.instructions,
      messages: [{ role: "user", content: request.input }], max_tokens: request.maxOutputTokens ?? 4_000,
      ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
    }), signal: providerSignal(request.signal),
  });
  const payload = await parseJson(response);
  const usage = isRecord(payload) && isRecord(payload.usage) ? payload.usage : undefined;
  const observed: ProviderResponseUsage = {
    responseModel: isRecord(payload) && typeof payload.model === 'string' ? payload.model : undefined,
    inputTokens: integer(usage?.input_tokens), outputTokens: integer(usage?.output_tokens),
    cachedInputTokens: integer(usage?.cache_read_input_tokens), cacheWriteTokens: integer(usage?.cache_creation_input_tokens),
  };
  if (!response.ok) throw new ProviderError("claude", `Claude API ${response.status}`, observed);
  if (!isRecord(payload) || payload.stop_reason !== "end_turn" || !Array.isArray(payload.content)) {
    throw new ProviderError("claude", "Claude did not complete the response", observed);
  }
  const content = payload.content.filter(part => isRecord(part) && part.type === "text" && typeof part.text === "string").map(part => part.text).join("").trim();
  if (!content) throw new ProviderError("claude", "Claude returned no text output", observed);
  return { content, provider: "claude", model: request.model, providerModel:typeof payload.model==='string'?payload.model:undefined,
    inputTokens: integer(usage?.input_tokens), outputTokens: integer(usage?.output_tokens),
    cachedInputTokens:integer(usage?.cache_read_input_tokens),cacheWriteTokens:integer(usage?.cache_creation_input_tokens) };
}

export function isProviderConfigured(provider: LlmProvider,selection?:LlmModelId): boolean {
  const configuration=podcastAiConfiguration();
  return selection?getLlmModel(selection).provider===provider&&configuration.selections[selection].ready:configuration.providers[provider];
}

export async function generateLlmTextStream(
  request: GenerationRequest,
  onDelta?: (delta: string) => void | Promise<void>,
): Promise<GenerationResult> {
  requireEnabled();
  const provider = getLlmModel(request.model).provider;
  if (provider === "claude") {
    const result = await generateClaude(request);
    await onDelta?.(result.content);
    return result;
  }
  return provider === "openai"
    ? generateOpenAiStream(request, onDelta)
    : generateGeminiStream(request, onDelta);
}

export async function generateLlmText(
  request: GenerationRequest,
): Promise<GenerationResult> {
  return generateLlmTextStream(request);
}

export async function generateLlmJson<T>(
  request: JsonGenerationRequest,
): Promise<{ data: T; generation: GenerationResult }> {
  requireEnabled();
  const provider = getLlmModel(request.model).provider;
  const usage = (g:GenerationResult)=>({responseModel:g.providerModel,inputTokens:g.inputTokens,outputTokens:g.outputTokens,cachedInputTokens:g.cachedInputTokens,cacheWriteTokens:g.cacheWriteTokens,reasoningTokens:g.reasoningTokens});
  const generate = (request:JsonGenerationRequest) => {
    const model=configuredModel(request.model,request.openai?.model);
    const daily=request.schemaName.startsWith('tg_');
    const meta={operation:request.schemaName,model,maxOutputTokens:request.maxOutputTokens??DEFAULT_MAX_OUTPUT_TOKENS,
      requestBytes:{instructions:Buffer.byteLength(request.instructions),input:Buffer.byteLength(request.input),schema:Buffer.byteLength(JSON.stringify(request.schema))}};
    if(provider==='openai')return observeOpenAi({...meta,effort:request.openai?.reasoningEffort??'low',
      ...(request.schemaName==='tg_source_selection'?{requestPayload:selectionPayloadMetrics(request,model)}:{})
    },{signal:request.signal,timeoutMs:request.openai?.timeoutMs??PROVIDER_TIMEOUT_MS},async(signal,attemptModel)=>{
      const generation=await generateOpenAiJson(request,attemptModel,signal);
      const data=parseGeneratedJson<T>(generation.content,provider,usage(generation),daily&&request.schema.type==='object',daily);
      return {data,generation};
    },result=>usage(result.generation));
    return observeProvider(meta,async()=>{
      const generation=await (provider==='claude'?generateClaude(request,request.schema):generateGeminiJson(request));
      // A received but malformed JSON response is an unsuccessful operation,
      // with its paid usage preserved just like the OpenAI structured path.
      const data=parseGeneratedJson<T>(generation.content,provider,usage(generation));
      return {data,generation};
    },result=>usage(result.generation));
  };
  try { return await generate(request); }
  catch(error) {
    const cap=request.incompleteOutputLimit,initial=request.maxOutputTokens??DEFAULT_MAX_OUTPUT_TOKENS;
    if(!(error instanceof ProviderResponseError)||error.code!=='max_output_tokens'||provider!=='openai'||typeof cap!=='number'||!Number.isInteger(cap)||cap<=initial||cap>30000||request.signal?.aborted)throw error;
    // A definitive incomplete response can use the explicitly configured output allowance.
    return await generate({...request,maxOutputTokens:cap});
  }
}
