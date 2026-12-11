/**
 * Server-only model discovery for Onboarding and Settings → AI.
 *
 * Non-technical users should never have to hunt for exact model slugs. Given a
 * provider (plus an optional API key or Base URL), this module returns the real
 * list of models the provider currently exposes when queryable, or reads the
 * local CLI config + curated recommended choices when a CLI has no catalog API.
 *
 * Safety rules:
 * - API keys are sent only to the provider's own official endpoint (or the user's
 *   explicit custom OpenAI-compatible Base URL) and are never logged or returned.
 * - Every external HTTP / CLI call has a strict timeout so discovery never hangs.
 * - Non-chat models (embeddings, TTS, whisper, image/video generators) are
 *   filtered out when chat models are present so users only see usable options.
 */

import { readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  AI_PROVIDER_META,
  type AiProvider,
} from "@/shared/lib/ai-providers/constants"
import { resolveAntigravityModelId } from "@/shared/lib/ai-providers/antigravity-cli"
import { resolveCodexModelId } from "@/shared/lib/ai-providers/codex-paths"
import { resolveGeminiCliModelId } from "@/shared/lib/ai-providers/gemini-cli"
import { normalizeOpenAiBaseUrl } from "@/shared/lib/ai-providers/openai-compatible"
import { probeOpenCodeCli } from "@/shared/lib/ai-providers/opencode-models"
import { lmStudioBaseUrl, ollamaRootUrl } from "./provider-diagnostics"

const HTTP_TIMEOUT_MS = 5_000
const OPENROUTER_TIMEOUT_MS = 6_500
const MAX_RETURNED_MODELS = 120

export interface DiscoveredModel {
  id: string
  label: string
  hint?: string
  recommended?: boolean
}

export interface ModelDiscoveryResult {
  provider: AiProvider
  /**
   * - `live`: fetched directly from the provider API, local server, or CLI
   * - `config`: detected from local CLI config alongside recommended presets
   * - `curated`: built-in recommended presets (e.g. before an API key is entered)
   */
  source: "live" | "config" | "curated"
  models: DiscoveredModel[]
  /** Best model to auto-select when the user has not chosen one yet. */
  defaultModel: string
  /** Plain-language summary displayed next to the model picker. */
  note?: string
  /** Non-fatal error note when a live lookup failed and fell back. */
  error?: string
}

export interface DiscoverModelsInput {
  provider: AiProvider
  /** Plaintext key from the current form, saved user settings, or env. Never logged. */
  apiKey?: string | null
  /** Optional base URL override for custom-openai, ollama, or lmstudio. */
  baseUrl?: string | null
}

/** Filters out audio, embedding, image, moderation, and legacy completion endpoints. */
const NON_CHAT_MODEL_RE =
  /(^|[/:_-])(embed|embedding|whisper|tts|dall-e|sora|moderation|omni-moderation|realtime|audio|transcribe|imagen|veo|aqa|babbage|davinci|curie|ada|rerank|guard|safeguard|text-embedding|computer-use|image-preview)($|[/:_.-])/i

function isLikelyChatModel(id: string): boolean {
  return !NON_CHAT_MODEL_RE.test(id)
}

function humanizeModelId(id: string): string {
  const slug = id.includes("/") ? id.slice(id.indexOf("/") + 1) : id
  return slug
    .split("-")
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ")
}

