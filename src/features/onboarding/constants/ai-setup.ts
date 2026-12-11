/**
 * Plain-language AI setup choices for first-run onboarding and the guided
 * setup panel in Settings.
 *
 * This module is client-safe on purpose: it carries only labels, copy and the
 * mapping onto the runtime providers in `src/shared/lib/ai-providers/constants.ts`.
 * No filesystem, process or network access belongs here.
 */

import type { AiProvider } from "@/shared/lib/ai-providers/constants"

export type AiSetupGroupId = "free" | "subscriptions" | "api" | "local"

/**
 * How the provider authenticates. Drives which setup fields the UI shows.
 *
 * - `cli-session`: the vendor's own CLI owns the login; RoleSpec never sees it.
 * - `local-server`: no account, only a local HTTP server and a downloaded model.
 * - `api-key`: a key the user pastes, stored encrypted by the existing settings service.
 */
export type AiCredentialKind = "cli-session" | "local-server" | "api-key"

export interface AiSetupProviderGuide {
  provider: AiProvider
  label: string
  /** One line for the choice card. */
  tagline: string
  credentialKind: AiCredentialKind
  /** What the user needs before RoleSpec can use it. Normal language. */
  requirement: string
  /** Ordered, non-technical setup guidance. */
  steps: string[]
  /** Official command to run, when the official flow is a CLI command. */
  command?: string
  /** True when RoleSpec can install this CLI directly with one click (npm). */
  canInstallInApp?: boolean
  /** Human-readable package label shown on the install button. */
  installLabel?: string
  /** True when RoleSpec can launch the CLI's interactive sign-in flow. */
  canLaunchLogin?: boolean
  /** True when the user can enter a custom OpenAI-compatible base URL. */
  supportsBaseUrl?: boolean
  /** True when API key may be omitted (e.g. local custom OpenAI servers). */
  apiKeyOptional?: boolean
  /** Official install / sign-in documentation. */
  docsUrl?: string
  /** Official API-key page, for `api-key` providers. */
  keyUrl?: string
  keyPlaceholder?: string
  /** Extra caution shown in the panel. */
  note?: string
}

export interface AiSetupGroup {
  id: AiSetupGroupId
  label: string
  tagline: string
  description: string
  /** Provider chosen automatically when the group has exactly one. */
  providers: AiSetupProviderGuide[]
}

