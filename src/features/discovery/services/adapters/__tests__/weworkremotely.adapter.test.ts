// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearFetchMemo } from "../fetch-memo"
import {
  WEWORKREMOTELY_ENDPOINT,
  WEWORKREMOTELY_RESULT_LIMIT,
  WWR_FALLBACK_COMPANY,
  parseWwrFeed,
  splitWwrTitle,
  weworkremotelyAdapter,
} from "../weworkremotely.adapter"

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

/** Shaped from a live We Work Remotely `/remote-jobs.rss` feed (2026-12-26). */
const RSS_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>We Work Remotely: All Remote Jobs</title>
    <item>
      <title><![CDATA[NetworkTigers, Inc.: Senior PHP Developer, AI-assisted (part-time contract)]]></title>
      <guid>https://weworkremotely.com/remote-jobs/networktigers-senior-php-developer</guid>
      <link>https://weworkremotely.com/remote-jobs/networktigers-senior-php-developer</link>
      <region>Anywhere in the World</region>
      <type>Contract</type>
      <category>Full-Stack Programming</category>
      <pubDate>Fri, 26 Dec 2026 14:20:22 +0000</pubDate>
      <description><![CDATA[<p>Build PHP &amp; AI tools remotely.</p>]]></description>
    </item>
    <item>
      <title>Acme Corp: Frontend Engineer &amp; UI Lead</title>
      <guid>https://weworkremotely.com/remote-jobs/acme-frontend-engineer</guid>
      <link>https://weworkremotely.com/remote-jobs/acme-frontend-engineer</link>
      <region>USA Only</region>
      <type>Full-Time</type>
      <category>Front-End Programming</category>
      <pubDate>Fri, 26 Dec 2026 12:00:00 +0000</pubDate>
      <description>&lt;p&gt;Ship TypeScript &amp;#8211; React apps.&lt;/p&gt;</description>
    </item>
    <item>
      <title>garden3d: Motion Designer</title>
      <guid>https://weworkremotely.com/remote-jobs/garden3d-motion-designer</guid>
      <link>https://weworkremotely.com/remote-jobs/garden3d-motion-designer</link>
      <region>Anywhere in the World</region>
      <type>Contract</type>
      <category>Design</category>
      <pubDate>Fri, 26 Dec 2026 11:00:00 +0000</pubDate>
      <description><![CDATA[<p>Create 3D motion graphics.</p>]]></description>
    </item>
    <item>
      <title>Standalone Frontend Developer Without Colon</title>
      <guid>wwr-404-no-colon</guid>
      <link>https://weworkremotely.com/remote-jobs/standalone-frontend-dev</link>
      <region>Anywhere in the World</region>
      <type>Contract</type>
      <category>Front-End Programming</category>
      <pubDate>Fri, 26 Dec 2026 10:00:00 +0000</pubDate>
      <description><![CDATA[<p>No colon in title.</p>]]></description>
    </item>
  </channel>