function formatGigabytes(bytes: unknown): string | undefined {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) return undefined
  const gb = bytes / (1024 * 1024 * 1024)
  return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / (1024 * 1024))} MB`
}

function dedupeModels(models: DiscoveredModel[]): DiscoveredModel[] {
  const seen = new Set<string>()
  const out: DiscoveredModel[] = []
  for (const model of models) {
    const id = model.id.trim()
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push({ ...model, id })
  }
  return out
}

function prioritizeModels(
  models: DiscoveredModel[],
  preferredIds: readonly string[],
  maxCount = MAX_RETURNED_MODELS
): DiscoveredModel[] {
  const deduped = dedupeModels(models)
  const rank = new Map<string, number>()
  preferredIds.forEach((id, index) => rank.set(id.toLowerCase(), index))

  const sorted = [...deduped].sort((a, b) => {
    const rankA = rank.get(a.id.toLowerCase())
    const rankB = rank.get(b.id.toLowerCase())
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB
    if (rankA !== undefined) return -1
    if (rankB !== undefined) return 1
    return a.id.localeCompare(b.id)
  })

  return sorted.slice(0, maxCount).map((entry, index) => ({
    ...entry,
    recommended: entry.recommended || index === 0 || rank.has(entry.id.toLowerCase()),
  }))
}

async function fetchJson(
  url: string,
  options: { headers?: Record<string, string>; timeoutMs?: number } = {}
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; status?: number; reason: "auth" | "http" | "network" }
> {
  try {
    const response = await fetch(url, {
      headers: options.headers,
      signal: AbortSignal.timeout(options.timeoutMs ?? HTTP_TIMEOUT_MS),
      cache: "no-store",
    })
    if (response.status === 401 || response.status === 403) {
      return { ok: false, status: response.status, reason: "auth" }
    }
    if (!response.ok) {
      return { ok: false, status: response.status, reason: "http" }
    }
    return { ok: true, data: await response.json() }
  } catch {
    return { ok: false, reason: "network" }
  }
}

function extractOpenAiStyleModels(data: unknown): DiscoveredModel[] {
  if (!data || typeof data !== "object") return []
  const record = data as Record<string, unknown>
  const list = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.models)
      ? record.models
      : []

  const items: DiscoveredModel[] = []
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue
    const obj = entry as Record<string, unknown>
    const rawId =
      typeof obj.id === "string"
        ? obj.id
        : typeof obj.name === "string"
          ? obj.name
          : null
    if (!rawId?.trim()) continue
    const id = rawId.trim()
    const displayName =
      typeof obj.display_name === "string" && obj.display_name.trim()
        ? obj.display_name.trim()
        : typeof obj.name === "string" && obj.name.trim() && obj.name.trim() !== id
          ? obj.name.trim()
          : id
    items.push({ id, label: displayName })
  }
  return items
}

const CURATED_MODELS: Record<AiProvider, DiscoveredModel[]> = {
  openai: [
    { id: "gpt-4o", label: "GPT-4o", hint: "Balanced & reliable", recommended: true },
    { id: "gpt-4o-mini", label: "GPT-4o mini", hint: "Fast & low cost" },
    { id: "gpt-4.1", label: "GPT-4.1", hint: "Strong instruction following" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 mini", hint: "Fast everyday tasks" },
    { id: "o4-mini", label: "o4-mini", hint: "Reasoning" },
  ],
  anthropic: [
    { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", hint: "Best balance", recommended: true },
    { id: "claude-opus-4-8", label: "Claude Opus 4.8", hint: "Highest quality" },
    { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", hint: "Fast & affordable" },
  ],
  google: [
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", hint: "Fast & free tier", recommended: true },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", hint: "Best quality" },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", hint: "Ultra fast" },
  ],
  deepseek: [
    { id: "deepseek-chat", label: "DeepSeek Chat", hint: "Fast & affordable", recommended: true },
    { id: "deepseek-reasoner", label: "DeepSeek Reasoner", hint: "Deep reasoning" },
  ],
  openrouter: [
    { id: "openai/gpt-4o-mini", label: "OpenAI: GPT-4o mini", hint: "Fast & low cost", recommended: true },
    { id: "anthropic/claude-sonnet-4.5", label: "Anthropic: Claude Sonnet 4.5", hint: "High quality" },
    { id: "google/gemini-2.5-flash", label: "Google: Gemini 2.5 Flash", hint: "Fast & versatile" },
    { id: "deepseek/deepseek-chat", label: "DeepSeek: DeepSeek Chat", hint: "Budget-friendly" },
    { id: "openai/gpt-4o", label: "OpenAI: GPT-4o", hint: "Balanced flagship" },
  ],
  groq: [
    { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile", hint: "Recommended", recommended: true },
    { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", hint: "Fastest" },
    { id: "qwen/qwen3-32b", label: "Qwen 3 32B", hint: "Strong reasoning" },
  ],
  "custom-openai": [],
  ollama: [],
  lmstudio: [],
  "claude-code": [
    { id: "sonnet", label: "Claude Sonnet (Recommended)", hint: "Best everyday balance", recommended: true },
    { id: "opus", label: "Claude Opus", hint: "Highest quality" },
    { id: "haiku", label: "Claude Haiku", hint: "Fastest" },
  ],
  "codex-cli": [
    { id: "gpt-6.1-sol", label: "GPT-6.1 Sol", hint: "Default Codex model", recommended: true },
    { id: "gpt-5.4", label: "GPT-5.4", hint: "General flagship" },
    { id: "gpt-5.3-codex", label: "GPT-5.3 Codex", hint: "Codex series" },
    { id: "gpt-5.2-codex", label: "GPT-5.2 Codex", hint: "Codex series" },
    { id: "gpt-5.1-codex-mini", label: "GPT-5.1 Codex Mini", hint: "Fast & light" },
  ],
  "gemini-cli": [
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", hint: "Fast & free tier", recommended: true },
    { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", hint: "Best quality" },
    { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite", hint: "Lightweight" },
  ],
  "opencode-cli": [],
  "antigravity-cli": [
    { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen High", hint: "Default Antigravity", recommended: true },
    { id: "gemini-4-hydrogen-low", label: "Gemini 4 Hydrogen Low", hint: "Faster responses" },
    { id: "gemini-4-neon", label: "Gemini 4 Neon", hint: "High quality" },
    { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", hint: "Anthropic via Antigravity" },
  ],
}

function readJsonModelField(filePath: string): string | null {
  try {
    const raw = readFileSync(filePath, "utf8")
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object") return null
    const obj = parsed as Record<string, unknown>
    if (typeof obj.model === "string" && obj.model.trim()) return obj.model.trim()
    if (obj.model && typeof obj.model === "object") {
      const nested = (obj.model as Record<string, unknown>).name
      if (typeof nested === "string" && nested.trim()) return nested.trim()
    }
    return null
  } catch {
    return null
  }
}

async function discoverOllamaModels(baseUrl?: string | null): Promise<ModelDiscoveryResult> {
  const root = ollamaRootUrl(baseUrl)
  const response = await fetchJson(`${root}/api/tags`)
  if (!response.ok) {
    return {
      provider: "ollama",
      source: "curated",
      models: [],
      defaultModel: "",
      note: "Start Ollama to auto-detect your installed local models.",
    }
  }

  const record = response.data as { models?: Array<Record<string, unknown>> } | null
  const rawList = Array.isArray(record?.models) ? record.models : []
  const models: DiscoveredModel[] = []
  for (const item of rawList) {
    const name = typeof item?.name === "string" ? item.name.trim() : ""
    if (!name) continue
    const details =
      item.details && typeof item.details === "object"
        ? (item.details as Record<string, unknown>)
        : null
    const paramSize =
      typeof details?.parameter_size === "string" ? details.parameter_size : undefined
    const sizeText = formatGigabytes(item.size)
    const hint = [paramSize, sizeText].filter(Boolean).join(" · ") || undefined
    models.push({
      id: name,
      label: name,
      ...(hint ? { hint } : {}),
    })
  }

  const deduped = dedupeModels(models)
  if (deduped.length === 0) {
    return {
      provider: "ollama",
      source: "live",
      models: [],
      defaultModel: "",
      note: "Ollama is running, but no models are installed yet. Pull one in Ollama first.",
    }
  }

  deduped[0] = { ...deduped[0], recommended: true }
  return {
    provider: "ollama",
    source: "live",
    models: deduped,
    defaultModel: deduped[0].id,
    note: `${deduped.length} local model${deduped.length === 1 ? "" : "s"} detected from Ollama.`,
  }
}

async function discoverLmStudioModels(baseUrl?: string | null): Promise<ModelDiscoveryResult> {
  const base = lmStudioBaseUrl(baseUrl)
  const response = await fetchJson(`${base}/models`)
  if (!response.ok) {
    return {
      provider: "lmstudio",
      source: "curated",
      models: [],
      defaultModel: "",
      note: "Start LM Studio's local server and load a model to auto-detect it.",
    }
  }

  const all = extractOpenAiStyleModels(response.data)
  const chatOnly = all.filter((m) => isLikelyChatModel(m.id))
  const models = dedupeModels(chatOnly.length > 0 ? chatOnly : all)

  if (models.length === 0) {
    return {
      provider: "lmstudio",
      source: "live",
      models: [],
      defaultModel: "",
      note: "LM Studio is running, but no model is loaded yet. Load one in LM Studio first.",
    }
  }

  models[0] = { ...models[0], recommended: true }
  return {
    provider: "lmstudio",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} local model${models.length === 1 ? "" : "s"} detected from LM Studio.`,
  }
}

