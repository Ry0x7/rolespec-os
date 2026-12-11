import Link from "next/link"
import { redirect } from "next/navigation"
import { auth } from "@/features/auth/config"
import { PageShell } from "@/shared/components/page-shell"
import { buttonVariants } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"
import { CapabilitiesCard } from "@/features/career-profile/components/capabilities-card"
import { CareerPathExplorer } from "@/features/career-path/components/career-path-explorer"
import { buildCareerPath } from "@/features/career-path/engine"
import { ContactsForm } from "@/features/career-profile/components/contacts-form"
import { EvidenceCard } from "@/features/career-profile/components/evidence-card"
import { ImportLinkedinCard } from "@/features/career-profile/components/import-linkedin-card"
import { ImportResumeCard } from "@/features/career-profile/components/import-resume-card"
import { ImportWebSourcesCard } from "@/features/career-profile/components/import-web-sources-card"
import { IntakePanel } from "@/features/intake/components/intake-panel"
import { PreferencesForm } from "@/features/career-profile/components/preferences-form"
import { ProfileDataTransfer } from "@/features/career-profile/components/profile-data-transfer"
import { ProfileQuickActions } from "@/features/career-profile/components/profile-quick-actions"
import { TaskTabs } from "@/shared/components/task-tabs"
import { CareerSetupWizard } from "@/features/career-profile/components/setup/career-setup-wizard"
import { TargetRolesCard } from "@/features/career-profile/components/target-roles-card"
import {
  computeSectionCompleteness,
  summarizeSectionCompleteness,
} from "@/features/career-profile/lib/section-completeness"
import { loadCareerProfile } from "@/features/career-profile/services/career-profile.service"
import { serializeMoney } from "@/shared/lib/money/money"
import { listImportableResumes } from "@/features/career-profile/services/import-resume.service"
import { listIntakeRuns } from "@/features/intake/services/intake-run.service"

/** Only an http(s) address recorded by an importer is offered as a source link. */
function evidenceSourceUrl(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null
  const value = (metadata as Record<string, unknown>).sourceUrl
  return typeof value === "string" && /^https?:\/\//i.test(value) ? value : null
}

