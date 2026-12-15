/**
 * Deterministic data and pure state helpers for the interactive RoleSpec OS
 * showcase walkthrough. Everything runs locally in the browser using realistic
 * illustrative fixtures that mirror the actual desktop application.
 */

export type ScenarioId = "roles" | "clients" | "autonomous"
export type StageIndex = 0 | 1 | 2 | 3 | 4
export type AppRouteId = "home" | "discover" | "clients" | "resumes" | "review" | "board"
export type WorkflowModeValue = "MANUAL" | "AGENT_ASSISTED" | "AUTONOMOUS"
export type FactorVerdict = "MATCH" | "PARTIAL" | "GAP"

export interface StageDefinition {
  id: "discover" | "rank" | "tailor" | "review" | "track"
  name: string
  route: AppRouteId
  routeTitle: string
  breadcrumb: string
  caption: string
  defaultStat: string
}

export interface DiscoverSource {
  id: string
  label: string
  count: number
}

export interface OpportunityFactor {
  label: string
  verdict: FactorVerdict
  score: number
  evidence: string
}

export interface WalkthroughLead {
  id: string
  title: string
  org: string
  sourceId: string
  sourceLabel: string
  location: string
  compensation: string
  postedLabel: string
  fitScore: number
  evidencePct: number
  bandLabel: string
  bandTone: "success" | "info" | "warning"
  scamWarning?: string
  summary: string
  factors: OpportunityFactor[]
}

export interface TailorBullet {
  id: string
  section: string
  original: string
  tailored: string
  deltaPts: number
  keywordsAdded: string[]
  defaultEnabled: boolean
}

export interface ReviewSpec {
  kind: "SUBMISSION_CONFIRMATION" | "SENSITIVE_ANSWER"
  badgeLabel: string
  heading: string
  reason: string
  preparedFieldCount: number
  blockedQuestionCount: number
  validationStatus: string
  acknowledgementLabel: string
  questionPrompt?: string
  suggestedChoices?: string[]
  policySteps?: Array<{ label: string; status: "done" | "paused" }>
}

export interface PipelineCard {
  id: string
  org: string
  role: string
  meta: string
  column: "interested" | "staged" | "applied" | "interview"
}

export interface WalkthroughScenario {
  id: ScenarioId
  label: string
  mode: WorkflowModeValue
  blurb: string
  discoverHeading: string
  discoverHint: string
  sources: DiscoverSource[]
  leads: WalkthroughLead[]
  baseAtsScore: number
  baseKeywords: string[]
  tailorDocTitle: string
  tailorActionLabel: string
  bullets: TailorBullet[]
  review: ReviewSpec
  existingPipeline: PipelineCard[]
  stages: [StageDefinition, StageDefinition, StageDefinition, StageDefinition, StageDefinition]
}

export const STAGE_COUNT = 5

