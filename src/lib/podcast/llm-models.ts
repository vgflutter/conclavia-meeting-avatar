/** Legacy configured aliases and explicit provider models verified 11 Dec 2026.
 * A pinned choice never silently follows a server alias or another provider. */
export const LLM_MODELS = [
  { id: "openai-default", provider: "openai", label: "OpenAI configurato" },
  { id: "claude-default", provider: "claude", label: "Claude configurato" },
  { id: "gemini-default", provider: "gemini", label: "Gemini configurato" },
  { id: "gpt-6.2-astra", provider: "openai", label: "GPT-6.2 Astra", apiModel: "gpt-6.2-astra" },
  { id: "gpt-6.2-sol", provider: "openai", label: "GPT-6.2 Sol", apiModel: "gpt-6.2-sol" },
  { id: "claude-fable-5-2", provider: "claude", label: "Claude Fable 5.2", apiModel: "claude-fable-5-2" },
  { id: "claude-opus-5-5", provider: "claude", label: "Claude Opus 5.5", apiModel: "claude-opus-5-5" },
  { id: "gemini-4-carbon", provider: "gemini", label: "Gemini 4 Carbon", apiModel: "gemini-4-carbon" },
  { id: "gemini-4-neon", provider: "gemini", label: "Gemini 4 Neon", apiModel: "gemini-4-neon" },
] as const;
export type LlmModel = (typeof LLM_MODELS)[number] & {readonly apiModel?:string};
export type LlmModelId = LlmModel["id"];
export type LlmProvider = LlmModel["provider"];
export const DEFAULT_LLM_MODEL: LlmModelId = "openai-default";
export const LLM_MODEL_IDS = LLM_MODELS.map((model) => model.id);
export function isLlmModelId(value: unknown): value is LlmModelId {
  return LLM_MODEL_IDS.some((id) => id === value);
}
export function getLlmModel(id: LlmModelId): LlmModel {
  return LLM_MODELS.find((model) => model.id === id) ?? LLM_MODELS[0];
}
