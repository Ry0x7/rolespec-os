import React, { useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ListOrdered,
  Send,
} from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"
import { AppFrame } from "./app-frame"
import { AnimatedProgress, EASE_OUT, SPRING_PILL } from "./motion-primitives"
import type { AppRouteId, WorkflowModeValue } from "../data/walkthrough-data"

interface HeroRole {
  id: string
  company: string
  role: string
  location: string
  salary: string
  score: number
  evidencePct: number
  summary: string
  factors: Array<{ label: string; verdict: "MATCH" | "PARTIAL"; value: number }>
}

const HERO_ROLES: HeroRole[] = [
  {
    id: "stripe",
    company: "Stripe",
    role: "Staff Infrastructure Engineer",
    location: "Remote · US",
    salary: "$235k / yr",
    score: 94,
    evidencePct: 89,
    summary: "Multi-region PostgreSQL sync and 65k ops/sec Kafka pipeline match 8 of 9 requirements directly.",
    factors: [
      { label: "Skills", verdict: "MATCH", value: 96 },
      { label: "Evidence", verdict: "MATCH", value: 89 },
      { label: "Logistics", verdict: "PARTIAL", value: 78 },
    ],
  },
  {
    id: "linear",
    company: "Linear",
    role: "Principal Product Engineer",
    location: "Remote · EU / US",
    salary: "$220k / yr",
    score: 91,
    evidencePct: 86,
    summary: "Strong TypeScript, React, and local-first UI depth with proven design-system ownership.",
    factors: [
      { label: "Skills", verdict: "MATCH", value: 94 },
      { label: "Evidence", verdict: "MATCH", value: 86 },
      { label: "Logistics", verdict: "MATCH", value: 88 },
    ],
  },
  {
    id: "cloudflare",
    company: "Cloudflare",
    role: "Senior Systems Architect",
    location: "Austin, TX · Hybrid",
    salary: "$240k / yr",
    score: 86,
    evidencePct: 78,
    summary: "Kubernetes canary automation and Graviton cost wins line up; hybrid location sits outside remote target.",
    factors: [
      { label: "Skills", verdict: "MATCH", value: 91 },
      { label: "Evidence", verdict: "MATCH", value: 82 },
      { label: "Logistics", verdict: "PARTIAL", value: 68 },
    ],
  },
]

const BOARD_COLUMNS = [
  {
    name: "Interested",
    dot: "bg-blue-500",
    cards: [
      { org: "Vercel", role: "Senior Platform Eng", note: "Saved 2d ago" },
      { org: "Stripe", role: "Staff Infra Engineer", note: "Staged · 94 fit" },
    ],
  },
  {
    name: "Applied",
    dot: "bg-violet-500",
    cards: [
      { org: "Datadog", role: "Distributed Systems", note: "Applied 3d ago" },
      { org: "Linear", role: "Principal Product Eng", note: "Follow-up in 2d" },
    ],
  },
  {
    name: "Interview",
    dot: "bg-amber-500",
    cards: [
      { org: "Figma", role: "Senior Infra Engineer", note: "Fri, 2:00 PM" },
      { org: "Cloudflare", role: "Senior Systems Arch", note: "Round 2" },
    ],
  },
  {
    name: "Offer",
    dot: "bg-green-500",
    cards: [{ org: "Neon", role: "Senior Cloud Platform", note: "Decide by Mon" }],
  },
]

const MODE_COPY: Record<WorkflowModeValue, { cta: string; detail: string }> = {
  MANUAL: {
    cta: "Open job",
    detail: "Manual mode: RoleSpec keeps scores and notes organized while you complete each step.",
  },
  AGENT_ASSISTED: {
    cta: "Review prepared package",
    detail: "The agent tailored the resume and prepared answers. Review and approve before staging.",
  },
  AUTONOMOUS: {
    cta: "Open staged package",
    detail: "Approved by policy with zero invented claims. Final submission stays on the employer site.",
  },
}

