"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Gift,
  KeyRound,
  Laptop,
  Loader2,
  LogIn,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { Label } from "@/shared/ui/label"
import { Select } from "@/shared/ui/select"
import { cn } from "@/shared/lib/utils"
import {
  AI_PROVIDER_META,
  type AiProvider,
} from "@/shared/lib/ai-providers/constants"
import {
  AI_SETUP_GROUPS,
  aiSetupGroupById,
  aiSetupGuideFor,
  type AiSetupGroupId,
} from "../constants/ai-setup"
import type {
  DiscoveredModel,
  ModelDiscoveryResult,
} from "../lib/model-discovery"
import type { ProviderDiagnostic } from "../lib/provider-diagnostics"
import type {
  AiConnectionTestFailure,
  AiConnectionTestResult,
} from "../lib/ai-connection-test"
import { ConnectionResult } from "./connection-result"

const GROUP_ICONS = {
  free: Gift,
  subscriptions: Sparkles,
  api: KeyRound,
  local: Laptop,
} as const

/** `opencode/glm-5.3-flash-free` → `GLM 5.3 Flash Free`. */
function modelLabel(id: string): string {
  const slug = id.split("/")[1] ?? id
  return slug
    .split("-")
    .map((part) => (part.length > 0 ? part[0].toUpperCase() + part.slice(1) : part))
    .join(" ")
}

function normalizeModelId(id: string): string {
  return id.trim().toLowerCase().replace(/:latest$/, "")
}

function formatModelOptionLabel(entry: DiscoveredModel): string {
  const base =
    entry.label && entry.label !== entry.id
      ? `${entry.label} (${entry.id})`
      : entry.id
  return entry.hint ? `${base} — ${entry.hint}` : base
}

function diagnosticBadge(diagnostic?: ProviderDiagnostic) {
  if (!diagnostic) return <Badge variant="neutral" size="sm">Check</Badge>
  switch (diagnostic.status) {
    case "ready":
      return <Badge variant="success" size="sm">Ready</Badge>
    case "needs-setup":
      return <Badge variant="warning" size="sm">Setup</Badge>
    case "unavailable":
      return <Badge variant="neutral" size="sm">Not installed</Badge>
    default:
      return <Badge variant="neutral" size="sm">Check</Badge>
  }
}

export interface AiSetupPanelProps {
  savedProvider: AiProvider | null
  hasSavedKey: boolean
  last4?: string
  diagnostics: Record<AiProvider, ProviderDiagnostic>
  group: AiSetupGroupId
  provider: AiProvider
  model: string
  apiKey: string
  baseUrl?: string
  canInstallClis?: boolean
  /** Hide onboarding-only heading / skip affordance when embedded in Settings. */
  mode?: "onboarding" | "settings"
  onGroupChange: (group: AiSetupGroupId) => void
  onProviderChange: (provider: AiProvider) => void
  onModelChange: (value: string) => void
  onApiKeyChange: (value: string) => void
  onBaseUrlChange?: (value: string) => void
  onDiagnosticUpdate?: (provider: AiProvider, diagnostic: ProviderDiagnostic) => void
  onSaveAndTest: () => void
  onSkip?: () => void
  pending: boolean
  saveError: string | null
  failure?: AiConnectionTestFailure | null
  result?: AiConnectionTestResult | null
  onRetry?: () => void
}

/**
 * Plug-and-play AI setup surface shared by Onboarding and Settings → AI.
 * Supports one-click CLI installation with live streamed output, guided CLI
 * sign-in, live status refresh, API keys with direct key links, custom
 * OpenAI-compatible base URLs, and local Ollama/LM Studio models.
 */
