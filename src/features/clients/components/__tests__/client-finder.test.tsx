import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import type { FindClientLeadsResult } from "../../actions/client-leads.actions"

const findClientLeadsMock = vi.fn()
const saveDiscoveredJobMock = vi.fn()
const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock("../../actions/client-leads.actions", () => ({
  findClientLeads: (...args: unknown[]) => findClientLeadsMock(...args),
}))

vi.mock("@/features/discovery/actions/discovery.actions", () => ({
  saveDiscoveredJob: (...args: unknown[]) => saveDiscoveredJobMock(...args),
}))

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}))

import { ClientFinder } from "../client-finder"

afterEach(cleanup)
beforeEach(() => {
  vi.clearAllMocks()
})

const SAMPLE_RESULT: FindClientLeadsResult = {
  serviceLabel: "Virtual assistant",
  matchedCount: 3,
  totalMatched: 3,
  displayedCount: 3,
  unrelatedCount: 2,
  sources: [
    {
      provider: "freelancer",
      label: "Freelancer.com",
      count: 2,
      matchedCount: 2,
      ms: 7000,
      status: "timeout",
      partialTimeout: true,
    },
    {
      provider: "himalayas",
      label: "Himalayas",
      count: 1,
      matchedCount: 1,
      ms: 140,
      status: "ok",
    },
    {
      provider: "onlinejobsph",
      label: "OnlineJobs.ph",
      count: 0,
      matchedCount: 0,
      ms: 0,
      status: "skipped",
    },
  ],
  links: [],
  leads: [
    {
      key: "https://freelancer.com/projects/va-1",
      provider: "freelancer",
      externalId: "1",
      title: "Inbox Virtual Assistant",
      companyName: "Freelancer.com client",
      url: "https://www.freelancer.com/projects/va-1",
      canonicalUrl: "https://freelancer.com/projects/va-1",
      location: "Remote",
      workType: "REMOTE",
      jobType: "FREELANCE",
      salaryText: "$15–25 USD per hour",
      description: "Looking for an organized VA to triage founder email, calendar and travel every morning.",
      postedAt: "2026-12-25T10:00:00.000Z",
      competition: { bidCount: 5, bidAvg: 18 },
      fit: {
        score: 85,
        band: "STRONG",
        relevant: true,
        matchedTerms: ["virtual assistant", "inbox"],
        engagement: "HOURLY",
        jobType: "FREELANCE",
        reasons: ["Asks for virtual assistant in the title", "Budget stated upfront", "Low competition (5 proposals)"],
        cautions: [],
      },
    },
    {
      key: "https://freelancer.com/projects/va-2",
      provider: "freelancer",
      externalId: "2",
      title: "Crowded Admin Project",
      companyName: "Freelancer.com client",
      url: "https://www.freelancer.com/projects/va-2",
      canonicalUrl: "https://freelancer.com/projects/va-2",
      location: "Remote",
      workType: "REMOTE",
      jobType: "FREELANCE",
      salaryText: "₹600–1500 INR fixed price",
      description: "Simple spreadsheet cleanup.",
      postedAt: "2026-12-26T09:00:00.000Z",
      competition: { bidCount: 62 },
      saved: { applicationId: "app-saved-2" },
      fit: {
        score: 52,
        band: "GOOD",
        relevant: true,
        matchedTerms: ["admin support"],
        engagement: "FIXED_PRICE",
        jobType: "FREELANCE",
        reasons: ["Budget stated upfront"],
        cautions: ["Crowded post (62 proposals already)"],
      },
    },
    {
      key: "https://himalayas.app/jobs/va-3",
      provider: "himalayas",
      externalId: "3",
      title: "Executive Assistant Contractor",
      companyName: "Acme",
      url: "https://himalayas.app/jobs/va-3",
      canonicalUrl: "https://himalayas.app/jobs/va-3",
      location: "Philippines",
      workType: "REMOTE",
      jobType: "CONTRACT",
      postedAt: "2026-12-24T09:00:00.000Z",
      fit: {
        score: 30,
        band: "LONG_SHOT",
        relevant: true,
        matchedTerms: ["executive assistant"],
        engagement: "CONTRACT",
        jobType: "CONTRACT",
        reasons: ["Contract work"],
        cautions: [],
      },
    },
  ],
}

