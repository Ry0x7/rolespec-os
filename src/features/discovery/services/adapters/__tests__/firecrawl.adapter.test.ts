// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/features/settings/services/integration-settings.service", () => ({
  getFirecrawlRuntimeConfig: vi.fn(),
}))

import { getFirecrawlRuntimeConfig } from "@/features/settings/services/integration-settings.service"
import { clearFirecrawlCache } from "../../firecrawl.client"
import { FIRECRAWL_PROVIDER_ID, firecrawlAdapter } from "../firecrawl.adapter"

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

const mockGetConfig = vi.mocked(getFirecrawlRuntimeConfig)

beforeEach(() => {
  clearFirecrawlCache()
  mockGetConfig.mockReset()
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(console, "info").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("firecrawlAdapter.search", () => {
  it("reports skipped(unconfigured) and memoizes config lookup across 5 queries in one run", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: null,
      baseUrl: null,
      source: "none",
      hasEnvFallback: false,
    } as never)
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    const results = await Promise.all(
      ["Frontend", "React", "Backend", "Fullstack", "Design"].map((role) =>
        firecrawlAdapter.search({ role }, signal, {
          ...CONTEXT,
          runId: "run-unconfigured-1",
          reportStatus,
        })
      )
    )

    expect(results.every((r) => r.length === 0)).toBe(true)
    expect(mockGetConfig).toHaveBeenCalledTimes(1)
    expect(reportStatus).toHaveBeenCalledWith(FIRECRAWL_PROVIDER_ID, "skipped", "unconfigured")
  })

  it("reports ok and maps valid hits when configured", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: "fc-test-key",
      baseUrl: "https://api.firecrawl.dev",
      source: "settings",
      hasEnvFallback: false,
    } as never)
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            {
              url: "https://acme.example/jobs/frontend-1",
              title: "Frontend Engineer at Acme — Careers",
              description: "Build React UIs.",
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    )
    const reportStatus = vi.fn()

    const postings = await firecrawlAdapter.search(
      { role: "Frontend Engineer" },
      new AbortController().signal,
      { ...CONTEXT, runId: "run-ok-1", reportStatus }
    )

    expect(postings).toHaveLength(1)
    expect(postings[0]).toMatchObject({
      provider: FIRECRAWL_PROVIDER_ID,
      title: "Frontend Engineer at Acme",
      companyName: "Acme",
      url: "https://acme.example/jobs/frontend-1",
    })
    expect(reportStatus).toHaveBeenCalledWith(FIRECRAWL_PROVIDER_ID, "ok")
  })

  it("reports error on non-OK HTTP status and never caches the failure", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: "fc-test-key",
      baseUrl: "https://api.firecrawl.dev",
      source: "settings",
      hasEnvFallback: false,
    } as never)
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ url: "https://acme.example/jobs/2", title: "Frontend at Acme" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    const first = await firecrawlAdapter.search({ role: "Frontend Engineer" }, signal, {
      ...CONTEXT,
      runId: "run-err-1",
      reportStatus,
    })
    expect(first).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith(FIRECRAWL_PROVIDER_ID, "error", "http-429")

    const second = await firecrawlAdapter.search({ role: "Frontend Engineer" }, signal, {
      ...CONTEXT,
      runId: "run-err-2",
      reportStatus,
    })
    expect(second).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(reportStatus).toHaveBeenLastCalledWith(FIRECRAWL_PROVIDER_ID, "ok")
  })
})