</rss>`

function xmlResponse(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "application/rss+xml" } })
}

beforeEach(() => {
  clearFetchMemo()
  vi.spyOn(console, "warn").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("splitWwrTitle", () => {
  it("splits on the first colon into company and role title", () => {
    expect(splitWwrTitle("NetworkTigers, Inc.: Senior PHP Developer: Remote")).toEqual({
      companyName: "NetworkTigers, Inc.",
      title: "Senior PHP Developer: Remote",
    })
  })

  it("falls back cleanly when the title contains no colon", () => {
    expect(splitWwrTitle("Frontend Developer")).toEqual({
      companyName: WWR_FALLBACK_COMPANY,
      title: "Frontend Developer",
    })
  })
})

describe("parseWwrFeed", () => {
  it("parses CDATA and entity-escaped RSS items and filters by role", () => {
    const postings = parseWwrFeed(RSS_FEED, { role: "Frontend Engineer" })

    expect(postings).toEqual([
      {
        provider: "weworkremotely",
        externalId: "https://weworkremotely.com/remote-jobs/acme-frontend-engineer",
        title: "Frontend Engineer & UI Lead",
        companyName: "Acme Corp",
        url: "https://weworkremotely.com/remote-jobs/acme-frontend-engineer",
        location: "USA Only",
        workTypeHint: "remote",
        jobTypeHint: "Full-Time",
        description: "<p>Ship TypeScript &#8211; React apps.</p>",
        postedAt: "Fri, 26 Dec 2026 12:00:00 +0000",
        raw: {
          guid: "https://weworkremotely.com/remote-jobs/acme-frontend-engineer",
          link: "https://weworkremotely.com/remote-jobs/acme-frontend-engineer",
          rawTitle: "Acme Corp: Frontend Engineer & UI Lead",
          region: "USA Only",
          type: "Full-Time",
          category: "Front-End Programming",
          pubDate: "Fri, 26 Dec 2026 12:00:00 +0000",
        },
      },
      {
        provider: "weworkremotely",
        externalId: "wwr-404-no-colon",
        title: "Standalone Frontend Developer Without Colon",
        companyName: WWR_FALLBACK_COMPANY,
        url: "https://weworkremotely.com/remote-jobs/standalone-frontend-dev",
        location: "Anywhere in the World",
        workTypeHint: "remote",
        jobTypeHint: "Contract",
        description: "<p>No colon in title.</p>",
        postedAt: "Fri, 26 Dec 2026 10:00:00 +0000",
        raw: {
          guid: "wwr-404-no-colon",
          link: "https://weworkremotely.com/remote-jobs/standalone-frontend-dev",
          rawTitle: "Standalone Frontend Developer Without Colon",
          region: "Anywhere in the World",
          type: "Contract",
          category: "Front-End Programming",
          pubDate: "Fri, 26 Dec 2026 10:00:00 +0000",
        },
      },
    ])
  })

  it("filters to Contract items when contractorOnly is true", () => {
    const postings = parseWwrFeed(
      RSS_FEED,
      { role: "Frontend Engineer" },
      { contractorOnly: true }
    )

    expect(postings?.map((p) => p.externalId)).toEqual(["wwr-404-no-colon"])
  })

  it("returns null for non-RSS HTML/garbage and [] for an empty valid feed", () => {
    expect(parseWwrFeed("<html><body>Blocked</body></html>", { role: "Frontend" })).toBeNull()
    expect(parseWwrFeed("<rss><channel></channel></rss>", { role: "Frontend" })).toEqual([])
  })
})

describe("weworkremotelyAdapter.search", () => {
  it("fetches the RSS feed once across multiple queries in a run", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () => xmlResponse(RSS_FEED))
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    const first = await weworkremotelyAdapter.search({ role: "PHP Developer" }, signal, {
      ...CONTEXT,
      reportStatus,
    })
    const second = await weworkremotelyAdapter.search({ role: "Motion Designer" }, signal, {
      ...CONTEXT,
      reportStatus,
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(WEWORKREMOTELY_ENDPOINT)
    expect(first.map((p) => p.companyName)).toEqual(["NetworkTigers, Inc."])
    expect(second.map((p) => p.companyName)).toEqual(["garden3d"])
    expect(reportStatus).toHaveBeenCalledWith("weworkremotely", "ok")
  })

  it("applies contractor filtering when context.employmentType is CONTRACTOR", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(xmlResponse(RSS_FEED))

    const postings = await weworkremotelyAdapter.search(
      { role: "Frontend Engineer" },
      new AbortController().signal,
      { ...CONTEXT, employmentType: "CONTRACTOR" }
    )

    expect(postings).toHaveLength(1)
    expect(postings[0]?.jobTypeHint).toBe("Contract")
  })

  it("caps results at WEWORKREMOTELY_RESULT_LIMIT", async () => {
    const items = Array.from(
      { length: 40 },
      (_, i) =>
        `<item><title>Acme: Frontend Engineer ${i}</title><guid>id-${i}</guid><link>https://weworkremotely.com/remote-jobs/fe-${i}</link><type>Full-Time</type></item>`
    ).join("")
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      xmlResponse(`<rss><channel>${items}</channel></rss>`)
    )

    const postings = await weworkremotelyAdapter.search(
      { role: "Frontend Engineer" },
      new AbortController().signal,
      CONTEXT
    )

    expect(postings).toHaveLength(WEWORKREMOTELY_RESULT_LIMIT)
  })

  it("reports error on HTTP 503, non-RSS body, and network errors without throwing", async () => {
    const reportStatus = vi.fn()
    const signal = new AbortController().signal

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(xmlResponse("down", 503))
    expect(
      await weworkremotelyAdapter.search({ role: "Frontend" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("weworkremotely", "error", "http-503")

    clearFetchMemo()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(xmlResponse("<html>not rss</html>", 200))
    expect(
      await weworkremotelyAdapter.search({ role: "Frontend" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("weworkremotely", "error", "invalid-payload")

    clearFetchMemo()
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNRESET"))
    expect(
      await weworkremotelyAdapter.search({ role: "Frontend" }, signal, { ...CONTEXT, reportStatus })
    ).toEqual([])
    expect(reportStatus).toHaveBeenLastCalledWith("weworkremotely", "error", "network-error")
  })
})
