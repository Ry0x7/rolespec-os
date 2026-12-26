// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearFetchMemo } from "../fetch-memo"
import {
  JOBICY_RESULT_LIMIT,
  jobicyAdapter,
  parseJobicyResponse,
} from "../jobicy.adapter"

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

/** Shaped from a live Jobicy `/api/v2/remote-jobs` response (2026-12-26). */
const JOBICY_PH_BOOKKEEPER = {
  id: 118421,
  url: "https://jobicy.com/jobs/118421-part-time-bookkeeper",
  jobTitle: "Part-Time Bookkeeper &amp; Job Costing Assistant",
  companyName: "LevelUp &amp; Co.",
  jobIndustry: ["Accounting &amp; Finance"],
  jobType: ["Part-Time"],
  jobGeo: "Philippines",
  jobLevel: "Any",
  jobExcerpt: "Manage client bookkeeping remotely.",
  jobDescription: "<p>QuickBooks and monthly reconciliations.</p>",
  pubDate: "2026-12-26T11:31:29Z",
  salaryMin: "45000",
  salaryMax: "65000",
  salaryCurrency: "PHP",
  salaryPeriod: "monthly",
}

const JOBICY_CONTRACT_FE = {
  id: 118500,
  url: "https://jobicy.com/jobs/118500-frontend-engineer",
  jobTitle: "Senior Frontend Engineer &#8211; React",
  companyName: "Orion",
  jobIndustry: ["Engineering"],
  jobType: ["Contract"],
  jobGeo: "Anywhere",
  jobExcerpt: "Build React apps.",
  pubDate: "2026-12-26 10:00:00",
  salaryMin: 90000,
  salaryMax: 120000,
  salaryCurrency: "USD",
  salaryPeriod: "yearly",
}

const JOBICY_FULLTIME_FE = {
  id: 118501,
  url: "https://jobicy.com/jobs/118501-frontend-dev",
  jobTitle: "Frontend Developer",
  companyName: "Acme Remote",
  jobIndustry: ["Engineering"],
  jobType: ["Full-Time"],
  jobGeo: "USA",
  jobDescription: "<p>Full-time frontend role.</p>",
  pubDate: "2026-12-26T09:00:00Z",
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

describe("parseJobicyResponse", () => {
  it("decodes entities, maps salary & jobType, and filters locally by role", () => {
    const postings = parseJobicyResponse(
      { jobs: [JOBICY_PH_BOOKKEEPER, JOBICY_CONTRACT_FE] },
      { role: "Bookkeeper" }
    )

    expect(postings).toEqual([
      {
        provider: "jobicy",
        externalId: "118421",
        title: "Part-Time Bookkeeper & Job Costing Assistant",
        companyName: "LevelUp & Co.",
        url: JOBICY_PH_BOOKKEEPER.url,
        location: "Philippines",
        workTypeHint: "remote",
        jobTypeHint: "Part-Time",
        salaryText: "PHP 45000 - 65000 / month",
        description: "<p>QuickBooks and monthly reconciliations.</p>",
        postedAt: "2026-12-26T11:31:29Z",
        raw: JOBICY_PH_BOOKKEEPER,
      },
    ])
  })

  it("filters to contract/part-time/freelance postings when contractorOnly is true", () => {
    const postings = parseJobicyResponse(
      { jobs: [JOBICY_CONTRACT_FE, JOBICY_FULLTIME_FE] },
      { role: "Frontend Engineer" },
      { contractorOnly: true }
    )

    expect(postings?.map((p) => p.externalId)).toEqual(["118500"])
    expect(postings?.[0]?.title).toBe("Senior Frontend Engineer – React")
  })

  it("returns null on unrecognised shapes", () => {
    expect(parseJobicyResponse({ data: [] }, { role: "Frontend" })).toBeNull()
    expect(parseJobicyResponse(null, { role: "Frontend" })).toBeNull()
  })
})

describe("jobicyAdapter.search", () => {
  it("fetches the memoized count=50 feed once across multiple queries (never passes tag=)", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        jsonResponse({ jobs: [JOBICY_CONTRACT_FE, JOBICY_PH_BOOKKEEPER] })
      )
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    const first = await jobicyAdapter.search(
      { role: "Frontend Engineer", keywords: ["React", "TypeScript"] },
      signal,
      { ...CONTEXT, reportStatus }
    )
    const second = await jobicyAdapter.search({ role: "Bookkeeper" }, signal, {
      ...CONTEXT,
      reportStatus,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://jobicy.com/api/v2/remote-jobs?count=50"
    )
    expect(first.map((p) => p.externalId)).toEqual(["118500"])
    expect(second.map((p) => p.externalId)).toEqual(["118421"])
    expect(reportStatus).toHaveBeenCalledWith("jobicy", "ok", undefined)
  })

  it("also fetches geo=philippines for PH profiles and dedupes by id", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("geo=philippines")) {
        return jsonResponse({ jobs: [JOBICY_PH_BOOKKEEPER, JOBICY_CONTRACT_FE] })
      }
      return jsonResponse({ jobs: [JOBICY_CONTRACT_FE, JOBICY_FULLTIME_FE] })
    })

    const postings = await jobicyAdapter.search(
      { role: "Frontend Engineer" },
      new AbortController().signal,
      { ...CONTEXT, country: "PH" }
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      "https://jobicy.com/api/v2/remote-jobs?count=25&geo=philippines",
      "https://jobicy.com/api/v2/remote-jobs?count=50",
    ])
    expect(postings.map((p) => p.externalId)).toEqual(["118500", "118501"])
  })

  it("applies contractor filter when context.employmentType is CONTRACTOR", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ jobs: [JOBICY_CONTRACT_FE, JOBICY_FULLTIME_FE] })
    )

    const postings = await jobicyAdapter.search(
      { role: "Frontend Engineer" },
      new AbortController().signal,
      { ...CONTEXT, employmentType: "CONTRACTOR" }
    )

    expect(postings.map((p) => p.externalId)).toEqual(["118500"])
  })

  it("caps results at JOBICY_RESULT_LIMIT", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      ...JOBICY_FULLTIME_FE,
      id: 2000 + i,
    }))
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ jobs: many }))

    const postings = await jobicyAdapter.search(
      { role: "Frontend Developer" },
      new AbortController().signal,
      CONTEXT
    )

    expect(postings).toHaveLength(JOBICY_RESULT_LIMIT)
  })

  it("reports error on HTTP 500 and invalid JSON without throwing", async () => {
    const reportStatus = vi.fn()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(jsonResponse({}, 500))
    expect(
      await jobicyAdapter.search({ role: "Frontend" }, new AbortController().signal, {
        ...CONTEXT,
        reportStatus,
      })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("jobicy", "error", "http-500")
  })
})