export const AI_SETUP_GROUPS: readonly AiSetupGroup[] = [
  {
    id: "free",
    label: "Free & Zero-Cost CLI",
    tagline: "Gemini CLI or OpenCode",
    description:
      "Start with free hosted tiers right away — install directly from here with one click, sign in with your own account, and pay $0.",
    providers: [
      {
        provider: "gemini-cli",
        label: "Google Gemini CLI",
        tagline: "Generous free tier with your Google account",
        credentialKind: "cli-session",
        requirement:
          "Install Google's Gemini CLI with one click below and sign in with your Google account.",
        steps: [
          "Click Install Gemini CLI below (one-time setup).",
          "Click Sign in to connect your Google account.",
          "Click Save and test connection.",
        ],
        command: "gemini",
        canInstallInApp: true,
        installLabel: "Gemini CLI",
        canLaunchLogin: true,
        docsUrl: "https://github.com/google-gemini/gemini-cli",
        note: "Google's free Gemini CLI tier includes generous daily requests with a personal Google account. RoleSpec runs it in an empty scratch folder.",
      },
      {
        provider: "opencode-cli",
        label: "OpenCode (Free models)",
        tagline: "Zero-cost hosted models, no account needed",
        credentialKind: "cli-session",
        requirement:
          "Install the OpenCode CLI with one click below. Its free models need no API key.",
        steps: [
          "Click Install OpenCode CLI below (one-time setup).",
          "Pick one of the detected free models.",
          "Click Save and test connection.",
        ],
        command: "opencode models",
        canInstallInApp: true,
        installLabel: "OpenCode CLI",
        canLaunchLogin: true,
        docsUrl: "https://opencode.ai/docs/",
        note: "Free models are supplied by OpenCode and can change or be rate-limited. RoleSpec runs the CLI in an empty scratch folder with tools disabled.",
      },
    ],
  },
  {
    id: "subscriptions",
    label: "Use Your Subscription",
    tagline: "ChatGPT, Claude, or Google Antigravity",
    description:
      "Connect a ChatGPT, Claude, or Google Antigravity subscription you already have — no extra API billing.",
    providers: [
      {
        provider: "codex-cli",
        label: "ChatGPT (Codex CLI)",
        tagline: "Uses your ChatGPT Plus or Pro plan",
        credentialKind: "cli-session",
        requirement:
          "A ChatGPT Plus or Pro subscription and OpenAI's Codex CLI installed and signed in.",
        steps: [
          "Click Install Codex CLI below (one-time setup).",
          "Click Sign in to authenticate with your ChatGPT account.",
          "Click Save and test connection.",
        ],
        command: "codex login",
        canInstallInApp: true,
        installLabel: "Codex CLI",
        canLaunchLogin: true,
        docsUrl: "https://developers.openai.com/codex/cli/",
        note: "RoleSpec never reads or copies your ChatGPT login. Codex CLI keeps its own sign-in on this computer.",
      },
      {
        provider: "claude-code",
        label: "Claude (Claude Code)",
        tagline: "Uses your Claude Pro or Team plan",
        credentialKind: "cli-session",
        requirement:
          "A Claude Pro or Team subscription and Anthropic's Claude Code installed and signed in.",
        steps: [
          "Click Install Claude Code below (one-time setup).",
          "Click Sign in to authenticate with your Claude account.",
          "Click Save and test connection.",
        ],
        command: "claude auth login",
        canInstallInApp: true,
        installLabel: "Claude Code",
        canLaunchLogin: true,
        docsUrl: "https://code.claude.com/docs/en/setup",
        note: "RoleSpec never reads or copies your Claude login. Claude Code keeps its own credentials on this computer.",
      },
      {
        provider: "antigravity-cli",
        label: "Google Antigravity CLI",
        tagline: "Uses your existing Antigravity Google sign-in",
        credentialKind: "cli-session",
        requirement:
          "Install Antigravity once from antigravity.google and sign in with Google.",
        steps: [
          "Download and install Antigravity from antigravity.google.",
          "Run `agy` once to sign in with Google.",
          "Come back here and click Save and test connection.",
        ],
        command: "agy",
        canInstallInApp: false,
        canLaunchLogin: true,
        docsUrl: "https://antigravity.google",
        note: "RoleSpec uses the Google sign-in already cached by Antigravity on this computer. No API key is stored.",
      },
    ],
  },
  {
    id: "api",
    label: "Use an API Key",
    tagline: "OpenRouter, OpenAI, Anthropic, Gemini, Groq, DeepSeek, Custom",
    description:
      "Fast, reliable, and works anywhere. Paste an API key (encrypted locally with AES-256-GCM) or connect any OpenAI-compatible endpoint.",
    providers: [
      {
        provider: "openrouter",
        label: "OpenRouter",
        tagline: "One key for 200+ models (OpenAI, Claude, Gemini, Llama)",
        credentialKind: "api-key",
        requirement: "An OpenRouter API key (free models & pay-as-you-go available).",
        steps: [
          "Create an API key at openrouter.ai/keys.",
          "Paste it below and click Save and test.",
        ],
        keyUrl: "https://openrouter.ai/keys",
        keyPlaceholder: "sk-or-v1-...",
        docsUrl: "https://openrouter.ai/docs",
      },
      {
        provider: "openai",
        label: "OpenAI API",
        tagline: "GPT-4o, GPT-4.1 & reasoning models",
        credentialKind: "api-key",
        requirement: "An OpenAI API key with billing enabled.",
        steps: ["Create an API key in the OpenAI dashboard.", "Paste it below and test."],
        keyUrl: "https://platform.openai.com/api-keys",
        keyPlaceholder: "sk-...",
        docsUrl: "https://platform.openai.com/docs",
      },
      {
        provider: "anthropic",
        label: "Anthropic API",
        tagline: "Claude Sonnet, Opus & Haiku",
        credentialKind: "api-key",
        requirement: "An Anthropic API key with billing enabled.",
        steps: [
          "Create an API key in the Anthropic console.",
          "Paste it below and test.",
        ],
        keyUrl: "https://console.anthropic.com/settings/keys",
        keyPlaceholder: "sk-ant-...",
        docsUrl: "https://docs.anthropic.com",
      },
      {
        provider: "google",
        label: "Google Gemini API",
        tagline: "Gemini 2.5 Flash & Pro (free tier available)",
        credentialKind: "api-key",
        requirement: "A Google AI Studio API key. A free tier is available.",
        steps: [
          "Create an API key in Google AI Studio.",
          "Paste it below and test.",
        ],
        keyUrl: "https://aistudio.google.com/apikey",
        keyPlaceholder: "AIza...",
        docsUrl: "https://ai.google.dev/gemini-api/docs",
      },
      {
        provider: "groq",
        label: "Groq",
        tagline: "Ultra-fast Llama & Qwen inference (generous free tier)",
        credentialKind: "api-key",
        requirement: "A Groq API key from console.groq.com.",
        steps: [
          "Create an API key in the Groq Console.",
          "Paste it below and test.",
        ],
        keyUrl: "https://console.groq.com/keys",
        keyPlaceholder: "gsk_...",
        docsUrl: "https://console.groq.com/docs",
      },
      {
        provider: "deepseek",
        label: "DeepSeek",
        tagline: "Low-cost DeepSeek Chat & Reasoner",
        credentialKind: "api-key",
        requirement: "A DeepSeek API key with credit on the account.",
        steps: [
          "Create an API key in the DeepSeek platform.",
          "Paste it below and test.",
        ],
        keyUrl: "https://platform.deepseek.com/api_keys",
        keyPlaceholder: "sk-...",
        docsUrl: "https://api-docs.deepseek.com",
      },
      {
        provider: "custom-openai",
        label: "Custom OpenAI-Compatible",
        tagline: "Together, Fireworks, Mistral, LiteLLM, vLLM, or any /v1 server",
        credentialKind: "api-key",
        requirement:
          "Any OpenAI-compatible Base URL (for example https://api.together.xyz/v1 or http://localhost:8000/v1).",
        steps: [
          "Enter the server's Base URL ending in /v1.",
          "Enter the model id and optional API key, then test.",
        ],
        supportsBaseUrl: true,
        apiKeyOptional: true,
        keyPlaceholder: "Optional API key (leave blank for local servers)",
      },
    ],
  },
  {
    id: "local",
    label: "Local & Offline AI",
    tagline: "Ollama or LM Studio on this computer",
    description:
      "Run open models completely offline. Nothing leaves your machine; requires downloading a model first.",
    providers: [
      {
        provider: "ollama",
        label: "Ollama",
        tagline: "Simple local model runner",
        credentialKind: "local-server",
        requirement:
          "Ollama must be installed, running, and have at least one model downloaded.",
        steps: [
          "Install Ollama and start it.",
          "Download a model (for example `ollama pull qwen2.5vl:7b`).",
          "Come back here and click Save and test.",
        ],
        command: "ollama pull qwen2.5vl:7b",
        supportsBaseUrl: true,
        docsUrl: "https://ollama.com/download",
        note: "RoleSpec connects to http://localhost:11434/v1 by default, or any custom Ollama URL you enter.",
      },
      {
        provider: "lmstudio",
        label: "LM Studio",
        tagline: "Desktop app for local models",
        credentialKind: "local-server",
        requirement:
          "LM Studio must be running its local server and a model must be loaded.",
        steps: [
          "Install LM Studio and download a model in the app.",
          "Start the local server from LM Studio's Developer tab.",
          "Come back here and click Save and test.",
        ],
        supportsBaseUrl: true,
        docsUrl: "https://lmstudio.ai/",
        note: "RoleSpec connects to http://localhost:1234/v1 by default, or any custom LM Studio URL you enter.",
      },
    ],
  },
] as const

const PROVIDER_GROUP = new Map<AiProvider, AiSetupGroupId>(
  AI_SETUP_GROUPS.flatMap((group) =>
    group.providers.map((guide) => [guide.provider, group.id] as const)
  )
)

const PROVIDER_GUIDE = new Map<AiProvider, AiSetupProviderGuide>(
  AI_SETUP_GROUPS.flatMap((group) =>
    group.providers.map((guide) => [guide.provider, guide] as const)
  )
)

export function aiSetupGroupForProvider(provider: AiProvider): AiSetupGroupId | null {
  return PROVIDER_GROUP.get(provider) ?? null
}

export function aiSetupGuideFor(provider: AiProvider): AiSetupProviderGuide | null {
  return PROVIDER_GUIDE.get(provider) ?? null
}

export function aiSetupGroupById(id: AiSetupGroupId): AiSetupGroup | null {
  return AI_SETUP_GROUPS.find((group) => group.id === id) ?? null
}

/** Providers whose key is stored encrypted by `saveUserAiSettings`. */
export function providerUsesApiKey(provider: AiProvider): boolean {
  return aiSetupGuideFor(provider)?.credentialKind === "api-key"
}
