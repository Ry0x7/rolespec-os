import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import {
  STAGE_COUNT,
  WALKTHROUGH_SCENARIOS,
  computeTailoredScore,
  defaultEnabledBullets,
  filterLeadsBySources,
  getScenario,
} from "../data/walkthrough-data"
import { InteractiveWalkthrough } from "../components/interactive-walkthrough"
import { ShowcaseNav } from "../components/showcase-nav"

afterEach(cleanup)

describe("walkthrough-data", () => {
  it("defines five stages for every scenario", () => {
    expect(WALKTHROUGH_SCENARIOS).toHaveLength(3)
    for (const scenario of WALKTHROUGH_SCENARIOS) {
      expect(scenario.stages).toHaveLength(STAGE_COUNT)
      expect(scenario.leads.length).toBeGreaterThanOrEqual(3)
      expect(scenario.bullets.length).toBeGreaterThanOrEqual(3)
    }
  })

  it("computes live ATS score deltas and matched keywords when bullets toggle", () => {
    const scenario = getScenario("roles")
    const defaults = defaultEnabledBullets(scenario)
    const initial = computeTailoredScore(scenario.baseAtsScore, scenario.bullets, defaults)
    expect(initial.score).toBe(91)
    expect(initial.activeCount).toBe(2)

    const allEnabled = Object.fromEntries(scenario.bullets.map((b) => [b.id, true]))
    const maxed = computeTailoredScore(scenario.baseAtsScore, scenario.bullets, allEnabled)
    expect(maxed.score).toBe(95)
    expect(maxed.activeCount).toBe(3)
    expect(maxed.matchedKeywords).toContain("Canary verification")

    const noneEnabled = Object.fromEntries(scenario.bullets.map((b) => [b.id, false]))
    const base = computeTailoredScore(scenario.baseAtsScore, scenario.bullets, noneEnabled)
    expect(base.score).toBe(scenario.baseAtsScore)
    expect(base.delta).toBe(0)
  })

  it("falls back to full lead list when all source filters are toggled off", () => {
    const scenario = getScenario("roles")
    const onlyGreenhouse = filterLeadsBySources(scenario.leads, {
      greenhouse: true,
      ashby: false,
      lever: false,
      remotive: false,
    })
    expect(onlyGreenhouse).toHaveLength(1)
    expect(onlyGreenhouse[0].org).toBe("Stripe")

    const none = filterLeadsBySources(scenario.leads, {
      greenhouse: false,
      ashby: false,
      lever: false,
      remotive: false,
    })
    expect(none).toHaveLength(scenario.leads.length)
  })
})

describe("ShowcaseNav", () => {
  it("keeps the desktop navbar slim with 4 core links and a Support popover containing GitHub Sponsors and Ko-fi", () => {
    const onToggleMotion = vi.fn()
    const onToggleTheme = vi.fn()
    render(
      <ShowcaseNav
        isReducedMotion={false}
        onToggleMotion={onToggleMotion}
        theme="dark"
        onToggleTheme={onToggleTheme}
      />,
    )

    const mainNav = screen.getByRole("navigation", { name: "Main" })
    const links = within(mainNav).getAllByRole("link")
    expect(links).toHaveLength(4)
    expect(links.map((a) => a.textContent)).toEqual([
      "Interactive demo",
      "Features",
      "AI models",
      "FAQ",
    ])

    // Support popover carries both GitHub Sponsors and Ko-fi without bloating the bar
    fireEvent.click(screen.getByRole("button", { name: /Support/i }))
    const menu = screen.getByRole("menu", { name: "Support RoleSpec OS" })
    expect(within(menu).getByRole("menuitem", { name: /GitHub Sponsors/i }).getAttribute("href")).toBe(
      "https://github.com/sponsors/Ry0x7",
    )
    expect(within(menu).getByRole("menuitem", { name: /Ko-fi/i }).getAttribute("href")).toBe(
      "https://ko-fi.com/ry0x7",
    )
  })
})

describe("InteractiveWalkthrough", () => {
  it("runs the full Discover -> Rank -> Tailor -> Review -> Track interactive loop", () => {
    render(<InteractiveWalkthrough isReducedMotion={true} />)

    // Step 1: Discover -> click Inspect fit -> Rank
    fireEvent.click(screen.getAllByRole("button", { name: /Inspect fit/i })[0])
    expect(screen.getByText("Why this rank?")).toBeTruthy()

    // Step 2: Rank -> Tailor resume
    fireEvent.click(screen.getByRole("button", { name: /Tailor resume/i }))
    expect(screen.getByText("ATS 91%")).toBeTruthy()

    // Step 3: Toggle 3rd bullet ON -> ATS updates live to 95%
    const checkboxes = screen.getAllByRole("checkbox")
    expect(checkboxes).toHaveLength(3)
    fireEvent.click(checkboxes[2])
    expect(screen.getByText("ATS 95%")).toBeTruthy()

    // Step 4: Review gate blocks approval until confirmation checkbox is checked
    fireEvent.click(screen.getByRole("button", { name: /Continue to review/i }))
    const approveBtn = screen.getByRole("button", { name: "Approve preparation" }) as HTMLButtonElement
    expect(approveBtn.disabled).toBe(true)

    fireEvent.click(screen.getByRole("checkbox"))
    expect(approveBtn.disabled).toBe(false)
    fireEvent.click(approveBtn)
    expect(screen.getByText(/Preparation approved and staged/i)).toBeTruthy()

    // Step 5: Track -> Mark as submitted updates daily goal
    fireEvent.click(screen.getByRole("button", { name: /Open application board/i }))
    fireEvent.click(screen.getByRole("button", { name: "Mark as submitted" }))
    expect(screen.getByText("3 / 3 Goal met")).toBeTruthy()
  })

  it("pauses Full AI on a personal question until answered and acknowledged", () => {
    render(<InteractiveWalkthrough isReducedMotion={true} />)

    fireEvent.click(screen.getByRole("tab", { name: "Full AI" }))
    const stageButtons = within(screen.getByRole("list", { name: "Workflow stages" })).getAllByRole("button")
    fireEvent.click(stageButtons[3])

    expect(screen.getByRole("heading", { name: /require sponsorship/i })).toBeTruthy()
    const stageBtn = screen.getByRole("button", { name: "Save answer & stage package" }) as HTMLButtonElement
    expect(stageBtn.disabled).toBe(true)

    fireEvent.click(screen.getByRole("button", { name: /authorized without sponsorship/i }))
    expect(stageBtn.disabled).toBe(true)

    fireEvent.click(screen.getByRole("checkbox"))
    expect(stageBtn.disabled).toBe(false)

    fireEvent.click(stageBtn)
    expect(screen.getByText(/Preparation approved and staged/i)).toBeTruthy()
  })
})