async function discoverCustomOpenAiModels(
  baseUrl?: string | null,
  apiKey?: string | null
): Promise<ModelDiscoveryResult> {
  const normalized = normalizeOpenAiBaseUrl(
    baseUrl?.trim() || process.env.CUSTOM_OPENAI_BASE_URL?.trim()
  )
  if (!normalized) {
    return {
      provider: "custom-openai",
      source: "curated",
      models: [],
      defaultModel: "",
      note: "Enter your Base URL above to auto-detect available models.",
    }
  }

  const headers: Record<string, string> = {}
  const key = apiKey?.trim() || process.env.CUSTOM_OPENAI_API_KEY?.trim()
  if (key) headers.Authorization = `Bearer ${key}`

  const response = await fetchJson(`${normalized}/models`, { headers })
  if (!response.ok) {
    return {
      provider: "custom-openai",
      source: "curated",
      models: [],
      defaultModel: "",
      error:
        response.reason === "auth"
          ? "Endpoint rejected the API key. Enter a valid key or type a model ID manually."
          : "Could not list models from that endpoint. You can type the model ID manually.",
    }
  }

  const all = extractOpenAiStyleModels(response.data)
  const chatOnly = all.filter((m) => isLikelyChatModel(m.id))
  const models = dedupeModels(chatOnly.length > 0 ? chatOnly : all).slice(0, MAX_RETURNED_MODELS)
  if (models.length === 0) {
    return {
      provider: "custom-openai",
      source: "live",
      models: [],
      defaultModel: "",
      note: "Endpoint responded, but returned no models. Enter a model ID manually.",
    }
  }

  models[0] = { ...models[0], recommended: true }
  return {
    provider: "custom-openai",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} model${models.length === 1 ? "" : "s"} detected from your endpoint.`,
  }
}

async function discoverOpenAiModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const key = apiKey?.trim() || process.env.OPENAI_API_KEY?.trim()
  const curated = CURATED_MODELS.openai
  if (!key) {
    return {
      provider: "openai",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Recommended OpenAI models. Paste your API key to detect every model on your account.",
    }
  }

  const response = await fetchJson("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${key}` },
  })
  if (!response.ok) {
    return {
      provider: "openai",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      error:
        response.reason === "auth"
          ? "OpenAI rejected that API key — showing recommended models."
          : "Could not reach OpenAI right now — showing recommended models.",
    }
  }

  const all = extractOpenAiStyleModels(response.data).filter(
    (m) =>
      isLikelyChatModel(m.id) &&
      /^(gpt-|o1|o3|o4|chatgpt-)/i.test(m.id)
  )
  const models = prioritizeModels(all, curated.map((m) => m.id), 60)
  if (models.length === 0) {
    return {
      provider: "openai",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Showing recommended OpenAI models.",
    }
  }

  return {
    provider: "openai",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} OpenAI models detected on your account.`,
  }
}

async function discoverAnthropicModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const key = apiKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim()
  const curated = CURATED_MODELS.anthropic
  if (!key) {
    return {
      provider: "anthropic",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Recommended Claude models. Paste your API key to detect every model on your account.",
    }
  }

  const response = await fetchJson("https://api.anthropic.com/v1/models?limit=100", {
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
  })
  if (!response.ok) {
    return {
      provider: "anthropic",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      error:
        response.reason === "auth"
          ? "Anthropic rejected that API key — showing recommended models."
          : "Could not reach Anthropic right now — showing recommended models.",
    }
  }

  const raw = extractOpenAiStyleModels(response.data)
  const models = dedupeModels(raw)
  if (models.length === 0) {
    return {
      provider: "anthropic",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
    }
  }

  // Anthropic already returns newest models first; prefer Sonnet as default if available.
  const preferredSonnet = models.find((m) => /sonnet/i.test(m.id))
  const defaultModel = preferredSonnet?.id ?? models[0].id
  const marked = models.map((m) => ({
    ...m,
    recommended: m.id === defaultModel,
  }))
  return {
    provider: "anthropic",
    source: "live",
    models: marked,
    defaultModel,
    note: `${marked.length} Claude models detected on your account.`,
  }
}

async function discoverGoogleModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const key = apiKey?.trim() || process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  const curated = CURATED_MODELS.google
  if (!key) {
    return {
      provider: "google",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Recommended Gemini models. Paste your API key to detect every model on your account.",
    }
  }

  const response = await fetchJson(
    "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",
    { headers: { "x-goog-api-key": key } }
  )
  if (!response.ok) {
    return {
      provider: "google",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      error:
        response.reason === "auth"
          ? "Google rejected that API key — showing recommended models."
          : "Could not reach Google AI right now — showing recommended models.",
    }
  }

  const record = response.data as { models?: Array<Record<string, unknown>> } | null
  const rawList = Array.isArray(record?.models) ? record.models : []
  const items: DiscoveredModel[] = []
  for (const entry of rawList) {
    const methods = Array.isArray(entry?.supportedGenerationMethods)
      ? (entry.supportedGenerationMethods as unknown[])
      : []
    if (!methods.includes("generateContent")) continue
    const rawName = typeof entry.name === "string" ? entry.name : ""
    const id = rawName.replace(/^models\//, "").trim()
    if (!id || !isLikelyChatModel(id) || !/^gemini/i.test(id)) continue
    const label =
      typeof entry.displayName === "string" && entry.displayName.trim()
        ? entry.displayName.trim()
        : humanizeModelId(id)
    items.push({ id, label })
  }

  const models = prioritizeModels(
    items,
    ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
    50
  )
  if (models.length === 0) {
    return {
      provider: "google",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
    }
  }

  return {
    provider: "google",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} Gemini models detected on your Google AI account.`,
  }
}

