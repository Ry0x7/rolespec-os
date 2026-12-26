// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { clearFetchMemo } from "@/features/discovery/services/adapters/fetch-memo"
import { clearOnlinejobsRunClaims } from "@/features/discovery/services/adapters/onlinejobs.adapter"
import { CLIENT_SERVICES, customClientService, findClientService } from "../data/services"
import { buildClientSearchLinks } from "../lib/client-search-links"
import { detectEngagement, effectiveWorkType, locationMatches, scoreClientLead } from "../lib/lead-score"
import { MAX_CLIENT_LEADS, clientSourcesFor, searchClientLeads } from "../services/client-leads.service"

const NOW = new Date("2026-12-26T12:00:00Z")
const va = findClientService("virtual-assistant")!
const automation = findClientService("ai-automation")!
const webDev = findClientService("web-development")!
const bookkeeping = findClientService("bookkeeping")!
const socialMedia = findClientService("social-media")!
const tutoring = findClientService("online-tutoring")!
const localServices = findClientService("local-services")!

describe("client service catalogue", () => {
  it("has unique ids, queries and lower-case terms for every service", () => {
    expect(new Set(CLIENT_SERVICES.map((service) => service.id)).size).toBe(CLIENT_SERVICES.length)
    for (const service of CLIENT_SERVICES) {
      expect(service.queries.length).toBeGreaterThan(0)
      expect(service.queries.length).toBeLessThanOrEqual(3)
      expect(service.terms.length).toBeGreaterThan(3)
      for (const term of service.terms) expect(term).toBe(term.toLowerCase())
    }
  })

  it("uses live-verified bookkeeping queries and modern web-development terms", () => {
    expect(bookkeeping.queries).toEqual(["bookkeeping", "accounting", "quickbooks"])
    expect(webDev.terms).toEqual(
      expect.arrayContaining([
        "next.js",
        "nextjs",
        "typescript",
        "tailwind",
        "frontend",
        "front-end",
        "fullstack",
        "full-stack",
        "backend",
        "vue",
        "php",
        "laravel",
        "ecommerce",
        "e-commerce",
        "website design",
        "website development",
        "build a website",
        "landing page",
      ])
    )
    expect(webDev.terms).not.toContain("website")
  })

  it("removes noisy boilerplate words so unrelated posts do not false-positive", () => {
    expect(socialMedia.terms).not.toContain("posting")
    expect(socialMedia.terms).not.toContain("engagement")
    expect(socialMedia.terms).not.toContain("linkedin")
    expect(socialMedia.terms).toEqual(
      expect.arrayContaining(["linkedin marketing", "linkedin management", "linkedin content"])
    )

    expect(tutoring.terms).not.toContain("course")
    expect(tutoring.terms).toEqual(expect.arrayContaining(["online course", "course creator"]))

    expect(automation.terms).not.toContain("prompt")
    expect(automation.terms).not.toContain("crm")
    expect(automation.terms).toEqual(expect.arrayContaining(["prompt engineering", "crm automation"]))

    expect(localServices.terms).not.toContain("local")
    expect(localServices.terms).not.toContain("moving")
    expect(localServices.terms).not.toContain("event")
    expect(localServices.terms).toEqual(
      expect.arrayContaining(["local service", "moving help", "event photography", "event videography"])
    )

    expect(va.terms).not.toContain("research")
    expect(va.terms).not.toContain("scheduling")
    expect(va.terms).toEqual(
      expect.arrayContaining(["web research", "calendar scheduling", "appointment scheduling"])
    )

    // Concrete false-positive rejections
    expect(
      scoreClientLead(
        { provider: "himalayas", title: "Staff Accountant", description: "Visit our website and LinkedIn posting for engagement." },
        { service: socialMedia, arrangement: "REMOTE", now: NOW }
      ).relevant
    ).toBe(false)
    expect(
      scoreClientLead(
        { provider: "himalayas", title: "Operations Analyst", description: "Of course we provide prompt updates in our CRM." },
        { service: tutoring, arrangement: "REMOTE", now: NOW }
      ).relevant
    ).toBe(false)
    expect(
      scoreClientLead(
        { provider: "himalayas", title: "Sales Director", description: "Prompt replies required, must use CRM daily." },
        { service: automation, arrangement: "REMOTE", now: NOW }
      ).relevant
    ).toBe(false)
    expect(
      scoreClientLead(
        { provider: "himalayas", title: "Software Architect", description: "Fast-moving local team hosting quarterly event." },
        { service: localServices, arrangement: "ONSITE", now: NOW }
      ).relevant
    ).toBe(false)
    expect(
      scoreClientLead(
        { provider: "himalayas", title: "Clinical Researcher", description: "Medical research and shift scheduling." },
        { service: va, arrangement: "REMOTE", now: NOW }
      ).relevant
    ).toBe(false)
  })

  it("preserves 2-char domain acronyms and drops stopwords in customClientService", () => {
    const shopify = customClientService("  Shopify   store manager ")!
    expect(shopify.queries).toEqual(["Shopify store manager"])
    expect(shopify.terms).toEqual(["shopify store manager", "shopify", "store"])

    const soloManager = customClientService("Manager")!
    expect(soloManager.terms).toEqual(["manager"])

    const uiUx = customClientService("UI/UX designer for AI and QA")!
    expect(uiUx.queries).toEqual(["UI/UX designer for AI and QA"])
    expect(uiUx.terms).toEqual(["ui/ux designer for ai and qa", "ui", "ux", "designer", "ai", "qa"])

    const acronyms = customClientService("VA Go JS TS PR HR 3D BI with the from into that this")!
    expect(acronyms.terms).toEqual(expect.arrayContaining(["va", "go", "js", "ts", "pr", "hr", "3d"]))
    expect(acronyms.terms).not.toContain("with")
    expect(acronyms.terms).not.toContain("the")
    expect(acronyms.terms).not.toContain("from")

    expect(customClientService("   ")).toBeNull()
  })
})

