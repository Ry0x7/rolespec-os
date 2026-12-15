import { describe, expect, it } from "vitest"
import { SCENARIOS, STAGE_COUNT, gateSpeedFactor } from "./pipeline-data"

// The scene treats a factor of 0.001 or less on a stalled lead as "frozen" and
// starts its drop timer, so these bounds are part of the contract.
describe("gateSpeedFactor", () => {
  it("bunches Agent-assisted leads at the closed gate but never freezes them", () => {
    const closed = gateSpeedFactor("review", false, false)
    expect(closed).toBeGreaterThan(0.001)
    expect(closed).toBeLessThan(0.1)
  })

  it("lets Agent-assisted leads burst through once approved", () => {
    expect(gateSpeedFactor("review", true, false)).toBeGreaterThan(1)
  })

  it("keeps Full AI leads flowing past the gate", () => {
    expect(gateSpeedFactor("policy", true, false)).toBeGreaterThanOrEqual(1)
  })

  it("freezes a Full AI lead that needs a personal answer", () => {
    expect(gateSpeedFactor("policy", true, true)).toBe(0)
  })
})

describe("SCENARIOS", () => {
  it("describes every stage of every scenario", () => {
    for (const scenario of SCENARIOS) expect(scenario.stages).toHaveLength(STAGE_COUNT)
  })

  it("only stalls leads under the policy gate", () => {
    for (const scenario of SCENARIOS) {
      if (scenario.gate === "review") expect(scenario.stallRate).toBe(0)
    }
  })
})