async function discoverOpenRouterModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const curated = CURATED_MODELS.openrouter
  const key = apiKey?.trim() || process.env.OPENROUTER_API_KEY?.trim()
  const headers: Record<string, string> = {}
  if (key) headers.Authorization = `Bearer ${key}`

  const response = await fetchJson("https://openrouter.ai/api/v1/models", {
    headers,
    timeoutMs: OPENROUTER_TIMEOUT_MS,
  })
  if (!response.ok) {
    return {
      provider: "openrouter",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Showing recommended OpenRouter models.",
    }
  }

  const record = response.data as { data?: Array<Record<string, unknown>> } | null
  const rawList = Array.isArray(record?.data) ? record.data : []
  const items: DiscoveredModel[] = []
  for (const entry of rawList) {
    const id = typeof entry?.id === "string" ? entry.id.trim() : ""
    if (!id || !isLikelyChatModel(id)) continue
    const name =
      typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : id
    const pricing =
      entry.pricing && typeof entry.pricing === "object"
        ? (entry.pricing as Record<string, unknown>)
        : null
    const isFree =
      id.endsWith(":free") ||
      (pricing?.prompt === "0" && pricing?.completion === "0")
    items.push({
      id,
      label: name,
      ...(isFree ? { hint: "Free tier" } : {}),
    })
  }

  const models = prioritizeModels(
    items,
    [
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4.5",
      "google/gemini-2.5-flash",
      "deepseek/deepseek-chat",
      "openai/gpt-4o",
      "openai/gpt-4.1-mini",
      "anthropic/claude-haiku-4.5",
      "google/gemini-2.5-pro",
      "meta-llama/llama-3.3-70b-instruct",
    ],
    MAX_RETURNED_MODELS
  )

  if (models.length === 0) {
    return {
      provider: "openrouter",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
    }
  }

  return {
    provider: "openrouter",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} models loaded from OpenRouter's live catalog.`,
  }
}