describe("effectiveWorkType", () => {
  it("trusts a remote title over a source's on-site flag", () => {
    expect(effectiveWorkType({ title: "UK Remote Legal PA Support / Assistant", workType: "ONSITE" })).toBe("REMOTE")
    expect(effectiveWorkType({ title: "Work from home bookkeeper", workType: "ONSITE" })).toBe("REMOTE")
  })

  it("leaves an on-site or hybrid title and a plain title alone", () => {
    expect(effectiveWorkType({ title: "Remote or on-site admin in Cebu", workType: "ONSITE" })).toBe("ONSITE")
    expect(effectiveWorkType({ title: "Hybrid remote VA", workType: "HYBRID" })).toBe("HYBRID")
    expect(effectiveWorkType({ title: "Office assistant", workType: "ONSITE" })).toBe("ONSITE")
    expect(effectiveWorkType({ title: "Office assistant" })).toBeUndefined()
  })

  it("keeps a remote-titled post out of on-site credit", () => {
    const fit = scoreClientLead(
      { provider: "freelancer", title: "UK Remote Virtual Assistant", workType: "ONSITE", location: "On-site (location in the project)" },
      { service: va, arrangement: "ONSITE", location: "Cebu City", now: NOW }
    )
    expect(fit.cautions).toContain("Remote work, but you asked for on-site clients")
  })
})

describe("locationMatches", () => {
  it("uses whole-token boundaries to prevent substring false positives", () => {
    expect(locationMatches("Manila, Philippines", "LA")).toBe(false)
    expect(locationMatches("Philadelphia, PA", "PH")).toBe(false)
    expect(locationMatches("Kyiv, Ukraine", "UK")).toBe(false)
    expect(locationMatches("Cebu City, Philippines", "Cebu")).toBe(true)
    expect(locationMatches("Cebu City, Philippines", "Cebu City")).toBe(true)
    expect(locationMatches("London, UK", "UK")).toBe(true)
    expect(locationMatches("Los Angeles, CA", "Los Angeles")).toBe(true)
    expect(locationMatches("Makati, Metro Manila, PH", "PH")).toBe(true)
  })
})

