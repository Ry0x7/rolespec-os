// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearFetchMemo } from "../fetch-memo"
import {
  HIMALAYAS_RESULT_LIMIT,
  himalayasAdapter,
  himalayasSalaryText,
  parseHimalayasResponse,
} from "../himalayas.adapter"

const CONTEXT = {
  atsWatchlist: {
    greenhouse: [],
    lever: [],
    ashby: [],
    bamboohr: [],
    freshteam: [],
    workday: [],
  },
}

/** Shaped from a live Himalayas `/jobs/api/search` response (2026-12-26). */
const HIMALAYAS_WORLDWIDE_JOB = {
  guid: "https://himalayas.app/companies/micro1/jobs/frontend-engineer",
  applicationLink: "https://himalayas.app/companies/micro1/jobs/frontend-engineer",
  title: "Frontend Engineer",
  companyName: "micro1",
  excerpt: "Build AI-powered frontend products.",
  description: "<p>Build <strong>React</strong> interfaces remotely.</p>",
  employmentType: "Contractor",
  minSalary: 65,
  maxSalary: 120,
  salaryPeriod: "hourly",
  currency: "USD",
  seniority: ["Mid-level", "Senior"],
  locationRestrictions: [],
  categories: ["Engineering"],
  pubDate: 1798297429,
}