async function discoverGroqModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const key = apiKey?.trim() || process.env.GROQ_API_KEY?.trim()
  const curated = CURATED_MODELS.groq
  if (!key) {
    return {
      provider: "groq",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Recommended Groq models. Paste your API key to detect every model on your account.",
    }
  }

  const response = await fetchJson("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${key}` },
  })
  if (!response.ok) {
    return {
      provider: "groq",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      error:
        response.reason === "auth"
          ? "Groq rejected that API key — showing recommended models."
          : "Could not reach Groq right now — showing recommended models.",
    }
  }

  const all = extractOpenAiStyleModels(response.data).filter((m) => isLikelyChatModel(m.id))
  const models = prioritizeModels(
    all,
    ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "qwen/qwen3-32b"],
    40
  )
  if (models.length === 0) {
    return {
      provider: "groq",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
    }
  }

  return {
    provider: "groq",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} Groq models detected on your account.`,
  }
}

async function discoverDeepSeekModels(apiKey?: string | null): Promise<ModelDiscoveryResult> {
  const key = apiKey?.trim() || process.env.DEEPSEEK_API_KEY?.trim()
  const curated = CURATED_MODELS.deepseek
  if (!key) {
    return {
      provider: "deepseek",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      note: "Recommended DeepSeek models. Paste your API key to check your account's models.",
    }
  }

  const response = await fetchJson("https://api.deepseek.com/models", {
    headers: { Authorization: `Bearer ${key}` },
  })
  if (!response.ok) {
    return {
      provider: "deepseek",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
      error:
        response.reason === "auth"
          ? "DeepSeek rejected that API key — showing recommended models."
          : "Could not reach DeepSeek right now — showing recommended models.",
    }
  }

  const all = extractOpenAiStyleModels(response.data)
  const models = prioritizeModels(all, ["deepseek-chat", "deepseek-reasoner"], 20)
  if (models.length === 0) {
    return {
      provider: "deepseek",
      source: "curated",
      models: curated,
      defaultModel: curated[0].id,
    }
  }

  return {
    provider: "deepseek",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} DeepSeek models detected on your account.`,
  }
}

