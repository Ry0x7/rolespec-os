import { NextResponse } from "next/server"
import { auth } from "@/features/auth/config"
import {
  AI_PROVIDERS,
  AI_PROVIDER_META,
  isAiProvider,
  type AiProvider,
} from "@/shared/lib/ai-providers/constants"
import { clearOpenCodeModelsCache } from "@/shared/lib/ai-providers/opencode-models"
import { getUserAiKeyStatus } from "@/features/settings/services/user-ai-settings.service"
import {
  clearProviderDiagnosticsCache,
  diagnoseProvider,
  diagnoseProviders,
} from "@/features/onboarding/lib/provider-diagnostics"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function envKeyProviders(): AiProvider[] {
  return AI_PROVIDERS.filter((provider) => {
    const envVar = AI_PROVIDER_META[provider].credentialEnvVar
    return Boolean(envVar && process.env[envVar]?.trim())
  })
}

/**
 * Freshly probes one provider (when `?provider=` is passed) or all providers.
 * Always clears the short snapshot cache so a user who just installed or signed
 * in sees the updated status immediately.
 */
export async function GET(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const requested = searchParams.get("provider")

  clearProviderDiagnosticsCache()
  clearOpenCodeModelsCache()

  const status = await getUserAiKeyStatus(session.user.id)
  const options = {
    storedKeyProviders: status.configured && status.provider ? [status.provider] : [],
    envKeyProviders: envKeyProviders(),
    ...(status.baseUrls ? { baseUrls: status.baseUrls } : {}),
  }

  if (requested) {
    if (!isAiProvider(requested)) {
      return NextResponse.json({ error: "Unknown provider" }, { status: 400 })
    }
    const diagnostic = await diagnoseProvider(requested, options)
    return NextResponse.json({ diagnostic })
  }

  const diagnostics = await diagnoseProviders(AI_PROVIDERS, options)
  return NextResponse.json({ diagnostics })
}
