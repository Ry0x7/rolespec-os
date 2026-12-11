/**
 * Provider metadata shared by the runtime resolver (`ai-provider.ts`) and the
 * admin UI. Kept free of `prisma`/node imports so client components can import it.
 */

export const AI_PROVIDERS = [
  "openai",
  "anthropic",
  "deepseek",
  "google",
  "openrouter",
  "groq",
  "custom-openai",
  "ollama",
  "lmstudio",
  "claude-code",
  "codex-cli",
  "gemini-cli",
  "opencode-cli",
  "antigravity-cli",
] as const

export type AiProvider = (typeof AI_PROVIDERS)[number]

export const DEFAULT_AI_PROVIDER: AiProvider = "claude-code"

export function isAiProvider(value: string): value is AiProvider {
  return (AI_PROVIDERS as readonly string[]).includes(value)
}

export const USER_AI_PROVIDERS = AI_PROVIDERS

export type UserAiProvider = AiProvider

export function isUserAiProvider(value: string): value is UserAiProvider {
  return isAiProvider(value)
}

export interface AiProviderMeta {
  label: string
  /** Env var holding the model id, and the hardcoded fallback used when unset. */
  modelEnvVar: string
  defaultModel: string
  /** Credential env var checked for presence in the admin health row; null = none needed. */
  credentialEnvVar: string | null
  /**
   * True when the provider's key can also be stored (encrypted) in AiSettings
   * through the admin UI, instead of only in the environment.
   */
  supportsStoredKey?: boolean
  /**
   * Cheaper model used for `tier: "light"` calls, when the caller has not pinned
   * a model of their own. Absent for local providers, where the model in use is
   * whatever the machine has loaded and cost is not a factor.
   */
  cheapModel?: string
  /** True for providers that cannot run in a serverless deployment. */
  localOnly: boolean
  /** True when the user can set a custom OpenAI-compatible base URL. */
  supportsBaseUrl?: boolean
  /** Default endpoint shown as placeholder when `supportsBaseUrl` is true. */
  defaultBaseUrl?: string
  /** True when an API key is optional (for example local custom endpoints). */
  apiKeyOptional?: boolean
  /** Suggested model presets shown as quick picks in Settings & Onboarding. */
  suggestedModels?: readonly string[]
}

