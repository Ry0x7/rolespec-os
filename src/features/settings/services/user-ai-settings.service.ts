import { prisma } from "@/shared/lib/prisma"
import { encryptSecret, secretLast4, tryDecryptSecret } from "@/shared/lib/secret-box"
import {
  AI_PROVIDER_META,
  USER_AI_PROVIDERS,
  isUserAiProvider,
  type UserAiProvider,
} from "@/shared/lib/ai-providers/constants"
import { clearUserAiSettingsCache } from "@/shared/lib/ai-provider"
import { resolveCodexModelId } from "@/shared/lib/ai-providers/codex-paths"
import { resolveOpenCodeModelId } from "@/shared/lib/ai-providers/opencode-models"
import { resolveAntigravityModelId } from "@/shared/lib/ai-providers/antigravity-cli"
import { resolveGeminiCliModelId } from "@/shared/lib/ai-providers/gemini-cli"
import { normalizeOpenAiBaseUrl } from "@/shared/lib/ai-providers/openai-compatible"
import type { Prisma } from "@/generated/prisma/client"

export { USER_AI_PROVIDERS }
export type { UserAiProvider }

/** What the client is allowed to know about a stored key. Never the key itself. */
export interface UserAiKeyStatus {
  provider: UserAiProvider | null
  model: string | null
  baseUrl?: string | null
  baseUrls?: Partial<Record<UserAiProvider, string>>
  configured: boolean
  envConfigured?: boolean
  /** Last 4 characters, for "sk-…a1b2" display. Absent when nothing is stored. */
  last4?: string
  /** The model the provider would use when `model` is unset. */
  defaultModel: string | null
}

function readBaseUrlsFromPreferences(
  preferences: unknown
): Partial<Record<UserAiProvider, string>> {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return {}
  }
  const raw = (preferences as Record<string, unknown>).aiBaseUrls
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Partial<Record<UserAiProvider, string>> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isUserAiProvider(key) && typeof value === "string") {
      const normalized = normalizeOpenAiBaseUrl(value)
      if (normalized) out[key] = normalized
    }
  }
  return out
}

/** The caller's own AI row, or null when they have never saved one. */
export async function getUserAiSettings(userId: string) {
  return prisma.userAiSettings.findUnique({ where: { userId } })
}

/**
 * Provider, model and key presence for the settings UI.
 */
export async function getUserAiKeyStatus(userId: string): Promise<UserAiKeyStatus> {
  const [row, userRow] = await Promise.all([
    getUserAiSettings(userId),
    prisma.user?.findUnique
      ? prisma.user
          .findUnique({
            where: { id: userId },
            select: { preferences: true },
          })
          .catch(() => null)
      : Promise.resolve(null),
  ])
  const provider =
    row?.provider && isUserAiProvider(row.provider) ? row.provider : null
  const plaintext = tryDecryptSecret(row?.apiKeyEnc ?? null)
  const meta = provider ? AI_PROVIDER_META[provider] : null
  const envConfigured = meta?.credentialEnvVar
    ? Boolean(process.env[meta.credentialEnvVar])
    : false
  const baseUrls = readBaseUrlsFromPreferences(userRow?.preferences)
  const activeBaseUrl = provider ? baseUrls[provider] ?? null : null
  const hasBaseUrls = Object.keys(baseUrls).length > 0

  return {
    provider,
    model: row?.model?.trim() ? row.model.trim() : null,
    ...(activeBaseUrl ? { baseUrl: activeBaseUrl } : {}),
    ...(hasBaseUrls ? { baseUrls } : {}),
    configured: plaintext !== null,
    envConfigured,
    ...(plaintext !== null ? { last4: secretLast4(plaintext) } : {}),
    defaultModel: provider
      ? provider === "codex-cli"
        ? resolveCodexModelId()
        : provider === "opencode-cli"
          ? resolveOpenCodeModelId()
          : provider === "antigravity-cli"
            ? resolveAntigravityModelId()
            : provider === "gemini-cli"
              ? resolveGeminiCliModelId()
              : AI_PROVIDER_META[provider].defaultModel
      : null,
  }
}

export interface SaveUserAiSettingsInput {
  provider: UserAiProvider
  /** Empty/absent means "use the provider default". */
  model?: string | null
  /** Optional custom OpenAI-compatible base URL (for custom-openai, ollama, lmstudio). */
  baseUrl?: string | null
  /**
   * `undefined` keeps the stored key (unless `provider` changed, which clears
   * it), `null` clears it, a string replaces it.
   */
  apiKey?: string | null
}

/**
 * Upserts the caller's provider/model and, when asked, their API key. The key is
 * encrypted here — plaintext never reaches Prisma — and the runtime cache for
 * this user is dropped so the next AI call sees the change immediately.
 */
export async function saveUserAiSettings(
  userId: string,
  input: SaveUserAiSettingsInput
) {
  const model = input.model?.trim() ? input.model.trim() : null
  const existing = await getUserAiSettings(userId)
  // Switching provider without supplying a new key drops the old one: an OpenAI
  // key must never be sent to api.deepseek.com. The account then reads as
  // not-configured for the new provider, which is the honest state.
  const switchedProvider = !!existing && existing.provider !== input.provider
  const keyValue =
    input.apiKey === undefined
      ? switchedProvider
        ? { apiKeyEnc: null }
        : {}
      : { apiKeyEnc: input.apiKey === null ? null : encryptSecret(input.apiKey) }

  const values = { provider: input.provider, model, ...keyValue }
  const row = await prisma.userAiSettings.upsert({
    where: { userId },
    create: { userId, ...values },
    update: values,
  })

  if (input.baseUrl !== undefined && AI_PROVIDER_META[input.provider].supportsBaseUrl) {
    const normalized = normalizeOpenAiBaseUrl(input.baseUrl)
    const userRow = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    })
    const currentPrefs =
      userRow?.preferences &&
      typeof userRow.preferences === "object" &&
      !Array.isArray(userRow.preferences)
        ? { ...(userRow.preferences as Record<string, unknown>) }
        : {}
    const currentBaseUrls = readBaseUrlsFromPreferences(currentPrefs)
    if (normalized) {
      currentBaseUrls[input.provider] = normalized
    } else {
      delete currentBaseUrls[input.provider]
    }
    await prisma.user.update({
      where: { id: userId },
      data: {
        preferences: {
          ...currentPrefs,
          aiBaseUrls: currentBaseUrls,
        } as Prisma.InputJsonValue,
      },
    })
  }

  clearUserAiSettingsCache(userId)
  return row
}