async function discoverOpenCodeModels(): Promise<ModelDiscoveryResult> {
  const probe = await probeOpenCodeCli()
  const free = probe.models.filter((entry) => entry.free)
  if (!probe.installed || free.length === 0) {
    return {
      provider: "opencode-cli",
      source: "curated",
      models: [],
      defaultModel: "",
      note: probe.installed
        ? "No free OpenCode models reported yet. Click Re-check after running `opencode models`."
        : "Install OpenCode first to auto-detect its available free models.",
    }
  }

  const models: DiscoveredModel[] = free.map((entry, index) => ({
    id: entry.id,
    label: entry.name?.trim() || humanizeModelId(entry.id),
    hint: "Free",
    recommended: index === 0,
  }))
  return {
    provider: "opencode-cli",
    source: "live",
    models,
    defaultModel: models[0].id,
    note: `${models.length} free model${models.length === 1 ? "" : "s"} detected from OpenCode.`,
  }
}

function discoverCodexCliModels(): ModelDiscoveryResult {
  const detected = resolveCodexModelId()
  const curated = CURATED_MODELS["codex-cli"]
  const isCustomOrDetected = Boolean(detected)
  const models = dedupeModels([
    ...(isCustomOrDetected
      ? [
          {
            id: detected,
            label: detected,
            hint: "Detected CLI default",
            recommended: true,
          },
        ]
      : []),
    ...curated,
  ])
  return {
    provider: "codex-cli",
    source: "config",
    models,
    defaultModel: models[0]?.id ?? AI_PROVIDER_META["codex-cli"].defaultModel,
    note: "Auto-selected from your Codex CLI configuration (or pick another model).",
  }
}