/**
 * Hero product preview built from RoleSpec OS's real UI primitives. Mirrors
 * `dashboard-dark.png` and lets visitors switch between Home and Application
 * board, flip preparation modes, and inspect ranked role evidence right away.
 */
export function HeroAppPreview({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [route, setRoute] = useState<AppRouteId>("home")
  const [mode, setMode] = useState<WorkflowModeValue>("AGENT_ASSISTED")
  const [selectedId, setSelectedId] = useState(HERO_ROLES[0].id)
  const [staged, setStaged] = useState(false)

  const selectedRole = HERO_ROLES.find((item) => item.id === selectedId) ?? HERO_ROLES[0]
  const modeMeta = MODE_COPY[mode]

  const viewMotion = isReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -6 },
        transition: { duration: 0.18, ease: EASE_OUT },
      }

  return (
    <AppFrame
      activeRoute={route}
      title={route === "board" ? "Application board" : "Home"}
      breadcrumb={route === "board" ? "Home / Application board" : "Home / Today"}
      mode={mode}
      onModeChange={setMode}
      onRouteSelect={(next) => {
        if (next === "home" || next === "board") setRoute(next)
      }}
      enabledRoutes={["home", "board"]}
      reviewCount={staged ? 0 : 1}
      ariaLabel="Interactive RoleSpec OS Home preview"
    >
      <AnimatePresence mode="wait" initial={false}>
        {route === "home" ? (
          <motion.div key="hero-home" {...viewMotion} className="space-y-3.5">
          {/* Header row matching dashboard/page.tsx */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">Home</h2>
              <p className="text-xs text-muted-foreground">
                See what to do next, what the agent prepared, and what is waiting on your answer.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant={route === "home" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-[11px] max-sm:min-h-8"
                onClick={() => setRoute("home")}
              >
                Today
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-[11px] max-sm:min-h-8"
                onClick={() => setRoute("board")}
              >
                Pipeline board
              </Button>
            </div>
          </div>

          {/* DailyStatus 3-column strip matching src/features/dashboard/components/daily-status.tsx */}
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 py-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-500/10">
                  <Send className="h-3 w-3 text-brand-400" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-foreground">Today</span>
                <span className="text-[11px] text-muted-foreground">Nov 27</span>
              </div>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                Applications, follow-ups and what is coming up.
              </span>
            </div>

            <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-foreground">Applications today</span>
                  <Badge variant={staged ? "success" : "info"} size="sm">
                    {staged ? "Goal met" : "1 to go"}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                  {staged ? 3 : 2}
                  <span className="ml-1 font-sans text-[11px] font-normal text-muted-foreground">
                    of 3 goal
                  </span>
                </p>
                <AnimatedProgress
                  value={staged ? 3 : 2}
                  max={3}
                  size="sm"
                  color={staged ? "success" : "brand"}
                  className="mt-1.5"
                  label="Applications today"
                  isReducedMotion={isReducedMotion}
                />
              </div>

              <div className="px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-foreground">
                    <BellRing className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    Follow-ups due
                  </span>
                  <Badge variant="warning" size="sm">
                    1 due
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">1</p>
                <p className="text-[11px] text-muted-foreground">Reply to Datadog thread</p>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-foreground">
                    <CalendarClock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    Coming up
                  </span>
                  <Badge variant="info" size="sm">
                    2 scheduled
                  </Badge>
                </div>
                <p className="mt-1 truncate text-xs font-semibold text-foreground">
                  Figma · Interview
                </p>
                <p className="text-[11px] text-muted-foreground">Tomorrow, 2:00 PM</p>
              </div>
            </div>
          </div>

          {/* NextActionCard matching src/features/dashboard/components/next-action.tsx */}
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <Badge variant={staged ? "success" : "brand"} size="sm" className="uppercase tracking-wide">
                {staged ? "Staged" : "Next step"}
              </Badge>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">
                {staged
                  ? `Ready to submit: ${selectedRole.company} (${selectedRole.role})`
                  : `Finish applying: ${selectedRole.company} (${selectedRole.role})`}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{modeMeta.detail}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={staged ? "outline" : "default"}
              onClick={() => setStaged((prev) => !prev)}
              aria-pressed={staged}
              className="shrink-0 self-start sm:self-auto"
            >
              {staged ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
                  Staged
                </>
              ) : (
                <>
                  {modeMeta.cta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>

          {/* Ranked opportunities + live "Why this rank?" evidence panel */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="rounded-lg border border-border bg-card p-3 md:col-span-7">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ListOrdered className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
                  Ranked opportunities
                </span>
                <Badge variant="neutral" size="sm">
                  Deterministic
                </Badge>
              </div>

              <div className="space-y-1.5">
                {HERO_ROLES.map((item) => {
                  const active = item.id === selectedRole.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id)
                        setStaged(false)
                      }}
                      aria-pressed={active}
                      className={cn(
                        "relative flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "border-transparent"
                          : "border-transparent bg-muted/40 hover:border-border hover:bg-muted/70",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId="hero-role-selected"
                          aria-hidden="true"
                          transition={SPRING_PILL}
                          className="pointer-events-none absolute inset-0 rounded-lg border border-brand-500/60 bg-brand-500/8"
                        />
                      ) : null}
                      <div className="relative z-10 min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">{item.role}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {item.company} · {item.location} · {item.salary}
                        </p>
                      </div>
                      <div className="relative z-10 shrink-0 text-right">
                        <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                          {item.score}
                        </span>
                        <span className="ml-0.5 text-[10px] text-muted-foreground">/100</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-3 md:col-span-5" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedRole.id}
                  initial={isReducedMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: isReducedMotion ? 0 : 0.16, ease: EASE_OUT }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-foreground">Why this rank?</span>
                    <Badge variant="success" size="sm">
                      Evidence · {selectedRole.evidencePct}%
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    {selectedRole.summary}
                  </p>

                  <div className="mt-2.5 space-y-2">
                    {selectedRole.factors.map((factor) => (
                      <div key={factor.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="flex items-center gap-1 font-medium text-foreground">
                            {factor.verdict === "MATCH" ? (
                              <CheckCircle2 className="h-3 w-3 text-green-500" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3 w-3 text-amber-500" aria-hidden="true" />
                            )}
                            {factor.label}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                            {factor.value}%
                          </span>
                        </div>
                        <AnimatedProgress
                          value={factor.value}
                          size="sm"
                          color={factor.verdict === "MATCH" ? "success" : "warning"}
                          label={`${factor.label}: ${factor.value}%`}
                          isReducedMotion={isReducedMotion}
                        />
                      </div>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
          </motion.div>
        ) : (
          <motion.div key="hero-board" {...viewMotion} className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-foreground">Workspace</h2>
                <p className="text-xs text-muted-foreground">
                  Every application across your pipeline, with follow-up dates and daily targets.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => setRoute("home")}
              >
                Back to Home
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {BOARD_COLUMNS.map((col, idx) => (
                <motion.div
                  key={col.name}
                  initial={isReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: isReducedMotion ? 0 : 0.24,
                    delay: isReducedMotion ? 0 : idx * 0.045,
                    ease: EASE_OUT,
                  }}
                  className="rounded-lg border border-border bg-card p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-foreground">
                      <span className={cn("h-2 w-2 rounded-full", col.dot)} aria-hidden="true" />
                      {col.name}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {col.cards.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {col.cards.map((card) => (
                      <div
                        key={`${col.name}-${card.org}`}
                        className="rounded-md border border-border bg-background/70 p-2"
                      >
                        <p className="truncate text-xs font-semibold text-foreground">{card.org}</p>
                        <p className="truncate text-[11px] text-muted-foreground">{card.role}</p>
                        <p className="mt-1 font-mono text-[10px] text-brand-400">{card.note}</p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppFrame>
  )
}