export const WALKTHROUGH_SCENARIOS: WalkthroughScenario[] = [
  {
    id: "roles",
    label: "Tailor to a role",
    mode: "AGENT_ASSISTED",
    blurb: "Agent-assisted job search: discover openings, inspect explainable fit, tailor grounded bullets, and approve before staging.",
    discoverHeading: "Find jobs",
    discoverHint: "Toggle job sources to inspect postings pulled from public boards and company ATS feeds.",
    sources: [
      { id: "greenhouse", label: "Greenhouse", count: 92 },
      { id: "ashby", label: "Ashby", count: 64 },
      { id: "lever", label: "Lever", count: 48 },
      { id: "remotive", label: "Remotive", count: 36 },
    ],
    leads: [
      {
        id: "stripe-infra",
        title: "Staff Infrastructure Engineer",
        org: "Stripe",
        sourceId: "greenhouse",
        sourceLabel: "Greenhouse",
        location: "Remote, US",
        compensation: "$235k - $290k / yr",
        postedLabel: "Posted 1d ago",
        fitScore: 94,
        evidencePct: 89,
        bandLabel: "Strong evidence",
        bandTone: "success",
        summary: "Your multi-region PostgreSQL and event pipeline work matches 8 of 9 must-haves. One payments-compliance bullet closes the final gap.",
        factors: [
          {
            label: "Core systems & database scale",
            verdict: "MATCH",
            score: 96,
            evidence: "Multi-region active-active PostgreSQL sync cutting read latency 42% (Veloce Cloud).",
          },
          {
            label: "High-throughput event pipelines",
            verdict: "MATCH",
            score: 92,
            evidence: "65,000 ops/sec Node.js, Go, and Kafka pipeline at 99.99% SLA.",
          },
          {
            label: "Compensation & remote logistics",
            verdict: "PARTIAL",
            score: 78,
            evidence: "Remote US matches target; confirm on-call rotation expectations.",
          },
        ],
      },
      {
        id: "linear-product",
        title: "Principal Product Engineer",
        org: "Linear",
        sourceId: "ashby",
        sourceLabel: "Ashby",
        location: "Remote, EU / US East",
        compensation: "$210k - $255k / yr",
        postedLabel: "Posted 2d ago",
        fitScore: 91,
        evidencePct: 86,
        bandLabel: "Strong evidence",
        bandTone: "success",
        summary: "Strong TypeScript, React, and local-first sync background. Design-system ownership aligns directly with ChronoScale.",
        factors: [
          {
            label: "TypeScript & reactive UI craft",
            verdict: "MATCH",
            score: 94,
            evidence: "Rebuilt customer telemetry UI in React + Next.js, lifting DAU by 35%.",
          },
          {
            label: "API ergonomics & client sync",
            verdict: "MATCH",
            score: 90,
            evidence: "Cut GraphQL and gRPC payload size by 60% and halved client render time.",
          },
          {
            label: "Timezone overlap window",
            verdict: "PARTIAL",
            score: 82,
            evidence: "US West overlaps 4h with EU core team.",
          },
        ],
      },
      {
        id: "cloudflare-systems",
        title: "Senior Systems Architect",
        org: "Cloudflare",
        sourceId: "lever",
        sourceLabel: "Lever",
        location: "Austin, TX (Hybrid)",
        compensation: "$205k - $245k / yr",
        postedLabel: "Posted 3d ago",
        fitScore: 86,
        evidencePct: 78,
        bandLabel: "Good evidence",
        bandTone: "info",
        summary: "Solid Kubernetes and canary deployment proof. Hybrid Austin location sits slightly outside your remote-first preference.",
        factors: [
          {
            label: "Canary verification & reliability",
            verdict: "MATCH",
            score: 91,
            evidence: "Cut release rollback rate below 1% with automated Kubernetes canary gates.",
          },
          {
            label: "Cloud cost & Graviton efficiency",
            verdict: "MATCH",
            score: 88,
            evidence: "Reduced AWS compute spend by $180,000/yr with ARM64 migration.",
          },
          {
            label: "Work mode (Hybrid vs Remote)",
            verdict: "PARTIAL",
            score: 68,
            evidence: "Role lists 2 days/wk in Austin; profile prefers remote.",
          },
        ],
      },
    ],
    baseAtsScore: 82,
    baseKeywords: ["PostgreSQL", "TypeScript", "Go", "Kubernetes", "AWS"],
    tailorDocTitle: "Staff Infrastructure Engineer (Tailored)",
    tailorActionLabel: "Tailored resume + ATS check",
    bullets: [
      {
        id: "b1",
        section: "Veloce Cloud · Infrastructure",
        original: "Built PostgreSQL replication across regions and improved database speed.",
        tailored: "Engineered multi-region active-active PostgreSQL replication, cutting cross-region read latency 42% with zero-downtime migrations.",
        deltaPts: 5,
        keywordsAdded: ["Zero-downtime migrations", "Multi-region replication"],
        defaultEnabled: true,
      },
      {
        id: "b2",
        section: "Veloce Cloud · Event Pipeline",
        original: "Worked on Kafka pipelines for real-time backend events.",
        tailored: "Architected 65,000 ops/sec Apache Kafka and Go ingestion pipeline sustaining 99.99% uptime SLA with automated backpressure.",
        deltaPts: 4,
        keywordsAdded: ["Apache Kafka", "99.99% SLA"],
        defaultEnabled: true,
      },
      {
        id: "b3",
        section: "ChronoScale · Release Reliability",
        original: "Set up CI/CD deployments using Docker and Kubernetes.",
        tailored: "Led automated canary verification and progressive rollouts in Kubernetes, driving production rollback frequency under 1%.",
        deltaPts: 4,
        keywordsAdded: ["Canary verification", "Progressive rollouts"],
        defaultEnabled: false,
      },
    ],
    review: {
      kind: "SUBMISSION_CONFIRMATION",
      badgeLabel: "Submission confirmation",
      heading: "Approve prepared package before staging",
      reason: "Agent-assisted mode always pauses before staging an application. Nothing is filled or submitted on the employer site without you.",
      preparedFieldCount: 14,
      blockedQuestionCount: 0,
      validationStatus: "Passed (all claims grounded)",
      acknowledgementLabel: "I reviewed the tailored resume and prepared facts. Allow staging; nothing will be submitted.",
    },
    existingPipeline: [
      { id: "p1", org: "Vercel", role: "Senior Platform Engineer", meta: "Saved 2d ago", column: "interested" },
      { id: "p2", org: "Datadog", role: "Distributed Systems Eng", meta: "Applied 3d ago", column: "applied" },
      { id: "p3", org: "Supabase", role: "Database Engineer", meta: "Follow-up in 2d", column: "applied" },
      { id: "p4", org: "Figma", role: "Senior Infra Engineer", meta: "Interview Fri 2 PM", column: "interview" },
    ],
    stages: [
      { id: "discover", name: "Discover", route: "discover", routeTitle: "Find jobs", breadcrumb: "Home / Find jobs", caption: "Pull postings from public boards you enable.", defaultStat: "240 postings" },
      { id: "rank", name: "Rank", route: "home", routeTitle: "Home", breadcrumb: "Home / Ranked opportunities", caption: "Score fit with plain-English evidence.", defaultStat: "31 clear bar" },
      { id: "tailor", name: "Tailor", route: "resumes", routeTitle: "My resumes", breadcrumb: "Home / My resumes", caption: "Toggle grounded edits and check ATS live.", defaultStat: "ATS 91" },
      { id: "review", name: "Review", route: "review", routeTitle: "Needs review", breadcrumb: "Home / Needs review", caption: "Agent stops here until you approve.", defaultStat: "Waiting for you" },
      { id: "track", name: "Track", route: "board", routeTitle: "Application board", breadcrumb: "Home / Application board", caption: "Stage, submit yourself, and track follow-ups.", defaultStat: "Ready to stage" },
    ],
  },
  {
    id: "clients",
    label: "Find clients",
    mode: "AGENT_ASSISTED",
    blurb: "Freelance & virtual support: score public client posts for fit and scam signals, tailor a grounded pitch, and review before outreach.",
    discoverHeading: "Find clients",
    discoverHint: "RoleSpec scores public client posts for service fit and holds back posts with upfront-fee or scam signals.",
    sources: [
      { id: "freelancer", label: "Freelancer.com", count: 84 },
      { id: "onlinejobs", label: "OnlineJobs.ph", count: 52 },
      { id: "remotive", label: "Remotive", count: 28 },
      { id: "reddit", label: "Reddit r/forhire", count: 16 },
    ],
    leads: [
      {
        id: "va-calendar",
        title: "Executive Inbox & Calendar Scheduling Assistant",
        org: "Founder, SaaS Studio",
        sourceId: "freelancer",
        sourceLabel: "Freelancer.com",
        location: "Remote · Async",
        compensation: "$18 - $28 / hr",
        postedLabel: "Posted today",
        fitScore: 96,
        evidencePct: 92,
        bandLabel: "Strong lead",
        bandTone: "success",
        summary: "Direct match for inbox triage, Google Workspace scheduling, and weekly founder ops summaries. Verified client history, zero scam signals.",
        factors: [
          {
            label: "Service & tool match",
            verdict: "MATCH",
            score: 97,
            evidence: "Confirmed Google Workspace, Notion SOPs, and executive scheduling proof.",
          },
          {
            label: "Freshness & budget clarity",
            verdict: "MATCH",
            score: 95,
            evidence: "Posted 3 hours ago with explicit hourly budget ($18-$28/hr).",
          },
          {
            label: "Safety & scam screening",
            verdict: "MATCH",
            score: 96,
            evidence: "No off-platform fee requests, verified project scope.",
          },
        ],
      },
      {
        id: "ai-ops-va",
        title: "AI Workflow & Lead Research Specialist",
        org: "Boutique Marketing Agency",
        sourceId: "onlinejobs",
        sourceLabel: "OnlineJobs.ph",
        location: "Remote · Part-time",
        compensation: "$20 - $30 / hr",
        postedLabel: "Posted today",
        fitScore: 90,
        evidencePct: 84,
        bandLabel: "Strong lead",
        bandTone: "success",
        summary: "Needs n8n lead enrichment and CRM hygiene. Your Airtable and workflow automation portfolio covers the core workflow.",
        factors: [
          {
            label: "Automation & CRM stack",
            verdict: "MATCH",
            score: 91,
            evidence: "Built n8n + HubSpot lead enrichment saving 12 hrs/wk.",
          },
          {
            label: "Part-time availability",
            verdict: "MATCH",
            score: 88,
            evidence: "20 hrs/wk aligns with current freelance capacity.",
          },
          {
            label: "Sample deliverable asked",
            verdict: "PARTIAL",
            score: 79,
            evidence: "Include 1 short workflow diagram link in your pitch.",
          },
        ],
      },
      {
        id: "scam-starter-kit",
        title: "Remote Data Entry Clerk, Start Immediately",
        org: "Unverified Hiring Post",
        sourceId: "reddit",
        sourceLabel: "Reddit r/forhire",
        location: "Remote",
        compensation: "$45 / hr claimed",
        postedLabel: "Posted 5h ago",
        fitScore: 18,
        evidencePct: 24,
        bandLabel: "Check first",
        bandTone: "warning",
        scamWarning: "Held back: asks applicants to buy a starter-kit and message a Telegram handle.",
        summary: "Flagged by deterministic safety rules. RoleSpec holds risky leads out of your shortlist so you never waste time or expose personal details.",
        factors: [
          {
            label: "Upfront fee / equipment check",
            verdict: "GAP",
            score: 10,
            evidence: "Post mentions refundable starter-kit payment (high-risk scam pattern).",
          },
          {
            label: "Off-platform contact check",
            verdict: "GAP",
            score: 15,
            evidence: "Redirects immediately to anonymous chat handle.",
          },
          {
            label: "Service clarity",
            verdict: "PARTIAL",
            score: 30,
            evidence: "Vague deliverables with unusually inflated hourly claim.",
          },
        ],
      },
    ],
    baseAtsScore: 79,
    baseKeywords: ["Inbox triage", "Calendar management", "Notion SOPs", "Remote async"],
    tailorDocTitle: "Client Proposal & Service Profile",
    tailorActionLabel: "Tailored pitch + portfolio proof",
    bullets: [
      {
        id: "c1",
        section: "Relevant proof · Executive Support",
        original: "Managed email and scheduling for startup founders.",
        tailored: "Managed zero-inbox triage and multi-timezone Outlook and Google calendars for 2 SaaS founders, reclaiming 9+ hours every week.",
        deltaPts: 6,
        keywordsAdded: ["Zero-inbox triage", "Multi-timezone scheduling"],
        defaultEnabled: true,
      },
      {
        id: "c2",
        section: "Relevant proof · Reporting",
        original: "Sent weekly updates and kept notes organized.",
        tailored: "Delivered concise Friday async ops briefs and Notion meeting action logs so priority client replies never slipped past 24 hours.",
        deltaPts: 5,
        keywordsAdded: ["Async ops briefs", "24h SLA"],
        defaultEnabled: true,
      },
      {
        id: "c3",
        section: "Scope & kickoff",
        original: "Available to start soon and discuss hours.",
        tailored: "Propose a 5-hour paid trial week covering inbox rules and calendar buffers before locking an ongoing retainer.",
        deltaPts: 4,
        keywordsAdded: ["Paid trial scope", "Calendar buffers"],
        defaultEnabled: false,
      },
    ],
    review: {
      kind: "SUBMISSION_CONFIRMATION",
      badgeLabel: "Outreach confirmation",
      heading: "Approve tailored client pitch before staging",
      reason: "RoleSpec never messages a client for you. Confirm the tailored scope and profile details before staging it on your board.",
      preparedFieldCount: 8,
      blockedQuestionCount: 0,
      validationStatus: "Passed (zero invented work)",
      acknowledgementLabel: "I reviewed the client pitch and rate scope. Stage it on my board so I can send it myself.",
    },
    existingPipeline: [
      { id: "cp1", org: "Northstar Ops", role: "Weekly Notion & Inbox Retainer", meta: "Saved 1d ago", column: "interested" },
      { id: "cp2", org: "Harbor Legal", role: "Client Intake Coordinator", meta: "Pitch sent 2d ago", column: "applied" },
      { id: "cp3", org: "Brightline Studio", role: "n8n Automation Audit", meta: "Discovery call Thu", column: "interview" },
    ],
    stages: [
      { id: "discover", name: "Discover", route: "clients", routeTitle: "Find clients", breadcrumb: "Home / Find clients", caption: "Search public client posts and marketplaces.", defaultStat: "180 client posts" },
      { id: "rank", name: "Rank", route: "clients", routeTitle: "Find clients", breadcrumb: "Home / Find clients / Score", caption: "Score service fit and flag scam signals.", defaultStat: "Risky held back" },
      { id: "tailor", name: "Tailor", route: "resumes", routeTitle: "My resumes", breadcrumb: "Home / Client pitch", caption: "Match proof to the client's exact request.", defaultStat: "Fit 90" },
      { id: "review", name: "Review", route: "review", routeTitle: "Needs review", breadcrumb: "Home / Needs review", caption: "Approve every pitch before anything leaves.", defaultStat: "Waiting for you" },
      { id: "track", name: "Track", route: "board", routeTitle: "Application board", breadcrumb: "Home / Application board", caption: "Track replies, calls, and follow-ups.", defaultStat: "Ready to stage" },
    ],
  },
  {
    id: "autonomous",
    label: "Full AI",
    mode: "AUTONOMOUS",
    blurb: "Full AI mode runs research, tailoring, and validation without review stops, but automatically pauses on personal questions it cannot guess.",
    discoverHeading: "Find jobs (Full AI policy)",
    discoverHint: "Full AI automatically pulls, filters against your minimum score bar, and queues eligible roles for end-to-end preparation.",
    sources: [
      { id: "greenhouse", label: "Greenhouse", count: 92 },
      { id: "ashby", label: "Ashby", count: 64 },
      { id: "lever", label: "Lever", count: 48 },
      { id: "remotive", label: "Remotive", count: 36 },
    ],
    leads: [
      {
        id: "anthropic-ai-eng",
        title: "Staff AI Systems Engineer",
        org: "Anthropic",
        sourceId: "greenhouse",
        sourceLabel: "Greenhouse",
        location: "San Francisco / Remote",
        compensation: "$310k - $420k / yr",
        postedLabel: "Posted 14h ago",
        fitScore: 95,
        evidencePct: 91,
        bandLabel: "Policy eligible",
        bandTone: "success",
        summary: "Clears your >= 85 policy bar automatically. Grounded inference, distributed systems, and reliability proof verified across 8 of 9 criteria.",
        factors: [
          {
            label: "Distributed inference & throughput",
            verdict: "MATCH",
            score: 96,
            evidence: "Operated 65,000 ops/sec distributed pipelines with strict P99 latency budgets.",
          },
          {
            label: "Database & vector retrieval scale",
            verdict: "MATCH",
            score: 93,
            evidence: "Multi-region PostgreSQL tuning + Redis caching saving $45k/yr.",
          },
          {
            label: "Work authorization question on ATS",
            verdict: "PARTIAL",
            score: 75,
            evidence: "Policy rule: pause for your explicit answer; never guess legal fields.",
          },
        ],
      },
      {
        id: "datadog-infra",
        title: "Principal Reliability Engineer",
        org: "Datadog",
        sourceId: "ashby",
        sourceLabel: "Ashby",
        location: "Remote, US",
        compensation: "$245k - $305k / yr",
        postedLabel: "Posted 1d ago",
        fitScore: 90,
        evidencePct: 87,
        bandLabel: "Policy eligible",
        bandTone: "success",
        summary: "Strong observability, Go, and multi-region failover record. Eligible for policy-approved staging.",
        factors: [
          {
            label: "Telemetry & high-cardinality ingestion",
            verdict: "MATCH",
            score: 93,
            evidence: "Rebuilt customer telemetry dashboards and real-time event pipelines.",
          },
          {
            label: "Zero-downtime database operations",
            verdict: "MATCH",
            score: 89,
            evidence: "Eliminated read replica drift across active-active regions.",
          },
          {
            label: "Salary expectation field",
            verdict: "PARTIAL",
            score: 80,
            evidence: "Uses saved preference band once you confirm.",
          },
        ],
      },
      {
        id: "neon-cloud",
        title: "Senior Cloud Platform Engineer",
        org: "Neon",
        sourceId: "lever",
        sourceLabel: "Lever",
        location: "Remote, US / EU",
        compensation: "$215k - $255k / yr",
        postedLabel: "Posted 2d ago",
        fitScore: 88,
        evidencePct: 84,
        bandLabel: "Policy eligible",
        bandTone: "info",
        summary: "PostgreSQL internals and AWS cost engineering align closely. Ready for automated validation.",
        factors: [
          {
            label: "PostgreSQL query & storage tuning",
            verdict: "MATCH",
            score: 94,
            evidence: "Automated query plan optimization and multi-region sync.",
          },
          {
            label: "Cloud infrastructure efficiency",
            verdict: "MATCH",
            score: 87,
            evidence: "Saved $180,000/yr migrating workloads to ARM64 Graviton.",
          },
          {
            label: "Rust storage engine exposure",
            verdict: "PARTIAL",
            score: 72,
            evidence: "Not claimed on resume; grounding check preserves honesty.",
          },
        ],
      },
    ],
    baseAtsScore: 84,
    baseKeywords: ["Distributed systems", "Go", "PostgreSQL", "Kubernetes", "Observability"],
    tailorDocTitle: "Staff AI Systems Engineer (Policy-validated)",
    tailorActionLabel: "Validated end to end",
    bullets: [
      {
        id: "a1",
        section: "Veloce Cloud · Latency & Scale",
        original: "Handled high volume backend traffic with Go and Kafka.",
        tailored: "Architected 65,000 ops/sec distributed Go and Kafka event pipelines with 99.99% uptime SLA and deterministic backpressure.",
        deltaPts: 5,
        keywordsAdded: ["Distributed pipelines", "Backpressure"],
        defaultEnabled: true,
      },
      {
        id: "a2",
        section: "Veloce Cloud · Infrastructure Efficiency",
        original: "Lowered AWS infrastructure spending on backend services.",
        tailored: "Cut annual AWS compute spend by $180,000 through ARM64 Graviton migration and automated query-plan regression checks.",
        deltaPts: 4,
        keywordsAdded: ["ARM64 Graviton", "Cost efficiency"],
        defaultEnabled: true,
      },
      {
        id: "a3",
        section: "ChronoScale · Verification",
        original: "Improved deployment pipelines for engineering teams.",
        tailored: "Built automated canary verification and zero-downtime migration gates across 14 backend engineers, keeping rollbacks under 1%.",
        deltaPts: 3,
        keywordsAdded: ["Canary verification", "Zero-downtime"],
        defaultEnabled: true,
      },
    ],
    review: {
      kind: "SENSITIVE_ANSWER",
      badgeLabel: "Policy paused · Sensitive answer",
      heading: "Will you now or in the future require sponsorship for employment?",
      reason: "Full AI approved Research, Tailoring, and Validation by policy, then deliberately stopped here because it never guesses personal or legal eligibility questions.",
      preparedFieldCount: 16,
      blockedQuestionCount: 1,
      validationStatus: "Approved by policy",
      acknowledgementLabel: "Save my answer for this form and stage the package (nothing will be auto-submitted).",
      questionPrompt: "Your answer for this employer form",
      suggestedChoices: [
        "No, I am authorized without sponsorship",
        "Yes, I will require sponsorship",
      ],
      policySteps: [
        { label: "Research role", status: "done" },
        { label: "Tailor resume", status: "done" },
        { label: "Validate claims", status: "done" },
        { label: "Sensitive question", status: "paused" },
      ],
    },
    existingPipeline: [
      { id: "ap1", org: "Cloudflare", role: "Senior Systems Architect", meta: "Staged by policy", column: "staged" },
      { id: "ap2", org: "Linear", role: "Principal Product Engineer", meta: "Applied 2d ago", column: "applied" },
      { id: "ap3", org: "Figma", role: "Staff Infra Engineer", meta: "Interview Fri 2 PM", column: "interview" },
    ],
    stages: [
      { id: "discover", name: "Discover", route: "discover", routeTitle: "Find jobs", breadcrumb: "Home / Find jobs", caption: "Pull postings from enabled sources.", defaultStat: "240 postings" },
      { id: "rank", name: "Rank", route: "home", routeTitle: "Home", breadcrumb: "Home / Ranked opportunities", caption: "Only roles clearing your bar advance.", defaultStat: "72 eligible" },
      { id: "tailor", name: "Tailor", route: "resumes", routeTitle: "My resumes", breadcrumb: "Home / My resumes", caption: "Tailor and validate claims end to end.", defaultStat: "ATS 96" },
      { id: "review", name: "Review", route: "review", routeTitle: "Needs review", breadcrumb: "Home / Needs review", caption: "Policy approves checks; stops on personal Qs.", defaultStat: "1 personal Q" },
      { id: "track", name: "Track", route: "board", routeTitle: "Application board", breadcrumb: "Home / Application board", caption: "Packages staged; final submit stays yours.", defaultStat: "Staged for you" },
    ],
  },
]