describe("detectEngagement and scoreClientLead", () => {
  it("uses structured jobType first before prose regex fallback", () => {
    expect(
      detectEngagement({
        title: "Virtual Assistant",
        description: "Hourly stipend mentioned in handbook, manages vendor contracts.",
        jobType: "FULL_TIME",
      })
    ).toBe("FULL_TIME")
    expect(
      detectEngagement({
        title: "Virtual Assistant",
        salaryText: "$8/hour",
        jobType: "PART_TIME",
      })
    ).toBe("PART_TIME")
    expect(
      detectEngagement({
        title: "Next.js Contractor",
        salaryText: "$65–120 USD per hour",
        jobType: "CONTRACT",
      })
    ).toBe("HOURLY")
    expect(
      detectEngagement({
        title: "Next.js Contractor",
        jobType: "CONTRACT",
      })
    ).toBe("CONTRACT")
    expect(
      scoreClientLead(
        {
          provider: "himalayas",
          title: "Next.js Developer",
          jobType: "CONTRACT",
          workType: "REMOTE",
        },
        { service: webDev, arrangement: "REMOTE", now: NOW }
      ).jobType
    ).toBe("CONTRACT")
  })

  it("tightens prose contract detection so ordinary mentions of contracts do not match", () => {
    expect(
      detectEngagement({
        title: "Executive Assistant",
        description: "Responsible for managing vendor contracts and renewals.",
      })
    ).toBe("UNKNOWN")
    expect(
      detectEngagement({
        title: "Executive Assistant",
        description: "6-month contract role supporting the founder.",
      })
    ).toBe("CONTRACT")
    expect(
      detectEngagement({
        title: "Executive Assistant",
        description: "Hiring on a contract basis with monthly retainer.",
      })
    ).toBe("CONTRACT")
    expect(
      detectEngagement({
        title: "Freelance Web Developer",
      })
    ).toBe("CONTRACT")
    expect(
      detectEngagement({
        title: "Independent contractor for bookkeeping",
      })
    ).toBe("CONTRACT")
  })

  it("ranks a fresh remote marketplace project with stated budget as a strong lead", () => {
    const fit = scoreClientLead(
      {
        provider: "freelancer",
        title: "Virtual Assistant for calendar and inbox",
        description: "Hourly, 10 hours a week of email management.",
        workType: "REMOTE",
        jobType: "FREELANCE",
        salaryText: "$15–25 USD per hour",
        postedAt: new Date("2026-12-25T12:00:00Z"),
      },
      { service: va, arrangement: "REMOTE", now: NOW }
    )
    expect(fit.relevant).toBe(true)
    expect(fit.band).toBe("STRONG")
    expect(fit.jobType).toBe("FREELANCE")
    expect(fit.engagement).toBe("HOURLY")
    expect(fit.reasons[0]).toMatch(/virtual assistant/)
    expect(fit.reasons).toContain("Budget stated upfront")
  })

  it("rewards valid stated budgets by +5 (capped at 100) without rewarding vague pay text", () => {
    const baseLead = {
      provider: "jobicy",
      title: "Bookkeeping Specialist",
      workType: "REMOTE" as const,
      jobType: "CONTRACT" as const,
      postedAt: new Date("2026-12-20T12:00:00Z"),
    }
    const withoutBudget = scoreClientLead(baseLead, { service: bookkeeping, arrangement: "REMOTE", now: NOW })
    const withBudget = scoreClientLead(
      { ...baseLead, salaryText: "$250–750 USD fixed price" },
      { service: bookkeeping, arrangement: "REMOTE", now: NOW }
    )
    const withInrBudget = scoreClientLead(
      { ...baseLead, salaryText: "₹600–1500 INR fixed price" },
      { service: bookkeeping, arrangement: "REMOTE", now: NOW }
    )
    const withVagueBudget = scoreClientLead(
      { ...baseLead, salaryText: "Negotiable" },
      { service: bookkeeping, arrangement: "REMOTE", now: NOW }
    )

    expect(withBudget.score - withoutBudget.score).toBe(5)
    expect(withBudget.reasons).toContain("Budget stated upfront")
    expect(withInrBudget.score - withoutBudget.score).toBe(5)
    expect(withInrBudget.reasons).toContain("Budget stated upfront")
    expect(withVagueBudget.score).toBe(withoutBudget.score)
    expect(withVagueBudget.reasons).not.toContain("Budget stated upfront")
  })

  it("surfaces Freelancer competition honestly for low and crowded proposal counts", () => {
    const low = scoreClientLead(
      {
        provider: "freelancer",
        title: "Next.js landing page",
        workType: "REMOTE",
        competition: { bidCount: 4, bidAvg: 300 },
      },
      { service: webDev, arrangement: "REMOTE", now: NOW }
    )
    expect(low.reasons).toContain("Low competition (4 proposals)")

    const single = scoreClientLead(
      {
        provider: "freelancer",
        title: "Next.js landing page",
        workType: "REMOTE",
        competition: { bidCount: 1 },
      },
      { service: webDev, arrangement: "REMOTE", now: NOW }
    )
    expect(single.reasons).toContain("Low competition (1 proposal)")

    const crowded = scoreClientLead(
      {
        provider: "freelancer",
        title: "Next.js landing page",
        workType: "REMOTE",
        competition: { bidCount: 64, bidAvg: 120 },
      },
      { service: webDev, arrangement: "REMOTE", now: NOW }
    )
    expect(crowded.cautions).toContain("Crowded post (64 proposals already)")

    const mid = scoreClientLead(
      {
        provider: "freelancer",
        title: "Next.js landing page",
        workType: "REMOTE",
        competition: { bidCount: 22 },
      },
      { service: webDev, arrangement: "REMOTE", now: NOW }
    )
    expect(mid.reasons.some((r) => r.includes("Low competition"))).toBe(false)
    expect(mid.cautions.some((c) => c.includes("Crowded post"))).toBe(false)
    expect(low.score).toBeGreaterThan(mid.score)
    expect(mid.score).toBeGreaterThan(crowded.score)
  })

  it("trusts structured fixed-price salaryText over hourly words in description prose", () => {
    expect(
      detectEngagement({
        title: "B2B Cold Caller and Virtual Assistant",
        salaryText: "$10–30 CAD fixed price",
        description: "Looking for hourly check-ins and daily reporting.",
        jobType: "FREELANCE",
      })
    ).toBe("FIXED_PRICE")
    expect(
      detectEngagement({
        title: "Web Developer Needed",
        salaryText: "$250–750 USD fixed price",
        description: "Must be available for an hourly standup on Fridays.",
      })
    ).toBe("FIXED_PRICE")
  })

  it("ranks local on-site leads above distant un-geocoded marketplace posts", () => {
    const localKalibrr = scoreClientLead(
      {
        provider: "kalibrr",
        title: "Event Photographer",
        workType: "ONSITE",
        location: "Makati, Manila, Philippines",
        postedAt: NOW,
      },
      { service: localServices, arrangement: "ONSITE", location: "Manila, Philippines", now: NOW }
    )
    const distantFreelancer = scoreClientLead(
      {
        provider: "freelancer",
        title: "Event Photographer in Davos",
        workType: "ONSITE",
        location: "On-site (location in the project)",
        salaryText: "$500–1000 USD fixed price",
        postedAt: NOW,
        competition: { bidCount: 4 },
      },
      { service: localServices, arrangement: "ONSITE", location: "Manila, Philippines", now: NOW }
    )
    expect(localKalibrr.score).toBeGreaterThan(distantFreelancer.score)
    expect(distantFreelancer.cautions).toContain("On site, but not clearly near Manila, Philippines")
  })

  it("matches whole words only, including dotted names", () => {
    const fit = scoreClientLead(
      { provider: "himalayas", title: "Ops lead", description: "Build make.com scenarios. We use Gmail." },
      { service: automation, arrangement: "REMOTE", now: NOW }
    )
    expect(fit.matchedTerms).toContain("make.com")
    const loose = scoreClientLead(
      { provider: "himalayas", title: "Analyst", description: "Reports are updated automatically." },
      { service: automation, arrangement: "REMOTE", now: NOW }
    )
    expect(loose.relevant).toBe(false)
  })

  it("demotes a scam-flagged lead and says why", () => {
    const fit = scoreClientLead(
      { provider: "freelancer", title: "Virtual assistant", workType: "REMOTE", postedAt: NOW },
      {
        service: va,
        arrangement: "REMOTE",
        risk: { level: "HIGH", reasons: ["Asks the candidate to pay a fee"] },
        now: NOW,
      }
    )
    expect(fit.band).not.toBe("STRONG")
    expect(fit.cautions[0]).toBe("Scam signal: Asks the candidate to pay a fee")
  })

  it("rewards an on-site lead near the chosen area and warns about remote ones", () => {
    const near = scoreClientLead(
      { provider: "freelancer", title: "Office cleaning", workType: "ONSITE", location: "Cebu City, Philippines" },
      { service: localServices, arrangement: "ONSITE", location: "Cebu", now: NOW }
    )
    expect(near.reasons).toContain("On site in Cebu City, Philippines")
    const remote = scoreClientLead(
      { provider: "freelancer", title: "Cleaning schedule template", workType: "REMOTE" },
      { service: localServices, arrangement: "ONSITE", location: "Cebu", now: NOW }
    )
    expect(remote.cautions).toContain("Remote work, but you asked for on-site clients")
  })

  it("only names a job type the post itself states", () => {
    expect(detectEngagement({ title: "Part-time VA" })).toBe("PART_TIME")
    expect(detectEngagement({ title: "VA", salaryText: "$250–750 USD fixed price" })).toBe("FIXED_PRICE")
    expect(
      scoreClientLead({ provider: "himalayas", title: "Executive Assistant" }, { service: va, arrangement: "REMOTE", now: NOW })
        .jobType
    ).toBeNull()
  })
})

