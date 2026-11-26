// Recovered from vgflutter/conclavia @ 5d4746f900a106defe1377131bce7ebbc5b69ca3.
// Namespaced podcast feature; existing Meeting records and runtime stay separate.
import "server-only";
import {observeOpenAi,observeProvider,recordSelectionArtifact,selectionArtifactsEnabled} from "./provider-telemetry";
import {ProviderHttpError,ProviderResponseError,providerResponseUsage,type ProviderResponseUsage} from "./provider-failure";
import {openAiJsonPayload,selectionPayloadMetrics} from './request-metrics';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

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

interface JsonGenerationRequest extends GenerationRequest {
  /** Opt-in single retry of a positively identified truncated response.
   * Each attempt passes the same telemetry/budget gate; no partial text is used. */
  incompleteOutputLimit?: number;
  schemaName: string;
  schema: Record<string, unknown>;
  /** Per-call JSON controls; omitted keeps the existing provider defaults. */
  openai?: {
    model?: 'gpt-5.4' | 'gpt-5.4-mini' | 'gpt-6.1-sol';
    reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
    verbosity?: 'low' | 'medium' | 'high';
    timeoutMs?: number;
    checkResponse?: (data: unknown, usage: ProviderResponseUsage) => void;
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
  ) {
    super(message,providerUsage,code);
    this.name = "ProviderError";
  }
}

function configuredModel(model: LlmModelId,override?:'gpt-5.4'|'gpt-5.4-mini'|'gpt-6.1-sol'): string {
  if(override){if(getLlmModel(model).provider!=='openai')throw new ProviderError('openai','OpenAI model override on another provider');return override;}
  if (getLlmModel(model).provider === "claude") {
    const configured = process.env.PODCAST_CLAUDE_MODEL?.trim();
    if (!configured) throw new ProviderError("claude", "PODCAST_CLAUDE_MODEL is not configured");
    return configured;
  }
  const value = getLlmModel(model).provider === "openai"
    ? process.env.PODCAST_OPENAI_MODEL?.trim() || process.env.OPENAI_MEETING_MODEL?.trim() || "gpt-5.4-mini"
    : process.env.PODCAST_GEMINI_MODEL?.trim();
  if (!value) throw new ProviderError("gemini", "PODCAST_GEMINI_MODEL is not configured");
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

function providerErrorMessage(
  provider: LlmProvider,
  status: number,
  payload: unknown,
): string {
  const nestedError = isRecord(payload) && isRecord(payload.error)
    ? payload.error
    : undefined;
  const message = nestedError && typeof nestedError.message === "string"
    ? nestedError.message
    : undefined;

  return `${provider === "openai" ? "OpenAI" : provider === "claude" ? "Claude" : "Gemini"} API ${status}${
    message ? `: ${message.slice(0, 300)}` : ""
  }`;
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

  for await (const event of readServerSentEvents(response)) {
    if (!isRecord(event)) continue;
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      content += event.delta;
      await onDelta?.(event.delta);
    }
    if (event.type === "response.completed" && isRecord(event.response)) {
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
    throw new ProviderError(
      "gemini",
      providerErrorMessage("gemini", response.status, await parseJson(response)),
    );
  }

  let content = "";
  let inputTokens: number | undefined;
  let outputTokens: number | undefined;

  for await (const chunk of readServerSentEvents(response)) {
    const delta = extractGeminiText(chunk);
    if (delta) {
      content += delta;
      await onDelta?.(delta);
    }
    if (isRecord(chunk) && isRecord(chunk.usageMetadata)) {
      inputTokens = integer(chunk.usageMetadata.promptTokenCount) ?? inputTokens;
      outputTokens = integer(chunk.usageMetadata.candidatesTokenCount) ?? outputTokens;
    }
  }

  content = content.trim();
  if (!content) throw new ProviderError("gemini", "Gemini returned no text output");
  return {
    content,
    provider: "gemini",
    model: request.model,
    inputTokens,
    outputTokens,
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
  const enrichment=request.schemaName==='tg_editorial_enrichment';
  const selectionTrace=(request.schemaName==='tg_source_selection'||enrichment)&&selectionArtifactsEnabled()?randomUUID():undefined;
  if(selectionTrace)await recordSelectionArtifact(enrichment?'enrichment-request':'selector-request',{selectionTrace,body:requestBody});
  const trace=process.env.TG_RESEARCH_TRACE_DIR&&request.schemaName.startsWith('tg_')
    ?path.join(process.env.TG_RESEARCH_TRACE_DIR,`${Date.now()}-${request.schemaName}-${randomUUID()}`):undefined;
  if(trace){await mkdir(path.dirname(trace),{recursive:true,mode:0o700});await writeFile(trace+'.request.json',JSON.stringify(requestBody),{mode:0o600});}

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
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
  if (!content) throw new ProviderError("openai", "OpenAI returned no JSON output",observedUsage);
  if (request.openai?.checkResponse) {
    request.openai.checkResponse(parseGeneratedJson(content,"openai",observedUsage),observedUsage);
  }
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
          responseFormat: {
            text: {
              mimeType: "application/json",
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
    throw new ProviderError(
      "gemini",
      providerErrorMessage("gemini", response.status, payload),
    );
  }

  const candidate = isRecord(payload) && Array.isArray(payload.candidates)
    ? payload.candidates.find(isRecord) : undefined;
  if ((candidate && typeof candidate.finishReason === "string" && candidate.finishReason !== "STOP") ||
    (isRecord(payload) && isRecord(payload.promptFeedback) && payload.promptFeedback.blockReason)) {
    throw new ProviderError("gemini", "Gemini did not complete the structured response");
  }
  const content = extractGeminiText(payload).trim();
  if (!content) throw new ProviderError("gemini", "Gemini returned no JSON output");
  const usage = isRecord(payload) && isRecord(payload.usageMetadata)
    ? payload.usageMetadata
    : undefined;
  return {
    content,
    provider: "gemini",
    model: request.model,
    inputTokens: integer(usage?.promptTokenCount),
    outputTokens: integer(usage?.candidatesTokenCount),
  };
}

function parseGeneratedJson<T>(content: string, provider: LlmProvider,usage?:ProviderResponseUsage): T {
  const normalized = content
    .replace(/^```(?:json)?\s*/u, "")
    .replace(/\s*```$/u, "")
    .trim();
  try {
    return JSON.parse(normalized) as T;
  } catch {
    throw new ProviderError(provider, "The provider returned invalid structured output",usage);
  }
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
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: configuredModel(request.model), system: request.instructions,
      messages: [{ role: "user", content: request.input }], max_tokens: request.maxOutputTokens ?? 4_000,
      ...(schema ? { output_config: { format: { type: "json_schema", schema: claudeSchema(schema) } } } : {}),
    }), signal: providerSignal(request.signal),
  });
  const payload = await parseJson(response);
  if (!response.ok) throw new ProviderError("claude", `Claude API ${response.status}`);
  if (!isRecord(payload) || payload.stop_reason !== "end_turn" || !Array.isArray(payload.content)) {
    throw new ProviderError("claude", "Claude did not complete the response");
  }
  const content = payload.content.filter(part => isRecord(part) && part.type === "text" && typeof part.text === "string").map(part => part.text).join("").trim();
  if (!content) throw new ProviderError("claude", "Claude returned no text output");
  const usage = isRecord(payload.usage) ? payload.usage : undefined;
  return { content, provider: "claude", model: request.model, inputTokens: integer(usage?.input_tokens), outputTokens: integer(usage?.output_tokens) };
}

