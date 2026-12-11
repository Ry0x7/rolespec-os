import { createOpenAI } from "@ai-sdk/openai"

const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1"
const GROQ_DEFAULT_BASE_URL = "https://api.groq.com/openai/v1"

/**
 * Validates a user-supplied OpenAI-compatible base URL. Accepts http(s) URLs
 * only so file:// or javascript: schemes can never reach the SDK.
 */
export function normalizeOpenAiBaseUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    return parsed.toString().replace(/\/+$/, "")
  } catch {
    return null
  }
}

/**
 * OpenRouter exposes an OpenAI-compatible Chat Completions endpoint giving one
 * API key access to models across OpenAI, Anthropic, Google, Meta, and more.
 */
export function getOpenRouterModel(modelId?: string, apiKey?: string) {
  const openrouter = createOpenAI({
    baseURL:
      normalizeOpenAiBaseUrl(process.env.OPENROUTER_BASE_URL) ??
      OPENROUTER_DEFAULT_BASE_URL,
    apiKey: apiKey ?? process.env.OPENROUTER_API_KEY,
    headers: {
      "HTTP-Referer": "https://rolespec.ry0x7.dev",
      "X-Title": "RoleSpec OS",
    },
  })
  return openrouter(
    modelId ?? process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini"
  )
}

/**
 * Groq runs open-weights models (Llama, Qwen, Mixtral) at high speed behind an
 * OpenAI-compatible REST API.
 */
export function getGroqModel(modelId?: string, apiKey?: string) {
  const groq = createOpenAI({
    baseURL:
      normalizeOpenAiBaseUrl(process.env.GROQ_BASE_URL) ??
      GROQ_DEFAULT_BASE_URL,
    apiKey: apiKey ?? process.env.GROQ_API_KEY,
  })
  return groq(
    modelId ?? process.env.GROQ_MODEL ?? "llama-3.3-70b-versatile"
  )
}

/**
 * Any OpenAI-compatible API server — hosted (Together, Fireworks, Mistral, xAI,
 * Perplexity, LiteLLM proxy) or local (vLLM, llama.cpp, Jan, KoboldCpp).
 */
export function getCustomOpenAIModel(
  modelId?: string,
  apiKey?: string,
  baseUrl?: string | null
) {
  const resolvedBaseUrl =
    normalizeOpenAiBaseUrl(baseUrl) ??
    normalizeOpenAiBaseUrl(process.env.CUSTOM_OPENAI_BASE_URL)

  if (!resolvedBaseUrl) {
    throw new Error(
      "Add a Base URL (for example https://api.together.xyz/v1 or http://localhost:8000/v1) in Settings → AI."
    )
  }

  const client = createOpenAI({
    baseURL: resolvedBaseUrl,
    // Many local OpenAI-compatible servers ignore auth headers, while the SDK
    // requires a non-empty string.
    apiKey: apiKey?.trim() || process.env.CUSTOM_OPENAI_API_KEY?.trim() || "not-needed",
  })
  return client(modelId ?? process.env.CUSTOM_OPENAI_MODEL ?? "gpt-4o-mini")
}