describe("buildClientSearchLinks", () => {
  it("builds Freelancer keyword URLs and marketplace/hiring links for remote work", () => {
    const links = buildClientSearchLinks({ service: va, arrangement: "REMOTE" })
    const byId = Object.fromEntries(links.map((link) => [link.id, link]))
    expect(new URL(byId.upwork!.url).searchParams.get("q")).toBe("virtual assistant")
    expect(byId.freelancer!.url).toBe("https://www.freelancer.com/jobs/?keyword=virtual+assistant")
    expect(new URL(byId.onlinejobsph!.url).searchParams.get("jobkeyword")).toBe("virtual assistant")
    expect(byId["linkedin-posts"]!.signInRequired).toBe(true)
    expect(new URL(byId["reddit-forhire"]!.url).searchParams.get("q")).toBe("[Hiring] virtual assistant")
    expect(links.some((link) => link.kind === "LOCAL")).toBe(false)
  })

  it("routes PH and SEA cities to country-specific Indeed and JobStreet front-ends", () => {
    const cebuLinks = buildClientSearchLinks({ service: va, arrangement: "ONSITE", location: "Cebu City" })
    expect(cebuLinks.some((link) => link.kind === "MARKETPLACE")).toBe(false)
    const cebuIndeed = cebuLinks.find((link) => link.id === "indeed-local")!
    expect(new URL(cebuIndeed.url).hostname).toBe("ph.indeed.com")
    expect(cebuIndeed.label).toBe("Indeed (PH)")
    expect(new URL(cebuIndeed.url).searchParams.get("l")).toBe("Cebu City")

    const cebuJobstreet = cebuLinks.find((link) => link.id === "jobstreet-local")!
    expect(new URL(cebuJobstreet.url).hostname).toBe("ph.jobstreet.com")
    expect(cebuJobstreet.label).toBe("JobStreet (PH)")
    expect(new URL(cebuJobstreet.url).searchParams.get("keywords")).toBe("virtual assistant")

    const sgLinks = buildClientSearchLinks({ service: bookkeeping, arrangement: "ANY", location: "Singapore" })
    expect(new URL(sgLinks.find((l) => l.id === "indeed-local")!.url).hostname).toBe("sg.indeed.com")
    expect(new URL(sgLinks.find((l) => l.id === "jobstreet-local")!.url).hostname).toBe("sg.jobstreet.com")

    const usLinks = buildClientSearchLinks({ service: bookkeeping, arrangement: "ONSITE", location: "Austin, TX" })
    expect(new URL(usLinks.find((l) => l.id === "indeed-local")!.url).hostname).toBe("www.indeed.com")
    expect(usLinks.find((l) => l.id === "jobstreet-local")).toBeUndefined()
  })

  it("generates a local Google Maps search for custom on-site services", () => {
    const custom = customClientService("Drone photography")!
    const links = buildClientSearchLinks({ service: custom, arrangement: "ONSITE", location: "Cebu City" })
    const maps = links.find((link) => link.id === "maps-custom-local")!
    expect(maps).toBeDefined()
    expect(maps.label).toBe("Drone photography near Cebu City")
    expect(new URL(maps.url).searchParams.get("query")).toBe("Drone photography near Cebu City")

    const anyLinks = buildClientSearchLinks({ service: custom, arrangement: "ANY" })
    expect(anyLinks.find((l) => l.id === "freelancer")!.url).toBe(
      "https://www.freelancer.com/jobs/?keyword=Drone+photography"
    )
    expect(new URL(anyLinks.find((l) => l.id === "maps-custom-local")!.url).searchParams.get("query")).toBe(
      "Drone photography near me"
    )
  })

  it("encodes a typed service safely", () => {
    const custom = customClientService('C++ "embedded" dev')!
    for (const link of buildClientSearchLinks({ service: custom, arrangement: "ANY" })) {
      expect(() => new URL(link.url)).not.toThrow()
      expect(new URL(link.url).protocol).toBe("https:")
    }
  })
})

