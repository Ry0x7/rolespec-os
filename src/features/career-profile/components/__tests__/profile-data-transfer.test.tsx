import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

const mocks = vi.hoisted(() => ({
  createCapability: vi.fn(),
  createEvidence: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh, push: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }))
vi.mock("../../actions/career-capability.actions", () => ({
  createCapability: mocks.createCapability,
}))
vi.mock("../../actions/career-evidence.actions", () => ({
  createEvidence: mocks.createEvidence,
}))

import { ProfileDataTransfer } from "../profile-data-transfer"
import { capabilitiesToCsv, evidenceToCsv } from "../../lib/profile-csv"
import type { CapabilityRow, EvidenceRow } from "../../types"

const evidence: EvidenceRow = {
  id: "e1",
  kind: "ACHIEVEMENT",
  source: "USER_ENTERED",
  status: "CONFIRMED",
  title: 'Shipped "zero, downtime" migration',
  organization: "Acme, Inc.",
  details: "Line one\nLine two",
  outcome: "Cut latency 40%",
  startDate: new Date("2024-01-02T00:00:00.000Z"),
  endDate: null,
  confirmedAt: new Date("2024-03-04T05:06:07.000Z"),
}

const candidateEvidence: EvidenceRow = {
  id: "e2",
  kind: "PROJECT",
  source: "RESUME_IMPORT_CANDIDATE",
  status: "CANDIDATE",
  title: "Candidate fact",
  organization: null,
  details: null,
  outcome: null,
  startDate: null,
  endDate: null,
  confirmedAt: null,
  sourceUrl: "https://github.com/acme/candidate",
}

const capability: CapabilityRow = {
  id: "c1",
  name: 'C++ "systems", low-latency',
  category: "Engineering, core",
  confirmed: true,
  confirmedAt: new Date("2024-03-04T05:06:07.000Z"),
  selfAssessment: "STRONG",
  notes: "Line one\nLine two",
  links: [],
}

beforeEach(() => {
  mocks.createCapability.mockReset().mockResolvedValue({ success: true })
  mocks.createEvidence.mockReset().mockResolvedValue({ success: true })
  mocks.refresh.mockReset()
  mocks.success.mockReset()
  mocks.error.mockReset()
})
afterEach(cleanup)

function upload(csv: string) {
  render(<ProfileDataTransfer />)
  const file = new File([csv], "backup.csv", { type: "text/csv" })
  fireEvent.change(screen.getByLabelText("Import profile CSV"), {
    target: { files: [file] },
  })
}

describe("ProfileDataTransfer import", () => {
  it("imports evidence with its multiline and quoted values intact", async () => {
    upload(evidenceToCsv([evidence]))

    await waitFor(() => expect(mocks.createEvidence).toHaveBeenCalledTimes(1))
    const form = mocks.createEvidence.mock.calls[0][0] as FormData
    expect(form.get("kind")).toBe("ACHIEVEMENT")
    expect(form.get("title")).toBe(evidence.title)
    expect(form.get("organization")).toBe(evidence.organization)
    expect(form.get("details")).toBe(evidence.details)
    expect(form.get("outcome")).toBe(evidence.outcome)
    expect(form.get("startDate")).toBe("2024-01-02")
    expect(form.get("endDate")).toBeNull()
    expect(form.get("source")).toBe("USER_ENTERED")
    expect(form.get("status")).toBe("CONFIRMED")
    expect(form.get("confirmedAt")).toBe("2024-03-04T05:06:07.000Z")
    expect(form.get("restore")).toBe("1")
    expect(mocks.refresh).toHaveBeenCalled()
  })

  it("imports the skills CSV instead of treating it as evidence", async () => {
    upload(capabilitiesToCsv([capability]))

    await waitFor(() => expect(mocks.createCapability).toHaveBeenCalledTimes(1))
    const form = mocks.createCapability.mock.calls[0][0] as FormData
    expect(form.get("name")).toBe(capability.name)
    expect(form.get("category")).toBe(capability.category)
    expect(form.get("selfAssessment")).toBe("STRONG")
    expect(form.get("notes")).toBe(capability.notes)
    expect(form.get("confirmed")).toBe("true")
    expect(form.get("confirmedAt")).toBe("2024-03-04T05:06:07.000Z")
    expect(form.get("restore")).toBe("1")
    expect(mocks.createEvidence).not.toHaveBeenCalled()
    expect(mocks.refresh).toHaveBeenCalled()
  })

  it("restores a candidate fact without promoting it", async () => {
    upload(evidenceToCsv([candidateEvidence]))

    await waitFor(() => expect(mocks.createEvidence).toHaveBeenCalledTimes(1))
    const form = mocks.createEvidence.mock.calls[0][0] as FormData
    expect(form.get("source")).toBe("RESUME_IMPORT_CANDIDATE")
    expect(form.get("status")).toBe("CANDIDATE")
    expect(form.get("confirmedAt")).toBeNull()
    expect(form.get("sourceUrl")).toBe(candidateEvidence.sourceUrl)
    expect(form.get("restore")).toBe("1")
  })

  it("keeps a legacy evidence backup on the old default provenance", async () => {
    upload(
      "kind,title,organization,details,outcome,startDate,endDate\n" +
        "PROJECT,Legacy fact,,,,,"
    )

    await waitFor(() => expect(mocks.createEvidence).toHaveBeenCalledTimes(1))
    const form = mocks.createEvidence.mock.calls[0][0] as FormData
    expect(form.get("source")).toBeNull()
    expect(form.get("status")).toBeNull()
    expect(form.get("confirmedAt")).toBeNull()
    expect(form.get("sourceUrl")).toBeNull()
    expect(form.get("restore")).toBeNull()
  })

  it("keeps a legacy skills backup on the old unconfirmed default", async () => {
    upload("name,category,selfAssessment,notes\nLegacy skill,,,")

    await waitFor(() => expect(mocks.createCapability).toHaveBeenCalledTimes(1))
    const form = mocks.createCapability.mock.calls[0][0] as FormData
    expect(form.get("confirmed")).toBeNull()
    expect(form.get("confirmedAt")).toBeNull()
    expect(form.get("restore")).toBeNull()
  })
})