export const AI_PROVIDER_META: Record<AiProvider, AiProviderMeta> = {
  openai: {
    label: "OpenAI",
    modelEnvVar: "OPENAI_MODEL",
    defaultModel: "gpt-4o",
    credentialEnvVar: "OPENAI_API_KEY",
    localOnly: false,
    supportsStoredKey: true,
    cheapModel: "gpt-4o-mini",
    suggestedModels: ["gpt-4o", "gpt-4o-mini", "gpt-4.1", "gpt-4.1-mini"],
  },
  anthropic: {
    label: "Anthropic",
    modelEnvVar: "ANTHROPIC_MODEL",
    defaultModel: "claude-opus-4-8",
    credentialEnvVar: "ANTHROPIC_API_KEY",
    localOnly: false,
    supportsStoredKey: true,
    cheapModel: "claude-haiku-4-5-20251001",
    suggestedModels: ["claude-sonnet-4-5", "claude-opus-4-8", "claude-haiku-4-5-20251001"],
  },
  deepseek: {
    label: "DeepSeek",
    modelEnvVar: "DEEPSEEK_MODEL",
    defaultModel: "deepseek-chat",
    credentialEnvVar: "DEEPSEEK_API_KEY",
    localOnly: false,
    // Deployment-wide DeepSeek credentials are env-only: `storedApiKey()` has no
    // AiSettings column for them. (Personal BYO keys are unaffected.)
    supportsStoredKey: false,
    cheapModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
  },
  google: {
    label: "Google Gemini",
    modelEnvVar: "GOOGLE_MODEL",
    defaultModel: "gemini-2.5-flash",
    credentialEnvVar: "GOOGLE_GENERATIVE_AI_API_KEY",
    localOnly: false,
    // Deployment-wide Google credentials are env-only: `storedApiKey()` has no
    // AiSettings column for them. (Personal BYO keys are unaffected.)
    supportsStoredKey: false,
    cheapModel: "gemini-2.5-flash-lite",
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite"],
  },
  openrouter: {
    label: "OpenRouter",
    modelEnvVar: "OPENROUTER_MODEL",
    defaultModel: "openai/gpt-4o-mini",
    credentialEnvVar: "OPENROUTER_API_KEY",
    localOnly: false,
    supportsStoredKey: false,
    cheapModel: "openai/gpt-4o-mini",
    suggestedModels: [
      "openai/gpt-4o-mini",
      "anthropic/claude-sonnet-4.5",
      "google/gemini-2.5-flash",
      "deepseek/deepseek-chat",
    ],
  },
  groq: {
    label: "Groq",
    modelEnvVar: "GROQ_MODEL",
    defaultModel: "llama-3.3-70b-versatile",
    credentialEnvVar: "GROQ_API_KEY",
    localOnly: false,
    supportsStoredKey: false,
    cheapModel: "llama-3.1-8b-instant",
    suggestedModels: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "qwen/qwen3-32b",
    ],
  },
  "custom-openai": {
    label: "Custom OpenAI-Compatible",
    modelEnvVar: "CUSTOM_OPENAI_MODEL",
    defaultModel: "gpt-4o-mini",
    credentialEnvVar: "CUSTOM_OPENAI_API_KEY",
    localOnly: false,
    supportsStoredKey: false,
    supportsBaseUrl: true,
    defaultBaseUrl: "https://api.together.xyz/v1",
    apiKeyOptional: true,
  },
  ollama: {
    label: "Ollama",
    modelEnvVar: "OLLAMA_MODEL",
    defaultModel: "qwen2.5vl:7b",
    credentialEnvVar: null,
    localOnly: true,
    supportsBaseUrl: true,
    defaultBaseUrl: "http://localhost:11434/v1",
  },
  lmstudio: {
    label: "LM Studio",
    modelEnvVar: "LMSTUDIO_MODEL",
    defaultModel: "qwen3:8b",
    credentialEnvVar: null,
    localOnly: true,
    supportsBaseUrl: true,
    defaultBaseUrl: "http://localhost:1234/v1",
  },
  "claude-code": {
    label: "Claude Code",
    modelEnvVar: "CLAUDE_CODE_MODEL",
    defaultModel: "sonnet",
    credentialEnvVar: "CLAUDE_CODE_OAUTH_TOKEN",
    localOnly: true,
    suggestedModels: ["sonnet", "opus", "haiku"],
  },
  // Auth is the ChatGPT OAuth session that `codex login` writes to
  // ~/.codex/auth.json, so there is no credential env var to check.
  // `defaultModel` is only a last resort: runtime resolution prefers
  // CODEX_CLI_MODEL, then the CLI's own `~/.codex/config.toml` model, because
  // ChatGPT-account model ids retire faster than RoleSpec releases.
  "codex-cli": {
    label: "ChatGPT (Codex CLI)",
    modelEnvVar: "CODEX_CLI_MODEL",
    defaultModel: "gpt-6.1-sol",
    credentialEnvVar: null,
    localOnly: true,
  },
  // Google Gemini CLI (`@google/gemini-cli`) signs in with a Google account
  // (free tier included) or GEMINI_API_KEY on the host machine.
  "gemini-cli": {
    label: "Google Gemini (CLI)",
    modelEnvVar: "GEMINI_CLI_MODEL",
    defaultModel: "gemini-2.5-flash",
    credentialEnvVar: null,
    localOnly: true,
    suggestedModels: ["gemini-2.5-flash", "gemini-2.5-pro"],
  },
  // OpenCode's free tier: `opencode/*` models cost zero, so no API key or
  // subscription is needed. Runtime resolution prefers OPENCODE_MODEL, then the
  // best free model the installed CLI reports (see opencode-models.ts).
  "opencode-cli": {
    label: "OpenCode (free models)",
    modelEnvVar: "OPENCODE_MODEL",
    defaultModel: "opencode/deepseek-v4.1-flash-free",
    credentialEnvVar: null,
    localOnly: true,
  },
  // Antigravity shares one Google sign-in across its app, IDE extensions and
  // CLI, cached in the OS keyring. The CLI is the only thing RoleSpec touches;
  // there is no API key and no credential env var to check.
  "antigravity-cli": {
    label: "Google Antigravity (CLI)",
    modelEnvVar: "ANTIGRAVITY_CLI_MODEL",
    defaultModel: "gemini-4-hydrogen-high",
    credentialEnvVar: null,
    localOnly: true,
  },
}
