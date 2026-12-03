import { describe, expect, it } from "vitest"
import {
  capabilitiesToCsv,
  evidenceToCsv,
  parseCapabilitiesCsv,
  parseEvidenceCsv,
  profileCsvKind,
} from "../profile-csv"
import {
  createCapabilitySchema,
  createEvidenceSchema,
  restoreCapabilitySchema,
  restoreEvidenceSchema,
} from "../../schemas/career-profile.schema"
import type { CapabilityRow, EvidenceRow } from "../../types"

const awkwardEvidence: EvidenceRow = {
  id: "evidence-1",
  kind: "ACHIEVEMENT",
  source: "USER_ENTERED",
  status: "CONFIRMED",
  title: 'Shipped "zero, downtime" migration',
  organization: "Acme, Inc.",
  details: 'Line one\nLine two\r\nQuotes: "quoted", unicode: café 東京 🚀',
  outcome: "Cut latency 40%",
  startDate: new Date("2024-01-02T00:00:00.000Z"),
  endDate: null,
  confirmedAt: new Date("2024-03-04T05:06:07.000Z"),
  sourceUrl: "https://github.com/acme/rocket",
}

const secondEvidence: EvidenceRow = {
  id: "evidence-2",
  kind: "PROJECT",
  source: "RESUME_IMPORT_CANDIDATE",
  status: "CANDIDATE",
  title: "Second record",
  organization: null,
  details: null,
  outcome: null,
  startDate: null,
  endDate: null,
  confirmedAt: null,
}

const unconfirmedCapability: CapabilityRow = {
  id: "capability-2",
  name: "Rust",
  category: "Engineering, core",
  confirmed: false,
  confirmedAt: null,
  selfAssessment: null,
  notes: null,
  links: [],
}

const awkwardCapability: CapabilityRow = {
  id: "capability-1",
  name: 'C++ "systems", low-latency',
  category: "Engineering, core",
  confirmed: true,
  confirmedAt: new Date("2024-03-04T05:06:07.000Z"),
  selfAssessment: "STRONG",
  notes: 'Line one\nLine "two"\nUnicode: 東京',
  links: [],
}

