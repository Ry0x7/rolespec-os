import { describe, it, expect, beforeEach, vi } from "vitest"
import { isValidElement, type ReactElement, type ReactNode } from "react"

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  redirect: vi.fn(),
  loadCareerProfile: vi.fn(),
  listImportableResumes: vi.fn(),
  listIntakeRuns: vi.fn(),
}))

vi.mock("@/features/auth/config", () => ({ auth: mocks.auth }))
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }))
vi.mock("@/features/career-profile/services/career-profile.service", () => ({
  loadCareerProfile: mocks.loadCareerProfile,
}))
vi.mock("@/features/career-profile/services/import-resume.service", () => ({
  listImportableResumes: mocks.listImportableResumes,
}))
vi.mock("@/features/intake/services/intake-run.service", () => ({
  listIntakeRuns: mocks.listIntakeRuns,
}))
// The real card is a client component whose imports reach the server actions;
// this file guards the page's prop mapping, so the card itself is a stub.
vi.mock("@/features/career-profile/components/profile-data-transfer", () => ({
  ProfileDataTransfer: () => null,
}))

import { ProfileDataTransfer } from "@/features/career-profile/components/profile-data-transfer"
import CareerProfilePage from "../page"

const profile = {
  id: "profile-1",
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  experienceLevel: "SENIOR",
  locations: "Remote",
  openToRelocation: true,
  workModes: ["REMOTE"],
  workAuthorization: "Anywhere",
  requiresSponsorship: "no",
  salaryMin: null,
  salaryMax: null,
  salaryPeriod: null,
  salaryCurrency: null,
  careerGoals: "Ship useful software",
  contactFullName: "Ada Lovelace",
  contactEmail: "ada@example.com",
  contactLocation: "London",
  githubUrl: null,
  websiteUrl: null,
  roleFamilies: [{ id: "family-1", name: "Engineering" }],
  targetRoles: [{ id: "role-1", title: "Engineer", active: true }],
  evidence: [
    {
      id: "evidence-github",
      kind: "PROJECT",
      source: "GITHUB_IMPORT_CANDIDATE",
      status: "CANDIDATE",
      title: "Sentinel Rocket",
      organization: "GitHub",
      details: null,
      outcome: null,
      startDate: null,
      endDate: null,
      confirmedAt: null,
      metadata: { sourceUrl: "https://github.com/sentinel/rocket" },
      capabilityLinks: [],
    },
    {
      id: "evidence-plain",
      kind: "PROJECT",
      source: "USER_ENTERED",
      status: "CONFIRMED",
      title: "Plain fact",
      organization: null,
      details: null,
      outcome: null,
      startDate: null,
      endDate: null,
      confirmedAt: new Date("2025-01-02T03:04:05.000Z"),
      metadata: null,
      capabilityLinks: [],
    },
  ],
  capabilities: [
    {
      id: "capability-1",
      name: "TypeScript",
      category: "Languages",
      confirmed: true,
      confirmedAt: new Date("2025-01-02T03:04:05.000Z"),
      selfAssessment: "EXPERT",
      notes: null,
      evidenceLinks: [],
    },
  ],
}

/** Depth-first search for the element the page hands the given component. */
function findElementByType(
  node: ReactNode,
  type: unknown
): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) {
    for (const child of node as ReactNode[]) {
      const found = findElementByType(child, type)
      if (found) return found
    }
    return null
  }
  if (!isValidElement(node)) return null
  if (node.type === type) return node as ReactElement<Record<string, unknown>>
  const { children } = node.props as { children?: ReactNode }
  return findElementByType(children, type)
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ user: { id: "user-1" } })
  mocks.redirect.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`)
  })
  mocks.loadCareerProfile.mockResolvedValue(profile)
  mocks.listImportableResumes.mockResolvedValue([])
  mocks.listIntakeRuns.mockResolvedValue([])
})

describe("career profile page → Backup & restore card", () => {
  // Regression: the page used to hand the card `profile.evidence` unchanged. A
  // Prisma row has no `sourceUrl` (the link lives under `metadata`), so the CSV
  // export silently wrote an empty cell and every source link was lost.
  it("maps evidence rows so sourceUrl comes from metadata, not the raw Prisma row", async () => {
    const tree = await CareerProfilePage({
      searchParams: Promise.resolve({ setup: "0" }),
    })
    const card = findElementByType(tree, ProfileDataTransfer)
    expect(card).not.toBeNull()

    const rows = card!.props.evidence as Array<Record<string, unknown>>
    expect(rows).toHaveLength(2)

    const github = rows.find((row) => row.id === "evidence-github")
    expect(github).toBeDefined()
    expect(github?.sourceUrl).toBe("https://github.com/sentinel/rocket")
    expect(github).not.toHaveProperty("metadata")
    expect(github).toMatchObject({
      kind: "PROJECT",
      source: "GITHUB_IMPORT_CANDIDATE",
      status: "CANDIDATE",
      title: "Sentinel Rocket",
      organization: "GitHub",
      confirmedAt: null,
    })

    // A row without a recorded page must reach the card as null, not inherit
    // another row's link.
    const plain = rows.find((row) => row.id === "evidence-plain")
    expect(plain).toBeDefined()
    expect(plain?.sourceUrl).toBeNull()
  })
})
