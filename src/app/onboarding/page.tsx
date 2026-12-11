import { redirect } from "next/navigation"
import { requireUser } from "@/features/auth/guards"
import { prisma } from "@/shared/lib/prisma"
import { OnboardingWizard } from "@/features/onboarding/components/onboarding-wizard"
import { getAiSetupSnapshot } from "@/features/onboarding/services/ai-setup.service"

export default async function OnboardingPage() {
  const session = await requireUser()

  const userId = session.user.id

  const [profile, ai, resumeCount] = await Promise.all([
    prisma.playerProfile.findUnique({ where: { userId } }),
    getAiSetupSnapshot(userId),
    prisma.resume.count({
      where: { userId, status: { not: "ARCHIVED" } },
    }),
  ])

  if (profile?.onboardedAt) redirect("/dashboard")

  return (
    <OnboardingWizard
      name={session.user.name ?? "there"}
      currentRole={profile?.currentRole ?? ""}
      targetRole={profile?.targetRole ?? ""}
      experienceLevel={profile?.experienceLevel ?? ""}
      applicationGoalTarget={profile?.applicationGoalTarget ?? 10}
      applicationGoalPeriod={profile?.applicationGoalPeriod ?? "WEEKLY"}
      savedProvider={ai.savedProvider}
      savedModel={ai.model}
      savedBaseUrls={ai.baseUrls}
      hasSavedKey={ai.hasSavedKey}
      {...(ai.last4 ? { last4: ai.last4 } : {})}
      canInstallClis={ai.canInstallClis}
      diagnostics={ai.diagnostics}
      resumeCount={resumeCount}
    />
  )
}
