/**
 * Scenario data for the 3D pipeline demo. Plain TypeScript with no three.js
 * import, so the page (labels, tabs, fallback) can read it without pulling the
 * WebGL chunk. The numbers describe an illustrative run, not measured results.
 */

export type GateKind = "review" | "policy"
export type ScenarioId = "roles" | "clients" | "autonomous"

export interface StageCopy {
  name: string
  caption: string
  stat: string
}

export interface Scenario {
  id: ScenarioId
  label: string
  blurb: string
  gate: GateKind
  /** Share of leads that clear the Rank stage. */
  survival: number
  /** Share of leads the Full AI policy cannot answer for you (policy gate only). */
  stallRate: number
  /** Colour of leads that fall out at Rank: grey for a weak fit, amber for a scam signal. */
  dropTone: "weak" | "risky"
  stages: [StageCopy, StageCopy, StageCopy, StageCopy, StageCopy]
}

export const STAGE_COUNT = 5

export const SCENARIOS: Scenario[] = [
  {
    id: "roles",
    label: "Tailor to a role",
    blurb: "A job search in Agent-assisted mode: the agent prepares, you approve.",
    gate: "review",
    survival: 0.22,
    stallRate: 0,
    dropTone: "weak",
    stages: [
      { name: "Discover", caption: "Pulls postings from the sources you enable.", stat: "240 postings" },
      { name: "Rank", caption: "Scores Skills, Evidence and Logistics, and shows why.", stat: "31 clear your bar" },
      { name: "Tailor", caption: "Builds a role-specific resume and checks ATS match.", stat: "ATS match checked" },
      { name: "Review", caption: "The agent stops here and waits for your approval.", stat: "Waiting for you" },
      { name: "Track", caption: "Staged for you to submit, then tracked with follow-ups.", stat: "Added to pipeline" },
    ],
  },
  {
    id: "clients",
    label: "Find clients",
    blurb: "Freelance work: public client posts scored for fit and scam signals.",
    gate: "review",
    survival: 0.4,
    stallRate: 0,
    dropTone: "risky",
    stages: [
      { name: "Discover", caption: "Searches marketplaces, social hiring posts and local maps.", stat: "180 client posts" },
      { name: "Rank", caption: "Scores fit and flags leads that ask for fees up front.", stat: "Risky leads held back" },
      { name: "Tailor", caption: "Adapts your resume to the client's wording.", stat: "Profile matched" },
      { name: "Review", caption: "You approve what goes out. Nothing is sent without you.", stat: "Waiting for you" },
      { name: "Track", caption: "Replies and follow-ups land on your pipeline.", stat: "Added to pipeline" },
    ],
  },
  {
    id: "autonomous",
    label: "Full AI",
    blurb: "The whole preparation with no review stops. Questions only you can answer stop the run.",
    gate: "policy",
    survival: 0.3,
    stallRate: 0.14,
    dropTone: "weak",
    stages: [
      { name: "Discover", caption: "Pulls postings from the sources you enable.", stat: "240 postings" },
      { name: "Rank", caption: "Only roles that clear your bar move on.", stat: "72 clear your bar" },
      { name: "Tailor", caption: "Tailors and validates each resume end to end.", stat: "Validated" },
      { name: "Review", caption: "Approved by policy. A question only you can answer stops the run.", stat: "Approved by policy" },
      { name: "Track", caption: "Packages are staged. The final submit still stays with you.", stat: "Staged for you" },
    ],
  },
]

/**
 * How fast a lead moves while it is inside the Review gate, as a multiple of
 * the normal flow speed (1 = unchanged, 0 = frozen).
 *
 *   gate     "review": Agent-assisted, the agent waits for you.
 *            "policy": Full AI, approved automatically by policy.
 *   open     true while the approval is open: your click in Agent-assisted,
 *            always true under policy.
 *   stalled  true for a lead the policy cannot answer for you (a personal
 *            question). Only set under the "policy" gate.
 */
export function gateSpeedFactor(gate: GateKind, open: boolean, stalled: boolean): number {
  if (gate === "policy") {
    // Approved by policy: a touch faster than the open stream. A question only
    // the user can answer freezes the lead (exactly 0 starts the scene's stall timer).
    return stalled ? 0 : 1.15
  }
  // Agent-assisted: leads bunch up at the closed gate and burst through when
  // approved. Never 0, so a lead still creeps on if the window passes.
  return open ? 1.8 : 0.03
}