export function getScenario(id: ScenarioId): WalkthroughScenario {
  return WALKTHROUGH_SCENARIOS.find((s) => s.id === id) ?? WALKTHROUGH_SCENARIOS[0]
}

export function defaultEnabledBullets(scenario: WalkthroughScenario): Record<string, boolean> {
  return Object.fromEntries(scenario.bullets.map((bullet) => [bullet.id, bullet.defaultEnabled]))
}

/**
 * Computes the live ATS/match score and added keywords from the user's toggled
 * grounded bullet edits. Clamped cleanly to [0, 99] so the UI never claims 100%.
 */
export function computeTailoredScore(
  baseScore: number,
  bullets: TailorBullet[],
  enabled: Record<string, boolean>,
): { score: number; delta: number; matchedKeywords: string[]; activeCount: number } {
  let delta = 0
  let activeCount = 0
  const matchedKeywords: string[] = []

  for (const bullet of bullets) {
    if (enabled[bullet.id]) {
      delta += bullet.deltaPts
      activeCount += 1
      matchedKeywords.push(...bullet.keywordsAdded)
    }
  }

  return {
    score: Math.min(99, Math.max(0, baseScore + delta)),
    delta,
    matchedKeywords,
    activeCount,
  }
}

export function filterLeadsBySources(
  leads: WalkthroughLead[],
  enabledSources: Record<string, boolean>,
): WalkthroughLead[] {
  const active = leads.filter((lead) => enabledSources[lead.sourceId] !== false)
  return active.length > 0 ? active : leads
}