describe("searchClientLeads", () => {
  beforeEach(() => {
    clearFetchMemo()
    clearOnlinejobsRunClaims()
    vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.spyOn(console, "info").mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("selects verified live sources for remote/any and local sources for on-site", () => {
    expect(clientSourcesFor("REMOTE").map((adapter) => adapter.id)).toEqual([
      "freelancer",
      "himalayas",
      "jobicy",
      "weworkremotely",
      "onlinejobsph",
    ])
    expect(clientSourcesFor("ANY").map((adapter) => adapter.id)).toEqual([
      "freelancer",
      "himalayas",
      "jobicy",
      "weworkremotely",
      "onlinejobsph",
    ])
    expect(clientSourcesFor("ONSITE").map((adapter) => adapter.id)).toEqual(["freelancer", "kalibrr"])
  })

  it("queries all 5 remote sources with contractor context, excludes ONSITE leads in REMOTE mode, and reports honest errors/ms", async () => {
    const seenUrls: URL[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = new URL(String(input))
      seenUrls.push(url)

      if (url.hostname === "www.freelancer.com") {
        return new Response(
          JSON.stringify({
            status: "success",
            result: {
              projects: [
                {
                  id: 1,
                  title: "Virtual assistant for inbox",
                  seo_url: "admin/va-inbox",
                  type: "hourly",
                  budget: { minimum: 5, maximum: 8 },
                  currency: { code: "USD", sign: "$" },
                  bid_stats: { bid_count: 6, bid_avg: 7 },
                  time_submitted: Math.floor(NOW.getTime() / 1000) - 3600,
                  local: false,
                },
                {
                  id: 2,
                  title: "On-site Virtual Assistant in Dubai",
                  seo_url: "admin/va-dubai",
                  type: "hourly",
                  local: true,
                  location: { city: "Dubai", country: { name: "UAE" } },
                },
                { id: 3, title: "PCB layout", seo_url: "pcb/layout", type: "fixed", local: false },
              ],
            },
          }),
          { status: 200 }
        )
      }

      if (url.hostname === "himalayas.app") {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                guid: "https://himalayas.app/companies/acme/jobs/executive-assistant",
                title: "Executive Assistant",
                companyName: "Acme",
                employmentType: "Contractor",
                minSalary: 20,
                maxSalary: 30,
                salaryPeriod: "hourly",
                currency: "USD",
                locationRestrictions: ["Philippines"],
                pubDate: Math.floor(NOW.getTime() / 1000) - 7200,
                excerpt: "Calendar and email management.",
              },
            ],
          }),
          { status: 200 }
        )
      }

      if (url.hostname === "jobicy.com") {
        return new Response(
          JSON.stringify({
            jobs: [
              {
                id: 42,
                url: "https://jobicy.com/jobs/42-part-time-va",
                jobTitle: "Part-Time Virtual Assistant",
                companyName: "Northwind",
                jobType: ["Part-Time"],
                jobGeo: "Philippines",
                pubDate: "2026-12-25 10:00:00",
                jobExcerpt: "Inbox and appointment scheduling.",
              },
              {
                id: 43,
                url: "https://jobicy.com/jobs/43-ft-va",
                jobTitle: "Full-Time Virtual Assistant",
                companyName: "FullCorp",
                jobType: ["Full-Time"],
                jobGeo: "Worldwide",
                pubDate: "2026-12-25 10:00:00",
              },
            ],
          }),
          { status: 200 }
        )
      }

      if (url.hostname === "weworkremotely.com") {
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
          <rss version="2.0"><channel>
            <item>
              <title>Studio: Admin Assistant</title>
              <guid>https://weworkremotely.com/remote-jobs/studio-admin-assistant</guid>
              <link>https://weworkremotely.com/remote-jobs/studio-admin-assistant</link>
              <type>Contract</type>
              <region>Anywhere in the World</region>
              <pubDate>Fri, 25 Dec 2026 09:00:00 +0000</pubDate>
              <description><![CDATA[<p>Admin support for founders.</p>]]></description>
            </item>
          </channel></rss>`,
          { status: 200 }
        )
      }

      if (url.hostname === "www.onlinejobs.ph") {
        return new Response("server error", { status: 500 })
      }

      throw new Error(`Unexpected URL ${url.toString()}`)
    })

    const result = await searchClientLeads({
      service: va,
      arrangement: "REMOTE",
      location: "Cebu City",
      now: NOW,
    })

    // Himalayas received employment_type=Contractor
    expect(
      seenUrls.some((u) => u.hostname === "himalayas.app" && u.searchParams.get("employment_type") === "Contractor")
    ).toBe(true)
    // Jobicy received geo=philippines because location resolved to PH
    expect(
      seenUrls.some((u) => u.hostname === "jobicy.com" && u.searchParams.get("geo") === "philippines")
    ).toBe(true)
    // OnlineJobs.ph was only fetched once across the 3 queries thanks to shared runId
    expect(seenUrls.filter((u) => u.hostname === "www.onlinejobs.ph")).toHaveLength(1)

    // Remote leads from Freelancer, Himalayas, Jobicy (part-time only), and WWR all survived;
    // ONSITE Freelancer lead in Dubai and unrelated PCB layout were excluded.
    const titles = result.leads.map((lead) => lead.title)
    expect(titles).toContain("Virtual assistant for inbox")
    expect(titles).toContain("Executive Assistant")
    expect(titles).toContain("Part-Time Virtual Assistant")
    expect(titles).toContain("Admin Assistant")
    expect(titles).not.toContain("On-site Virtual Assistant in Dubai")
    expect(titles).not.toContain("Full-Time Virtual Assistant")
    expect(titles).not.toContain("PCB layout")

    expect(result.unrelatedCount).toBe(2) // PCB layout + ONSITE Dubai VA
    expect(result.totalMatched).toBe(result.matchedCount)
    expect(result.displayedCount).toBe(result.leads.length)

    // Competition & budget carried through
    const flLead = result.leads.find((lead) => lead.provider === "freelancer")!
    expect(flLead.competition?.bidCount).toBe(6)
    expect(flLead.fit.reasons).toContain("Low competition (6 proposals)")
    expect(flLead.fit.reasons).toContain("Budget stated upfront")

    // Honest status + ms reporting: OnlineJobs HTTP 500 -> "error" (worst-wins over skipped queries 2-3)
    const ojSource = result.sources.find((source) => source.provider === "onlinejobsph")!
    expect(ojSource.status).toBe("error")
    expect(ojSource.count).toBe(0)
    expect(typeof ojSource.ms).toBe("number")
    expect(ojSource.ms).toBeGreaterThanOrEqual(0)

    expect(result.sources.find((s) => s.provider === "himalayas")?.status).toBe("ok")
    expect(result.sources.find((s) => s.provider === "jobicy")?.status).toBe("ok")
    expect(result.sources.find((s) => s.provider === "weworkremotely")?.status).toBe("ok")
  })

  it("queries Freelancer with local_jobs_only=true and Kalibrr for ONSITE, keeping strictly ONSITE/HYBRID leads", async () => {
    const seenUrls: URL[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = new URL(String(input))
      seenUrls.push(url)

      if (url.hostname === "www.freelancer.com") {
        return new Response(
          JSON.stringify({
            status: "success",
            result: {
              projects: [
                {
                  id: 101,
                  title: "Office cleaning crew needed",
                  seo_url: "local/office-cleaning",
                  type: "fixed",
                  budget: { minimum: 100, maximum: 200 },
                  currency: { code: "USD", sign: "$" },
                  local: true,
                  location: { city: "Cebu City", country: { name: "Philippines" } },
                },
                {
                  id: 102,
                  title: "Remote cleaning schedule template",
                  seo_url: "local/remote-cleaning",
                  type: "fixed",
                  local: true,
                },
              ],
            },
          }),
          { status: 200 }
        )
      }

      if (url.hostname === "www.kalibrr.com") {
        return new Response(
          JSON.stringify({
            count: 2,
            jobs: [
              {
                id: 201,
                name: "Event Photographer (On-site)",
                slug: "event-photographer",
                company: { code: "studio-ph", name: "Cebu Events Co" },
                is_work_from_home: false,
                is_hybrid: false,
                tenure: "Part time",
                google_location: { address_components: { city: "Cebu City", region: "Cebu", country: "Philippines" } },
                activation_date: "2026-12-24T00:00:00Z",
              },
              {
                id: 202,
                name: "Remote Handyman Dispatcher",
                slug: "remote-handyman",
                company: { code: "rem-ph", name: "RemCo" },
                is_work_from_home: true,
                is_hybrid: false,
                tenure: "Full time",
                activation_date: "2026-12-24T00:00:00Z",
              },
            ],
          }),
          { status: 200 }
        )
      }

      throw new Error(`Unexpected URL ${url.toString()}`)
    })

    const result = await searchClientLeads({
      service: localServices,
      arrangement: "ONSITE",
      location: "Cebu City",
      now: NOW,
    })

    const flUrls = seenUrls.filter((u) => u.hostname === "www.freelancer.com")
    expect(flUrls.length).toBeGreaterThan(0)
    expect(flUrls.every((u) => u.searchParams.get("local_jobs_only") === "true")).toBe(true)
    expect(seenUrls.some((u) => u.hostname === "www.kalibrr.com")).toBe(true)

    const titles = result.leads.map((lead) => lead.title)
    expect(titles).toContain("Office cleaning crew needed")
    expect(titles).toContain("Event Photographer (On-site)")
    expect(titles).not.toContain("Remote cleaning schedule template")
    expect(titles).not.toContain("Remote Handyman Dispatcher")

    expect(result.sources.find((s) => s.provider === "freelancer")?.count).toBe(1)
    expect(result.sources.find((s) => s.provider === "kalibrr")?.count).toBe(1)
  })

  it("folds partial timeouts and worst-wins statuses accurately and aligns source counts with displayed leads", async () => {
    let freelancerCall = 0
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.hostname === "www.freelancer.com") {
        freelancerCall += 1
        if (freelancerCall === 2) {
          throw new DOMException("Timed out", "TimeoutError")
        }
        const offset = (freelancerCall - 1) * 25
        const projects = Array.from({ length: 25 }, (_, idx) => ({
          id: offset + idx + 1,
          title: `Bookkeeping project #${offset + idx + 1}`,
          seo_url: `finance/bookkeeping-${offset + idx + 1}`,
          type: "fixed",
          budget: { minimum: 100, maximum: 200 },
          currency: { code: "USD", sign: "$" },
          local: false,
          time_submitted: Math.floor(NOW.getTime() / 1000) - (offset + idx) * 60,
        }))
        return new Response(JSON.stringify({ status: "success", result: { projects } }), { status: 200 })
      }
      if (url.hostname === "himalayas.app") {
        return new Response("upstream down", { status: 503 })
      }
      return new Response(JSON.stringify({ jobs: [] }), { status: 200 })
    })

    const result = await searchClientLeads({
      service: bookkeeping,
      arrangement: "ANY",
      now: NOW,
    })

    const flSource = result.sources.find((s) => s.provider === "freelancer")!
    expect(flSource.status).toBe("timeout")
    expect(flSource.partialTimeout).toBe(true)
    expect(flSource.matchedCount).toBe(50)
    expect(flSource.count).toBe(MAX_CLIENT_LEADS)
    expect(result.totalMatched).toBe(50)
    expect(result.matchedCount).toBe(50)
    expect(result.displayedCount).toBe(MAX_CLIENT_LEADS)
    expect(result.leads).toHaveLength(MAX_CLIENT_LEADS)
    expect(result.sources.reduce((sum, s) => sum + s.count, 0)).toBe(result.displayedCount)

    const himalayasSource = result.sources.find((s) => s.provider === "himalayas")!
    expect(himalayasSource.status).toBe("error")
    expect(himalayasSource.count).toBe(0)
  })
})
