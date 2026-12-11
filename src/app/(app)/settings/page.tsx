import { auth } from "@/features/auth/config"
import { getEffectiveAiConfigForUser } from "@/shared/lib/ai-provider"
import { AI_PROVIDER_META } from "@/shared/lib/ai-providers/constants"
import { getUserAiKeyStatus } from "@/features/settings/services/user-ai-settings.service"
import { SettingsOverview } from "@/features/settings/components/settings-overview"

export const dynamic = "force-dynamic"

/** /settings is the tab shell; this page is the quick-status hub and map. */
export default async function SettingsPage() {
  const session = await auth()
  let aiSummary: {
    providerLabel: string
    model: string
    configured: boolean
  } | null = null

  if (session?.user?.id) {
    try {
      const [status, effective] = await Promise.all([
        getUserAiKeyStatus(session.user.id),
        getEffectiveAiConfigForUser(session.user.id),
      ])
      const meta = AI_PROVIDER_META[effective.provider]
      aiSummary = {
        providerLabel: meta?.label ?? effective.provider,
        model: effective.model,
        configured:
          Boolean(status.provider) ||
          Boolean(status.configured) ||
          Boolean(status.envConfigured),
      }
    } catch {
      aiSummary = null
    }
  }

  return <SettingsOverview aiSummary={aiSummary} />
}
