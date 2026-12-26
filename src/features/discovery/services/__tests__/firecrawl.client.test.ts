// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/features/settings/services/integration-settings.service", () => ({
  getFirecrawlRuntimeConfig: vi.fn(),
}))

import { getFirecrawlRuntimeConfig } from "@/features/settings/services/integration-settings.service"
import {
  clearFirecrawlCache,
  firecrawlSearch,
  firecrawlSearchWithOutcome,
} from "../firecrawl.client"

const mockGetConfig = vi.mocked(getFirecrawlRuntimeConfig)

beforeEach(() => {
  clearFirecrawlCache()
  mockGetConfig.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("firecrawlSearch & firecrawlSearchWithOutcome", () => {
  it("never caches non-OK HTTP responses as empty results", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: "fc-key",
      baseUrl: null,
      source: "env",
      hasEnvFallback: true,
    } as never)

    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Service Unavailable", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ url: "https://example.com/job/1", title: "Frontend Engineer" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )

    const signal = new AbortController().signal
    const first = await firecrawlSearchWithOutcome("Frontend Engineer", 10, signal)
    expect(first).toEqual({ status: "error", detail: "http-503" })

    const second = await firecrawlSearchWithOutcome("Frontend Engineer", 10, signal)
    expect(second).toEqual({
      status: "ok",
      hits: [{ url: "https://example.com/job/1", title: "Frontend Engineer", description: undefined, markdown: undefined }],
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("caches genuine 200-OK responses and deduplicates config lookups per runId", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: "fc-key",
      baseUrl: null,
      source: "env",
      hasEnvFallback: true,
    } as never)

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    )

    const signal = new AbortController().signal
    await firecrawlSearchWithOutcome("Role A", 10, signal, { runId: "run-1" })
    await firecrawlSearchWithOutcome("Role A", 10, signal, { runId: "run-1" })

    expect(mockGetConfig).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("returns null from firecrawlSearch when unconfigured and [] on error", async () => {
    mockGetConfig.mockResolvedValueOnce({
      apiKey: null,
      baseUrl: null,
      source: "none",
      hasEnvFallback: false,
    } as never)
    expect(await firecrawlSearch("Frontend", 10, new AbortController().signal)).toBeNull()

    mockGetConfig.mockResolvedValueOnce({
      apiKey: "fc-key",
      baseUrl: null,
      source: "env",
      hasEnvFallback: true,
    } as never)
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("boom", { status: 500 }))
    expect(await firecrawlSearch("Frontend", 10, new AbortController().signal)).toEqual([])
  })

  it("returns timeout outcome when aborted", async () => {
    mockGetConfig.mockResolvedValue({
      apiKey: "fc-key",
      baseUrl: null,
      source: "env",
      hasEnvFallback: true,
    } as never)
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new DOMException("This operation was aborted", "AbortError")
    )

    const outcome = await firecrawlSearchWithOutcome("Frontend", 10, new AbortController().signal)
    expect(outcome).toEqual({ status: "timeout" })
  })
})
