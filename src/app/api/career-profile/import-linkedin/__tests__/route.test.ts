// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  isSameOriginRequest: vi.fn(),
  readLinkedinPdfUpload: vi.fn(),
  consumeRateLimit: vi.fn(),
  extractCareerFacts: vi.fn(),
  extractLinkedinFacts: vi.fn(),
  persistCareerImport: vi.fn(),
  logError: vi.fn(),
  logWarn: vi.fn(),
}))

vi.mock("@/features/auth/config", () => ({ auth: mocks.auth }))
vi.mock("@/features/auth/api-auth", () => ({
  isSameOriginRequest: mocks.isSameOriginRequest,
}))
vi.mock("@/features/linkedin/services/linkedin-upload", () => ({
  readLinkedinPdfUpload: mocks.readLinkedinPdfUpload,
}))
vi.mock("@/shared/lib/rate-limit", () => ({
  RATE_LIMIT_BUCKETS: { CAREER_IMPORT: "career:import" },
  consumeRateLimit: mocks.consumeRateLimit,
}))
vi.mock("@/features/career-profile/services/import-linkedin.service", () => ({
  extractCareerFacts: mocks.extractCareerFacts,
  persistCareerImport: mocks.persistCareerImport,
}))
vi.mock("@/features/intake/adapters/linkedin.adapter", () => ({
  extractLinkedinFacts: mocks.extractLinkedinFacts,
}))
vi.mock("@/shared/lib/logger", () => ({
  errorCode: () => "TEST_CODE",
  logger: () => ({ error: mocks.logError, warn: mocks.logWarn }),
}))

import { AiKeyRequiredError } from "@/shared/lib/ai-provider"
import { POST } from "../route"

const TEXT = "Ada Lovelace\nSKILLS\nTypeScript"
const COUNTS = {
  evidenceCreated: 1,
  evidenceSkipped: 0,
  capabilitiesCreated: 1,
  capabilitiesSkipped: 0,
}

function request() {
  return new Request("http://localhost/api/career-profile/import-linkedin", {
    method: "POST",
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth.mockResolvedValue({ user: { id: "user-1" } })
  mocks.isSameOriginRequest.mockReturnValue(true)
  mocks.consumeRateLimit.mockResolvedValue(true)
  mocks.readLinkedinPdfUpload.mockResolvedValue({
    ok: true,
    text: TEXT,
    fileName: "linkedin.pdf",
  })
  mocks.persistCareerImport.mockResolvedValue(COUNTS)
})

describe("POST /api/career-profile/import-linkedin", () => {
  it("keeps a non-availability AI failure on its previous 500 path", async () => {
    mocks.extractCareerFacts.mockRejectedValue(new Error("provider exploded"))

    const res = await POST(request())

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      error: "Import failed. Please try again.",
      code: "IMPORT_FAILED",
    })
    expect(mocks.extractLinkedinFacts).not.toHaveBeenCalled()
    expect(mocks.persistCareerImport).not.toHaveBeenCalled()
    expect(mocks.logError).toHaveBeenCalled()
    expect(mocks.logWarn).not.toHaveBeenCalled()
  })

  it("returns the fallback warning and mode when AI has no key", async () => {
    const warning = new AiKeyRequiredError().message
    mocks.extractCareerFacts.mockRejectedValue(new AiKeyRequiredError())
    mocks.extractLinkedinFacts.mockReturnValue({
      extraction: { evidence: [], skills: ["TypeScript"] },
      warnings: [warning],
      mode: "deterministic-fallback",
    })

    const res = await POST(request())

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      data: COUNTS,
      warnings: [warning],
      mode: "deterministic-fallback",
    })
    expect(mocks.extractLinkedinFacts).toHaveBeenCalledWith(
      TEXT,
      "linkedin.pdf",
      warning
    )
    expect(mocks.persistCareerImport).toHaveBeenCalledWith("user-1", {
      evidence: [],
      skills: ["TypeScript"],
    })
    expect(mocks.logWarn).toHaveBeenCalled()
  })

  it("logs persistence context and keeps the previous 500 path", async () => {
    mocks.extractCareerFacts.mockResolvedValue({ evidence: [], skills: [] })
    mocks.persistCareerImport.mockRejectedValue(new Error("db down"))

    const res = await POST(request())

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      error: "Import failed. Please try again.",
      code: "IMPORT_FAILED",
    })
    expect(mocks.logError).toHaveBeenCalledWith(
      "persisting LinkedIn career import failed",
      expect.objectContaining({
        errorCode: "TEST_CODE",
        stage: "persist",
        source: "LINKEDIN",
        fileName: "linkedin.pdf",
      })
    )
  })
})
