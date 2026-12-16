import { describe, expect, it } from "vitest"
import { findSafeZoneViolations, OG_CANVAS, OG_SAFE_MARGIN } from "./og-safe-zone"

const box = (label: string, left: number, top: number, right: number, bottom: number) => ({ label, left, top, right, bottom })

describe("findSafeZoneViolations", () => {
  it("accepts content that stays inside the margin", () => {
    expect(findSafeZoneViolations([box("h1", 72, 180, 612, 400), box("window", 664, 92, 1128, 538)])).toEqual([])
  })

  it("flags a product shot that runs off the right edge (the old clipped card)", () => {
    const violations = findSafeZoneViolations([box("window", 625, 72, 1260, 560)])
    expect(violations).toHaveLength(1)
    expect(violations[0]).toContain("window")
  })

  it("flags each edge independently", () => {
    const m = OG_SAFE_MARGIN
    const { width: w, height: h } = OG_CANVAS
    const edges = [
      box("left", m - 10, 100, 300, 200),
      box("top", 100, m - 10, 300, 200),
      box("right", 900, 100, w - m + 10, 200),
      box("bottom", 100, 400, 300, h - m + 10),
    ]
    expect(findSafeZoneViolations(edges)).toHaveLength(4)
  })

  it("tolerates subpixel edges and ignores collapsed elements", () => {
    const m = OG_SAFE_MARGIN
    expect(findSafeZoneViolations([box("h1", m - 0.4, 100, 600, 300), box("span", 0, 0, 0, 0)])).toEqual([])
  })
})