function discoverClaudeCodeModels(): ModelDiscoveryResult {
  const configured =
    process.env.CLAUDE_CODE_MODEL?.trim() ||
    readJsonModelField(path.join(os.homedir(), ".claude", "settings.json"))
  const curated = CURATED_MODELS["claude-code"]
  const models = dedupeModels([
    ...(configured
      ? [
          {
            id: configured,
            label: curated.find((c) => c.id === configured)?.label ?? configured,
            hint: "Detected CLI default",
            recommended: true,
          },
        ]
      : []),
    ...curated,
  ])
  return {
    provider: "claude-code",
    source: configured ? "config" : "curated",
    models,
    defaultModel: models[0]?.id ?? "sonnet",
    note: configured
      ? "Auto-selected from your Claude Code settings."
      : "Claude Code aliases automatically map to the latest Claude model.",
  }
}

function discoverGeminiCliModels(): ModelDiscoveryResult {
  const configured =
    process.env.GEMINI_CLI_MODEL?.trim() ||
    readJsonModelField(path.join(os.homedir(), ".gemini", "settings.json"))
  const resolved = configured || resolveGeminiCliModelId()
  const curated = CURATED_MODELS["gemini-cli"]
  const models = dedupeModels([
    ...(configured
      ? [
          {
            id: configured,
            label: curated.find((c) => c.id === configured)?.label ?? configured,
            hint: "Detected CLI default",
            recommended: true,
          },
        ]
      : []),
    ...curated,
  ])
  return {
    provider: "gemini-cli",
    source: configured ? "config" : "curated",
    models,
    defaultModel: resolved,
    note: configured
      ? "Auto-selected from your Gemini CLI settings."
      : "Pick any Gemini model — Gemini 2.5 Flash works out of the box on the free tier.",
  }
}

function discoverAntigravityCliModels(): ModelDiscoveryResult {
  const resolved = resolveAntigravityModelId()
  const curated = CURATED_MODELS["antigravity-cli"]
  const models = dedupeModels([
    ...(resolved && !curated.some((c) => c.id === resolved)
      ? [{ id: resolved, label: resolved, hint: "Configured default", recommended: true }]
      : []),
    ...curated,
  ])
  return {
    provider: "antigravity-cli",
    source: "config",
    models,
    defaultModel: resolved,
    note: "Recommended models available through Antigravity CLI.",
  }
}

/**
 * Discovers available models for any supported AI provider.
 * Always returns a structured result and never throws on network/CLI errors.
 */
export async function discoverModelsForProvider(
  input: DiscoverModelsInput
): Promise<ModelDiscoveryResult> {
  switch (input.provider) {
    case "ollama":
      return discoverOllamaModels(input.baseUrl)
    case "lmstudio":
      return discoverLmStudioModels(input.baseUrl)
    case "custom-openai":
      return discoverCustomOpenAiModels(input.baseUrl, input.apiKey)
    case "openai":
      return discoverOpenAiModels(input.apiKey)
    case "anthropic":
      return discoverAnthropicModels(input.apiKey)
    case "google":
      return discoverGoogleModels(input.apiKey)
    case "openrouter":
      return discoverOpenRouterModels(input.apiKey)
    case "groq":
      return discoverGroqModels(input.apiKey)
    case "deepseek":
      return discoverDeepSeekModels(input.apiKey)
    case "opencode-cli":
      return discoverOpenCodeModels()
    case "codex-cli":
      return discoverCodexCliModels()
    case "claude-code":
      return discoverClaudeCodeModels()
    case "gemini-cli":
      return discoverGeminiCliModels()
    case "antigravity-cli":
      return discoverAntigravityCliModels()
  }
}