describe("profile CSV round trip", () => {
  it("keeps quoted newlines, quotes, commas, unicode and empty fields", () => {
    const csv = evidenceToCsv([awkwardEvidence, secondEvidence])
    const { rows, errors } = parseEvidenceCsv(csv)

    expect(errors).toEqual([])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      kind: "ACHIEVEMENT",
      title: awkwardEvidence.title,
      organization: awkwardEvidence.organization,
      details: awkwardEvidence.details,
      outcome: awkwardEvidence.outcome,
      startDate: "2024-01-02",
      source: "USER_ENTERED",
      status: "CONFIRMED",
      confirmedAt: "2024-03-04T05:06:07.000Z",
      sourceUrl: awkwardEvidence.sourceUrl,
    })
    expect(rows[0].endDate).toBe("")
    expect(rows[1].sourceUrl).toBe("")
    expect(rows[1]).toMatchObject({
      kind: "PROJECT",
      title: "Second record",
      organization: "",
      details: "",
      outcome: "",
      source: "RESUME_IMPORT_CANDIDATE",
      status: "CANDIDATE",
      confirmedAt: "",
    })
    expect(profileCsvKind(csv)).toBe("evidence")
  })

  it("produces rows the evidence create action accepts", () => {
    const { rows, errors } = parseEvidenceCsv(evidenceToCsv([awkwardEvidence]))
    expect(errors).toEqual([])

    const parsed = createEvidenceSchema.safeParse({
      kind: rows[0].kind,
      title: rows[0].title,
      organization: rows[0].organization,
      details: rows[0].details,
      outcome: rows[0].outcome,
      startDate: rows[0].startDate,
      endDate: rows[0].endDate,
    })
    expect(parsed.success).toBe(true)
  })

  it("round-trips capabilities and routes them to the capability importer", () => {
    const csv = capabilitiesToCsv([awkwardCapability])
    const { rows, errors } = parseCapabilitiesCsv(csv)

    expect(errors).toEqual([])
    expect(rows).toEqual([
      {
        name: awkwardCapability.name,
        category: awkwardCapability.category,
        selfAssessment: "STRONG",
        notes: awkwardCapability.notes,
        confirmed: "true",
        confirmedAt: "2024-03-04T05:06:07.000Z",
      },
    ])
    expect(profileCsvKind(csv)).toBe("capabilities")

    const parsed = createCapabilitySchema.safeParse(rows[0])
    expect(parsed.success).toBe(true)
  })

  it("round-trips confirmed, unconfirmed and candidate evidence state", () => {
    const { rows } = parseEvidenceCsv(evidenceToCsv([awkwardEvidence, secondEvidence]))

    const confirmed = restoreEvidenceSchema.safeParse({ ...rows[0], restore: "1" })
    expect(confirmed.success && confirmed.data.source).toBe("USER_ENTERED")
    expect(confirmed.success && confirmed.data.status).toBe("CONFIRMED")
    expect(confirmed.success && confirmed.data.confirmedAt).toBe(
      "2024-03-04T05:06:07.000Z"
    )
    expect(confirmed.success && confirmed.data.sourceUrl).toBe(
      "https://github.com/acme/rocket"
    )

    const candidate = restoreEvidenceSchema.safeParse({ ...rows[1], restore: "1" })
    expect(candidate.success && candidate.data.source).toBe("RESUME_IMPORT_CANDIDATE")
    expect(candidate.success && candidate.data.status).toBe("CANDIDATE")
    expect(candidate.success && candidate.data.confirmedAt).toBe("")
    expect(candidate.success && candidate.data.sourceUrl).toBe("")
  })

  it("round-trips confirmed and unconfirmed skills", () => {
    const { rows } = parseCapabilitiesCsv(
      capabilitiesToCsv([awkwardCapability, unconfirmedCapability])
    )

    const confirmed = restoreCapabilitySchema.safeParse({ ...rows[0], restore: "1" })
    expect(confirmed.success && confirmed.data.confirmed).toBe(true)
    expect(confirmed.success && confirmed.data.confirmedAt).toBe(
      "2024-03-04T05:06:07.000Z"
    )

    const unconfirmed = restoreCapabilitySchema.safeParse({ ...rows[1], restore: "1" })
    expect(unconfirmed.success && unconfirmed.data.confirmed).toBe(false)
    expect(unconfirmed.success && unconfirmed.data.confirmedAt).toBe("")
  })

  it("still reads backups from the old single-line/CRLF format", () => {
    const csv =
      "kind,title,organization,details,outcome,startDate,endDate\r\n" +
      "EXPERIENCE,Engineer,Acme,Details,Outcome,2020-01-01,2020-12-31"
    const { rows, errors } = parseEvidenceCsv(csv)

    expect(errors).toEqual([])
    expect(rows[0]).toEqual({
      kind: "EXPERIENCE",
      title: "Engineer",
      organization: "Acme",
      details: "Details",
      outcome: "Outcome",
      startDate: "2020-01-01",
      endDate: "2020-12-31",
    })
    // The column is absent in an old file, so no link is invented.
    expect(rows[0].sourceUrl).toBeUndefined()
  })

  it("does not stop at the old 200-row import cap", () => {
    const rows = Array.from({ length: 250 }, (_, i): EvidenceRow => ({
      ...secondEvidence,
      id: `evidence-${i}`,
      title: `Record ${i}`,
    }))
    expect(parseEvidenceCsv(evidenceToCsv(rows)).rows).toHaveLength(250)
  })

  it("reports an unterminated quoted field instead of importing it", () => {
    const { rows, errors } = parseEvidenceCsv('kind,title\nPROJECT,"unclosed')
    expect(rows).toHaveLength(0)
    expect(errors[0]).toContain("unterminated quoted field")
  })
})