const HIMALAYAS_PH_JOB = {
  guid: "https://himalayas.app/companies/d2b/jobs/au-construction-virtual-assistant",
  applicationLink: "https://himalayas.app/companies/d2b/jobs/au-construction-virtual-assistant",
  title: "AU Construction Virtual Assistant - Dayshift Remote",
  companyName: "D2B",
  excerpt: "Dayshift remote VA role for Philippines talent.",
  employmentType: "Full Time",
  minSalary: 60000,
  maxSalary: 90000,
  salaryPeriod: "yearly",
  currency: "USD",
  locationRestrictions: ["Philippines"],
  pubDate: 1798290000,
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

beforeEach(() => {
  clearFetchMemo()
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("himalayasSalaryText", () => {
  it("formats ranges, single figures, and periods into parseable text", () => {
    expect(himalayasSalaryText(HIMALAYAS_WORLDWIDE_JOB)).toBe("USD 65 - 120 / hour")
    expect(himalayasSalaryText(HIMALAYAS_PH_JOB)).toBe("USD 60000 - 90000 / year")
    expect(
      himalayasSalaryText({ minSalary: 50000, maxSalary: 50000, currency: "PHP", salaryPeriod: "monthly" })
    ).toBe("PHP 50000 / month")
    expect(himalayasSalaryText({ minSalary: 0, maxSalary: 0, currency: "USD" })).toBeUndefined()
  })
})

describe("parseHimalayasResponse", () => {
  it("maps worldwide and country-restricted jobs cleanly", () => {
    const postings = parseHimalayasResponse({
      totalCount: 2,
      jobs: [HIMALAYAS_WORLDWIDE_JOB, HIMALAYAS_PH_JOB],
    })

    expect(postings).toEqual([
      {
        provider: "himalayas",
        externalId: HIMALAYAS_WORLDWIDE_JOB.guid,
        title: "Frontend Engineer",
        companyName: "micro1",
        url: HIMALAYAS_WORLDWIDE_JOB.guid,
        location: "Worldwide (remote)",
        workTypeHint: "remote",
        jobTypeHint: "Contractor",
        salaryText: "USD 65 - 120 / hour",
        description: "<p>Build <strong>React</strong> interfaces remotely.</p>",
        postedAt: new Date(1798297429 * 1000).toISOString(),
        raw: HIMALAYAS_WORLDWIDE_JOB,
      },
      {
        provider: "himalayas",
        externalId: HIMALAYAS_PH_JOB.guid,
        title: "AU Construction Virtual Assistant - Dayshift Remote",
        companyName: "D2B",
        url: HIMALAYAS_PH_JOB.guid,
        location: "Philippines",
        workTypeHint: "remote",
        jobTypeHint: "Full Time",
        salaryText: "USD 60000 - 90000 / year",
        // Falls back to excerpt when description is absent.
        description: "Dayshift remote VA role for Philippines talent.",
        postedAt: new Date(1798290000 * 1000).toISOString(),
        raw: HIMALAYAS_PH_JOB,
      },
    ])
  })

  it("uses applicationLink when guid is an opaque non-URL id", () => {
    const postings = parseHimalayasResponse({
      jobs: [
        {
          ...HIMALAYAS_WORLDWIDE_JOB,
          guid: "job-opaque-123",
          applicationLink: "https://himalayas.app/companies/micro1/jobs/frontend-engineer",
        },
      ],
    })

    expect(postings?.[0]?.externalId).toBe("job-opaque-123")
    expect(postings?.[0]?.url).toBe("https://himalayas.app/companies/micro1/jobs/frontend-engineer")
  })

  it("returns null on unrecognised payload shapes", () => {
    expect(parseHimalayasResponse({ data: [] })).toBeNull()
    expect(parseHimalayasResponse(null)).toBeNull()
    expect(parseHimalayasResponse("<html>")).toBeNull()
  })

  it("condenses long multi-country lists while preserving Philippines for PH searches", () => {
    const manyCountries = [
      "Bangladesh",
      "Brazil",
      "Germany",
      "India",
      "Malaysia",
      "Philippines",
      "Singapore",
      "Vietnam",
    ]
    const phResult = parseHimalayasResponse(
      { jobs: [{ ...HIMALAYAS_WORLDWIDE_JOB, locationRestrictions: manyCountries }] },
      "PH"
    )
    expect(phResult?.[0]?.location).toBe("Philippines, +7 countries")

    const globalResult = parseHimalayasResponse({
      jobs: [{ ...HIMALAYAS_WORLDWIDE_JOB, locationRestrictions: manyCountries }],
    })
    expect(globalResult?.[0]?.location).toBe("Bangladesh, Brazil, Germany, +5 more")
  })
})

describe("himalayasAdapter.search", () => {
  it("queries role-only with sort=recent and limit=25 (never appends keywords)", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ totalCount: 1, jobs: [HIMALAYAS_WORLDWIDE_JOB] }))
    const reportStatus = vi.fn()

    const postings = await himalayasAdapter.search(
      { role: "Frontend Developer", keywords: ["React", "TypeScript", "Next.js", "CSS", "Node", "SQL"] },
      new AbortController().signal,
      { ...CONTEXT, reportStatus }
    )

    expect(postings).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe("https://himalayas.app/jobs/api/search")
    expect(url.searchParams.get("q")).toBe("Frontend Developer")
    expect(url.searchParams.get("sort")).toBe("recent")
    expect(url.searchParams.get("limit")).toBe(String(HIMALAYAS_RESULT_LIMIT))
    expect(url.searchParams.get("employment_type")).toBeNull()
    expect(reportStatus).toHaveBeenCalledWith("himalayas", "ok", undefined)
  })

  it("sets employment_type=Contractor when context.employmentType is CONTRACTOR", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ jobs: [HIMALAYAS_WORLDWIDE_JOB] }))

    await himalayasAdapter.search(
      { role: "Web Developer" },
      new AbortController().signal,
      { ...CONTEXT, country: "PH", employmentType: "CONTRACTOR" }
    )

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]))
    expect(url.searchParams.get("employment_type")).toBe("Contractor")
    expect(url.searchParams.get("country")).toBeNull()
  })

  it("fetches both global and country=Philippines in parallel for PH profiles and dedupes by guid", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.searchParams.get("country") === "Philippines") {
        return jsonResponse({ jobs: [HIMALAYAS_PH_JOB, HIMALAYAS_WORLDWIDE_JOB] })
      }
      return jsonResponse({ jobs: [HIMALAYAS_WORLDWIDE_JOB] })
    })

    const postings = await himalayasAdapter.search(
      { role: "Frontend Developer" },
      new AbortController().signal,
      { ...CONTEXT, country: "PH" }
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(postings.map((p) => p.externalId)).toEqual([
      HIMALAYAS_PH_JOB.guid,
      HIMALAYAS_WORLDWIDE_JOB.guid,
    ])
  })

  it("memoizes identical search URLs within the TTL", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => jsonResponse({ jobs: [HIMALAYAS_WORLDWIDE_JOB] }))

    const signal = new AbortController().signal
    await himalayasAdapter.search({ role: "Frontend Developer" }, signal, CONTEXT)
    await himalayasAdapter.search({ role: "Frontend Developer" }, signal, CONTEXT)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("reports error on HTTP 503, invalid payload, and network failures without throwing", async () => {
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse({}, 503))
    expect(
      await himalayasAdapter.search({ role: "Frontend Developer" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("himalayas", "error", "http-503")

    clearFetchMemo()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse({ unexpected: true }))
    expect(
      await himalayasAdapter.search({ role: "Frontend Developer" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("himalayas", "error", "invalid-payload")

    clearFetchMemo()
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNRESET"))
    expect(
      await himalayasAdapter.search({ role: "Frontend Developer" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("himalayas", "error", "network-error")
  })

  it("reports timeout when aborted and skipped for blank queries", async () => {
    const reportStatus = vi.fn()
    const controller = new AbortController()
    controller.abort()

    expect(
      await himalayasAdapter.search({ role: "Frontend Developer" }, controller.signal, {
        ...CONTEXT,
        reportStatus,
      })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("himalayas", "timeout")

    expect(
      await himalayasAdapter.search({ role: "   " }, new AbortController().signal, {
        ...CONTEXT,
        reportStatus,
      })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("himalayas", "skipped", "empty-query")
  })
})