export function isProviderConfigured(provider: LlmProvider): boolean {
  if (process.env.PODCAST_AI_ENABLED !== "true") return false;
  if (provider === "claude") return Boolean(process.env.ANTHROPIC_API_KEY?.trim() && process.env.PODCAST_CLAUDE_MODEL?.trim());
  return provider === "openai"
    ? Boolean(process.env.OPENAI_API_KEY)
    : Boolean(process.env.GEMINI_API_KEY && process.env.PODCAST_GEMINI_MODEL);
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
    const meta={operation:request.schemaName,model,maxOutputTokens:request.maxOutputTokens??DEFAULT_MAX_OUTPUT_TOKENS,
      requestBytes:{instructions:Buffer.byteLength(request.instructions),input:Buffer.byteLength(request.input),schema:Buffer.byteLength(JSON.stringify(request.schema))}};
    if(provider==='openai')return observeOpenAi({...meta,effort:request.openai?.reasoningEffort??'low',
      ...(request.schemaName==='tg_source_selection'?{requestPayload:selectionPayloadMetrics(request,model)}:{})
    },{signal:request.signal,timeoutMs:request.openai?.timeoutMs??PROVIDER_TIMEOUT_MS},signal=>generateOpenAiJson(request,model,signal),usage);
    return observeProvider(meta,()=>provider==='claude'?generateClaude(request,request.schema):generateGeminiJson(request),usage);
  };
  let generation:GenerationResult;
  try { generation=await generate(request); }
  catch(error) {
    const cap=request.incompleteOutputLimit,initial=request.maxOutputTokens??DEFAULT_MAX_OUTPUT_TOKENS;
    if(!(error instanceof ProviderResponseError)||error.code!=='max_output_tokens'||provider!=='openai'||typeof cap!=='number'||!Number.isInteger(cap)||cap<=initial||cap>30000||request.signal?.aborted)throw error;
    // A definitive incomplete response can use the explicitly configured output allowance.
    generation=await generate({...request,maxOutputTokens:cap});
  }
  return { data: parseGeneratedJson<T>(generation.content, provider), generation };
}
