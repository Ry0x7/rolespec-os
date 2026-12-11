import { NextResponse } from "next/server"
import { auth } from "@/features/auth/config"
import { isAiProvider } from "@/shared/lib/ai-providers/constants"
import { tryDecryptSecret } from "@/shared/lib/secret-box"
import {
  getUserAiKeyStatus,
  getUserAiSettings,
} from "@/features/settings/services/user-ai-settings.service"
import { discoverModelsForProvider } from "@/features/onboarding/lib/model-discovery"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/**
 * Discovers available models for a provider using the key/baseUrl entered in
 * the setup form (or the caller's saved settings when left blank). Never
 * persists credentials and never echoes keys back in the response.
 */
export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as {
    provider?: string
    apiKey?: string
    baseUrl?: string
  } | null

  const provider = body?.provider
  if (!provider || !isAiProvider(provider)) {
    return NextResponse.json({ error: "Unknown provider" }, { status: 400 })
  }

  let effectiveKey = typeof body.apiKey === "string" ? body.apiKey.trim() : ""
  let effectiveBaseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : ""

  if (!effectiveKey || !effectiveBaseUrl) {
    const [settingsRow, status] = await Promise.all([
      !effectiveKey ? getUserAiSettings(session.user.id) : Promise.resolve(null),
      !effectiveBaseUrl ? getUserAiKeyStatus(session.user.id) : Promise.resolve(null),
    ])
    if (!effectiveKey && settingsRow?.provider === provider) {
      const decrypted = tryDecryptSecret(settingsRow.apiKeyEnc)
      if (decrypted) effectiveKey = decrypted
    }
    if (!effectiveBaseUrl && status?.baseUrls?.[provider]) {
      effectiveBaseUrl = status.baseUrls[provider] ?? ""
    }
  }

  const result = await discoverModelsForProvider({
    provider,
    ...(effectiveKey ? { apiKey: effectiveKey } : {}),
    ...(effectiveBaseUrl ? { baseUrl: effectiveBaseUrl } : {}),
  })

  return NextResponse.json(result)
}
