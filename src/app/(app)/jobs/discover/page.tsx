import { redirect } from "next/navigation"

import { auth } from "@/features/auth/config"
import { loadCareerProfile } from "@/features/career-profile/services/career-profile.service"
import { BoardSearchLinks } from "@/features/discovery/components/board-search-links"
import { DiscoveryView } from "@/features/discovery/components/discovery-view"
import { listDiscoveryPresets } from "@/features/discovery/presets/service"
import { buildBoardSearchGroups } from "@/features/discovery/services/board-search-groups.service"
import { resolveProfileCountry } from "@/features/discovery/services/market-fit.service"
import { parsePreferences } from "@/features/settings/schemas/preferences.schema"
import { getFirecrawlStatus } from "@/features/settings/services/integration-settings.service"
import { PageShell } from "@/shared/components/page-shell"
import { prisma } from "@/shared/lib/prisma"

/**
 * Job discovery. The searches are derived here so the page can show what will
 * run before the user commits to a run; the run itself is a server action, so
 * no third-party request happens on page load.
 */
export default async function DiscoverJobsPage() {
  const session = await auth()
  if (!session?.user?.id) redirect("/unlock")

  const [profile, user, firecrawl, presets] = await Promise.all([
    loadCareerProfile(session.user.id),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { preferences: true },
    }),
    getFirecrawlStatus(),
    listDiscoveryPresets(session.user.id),
  ])
  // `activeTargetRoleCount` is what the run would search if nothing were
  // capped, so the page can say why some of the user's roles are missing.
  const { groups: boardSearchGroups, activeTargetRoleCount } = buildBoardSearchGroups(profile)
  const { atsWatchlist } = parsePreferences(user?.preferences)

  return (
    <PageShell>
      <div>
        <h1 className="text-2xl font-bold">Find jobs</h1>
        <p className="text-sm text-muted-foreground">
          Postings found from the target roles in your Career Profile or a quick
          ad-hoc search. Save the ones worth tracking — nothing is applied to for
          you.
          {firecrawl.configured
            ? " Web search is on, so results can include company sites and smaller job boards."
            : " Web search is off. Add a Firecrawl key in Settings → AI to search beyond the built-in job boards."}
        </p>
      </div>

      <DiscoveryView
        queries={boardSearchGroups.map((group) => group.role)}
        activeTargetRoleCount={activeTargetRoleCount}
        atsWatchlist={atsWatchlist}
        requiresSponsorship={profile.requiresSponsorship === true}
        marketCountry={resolveProfileCountry(profile.locations ?? [])}
        presets={presets}
        roleOptions={profile.targetRoles.map((role) => ({
          id: role.id,
          title: role.title,
          source: role.source,
          discoveryEnabled: role.discoveryEnabled,
          active: role.active,
        }))}
      />

      <BoardSearchLinks groups={boardSearchGroups} />
    </PageShell>
  )
}