describe("ClientFinder", () => {
  it("auto-switches from REMOTE to ONSITE when picking a local-only service", () => {
    render(<ClientFinder defaultLocation="Cebu City" />)
    const serviceSelect = screen.getByLabelText("Service") as HTMLSelectElement
    fireEvent.change(serviceSelect, { target: { value: "local-services" } })

    const onsiteBtn = screen.getByRole("button", { name: "On site" })
    expect(onsiteBtn.getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByRole("status").textContent).toMatch(/switched to On site/i)
  })

  it("renders styled error alert when search fails", async () => {
    findClientLeadsMock.mockResolvedValueOnce({ error: "Rate limit hit" })
    render(<ClientFinder />)

    fireEvent.click(screen.getByRole("button", { name: /Find clients/i }))

    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toBe("Rate limit hit")
    expect(alert.className).toContain("bg-error/10")
    expect(alert.className).toContain("text-error")
  })

  it("renders source pills, budget/competition badges, brief toggle, filters, sort, stale notice, and saves jobType", async () => {
    findClientLeadsMock.mockResolvedValueOnce(SAMPLE_RESULT)
    saveDiscoveredJobMock.mockResolvedValueOnce({ id: "app-new-1", duplicate: false })

    render(<ClientFinder defaultLocation="Cebu City" />)
    fireEvent.click(screen.getByRole("button", { name: /Find clients/i }))

    await screen.findByText("Inbox Virtual Assistant")

    // Source pills show count, latency, and partial-timeout / skipped clarity
    expect(screen.getByRole("button", { name: "Freelancer.com · 2 · partial timeout · 7.0s" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Himalayas · 1 · 140ms" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "OnlineJobs.ph · skipped (cooldown)" })).toBeTruthy()

    // Budget and competition badges shown verbatim (never assuming USD)
    expect(screen.getByText("$15–25 USD per hour")).toBeTruthy()
    expect(screen.getByText("₹600–1500 INR fixed price")).toBeTruthy()
    expect(screen.getByText("5 bids")).toBeTruthy()
    expect(screen.getByText("62 bids")).toBeTruthy()

    // Expandable project brief snippet toggle
    const expandButtons = screen.getAllByRole("button", { name: /Read full brief/i })
    expect(expandButtons.length).toBe(2)
    fireEvent.click(expandButtons[0]!)
    expect(screen.getByRole("button", { name: /Hide brief/i }).getAttribute("aria-expanded")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: /Hide brief/i }))
    expect(screen.queryByRole("button", { name: /Hide brief/i })).toBeNull()

    // Filter by Source pill
    fireEvent.click(screen.getByRole("button", { name: "Himalayas · 1 · 140ms" }))
    expect(screen.getByText("Executive Assistant Contractor")).toBeTruthy()
    expect(screen.queryByText("Inbox Virtual Assistant")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "All sources · 3" }))
    expect(screen.getByText("Inbox Virtual Assistant")).toBeTruthy()

    // Filter by Budget stated + Hide saved
    fireEvent.click(screen.getByRole("button", { name: /Budget stated/i }))
    expect(screen.queryByText("Executive Assistant Contractor")).toBeNull()
    expect(screen.getByText("Crowded Admin Project")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Hide saved/i }))
    expect(screen.queryByText("Crowded Admin Project")).toBeNull()
    expect(screen.getByText("Inbox Virtual Assistant")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }))

    const resultsSection = screen.getByRole("region", { name: /leads for virtual assistant/i })

    // Sort by Newest puts Dec 26 Crowded Admin Project first
    fireEvent.change(screen.getByLabelText("Sort leads"), { target: { value: "NEWEST" } })
    const headingsNewest = within(resultsSection)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent)
    expect(headingsNewest).toEqual([
      "Crowded Admin Project",
      "Inbox Virtual Assistant",
      "Executive Assistant Contractor",
    ])

    // Sort by Fewest proposals puts 5 bids first, then 62 bids, then unknown
    fireEvent.change(screen.getByLabelText("Sort leads"), { target: { value: "FEWEST_PROPOSALS" } })
    const headingsBids = within(resultsSection)
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent)
    expect(headingsBids).toEqual([
      "Inbox Virtual Assistant",
      "Crowded Admin Project",
      "Executive Assistant Contractor",
    ])

    // Fit band filter & Engagement filter
    fireEvent.click(screen.getByRole("button", { name: /Long shot/i }))
    expect(within(resultsSection).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Executive Assistant Contractor",
    ])
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }))

    fireEvent.change(screen.getByLabelText("Filter by engagement"), { target: { value: "FIXED_PRICE" } })
    expect(within(resultsSection).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Crowded Admin Project",
    ])
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }))

    // Keyword filter
    fireEvent.change(screen.getByLabelText("Filter leads by keyword"), { target: { value: "founder email" } })
    expect(screen.getByText("Inbox Virtual Assistant")).toBeTruthy()
    expect(screen.queryByText("Crowded Admin Project")).toBeNull()

    // Saving passes jobType cleanly
    fireEvent.click(screen.getByRole("button", { name: "Save lead" }))
    await waitFor(() =>
      expect(saveDiscoveredJobMock).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "freelancer",
          title: "Inbox Virtual Assistant",
          jobType: "FREELANCE",
          salaryText: "$15–25 USD per hour",
        })
      )
    )

    // Changing service shows stale results notice
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: "bookkeeping" } })
    expect(screen.getByRole("status").textContent).toMatch(/Showing leads for Virtual assistant.*press Find clients to refresh/i)
  })
})