/** `searchParams` is a promise in Next.js 16. */
export default async function CareerProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect("/unlock")

  // Everything below is read through the session user's own profile id — there
  // is no route parameter to tamper with.
  const [profile, importableResumes, intakeRuns] = await Promise.all([
    loadCareerProfile(session.user.id),
    listImportableResumes(session.user.id),
    listIntakeRuns(session.user.id, 5),
  ])
  const { setup } = await searchParams

  // A profile that says nothing about direction has never been filled in, so
  // the guided setup is the more useful first screen than four empty cards.
  const needsSetup =
    !profile.experienceLevel && profile.targetRoles.length === 0 && !profile.careerGoals
  const pinned = setup === "1"
  // `?setup=0` is how the wizard says "the user chose the cards instead" — a
  // still-empty profile would otherwise be handed straight back to `needsSetup`.
  const declined = setup === "0"

  const familyNameById = new Map(profile.roleFamilies.map((f) => [f.id, f.name]))
  const evidenceTitleById = new Map(profile.evidence.map((e) => [e.id, e.title]))
  // Career Path Intelligence is deterministic and read-only: it measures the
  // same confirmed facts the cards below edit, and only the explicit approval
  // action can write a target role. It is computed here so the client receives
  // plain, serialisable results rather than Prisma rows.
  const careerPath = buildCareerPath({
    experienceLevel: profile.experienceLevel,
    locations: profile.locations,
    workAuthorization: profile.workAuthorization,
    requiresSponsorship: profile.requiresSponsorship,
    targetRoleTitles: profile.targetRoles.map((role) => role.title),
    capabilities: profile.capabilities.map((capability) => ({
      id: capability.id,
      name: capability.name,
      confirmed: capability.confirmed,
      selfAssessment: capability.selfAssessment,
      links: capability.evidenceLinks.map((link) => ({
        id: link.id,
        evidenceId: link.evidenceId,
        depth: link.depth,
        hasMeasuredOutcome: link.hasMeasuredOutcome,
        lastUsedAt: link.lastUsedAt,
      })),
    })),
    evidence: profile.evidence.map((item) => ({
      id: item.id,
      title: item.title,
      kind: item.kind,
      status: item.status,
      outcome: item.outcome,
      sourceUrl: evidenceSourceUrl(item.metadata),
    })),
  })

  const sectionItems = computeSectionCompleteness({
    contactFullName: profile.contactFullName,
    contactEmail: profile.contactEmail,
    experienceLevel: profile.experienceLevel,
    activeTargetRoleCount: profile.targetRoles.filter((role) => role.active).length,
    evidenceCount: profile.evidence.length,
    capabilityCount: profile.capabilities.length,
  })
  const sectionSummary = summarizeSectionCompleteness(sectionItems)
  // The chat tab uses these to ask for the next useful fact instead of
  // repeating something the profile already records.
  const intakeMissingFields = [
    !profile.contactFullName ? "contactFullName" : null,
    !profile.contactEmail ? "contactEmail" : null,
    !profile.contactLocation ? "contactLocation" : null,
    profile.targetRoles.filter((role) => role.active).length === 0 ? "targetRole" : null,
    !profile.evidence.some((item) => item.kind === "EXPERIENCE") ? "experience" : null,
    profile.capabilities.length === 0 ? "skills" : null,
  ].filter((field): field is string => field !== null)

  if (pinned || (needsSetup && !declined)) {
    return (
      <PageShell>
        <CareerSetupWizard
          pinned={pinned}
          exitHref={needsSetup ? "/career-profile?setup=0" : "/career-profile"}
          preferences={{
            experienceLevel: profile.experienceLevel,
            locations: profile.locations,
            openToRelocation: profile.openToRelocation,
            workModes: profile.workModes,
            workAuthorization: profile.workAuthorization,
            requiresSponsorship: profile.requiresSponsorship,
            salaryMin: serializeMoney(profile.salaryMin),
            salaryMax: serializeMoney(profile.salaryMax),
            salaryPeriod: profile.salaryPeriod,
            salaryCurrency: profile.salaryCurrency,
            careerGoals: profile.careerGoals,
          }}
          targetRoles={profile.targetRoles.map((role) => ({
            id: role.id,
            title: role.title,
          }))}
          evidence={profile.evidence.map((item) => ({
            id: item.id,
            kind: item.kind,
            title: item.title,
            organization: item.organization,
          }))}
          capabilities={profile.capabilities.map((capability) => ({
            id: capability.id,
            name: capability.name,
          }))}
        />
      </PageShell>
    )
  }

  const completeByKey = new Map(
    sectionItems.map((item) => [item.key, item.complete] as const)
  )
  const completionPct =
    sectionSummary.total > 0
      ? Math.round((sectionSummary.complete / sectionSummary.total) * 100)
      : 0

  return (
    <PageShell>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight">Career Profile</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Your private, canonical record of what you have done, what you can do, and
            where you want to go.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <div className="h-1.5 w-36 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand-500 transition-[width] duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
            <span className="text-xs font-medium tabular-nums text-muted-foreground">
              {sectionSummary.complete} of {sectionSummary.total} sections complete
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/career-profile?setup=1"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
          >
            Guided setup
          </Link>
        </div>
      </div>

      <ProfileQuickActions keyboardOnly />
      <TaskTabs label="Career profile tasks" defaultId="intake" items={[
        { id: "intake", label: "Add & review" },
        { id: "contact", label: "Contact", complete: completeByKey.get("contact") ?? null },
        { id: "target-roles", label: "Jobs I want", complete: completeByKey.get("target-roles") ?? null },
        { id: "preferences", label: "Work preferences", complete: completeByKey.get("preferences") ?? null },
        { id: "evidence", label: "Work history", complete: completeByKey.get("evidence") ?? null },
        { id: "capabilities", label: "Skills", complete: completeByKey.get("capabilities") ?? null },
        { id: "career-paths", label: "Career paths" },
        { id: "profile-backup", label: "Backup" },
      ]}>

      {/*
        Start with import: one resume, chat or public profile fills the same
        review queue and can update every section below. The individual forms
        stay available as a pill sub-selector without stacking duplicate tab bars.
      */}
      <div id="intake" data-tour="career-intake" className="scroll-mt-28">
        <TaskTabs
          variant="pills"
          label="Profile import method"
          defaultId="unified-intake"
          items={[
            { id: "unified-intake", label: "Unified intake" },
            { id: "resume-import", label: "Resume file" },
            { id: "linkedin-import", label: "LinkedIn PDF" },
            { id: "web-import", label: "GitHub / Website" },
          ]}
        >
          <div id="unified-intake">
            <IntakePanel
              initialRuns={intakeRuns}
              resumes={importableResumes.map((resume) => ({
                id: resume.id,
                title: resume.title,
              }))}
              githubUrl={profile.githubUrl}
              websiteUrl={profile.websiteUrl}
              missingFields={intakeMissingFields}
            />
          </div>

          <div id="resume-import" className="scroll-mt-28">
            <ImportResumeCard resumes={importableResumes} />
          </div>

          <div id="linkedin-import" className="scroll-mt-28">
            <ImportLinkedinCard />
          </div>

          <div id="web-import" className="scroll-mt-28">
            <ImportWebSourcesCard
              githubUrl={profile.githubUrl}
              websiteUrl={profile.websiteUrl}
            />
          </div>
        </TaskTabs>
      </div>

      {/*
        Both forms below are keyed on the profile's own `updatedAt` so a
        `router.refresh()` after a save remounts them against the row that was
        just written. Without it a `<select>` kept the option that was selected
        when the page first loaded, which read as "my change did not save" even
        though it had.
      */}
      <div id="contact" className="scroll-mt-28">
        <ContactsForm
          key={`contacts-${profile.updatedAt.toISOString()}`}
          values={{
            contactFullName: profile.contactFullName,
            contactEmail: profile.contactEmail,
            contactPhone: profile.contactPhone,
            contactLocation: profile.contactLocation,
            linkedinUrl: profile.linkedinUrl,
            githubUrl: profile.githubUrl,
            websiteUrl: profile.websiteUrl,
          }}
        />
      </div>

      <div id="target-roles" className="scroll-mt-28">
        <TargetRolesCard
          roleFamilies={profile.roleFamilies.map((family) => ({
            id: family.id,
            name: family.name,
            notes: family.notes,
          }))}
          targetRoles={profile.targetRoles.map((role) => ({
            id: role.id,
            title: role.title,
            priority: role.priority,
            active: role.active,
            roleFamilyId: role.roleFamilyId,
            roleFamilyName: role.roleFamilyId
              ? familyNameById.get(role.roleFamilyId) ?? null
              : null,
          }))}
        />
      </div>

      <div id="preferences" className="scroll-mt-28">
        <PreferencesForm
          key={profile.updatedAt.toISOString()}
          values={{
            experienceLevel: profile.experienceLevel,
            locations: profile.locations,
            openToRelocation: profile.openToRelocation,
            workModes: profile.workModes,
            workAuthorization: profile.workAuthorization,
            requiresSponsorship: profile.requiresSponsorship,
            salaryMin: serializeMoney(profile.salaryMin),
            salaryMax: serializeMoney(profile.salaryMax),
            salaryPeriod: profile.salaryPeriod,
            salaryCurrency: profile.salaryCurrency,
            careerGoals: profile.careerGoals,
          }}
        />
      </div>

      <div id="evidence" className="scroll-mt-28">
        <EvidenceCard
          evidence={profile.evidence.map((item) => ({
            id: item.id,
            kind: item.kind,
            source: item.source,
            status: item.status,
            title: item.title,
            organization: item.organization,
            details: item.details,
            outcome: item.outcome,
            startDate: item.startDate,
            endDate: item.endDate,
            confirmedAt: item.confirmedAt,
            sourceUrl: evidenceSourceUrl(item.metadata),
          }))}
        />
      </div>

      <div id="capabilities" className="scroll-mt-28">
        <CapabilitiesCard
          // Only confirmed evidence is offered, matching the server action: an
          // unconfirmed candidate must not become a strength input before the
          // user has vouched for it.
          evidenceOptions={profile.evidence
            .filter((item) => item.status === "CONFIRMED")
            .map((item) => ({
              id: item.id,
              title: item.title,
              kind: item.kind,
            }))}
          capabilities={profile.capabilities.map((capability) => ({
            id: capability.id,
            name: capability.name,
            category: capability.category,
            confirmed: capability.confirmed,
            confirmedAt: capability.confirmedAt,
            selfAssessment: capability.selfAssessment,
            notes: capability.notes,
            links: capability.evidenceLinks.map((link) => ({
              id: link.id,
              evidenceId: link.evidenceId,
              evidenceTitle:
                link.evidence?.title ?? evidenceTitleById.get(link.evidenceId) ?? "Evidence",
              depth: link.depth,
              hasMeasuredOutcome: link.hasMeasuredOutcome,
              outcomeNote: link.outcomeNote,
              lastUsedAt: link.lastUsedAt,
            })),
          }))}
        />
      </div>
      <div id="career-paths" className="scroll-mt-28">
        <CareerPathExplorer
          result={careerPath}
          approvedTitles={profile.targetRoles.map((role) => role.title)}
        />
      </div>
      <div id="profile-backup">
        <ProfileDataTransfer
          // The export needs the source link the other cards already derive
          // from `metadata`; a raw Prisma row does not carry `sourceUrl`.
          evidence={profile.evidence.map((item) => ({
            id: item.id,
            kind: item.kind,
            source: item.source,
            status: item.status,
            title: item.title,
            organization: item.organization,
            details: item.details,
            outcome: item.outcome,
            startDate: item.startDate,
            endDate: item.endDate,
            confirmedAt: item.confirmedAt,
            sourceUrl: evidenceSourceUrl(item.metadata),
          }))}
          capabilities={profile.capabilities}
        />
      </div>
      </TaskTabs>
    </PageShell>
  )
}
