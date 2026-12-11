import { redirect } from "next/navigation"
import { auth } from "@/features/auth/config"
import { getEffectiveAiConfigForUser } from "@/shared/lib/ai-provider"
import { AI_PROVIDER_META } from "@/shared/lib/ai-providers/constants"
import { getAiSetupSnapshot } from "@/features/onboarding/services/ai-setup.service"
import { SettingsAiStudio } from "@/features/settings/components/settings-ai-studio"
import { WebResearchCard } from "@/features/settings/components/web-research-card"
import { Badge } from "@/shared/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card"

export const dynamic = "force-dynamic"

export default async function SettingsAiPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/unlock")

  const [snapshot, effective] = await Promise.all([
    getAiSetupSnapshot(session.user.id),
    getEffectiveAiConfigForUser(session.user.id),
  ])

  const meta = AI_PROVIDER_META[effective.provider]
  const activeDiag = snapshot.diagnostics[effective.provider]

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <CardTitle>AI Provider &amp; Model</CardTitle>
              <CardDescription>
                Pick a free CLI, your existing subscription, an API key, or a local
                model. Install CLIs, sign in, and test your connection right here.
              </CardDescription>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-1.5">
              <Badge
                variant={activeDiag?.status === "ready" ? "success" : "brand"}
                size="sm"
              >
                Active: {meta?.label ?? effective.provider}
              </Badge>
              <span className="max-w-[16rem] truncate font-mono text-xs text-muted-foreground">
                {effective.model}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <SettingsAiStudio
            savedProvider={snapshot.savedProvider}
            savedModel={snapshot.model}
            savedBaseUrls={snapshot.baseUrls}
            hasSavedKey={snapshot.hasSavedKey}
            {...(snapshot.last4 ? { last4: snapshot.last4 } : {})}
            fallbackProvider={effective.provider}
            fallbackModel={effective.model}
            canInstallClis={snapshot.canInstallClis}
            diagnostics={snapshot.diagnostics}
          />
        </CardContent>
      </Card>

      <WebResearchCard />
    </div>
  )
}
