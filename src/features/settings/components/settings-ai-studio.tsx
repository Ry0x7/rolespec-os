"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import type { AiProvider } from "@/shared/lib/ai-providers/constants"
import {
  configureAndTestAiProvider,
  testSavedAiProvider,
} from "@/features/onboarding/actions/ai-setup.actions"
import {
  aiSetupGroupById,
  aiSetupGroupForProvider,
  type AiSetupGroupId,
} from "@/features/onboarding/constants/ai-setup"
import type { AiConnectionTestResult } from "@/features/onboarding/lib/ai-connection-test"
import type { ProviderDiagnostic } from "@/features/onboarding/lib/provider-diagnostics"
import { AiSetupPanel } from "@/features/onboarding/components/ai-setup-panel"

interface SettingsAiStudioProps {
  savedProvider: AiProvider | null
  savedModel: string | null
  savedBaseUrls?: Partial<Record<AiProvider, string>>
  hasSavedKey: boolean
  last4?: string
  fallbackProvider: AiProvider
  fallbackModel: string
  canInstallClis: boolean
  diagnostics: Record<AiProvider, ProviderDiagnostic>
}

/**
 * Interactive AI setup inside Settings → AI. Mirrors the plug-and-play
 * onboarding flow: one-click CLI installs, guided sign-in, API key storage,
 * custom OpenAI-compatible base URLs, and live connection testing.
 */
export function SettingsAiStudio({
  savedProvider,
  savedModel,
  savedBaseUrls = {},
  hasSavedKey,
  last4,
  fallbackProvider,
  fallbackModel,
  canInstallClis,
  diagnostics: initialDiagnostics,
}: SettingsAiStudioProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [diagnostics, setDiagnostics] =
    useState<Record<AiProvider, ProviderDiagnostic>>(initialDiagnostics)

  const initialProvider = savedProvider ?? fallbackProvider
  const initialGroup: AiSetupGroupId =
    aiSetupGroupForProvider(initialProvider) ?? "free"

  const [group, setGroup] = useState<AiSetupGroupId>(initialGroup)
  const [provider, setProvider] = useState<AiProvider>(initialProvider)
  const [model, setModel] = useState(savedModel ?? (savedProvider ? "" : fallbackModel))
  const [baseUrls, setBaseUrls] =
    useState<Partial<Record<AiProvider, string>>>(savedBaseUrls)
  const [apiKey, setApiKey] = useState("")
  const [saveError, setSaveError] = useState<string | null>(null)
  const [result, setResult] = useState<AiConnectionTestResult | null>(null)

  function defaultModelFor(nextProvider: AiProvider): string {
    const diag = diagnostics[nextProvider]
    if (diag?.models && diag.models.length > 0) return diag.models[0] ?? ""
    return ""
  }

  function handleGroupChange(nextGroup: AiSetupGroupId) {
    setGroup(nextGroup)
    const options = aiSetupGroupById(nextGroup)?.providers ?? []
    if (!options.some((item) => item.provider === provider)) {
      const first = options[0]
      if (first) {
        setProvider(first.provider)
        setModel(defaultModelFor(first.provider))
      }
    }
    setApiKey("")
    setResult(null)
    setSaveError(null)
  }

  function handleProviderChange(nextProvider: AiProvider) {
    setProvider(nextProvider)
    setModel(defaultModelFor(nextProvider))
    setApiKey("")
    setResult(null)
    setSaveError(null)
  }

  function handleSaveAndTest() {
    startTransition(async () => {
      setSaveError(null)
      const currentBaseUrl = baseUrls[provider]?.trim()
      const response = await configureAndTestAiProvider({
        provider,
        ...(model.trim() ? { model: model.trim() } : {}),
        ...(currentBaseUrl !== undefined ? { baseUrl: currentBaseUrl } : {}),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      })
      setApiKey("")
      setSaveError(response.saveError ?? null)
      setResult(response.test)
      if (response.saved) {
        if (response.test.ok) {
          toast.success("AI provider connected and saved")
        } else {
          toast.message("Saved — check the connection details below")
        }
        router.refresh()
      } else if (response.saveError) {
        toast.error(response.saveError)
      }
    })
  }

  function handleRetry() {
    startTransition(async () => {
      const test = await testSavedAiProvider()
      setResult(test)
      if (test.ok) {
        toast.success("Connection verified")
        router.refresh()
      }
    })
  }

  return (
    <AiSetupPanel
      mode="settings"
      savedProvider={savedProvider}
      hasSavedKey={hasSavedKey}
      {...(last4 ? { last4 } : {})}
      diagnostics={diagnostics}
      group={group}
      provider={provider}
      model={model}
      apiKey={apiKey}
      baseUrl={baseUrls[provider] ?? ""}
      canInstallClis={canInstallClis}
      onGroupChange={handleGroupChange}
      onProviderChange={handleProviderChange}
      onModelChange={setModel}
      onApiKeyChange={setApiKey}
      onBaseUrlChange={(value) =>
        setBaseUrls((prev) => ({ ...prev, [provider]: value }))
      }
      onDiagnosticUpdate={(target, nextDiag) =>
        setDiagnostics((prev) => ({ ...prev, [target]: nextDiag }))
      }
      onSaveAndTest={handleSaveAndTest}
      onRetry={handleRetry}
      pending={isPending}
      saveError={saveError}
      result={result}
    />
  )
}