export function AiSetupPanel({
  savedProvider,
  hasSavedKey,
  last4,
  diagnostics,
  group,
  provider,
  model,
  apiKey,
  baseUrl = "",
  canInstallClis = false,
  mode = "onboarding",
  onGroupChange,
  onProviderChange,
  onModelChange,
  onApiKeyChange,
  onBaseUrlChange,
  onDiagnosticUpdate,
  onSaveAndTest,
  onSkip,
  pending,
  saveError,
  failure,
  result,
  onRetry,
}: AiSetupPanelProps) {
  const [confirmSkip, setConfirmSkip] = useState(false)
  const [trackedProvider, setTrackedProvider] = useState<AiProvider>(provider)
  const [installing, setInstalling] = useState(false)
  const [installLogs, setInstallLogs] = useState<string[]>([])
  const [installStatus, setInstallStatus] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const [launchingLogin, setLaunchingLogin] = useState(false)
  const [loginNotice, setLoginNotice] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [copiedCommand, setCopiedCommand] = useState(false)
  const [discoveredByProvider, setDiscoveredByProvider] = useState<
    Partial<Record<AiProvider, ModelDiscoveryResult>>
  >({})
  const [detectingModels, setDetectingModels] = useState(false)
  const [customModelMode, setCustomModelMode] = useState(false)
  const [modelSearch, setModelSearch] = useState("")
  const installAbortRef = useRef<AbortController | null>(null)
  const modelsAbortRef = useRef<AbortController | null>(null)
  const logContainerRef = useRef<HTMLPreElement | null>(null)
  const currentModelRef = useRef(model)
  const customModelModeRef = useRef(customModelMode)
  const onModelChangeRef = useRef(onModelChange)

  useEffect(() => {
    currentModelRef.current = model
    customModelModeRef.current = customModelMode
    onModelChangeRef.current = onModelChange
  }, [model, customModelMode, onModelChange])

  // Reset per-provider transient install/login/filter state when switching
  // providers during render (React's recommended pattern instead of setState in effect).
  if (trackedProvider !== provider) {
    setTrackedProvider(provider)
    setInstalling(false)
    setInstallLogs([])
    setInstallStatus(null)
    setLoginNotice(null)
    setCopiedCommand(false)
    setCustomModelMode(false)
    setModelSearch("")
  }

  const selectedGroup = aiSetupGroupById(group)
  const guide = aiSetupGuideFor(provider)
  const meta = AI_PROVIDER_META[provider]
  const diagnostic = diagnostics[provider]
  const discovery = discoveredByProvider[provider]

  const fetchAvailableModels = useCallback(
    async (
      targetProvider: AiProvider,
      overrides?: { apiKey?: string; baseUrl?: string }
    ) => {
      modelsAbortRef.current?.abort()
      const controller = new AbortController()
      modelsAbortRef.current = controller
      setDetectingModels(true)

      try {
        const res = await fetch("/api/ai/models", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider: targetProvider,
            ...(overrides?.apiKey?.trim() ? { apiKey: overrides.apiKey.trim() } : {}),
            ...(overrides?.baseUrl?.trim() ? { baseUrl: overrides.baseUrl.trim() } : {}),
          }),
          signal: controller.signal,
        })
        if (!res.ok) return
        const data = (await res.json()) as ModelDiscoveryResult
        if (controller.signal.aborted) return

        setDiscoveredByProvider((prev) => ({ ...prev, [targetProvider]: data }))

        // Auto-select the best detected model when blank, or when live discovery
        // proves the current default isn't actually available on this provider.
        if (data.models.length > 0 && !customModelModeRef.current) {
          const current = currentModelRef.current.trim()
          const matchesDetected =
            current.length > 0 &&
            data.models.some(
              (entry) => normalizeModelId(entry.id) === normalizeModelId(current)
            )
          const preferred = data.defaultModel || data.models[0]?.id || ""
          if ((!current || (data.source === "live" && !matchesDetected)) && preferred) {
            onModelChangeRef.current(preferred)
          }
        }
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return
      } finally {
        if (modelsAbortRef.current === controller) {
          setDetectingModels(false)
          modelsAbortRef.current = null
        }
      }
    },
    []
  )

  // Auto-detect models when switching providers or after pasting an API key / Base URL.
  useEffect(() => {
    const trimmedKey = apiKey.trim()
    const trimmedUrl = baseUrl.trim()
    const hasPendingCredentialEdit = trimmedKey.length > 0 || trimmedUrl.length > 0
    const delayMs = hasPendingCredentialEdit ? 500 : 0

    // Avoid firing halfway through typing a tiny URL or partial key.
    if (trimmedUrl.length > 0 && !/^https?:\/\/.+/i.test(trimmedUrl)) {
      return
    }
    if (trimmedKey.length > 0 && trimmedKey.length < 8) {
      return
    }

    const timer = window.setTimeout(() => {
      void fetchAvailableModels(provider, {
        apiKey: trimmedKey,
        baseUrl: trimmedUrl,
      })
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
      modelsAbortRef.current?.abort()
    }
  }, [provider, apiKey, baseUrl, fetchAvailableModels])

  // Abort any in-flight CLI install stream if the user switches providers.
  useEffect(() => {
    return () => {
      installAbortRef.current?.abort()
      installAbortRef.current = null
    }
  }, [provider])

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }, [installLogs])

  useEffect(() => {
    return () => {
      installAbortRef.current?.abort()
      modelsAbortRef.current?.abort()
    }
  }, [])

  const refreshDiagnostic = useCallback(
    async (targetProvider: AiProvider) => {
      setRefreshing(true)
      try {
        const res = await fetch(
          `/api/ai/diagnostics?provider=${encodeURIComponent(targetProvider)}`,
          { cache: "no-store" }
        )
        if (res.ok) {
          const data = (await res.json()) as { diagnostic?: ProviderDiagnostic }
          if (data.diagnostic) {
            onDiagnosticUpdate?.(targetProvider, data.diagnostic)
          }
        }
        await fetchAvailableModels(targetProvider, { apiKey, baseUrl })
      } catch {
        // Network error — keep existing diagnostic.
      } finally {
        setRefreshing(false)
      }
    },
    [apiKey, baseUrl, fetchAvailableModels, onDiagnosticUpdate]
  )

  async function handleInstallCli() {
    if (installing) return
    installAbortRef.current?.abort()
    const controller = new AbortController()
    installAbortRef.current = controller

    setInstalling(true)
    setInstallLogs([])
    setInstallStatus(null)
    setLoginNotice(null)

    try {
      const response = await fetch("/api/ai/cli-install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        const err = (await response.json().catch(() => null)) as {
          error?: string
        } | null
        setInstallStatus({
          ok: false,
          message: err?.error ?? "Could not start the installer.",
        })
        setInstalling(false)
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const events = buffer.split("\n\n")
        buffer = events.pop() ?? ""
        for (const rawEvent of events) {
          const line = rawEvent.trim()
          if (!line.startsWith("data:")) continue
          try {
            const payload = JSON.parse(line.slice(5).trim()) as {
              type: "log" | "done" | "error"
              line?: string
              message?: string
              ok?: boolean
              diagnostic?: ProviderDiagnostic
            }
            if (payload.type === "log" && payload.line) {
              setInstallLogs((prev) => [...prev.slice(-80), payload.line!])
            } else if (payload.type === "done" || payload.type === "error") {
              setInstallStatus({
                ok: Boolean(payload.ok),
                message: payload.message ?? (payload.ok ? "Installed." : "Installation failed."),
              })
              if (payload.diagnostic) {
                onDiagnosticUpdate?.(provider, payload.diagnostic)
              }
              if (payload.ok) {
                void fetchAvailableModels(provider, { apiKey, baseUrl })
              }
            }
          } catch {
            // Ignore malformed SSE frame.
          }
        }
      }
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") {
        setInstallStatus({
          ok: false,
          message:
            error instanceof Error
              ? error.message
              : "Installation interrupted. Try again or install manually.",
        })
      }
    } finally {
      setInstalling(false)
      installAbortRef.current = null
    }
  }

  async function handleLaunchLogin() {
    if (launchingLogin) return
    setLaunchingLogin(true)
    setLoginNotice(null)
    try {
      const response = await fetch("/api/ai/cli-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      })
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean
        hint?: string
        error?: string
      } | null
      setLoginNotice(
        data?.error ??
          data?.hint ??
          "Sign-in window opened. Complete sign-in, then click Re-check status."
      )
    } catch {
      setLoginNotice("Could not launch sign-in automatically. Run the command below in a terminal.")
    } finally {
      setLaunchingLogin(false)
    }
  }

  function handleCopyCommand(cmd: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return
    void navigator.clipboard.writeText(cmd).then(() => {
      setCopiedCommand(true)
      window.setTimeout(() => setCopiedCommand(false), 1800)
    })
  }

  const diagnosticModels: DiscoveredModel[] = useMemo(
    () =>
      (diagnostic?.models ?? []).map((id, index) => ({
        id,
        label: provider === "opencode-cli" ? modelLabel(id) : id,
        recommended: index === 0,
      })),
    [diagnostic?.models, provider]
  )

  const detectedModels: DiscoveredModel[] = useMemo(() => {
    if (discovery && discovery.models.length > 0) return discovery.models
    if (diagnosticModels.length > 0) return diagnosticModels
    return (meta.suggestedModels ?? []).map((id, index) => ({
      id,
      label: id,
      recommended: index === 0,
    }))
  }, [discovery, diagnosticModels, meta.suggestedModels])

  const filteredModels = useMemo(() => {
    const query = modelSearch.trim().toLowerCase()
    if (!query) return detectedModels
    return detectedModels.filter(
      (entry) =>
        entry.id.toLowerCase().includes(query) ||
        entry.label.toLowerCase().includes(query) ||
        (entry.hint?.toLowerCase().includes(query) ?? false)
    )
  }, [detectedModels, modelSearch])

  if (!selectedGroup || !guide) return null

  const isApiKey = guide.credentialKind === "api-key"
  const isCli = guide.credentialKind === "cli-session"
  const supportsBaseUrl = Boolean(guide.supportsBaseUrl || meta.supportsBaseUrl)
  const apiKeyOptional = Boolean(guide.apiKeyOptional || meta.apiKeyOptional)
  const keyAlreadySaved = isApiKey && savedProvider === provider && hasSavedKey
  const requiresKeyInput =
    isApiKey && !apiKeyOptional && !keyAlreadySaved && apiKey.trim().length === 0
  const requiresBaseUrl =
    provider === "custom-openai" && baseUrl.trim().length === 0 && diagnostic?.status !== "ready"

  const suggestedModels = meta.suggestedModels ?? []
  const effectiveResult = result ?? failure
  const busy = pending || installing
  const hasDetectedList = detectedModels.length > 0
  const showModelSearch = detectedModels.length > 15
  const effectiveSelectValue =
    model.trim() ||
    discovery?.defaultModel ||
    diagnostic?.configuredModel ||
    detectedModels[0]?.id ||
    ""
  const currentModelInFiltered = filteredModels.some(
    (entry) => entry.id === effectiveSelectValue
  )

  return (
    <div className="space-y-4">
      {mode === "onboarding" && (
        <div>
          <h1 className="text-lg font-bold sm:text-xl">Connect your AI</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Pick a free CLI, your existing subscription, an API key, or a local model.
            Everything works offline too, and you can switch anytime.
          </p>
        </div>
      )}

      {/* 1. Category picker */}
      <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="AI options">
        {AI_SETUP_GROUPS.map((option) => {
          const Icon = GROUP_ICONS[option.id]
          const selected = option.id === group
          const readyCount = option.providers.filter(
            (p) => diagnostics[p.provider]?.status === "ready"
          ).length
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                onGroupChange(option.id)
                setConfirmSkip(false)
              }}
              disabled={busy}
              className={cn(
                "flex min-h-[76px] flex-col items-start gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-brand-500/70 bg-brand-500/10"
                  : "border-border bg-muted/20 hover:border-border/80 hover:bg-muted/40"
              )}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <Icon className="h-4 w-4 shrink-0 text-brand-400" aria-hidden="true" />
                  {option.label}
                </span>
                {readyCount > 0 && (
                  <Badge variant="success" size="sm">
                    {readyCount} ready
                  </Badge>
                )}
              </span>
              <span className="line-clamp-1 text-xs text-muted-foreground">
                {option.tagline}
              </span>
            </button>
          )
        })}
      </div>

      {/* 2. Provider picker inside the selected category */}
      {selectedGroup.providers.length > 1 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            Choose a provider:
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {selectedGroup.providers.map((option) => {
              const active = option.provider === provider
              return (
                <button
                  key={option.provider}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onProviderChange(option.provider)
                    setConfirmSkip(false)
                  }}
                  disabled={busy}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-brand-500/70 bg-brand-500/10"
                      : "border-border bg-card/40 hover:bg-muted/40"
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{option.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {option.tagline}
                    </span>
                  </span>
                  <span className="shrink-0">
                    {diagnosticBadge(diagnostics[option.provider])}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 3. Selected provider plug-and-play setup card */}
      <div className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold">{guide.label}</p>
            <p className="text-xs text-muted-foreground">{guide.requirement}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {diagnosticBadge(diagnostic)}
            {(isCli || guide.credentialKind === "local-server") && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy || refreshing}
                onClick={() => void refreshDiagnostic(provider)}
                title="Re-check whether this provider is installed and ready"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
                  aria-hidden="true"
                />
                Re-check
              </Button>
            )}
          </div>
        </div>

        {diagnostic && (
          <div className="space-y-1 text-xs text-muted-foreground sm:text-sm">
            <p>{diagnostic.message}</p>
            {diagnostic.detail && diagnostic.status !== "ready" && (
              <p className="text-xs text-muted-foreground">{diagnostic.detail}</p>
            )}
          </div>
        )}

        {/* One-click CLI install & guided sign-in bar */}
        {isCli && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {canInstallClis &&
                guide.canInstallInApp &&
                diagnostic?.reason === "not-installed" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleInstallCli()}
                    loading={installing}
                    disabled={pending}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {installing
                      ? `Installing ${guide.installLabel ?? guide.label}...`
                      : `Install ${guide.installLabel ?? guide.label}`}
                  </Button>
                )}

              {canInstallClis &&
                guide.canLaunchLogin &&
                diagnostic?.reason !== "not-installed" && (
                  <Button
                    type="button"
                    size="sm"
                    variant={diagnostic?.status === "ready" ? "secondary" : "default"}
                    onClick={() => void handleLaunchLogin()}
                    loading={launchingLogin}
                    disabled={busy}
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    {diagnostic?.status === "ready" ? "Sign in / Switch account" : "Sign in"}
                  </Button>
                )}

              {guide.docsUrl && (
                <a
                  href={guide.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-brand-400 underline-offset-4 hover:underline"
                >
                  Setup guide
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            {installLogs.length > 0 && (
              <pre
                ref={logContainerRef}
                className="max-h-36 overflow-y-auto rounded-md border border-border bg-background/80 p-2.5 font-mono text-[11px] leading-relaxed text-muted-foreground"
              >
                {installLogs.join("\n")}
              </pre>
            )}

            {installStatus && (
              <p
                role="status"
                className={cn(
                  "rounded-md border px-3 py-2 text-xs",
                  installStatus.ok
                    ? "border-green-600/30 bg-green-600/5 text-green-700 dark:text-green-400"
                    : "border-error/40 bg-error/5 text-error"
                )}
              >
                {installStatus.message}
              </p>
            )}

            {loginNotice && (
              <p
                role="status"
                className="rounded-md border border-brand-500/30 bg-brand-500/5 px-3 py-2 text-xs text-foreground"
              >
                {loginNotice}
              </p>
            )}
          </div>
        )}

        {/* Base URL field for Custom OpenAI-compatible, Ollama, and LM Studio */}
        {supportsBaseUrl && onBaseUrlChange && (
          <div className="space-y-1.5">
            <Label htmlFor="onboarding-base-url">
              Base URL{" "}
              {provider === "custom-openai" ? "(required)" : "(optional override)"}
            </Label>
            <Input
              id="onboarding-base-url"
              type="url"
              value={baseUrl}
              onChange={(event) => onBaseUrlChange(event.target.value)}
              disabled={busy}
              placeholder={meta.defaultBaseUrl ?? "https://api.example.com/v1"}
            />
            <p className="text-xs text-muted-foreground">
              {provider === "custom-openai"
                ? "Any OpenAI-compatible endpoint ending in /v1 (Together, Fireworks, Mistral, LiteLLM, vLLM, etc.)."
                : `Leave empty to use the default (${meta.defaultBaseUrl}).`}
            </p>
          </div>
        )}

        {/* API Key input */}
        {isApiKey && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="onboarding-api-key">
                  {guide.label.replace(/\s+API$/i, "")} API key
                  {apiKeyOptional ? " (optional)" : ""}
                </Label>
                {keyAlreadySaved && (
                  <Badge variant="success" size="sm">
                    saved …{last4}
                  </Badge>
                )}
              </div>
              {guide.keyUrl && (
                <a
                  href={guide.keyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 underline-offset-4 hover:underline"
                >
                  Get API key
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <Input
              id="onboarding-api-key"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(event) => onApiKeyChange(event.target.value)}
              disabled={busy}
              placeholder={
                keyAlreadySaved
                  ? "Enter a new key to replace the saved one"
                  : guide.keyPlaceholder ?? "Paste your API key"
              }
            />
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Encrypted locally with AES-256-GCM before storage. Never sent anywhere except{" "}
              {guide.label}.
            </p>
          </div>
        )}

        {/* Auto-detected model selector (with search for large catalogs + manual override) */}
        <div className="space-y-2 rounded-md border border-border/80 bg-background/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor="onboarding-model" className="text-xs font-semibold text-foreground">
                Model
              </Label>
              {detectingModels ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Detecting available models...
                </span>
              ) : discovery?.source === "live" && detectedModels.length > 0 ? (
                <Badge variant="success" size="sm">
                  {detectedModels.length} detected
                </Badge>
              ) : discovery?.source === "config" && detectedModels.length > 0 ? (
                <Badge variant="neutral" size="sm">
                  Auto-detected
                </Badge>
              ) : hasDetectedList ? (
                <Badge variant="neutral" size="sm">
                  {detectedModels.length} recommended
                </Badge>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                disabled={busy || detectingModels}
                onClick={() =>
                  void fetchAvailableModels(provider, { apiKey, baseUrl })
                }
                title="Auto-detect available models from this provider"
              >
                <RefreshCw
                  className={cn("h-3 w-3", detectingModels && "animate-spin")}
                  aria-hidden="true"
                />
                Detect models
              </Button>
              {hasDetectedList && (
                <button
                  type="button"
                  onClick={() => setCustomModelMode((prev) => !prev)}
                  disabled={busy}
                  className="text-xs font-medium text-brand-400 underline-offset-4 hover:underline"
                >
                  {customModelMode ? "Pick from list" : "Custom ID"}
                </button>
              )}
            </div>
          </div>

          {hasDetectedList && !customModelMode ? (
            <div className="space-y-2">
              {showModelSearch && (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={modelSearch}
                    onChange={(event) => setModelSearch(event.target.value)}
                    disabled={busy}
                    placeholder={`Filter ${detectedModels.length} models (e.g. flash, sonnet, gpt-4o)...`}
                    className="h-8 pl-8 text-xs"
                    aria-label="Filter available models"
                  />
                </div>
              )}

              <Select
                id="onboarding-model"
                value={effectiveSelectValue}
                onChange={(event) => onModelChange(event.target.value)}
                disabled={busy}
              >
                {!currentModelInFiltered && effectiveSelectValue && (
                  <option value={effectiveSelectValue}>{effectiveSelectValue}</option>
                )}
                {filteredModels.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {formatModelOptionLabel(entry)}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Input
                id="onboarding-model"
                value={model}
                onChange={(event) => onModelChange(event.target.value)}
                disabled={busy}
                placeholder={
                  discovery?.defaultModel ||
                  diagnostic?.configuredModel ||
                  meta.defaultModel
                }
              />
              {suggestedModels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground">Quick picks:</span>
                  {suggestedModels.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onModelChange(preset)}
                      disabled={busy}
                      className={cn(
                        "rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors",
                        model === preset
                          ? "border-brand-500/60 bg-brand-500/15 text-foreground"
                          : "border-border bg-background/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                      )}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {discovery?.error ? (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              {discovery.error}
            </p>
          ) : discovery?.note ? (
            <p className="text-xs text-muted-foreground">{discovery.note}</p>
          ) : null}
        </div>

        {/* Fallback manual command when not ready */}
        {diagnostic?.status !== "ready" && guide.command && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/60 px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <code className="min-w-0 truncate font-mono text-xs">{guide.command}</code>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-2 text-xs"
              onClick={() => handleCopyCommand(guide.command!)}
            >
              {copiedCommand ? (
                <>
                  <Check className="h-3 w-3 text-green-500" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </>
              )}
            </Button>
          </div>
        )}

        {guide.docsUrl && !isCli && (
          <a
            href={guide.docsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 underline-offset-4 hover:underline"
          >
            Open {guide.label} docs
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        )}

        {guide.note && (
          <p className="rounded-md border border-border/70 bg-background/40 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
            {guide.note}
          </p>
        )}
      </div>

      {saveError && (
        <p className="text-sm text-error" role="alert">
          {saveError}
        </p>
      )}

      {effectiveResult && (
        <ConnectionResult
          result={effectiveResult}
          onRetry={onRetry}
          retrying={pending}
          onSelectModel={onModelChange}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={onSaveAndTest}
          loading={pending}
          disabled={busy || requiresKeyInput || requiresBaseUrl}
          className="w-full sm:w-auto"
        >
          {pending ? "Saving & testing..." : "Save and test connection"}
        </Button>
        <span className="text-xs text-muted-foreground">
          Saves your selection and verifies it with a quick test request.
        </span>
      </div>

      {mode === "onboarding" && onSkip && (
        confirmSkip ? (
          <div className="space-y-3 rounded-lg border border-amber-600/30 bg-amber-600/5 p-3">
            <p className="text-sm font-medium">Continue without AI?</p>
            <p className="text-xs text-muted-foreground sm:text-sm">
              PDF/DOCX text import, resume editing, application tracking and job
              discovery still work. You can connect a provider later in Settings → AI.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={onSkip} disabled={busy}>
                Continue without AI
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirmSkip(false)}
                disabled={busy}
              >
                Go back
              </Button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmSkip(true)}
            disabled={busy}
            className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
          >
            I&apos;ll set up AI later
          </button>
        )
      )}
    </div>
  )
}
