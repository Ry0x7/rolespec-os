import React, { useEffect, useMemo, useRef, useState } from "react"
import { motion } from "framer-motion"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileCheck2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"
import { AppFrame } from "./app-frame"
import {
  AnimatedNumber,
  AnimatedProgress,
  EASE_OUT,
  SPRING_PILL,
  ScrollDepthFrame,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "./motion-primitives"
import {
  WALKTHROUGH_SCENARIOS,
  computeTailoredScore,
  defaultEnabledBullets,
  filterLeadsBySources,
  getScenario,
  type AppRouteId,
  type ScenarioId,
  type StageIndex,
  type WorkflowModeValue,
} from "../data/walkthrough-data"

interface ScenarioSession {
  selectedLeadId: string
  enabledSources: Record<string, boolean>
  enabledBullets: Record<string, boolean>
  acknowledged: boolean
  sensitiveAnswer: string
  approved: boolean
  submitted: boolean
}

function createInitialSession(scenarioId: ScenarioId): ScenarioSession {
  const scenario = getScenario(scenarioId)
  return {
    selectedLeadId: scenario.leads[0].id,
    enabledSources: Object.fromEntries(scenario.sources.map((s) => [s.id, true])),
    enabledBullets: defaultEnabledBullets(scenario),
    acknowledged: false,
    sensitiveAnswer: "",
    approved: false,
    submitted: false,
  }
}

function initialSessions(): Record<ScenarioId, ScenarioSession> {
  return {
    roles: createInitialSession("roles"),
    clients: createInitialSession("clients"),
    autonomous: createInitialSession("autonomous"),
  }
}

const ROUTE_TO_STAGE: Record<AppRouteId, StageIndex> = {
  discover: 0,
  clients: 0,
  home: 1,
  resumes: 2,
  review: 3,
  board: 4,
}

/**
 * Interactive RoleSpec OS walkthrough & hands-on playground.
 * Replaces abstract 3D graphics with the actual RoleSpec OS desktop shell,
 * built from our shared UI component library so visitors experience the real
 * product flow (Discover -> Rank -> Tailor -> Review -> Track).
 */
export function InteractiveWalkthrough({ isReducedMotion }: { isReducedMotion: boolean }) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("roles")
  const [[stageIndex, direction], setStageState] = useState<[StageIndex, 1 | -1]>([0, 1])
  const [autoWalk, setAutoWalk] = useState(false)
  const [sessions, setSessions] = useState<Record<ScenarioId, ScenarioSession>>(initialSessions)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const setStageIndex = (next: StageIndex | ((prev: StageIndex) => StageIndex)) => {
    setStageState(([prev]) => {
      const resolved = typeof next === "function" ? next(prev) : next
      return [resolved, resolved >= prev ? 1 : -1]
    })
  }

  const scenario = getScenario(scenarioId)
  const session = sessions[scenarioId]
  const currentStage = scenario.stages[stageIndex]

  const visibleLeads = useMemo(
    () => filterLeadsBySources(scenario.leads, session.enabledSources),
    [scenario.leads, session.enabledSources],
  )

  const selectedLead =
    scenario.leads.find((lead) => lead.id === session.selectedLeadId) ??
    visibleLeads[0] ??
    scenario.leads[0]

  const tailorMetrics = useMemo(
    () => computeTailoredScore(scenario.baseAtsScore, scenario.bullets, session.enabledBullets),
    [scenario.baseAtsScore, scenario.bullets, session.enabledBullets],
  )

  const activeSourceCount = useMemo(
    () =>
      scenario.sources.reduce(
        (sum, source) => (session.enabledSources[source.id] !== false ? sum + source.count : sum),
        0,
      ),
    [scenario.sources, session.enabledSources],
  )

  const reviewReady =
    session.acknowledged &&
    (scenario.review.kind !== "SENSITIVE_ANSWER" || session.sensitiveAnswer.trim().length > 0)

  const updateSession = (updater: (current: ScenarioSession) => ScenarioSession) => {
    setAutoWalk(false)
    setSessions((prev) => ({
      ...prev,
      [scenarioId]: updater(prev[scenarioId]),
    }))
  }

  useEffect(() => {
    if (!autoWalk || isReducedMotion) return
    const timer = window.setInterval(() => {
      setStageIndex((prev) => ((prev + 1) % 5) as StageIndex)
    }, 4200)
    return () => window.clearInterval(timer)
  }, [autoWalk, isReducedMotion])

  function chooseScenario(nextId: ScenarioId) {
    setAutoWalk(false)
    setScenarioId(nextId)
  }

  function handleTabKeyDown(event: React.KeyboardEvent, index: number) {
    let next: number | null = null
    if (event.key === "ArrowRight") next = (index + 1) % WALKTHROUGH_SCENARIOS.length
    else if (event.key === "ArrowLeft") next = (index - 1 + WALKTHROUGH_SCENARIOS.length) % WALKTHROUGH_SCENARIOS.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = WALKTHROUGH_SCENARIOS.length - 1
    if (next === null) return
    event.preventDefault()
    chooseScenario(WALKTHROUGH_SCENARIOS[next].id)
    tabRefs.current[next]?.focus()
  }

  function handleModeSwitch(mode: WorkflowModeValue) {
    setAutoWalk(false)
    if (mode === "AUTONOMOUS") {
      setScenarioId("autonomous")
    } else if (scenarioId === "autonomous") {
      setScenarioId("roles")
    }
  }

  function handleSidebarSelect(route: AppRouteId) {
    setAutoWalk(false)
    if (route === "clients") {
      setScenarioId("clients")
      setStageIndex(0)
      return
    }
    setStageIndex(ROUTE_TO_STAGE[route])
  }

  function resetCurrentScenario() {
    setAutoWalk(false)
    setStageIndex(0)
    setSessions((prev) => ({
      ...prev,
      [scenarioId]: createInitialSession(scenarioId),
    }))
  }

  const stageStats: [string, string, string, string, string] = [
    `${activeSourceCount} ${scenarioId === "clients" ? "posts" : "postings"}`,
    `${selectedLead.fitScore}/100 fit`,
    `ATS ${tailorMetrics.score}%`,
    session.approved
      ? "Approved"
      : scenario.review.kind === "SENSITIVE_ANSWER"
        ? "1 personal Q"
        : "Waiting for you",
    session.submitted ? "Submitted" : session.approved ? "Staged" : "In queue",
  ]

  const panelMotion = isReducedMotion
    ? { initial: false as const, animate: { opacity: 1, x: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, x: direction * 18 },
        animate: { opacity: 1, x: 0 },
        transition: { duration: 0.2, ease: EASE_OUT },
      }

  const activeLeadColumn: "interested" | "staged" | "applied" = session.submitted
    ? "applied"
    : session.approved
      ? "staged"
      : "interested"

  const ringCircumference = 2 * Math.PI * 36
  const ringOffset = ringCircumference * (1 - tailorMetrics.score / 100)

  const enabledRoutes: AppRouteId[] =
    scenarioId === "clients"
      ? ["clients", "home", "resumes", "review", "board"]
      : ["discover", "home", "resumes", "review", "board"]

  return (
    <section
      id="pipeline"
      aria-labelledby="pipeline-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6"
    >
      <ScrollReveal>
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="brand" size="md" className="mb-3">
            Interactive walkthrough
          </Badge>
          <h2
            id="pipeline-heading"
            className="text-balance text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
          >
            See how RoleSpec OS works, step by step.
          </h2>
          <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
            Pick a scenario, click through the five stages, or interact directly inside the workspace to
            toggle tailored bullets, approve a draft, and update your pipeline.
          </p>
        </div>
      </ScrollReveal>

      {/* Scenario tab strip + playback controls */}
      <ScrollReveal delay={0.05} y={12}>
        <div className="mt-8 flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div
            role="tablist"
            aria-label="Pipeline scenarios"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted p-1"
          >
            {WALKTHROUGH_SCENARIOS.map((item, idx) => {
              const selected = item.id === scenarioId
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  id={`pipeline-tab-${item.id}`}
                  aria-selected={selected}
                  aria-controls="pipeline-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => chooseScenario(item.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, idx)}
                  className={cn(
                    "relative inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-10",
                    selected
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {selected ? (
                    isReducedMotion ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-card shadow-sm"
                      />
                    ) : (
                      <motion.span
                        layoutId="walkthrough-scenario-pill"
                        aria-hidden="true"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-md bg-card shadow-sm"
                      />
                    )
                  ) : null}
                  <span className="relative z-10">{item.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" size="md" className="font-normal">
              Illustrative workspace data
            </Badge>
            {!isReducedMotion ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAutoWalk((prev) => !prev)}
                aria-pressed={autoWalk}
              >
                {autoWalk ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause tour
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Auto-walk
                  </>
                )}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetCurrentScenario}
              aria-label="Reset interactive demo state"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </ScrollReveal>

      <p
        className="walkthrough-blurb mt-4 text-sm text-muted-foreground"
        aria-live="polite"
      >
        {scenario.blurb}
      </p>

      {/* 5-step clickable stage rail */}
      <StaggerGroup stagger={0.055} delayChildren={0.02}>
        <ol
          aria-label="Workflow stages"
          className="walkthrough-stages mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
        >
          {scenario.stages.map((stage, idx) => {
            const active = idx === stageIndex
            const completed = idx < stageIndex || (idx === 3 && session.approved) || (idx === 4 && session.submitted)
            return (
              <li key={stage.id} className={cn("min-w-0", active && "is-active")}>
                <StaggerItem className="h-full">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoWalk(false)
                      setStageIndex(idx as StageIndex)
                    }}
                    aria-current={active ? "step" : undefined}
                    className={cn(
                      "relative flex h-full w-full flex-col items-start gap-1 overflow-hidden rounded-xl border p-3 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-brand-500 bg-brand-500/8"
                        : "border-border bg-card hover:border-input hover:bg-muted/40",
                    )}
                  >
                    {active ? (
                      isReducedMotion ? (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-b-full bg-brand-500"
                        />
                      ) : (
                        <motion.span
                          layoutId="walkthrough-stage-bar"
                          aria-hidden="true"
                          transition={SPRING_PILL}
                          className="pointer-events-none absolute inset-x-3 top-0 h-[2px] rounded-b-full bg-brand-500"
                        />
                      )
                    ) : null}
                    {active && autoWalk && !isReducedMotion ? (
                      <motion.span
                        key={`${scenarioId}-${stageIndex}-timer`}
                        aria-hidden="true"
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 4.2, ease: "linear" }}
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-brand-500/75"
                      />
                    ) : null}
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[10px] font-semibold",
                          active
                            ? "bg-brand-700 text-white"
                            : completed
                              ? "bg-green-500/15 text-green-600 dark:text-green-400"
                              : "bg-muted text-muted-foreground",
                        )}
                      >
                        {completed && !active ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span
                        className={cn(
                          "truncate font-mono text-[10px] font-medium",
                          active ? "text-brand-400" : "text-muted-foreground",
                        )}
                      >
                        {stageStats[idx]}
                      </span>
                    </div>
                    <span className="mt-1 text-xs font-semibold text-foreground">{stage.name}</span>
                    <span className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                      {stage.caption}
                    </span>
                  </button>
                </StaggerItem>
              </li>
            )
          })}
        </ol>
      </StaggerGroup>

      {/* Authentic RoleSpec OS interactive workbench */}
      <ScrollDepthFrame
        isReducedMotion={isReducedMotion}
        variant="section"
        className="mt-5"
      >
        <div
          id="pipeline-panel"
          role="tabpanel"
          aria-labelledby={`pipeline-tab-${scenarioId}`}
        >
          <AppFrame
            activeRoute={currentStage.route}
            title={currentStage.routeTitle}
            breadcrumb={currentStage.breadcrumb}
            mode={scenario.mode}
            onModeChange={handleModeSwitch}
            onRouteSelect={handleSidebarSelect}
            enabledRoutes={enabledRoutes}
            reviewCount={session.approved ? 0 : 1}
            ariaLabel={`RoleSpec OS ${currentStage.name} stage preview`}
          >
            <div className="min-h-[390px] overflow-x-clip">
              {/* STEP 1: DISCOVER */}
              {stageIndex === 0 && (
                <motion.div
                  key={`${scenarioId}-discover`}
                  {...panelMotion}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-foreground">
                        {scenario.discoverHeading}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted-foreground">{scenario.discoverHint}</p>
                    </div>
                    <Badge variant="brand" size="md" className="font-mono tabular-nums">
                      {activeSourceCount} scanned locally
                    </Badge>
                  </div>

                  {/* Interactive source toggles */}
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Discovery sources">
                    {scenario.sources.map((source) => {
                      const on = session.enabledSources[source.id] !== false
                      return (
                        <button
                          key={source.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            updateSession((curr) => ({
                              ...curr,
                              enabledSources: {
                                ...curr.enabledSources,
                                [source.id]: curr.enabledSources[source.id] === false,
                              },
                            }))
                          }
                          className={cn(
                            "inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            on
                              ? "border-brand-500/60 bg-brand-500/10 text-foreground"
                              : "border-border bg-card text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              on ? "bg-brand-500" : "bg-muted-foreground/40",
                            )}
                            aria-hidden="true"
                          />
                          {source.label}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {source.count}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Live postings / client leads list */}
                  <div className="space-y-2.5">
                    {visibleLeads.map((lead) => {
                      const selected = lead.id === selectedLead.id
                      const risky = Boolean(lead.scamWarning)
                      return (
                        <div
                          key={lead.id}
                          className={cn(
                            "rounded-lg border p-3.5 transition-colors duration-150",
                            risky
                              ? "border-amber-500/40 bg-amber-500/5"
                              : selected
                                ? "border-brand-500/60 bg-card"
                                : "border-border bg-card/70",
                          )}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant={lead.bandTone} size="sm">
                                  {lead.bandLabel} · {lead.fitScore}
                                </Badge>
                                <Badge variant="neutral" size="sm">
                                  {lead.sourceLabel}
                                </Badge>
                                <span className="text-[11px] text-muted-foreground">
                                  {lead.postedLabel}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-foreground">{lead.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {lead.org} · {lead.location} · {lead.compensation}
                              </p>
                              {lead.scamWarning ? (
                                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  {lead.scamWarning}
                                </p>
                              ) : null}
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant={risky ? "outline" : selected ? "default" : "secondary"}
                                onClick={() => {
                                  updateSession((curr) => ({ ...curr, selectedLeadId: lead.id }))
                                  setStageIndex(1)
                                }}
                              >
                                {risky ? "Inspect flags" : "Inspect fit"}
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              )}

              {/* STEP 2: RANK & EXPLAINABLE FIT */}
              {stageIndex === 1 && (
                <motion.div
                  key={`${scenarioId}-rank`}
                  {...panelMotion}
                  className="grid grid-cols-1 gap-4 lg:grid-cols-12"
                >
                  <div className="space-y-2.5 lg:col-span-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        Ranked shortlist
                      </h3>
                      <Badge variant="neutral" size="sm">
                        No AI required
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Click any item to inspect the evidence behind its score.
                    </p>

                    <div className="space-y-2">
                      {scenario.leads.map((lead) => {
                        const active = lead.id === selectedLead.id
                        return (
                          <button
                            key={lead.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              updateSession((curr) => ({ ...curr, selectedLeadId: lead.id }))
                            }
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-brand-500/70 bg-brand-500/10"
                                : "border-border bg-card hover:border-input hover:bg-muted/40",
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {lead.title}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {lead.org} · {lead.location}
                              </p>
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <Badge variant={lead.bandTone} size="sm">
                                  {lead.bandLabel}
                                </Badge>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-mono text-lg font-bold tabular-nums text-foreground">
                                {lead.fitScore}
                              </p>
                              <p className="text-[10px] text-muted-foreground">/100</p>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 lg:col-span-7" aria-live="polite">
                    <motion.div
                      key={selectedLead.id}
                      initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: isReducedMotion ? 0 : 0.16, ease: EASE_OUT }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                            Why this rank?
                          </p>
                          <h4 className="mt-0.5 text-sm font-semibold text-foreground">
                            {selectedLead.title} at {selectedLead.org}
                          </h4>
                        </div>
                        <Badge variant={selectedLead.bandTone} size="md">
                          Evidence coverage · {selectedLead.evidencePct}%
                        </Badge>
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                        {selectedLead.summary}
                      </p>

                      <ul className="mt-3.5 space-y-2.5">
                        {selectedLead.factors.map((factor) => (
                          <li
                            key={factor.label}
                            className="rounded-lg border border-border bg-background/60 p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                                {factor.verdict === "MATCH" ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
                                ) : factor.verdict === "PARTIAL" ? (
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 text-red-500" aria-hidden="true" />
                                )}
                                {factor.label}
                              </span>
                              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                                {factor.score}%
                              </span>
                            </div>
                            <AnimatedProgress
                              value={factor.score}
                              size="sm"
                              color={
                                factor.verdict === "MATCH"
                                  ? "success"
                                  : factor.verdict === "PARTIAL"
                                    ? "warning"
                                    : "error"
                              }
                              className="mt-1.5"
                              label={`${factor.label}: ${factor.score}%`}
                              isReducedMotion={isReducedMotion}
                            />
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              {factor.evidence}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </motion.div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                      <span className="text-[11px] text-muted-foreground">
                        Profile fit stays separate from posting confidence.
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setAutoWalk(false)
                          setStageIndex(2)
                        }}
                      >
                        {scenarioId === "clients" ? "Tailor client pitch" : "Tailor resume"}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: TAILOR (INTERACTIVE BULLET TOGGLES + LIVE ATS SCORE) */}
              {stageIndex === 2 && (
                <motion.div
                  key={`${scenarioId}-tailor`}
                  {...panelMotion}
                  className="grid grid-cols-1 gap-4 lg:grid-cols-12"
                >
                  <div className="space-y-3 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-foreground">
                          {scenario.tailorDocTitle}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Toggle grounded bullet edits to see your ATS match update live.
                        </p>
                      </div>
                      <Badge variant="brand" size="sm">
                        {tailorMetrics.activeCount} / {scenario.bullets.length} applied
                      </Badge>
                    </div>

                    <div className="space-y-2.5">
                      {scenario.bullets.map((bullet) => {
                        const enabled = Boolean(session.enabledBullets[bullet.id])
                        return (
                          <label
                            key={bullet.id}
                            className={cn(
                              "block cursor-pointer rounded-lg border p-3 transition-colors duration-150",
                              enabled
                                ? "border-green-500/40 bg-green-500/5"
                                : "border-border bg-card hover:border-input",
                            )}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={() =>
                                  updateSession((curr) => ({
                                    ...curr,
                                    enabledBullets: {
                                      ...curr.enabledBullets,
                                      [bullet.id]: !curr.enabledBullets[bullet.id],
                                    },
                                  }))
                                }
                                className="mt-0.5 h-4 w-4 rounded accent-brand-600"
                              />
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                    {bullet.section}
                                  </span>
                                  <Badge variant={enabled ? "success" : "neutral"} size="sm">
                                    +{bullet.deltaPts} pts
                                  </Badge>
                                </div>
                                <p className="text-[11px] text-muted-foreground line-through decoration-muted-foreground/50">
                                  {bullet.original}
                                </p>
                                <p className="text-xs font-medium leading-relaxed text-foreground">
                                  {enabled ? bullet.tailored : bullet.original}
                                </p>
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {bullet.keywordsAdded.map((kw) => (
                                    <Badge
                                      key={kw}
                                      variant={enabled ? "success" : "outline"}
                                      size="sm"
                                    >
                                      {enabled ? `+ ${kw}` : kw}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>

                  {/* Live ATS quality drawer mirroring screenshots/job-ats-dark.png */}
                  <div
                    className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 lg:col-span-5"
                    aria-live="polite"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                        <span className="text-xs font-semibold text-foreground">
                          Resume quality &amp; ATS match
                        </span>
                        <Badge variant="success" size="sm">
                          {tailorMetrics.delta > 0 ? `+${tailorMetrics.delta} pts` : "Base draft"}
                        </Badge>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
                          <svg className="h-20 w-20 -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
                            <circle
                              cx="44"
                              cy="44"
                              r="36"
                              fill="none"
                              stroke="var(--color-muted)"
                              strokeWidth="7"
                            />
                            <circle
                              cx="44"
                              cy="44"
                              r="36"
                              fill="none"
                              stroke="var(--color-success)"
                              strokeWidth="7"
                              strokeDasharray={ringCircumference}
                              strokeDashoffset={ringOffset}
                              strokeLinecap="round"
                              className="transition-[stroke-dashoffset] duration-300 ease-out"
                            />
                          </svg>
                          <AnimatedNumber
                            value={tailorMetrics.score}
                            isReducedMotion={isReducedMotion}
                            className="absolute font-mono text-xl font-bold tabular-nums text-foreground"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground">
                            {tailorMetrics.score >= 92
                              ? "Strong match"
                              : tailorMetrics.score >= 86
                                ? "Solid match"
                                : "Needs more specifics"}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Tailored for {selectedLead.org} ({selectedLead.title}).
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          { label: "Keyword coverage", value: Math.min(99, tailorMetrics.score + 2) },
                          { label: "Hard requirements", value: Math.min(98, tailorMetrics.score - 2) },
                          { label: "Evidence grounding", value: 100 },
                        ].map((metric) => (
                          <div key={metric.label} className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-muted-foreground">{metric.label}</span>
                              <span className="font-mono font-semibold tabular-nums text-foreground">
                                {metric.value}%
                              </span>
                            </div>
                            <AnimatedProgress
                              value={metric.value}
                              size="sm"
                              color={metric.value >= 90 ? "success" : "brand"}
                              label={`${metric.label}: ${metric.value}%`}
                              isReducedMotion={isReducedMotion}
                            />
                          </div>
                        ))}
                      </div>

                      <div>
                        <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                          Matched keywords
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {[...scenario.baseKeywords, ...tailorMetrics.matchedKeywords].map((kw) => (
                            <Badge key={kw} variant="neutral" size="sm">
                              {kw}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5 border-t border-border pt-3">
                      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-500" aria-hidden="true" />
                        Every tailored bullet stays grounded in your Career Profile.
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        onClick={() => {
                          setAutoWalk(false)
                          setStageIndex(3)
                        }}
                      >
                        Continue to review
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* STEP 4: REVIEW GATE / POLICY CHECKPOINT */}
              {stageIndex === 3 && (
                <motion.div
                  key={`${scenarioId}-review`}
                  {...panelMotion}
                  className="space-y-4"
                >
                  <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" size="md">
                        {scenario.review.badgeLabel}
                      </Badge>
                      <Badge variant={session.approved ? "success" : "warning"} size="md">
                        {session.approved ? "Approved · Staged" : "Open"}
                      </Badge>
                      <Badge variant="brand" size="md" className="ml-auto font-mono">
                        ATS {tailorMetrics.score}%
                      </Badge>
                    </div>

                    <h3 className="mt-3 text-base font-semibold text-foreground">
                      {scenario.review.heading}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {selectedLead.title} · {selectedLead.org}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-foreground/90">
                      <span className="font-semibold">Why this needs you: </span>
                      {scenario.review.reason}
                    </p>

                    {scenario.review.policySteps ? (
                      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {scenario.review.policySteps.map((step) => {
                          const resolved = step.status === "done" || session.approved
                          return (
                            <div
                              key={step.label}
                              className="flex items-center gap-2 rounded-lg border border-border bg-background/60 px-2.5 py-2 text-xs"
                            >
                              {resolved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-500" aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                              )}
                              <span className="truncate font-medium text-foreground">{step.label}</span>
                            </div>
                          )
                        })}
                      </div>
                    ) : null}

                    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-border bg-background/60 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-muted-foreground">Prepared facts</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {scenario.review.preparedFieldCount} fields
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Blocked questions</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-foreground">
                          {session.approved ? 0 : scenario.review.blockedQuestionCount}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Validation</dt>
                        <dd className="mt-0.5 font-medium text-green-600 dark:text-green-400">
                          {scenario.review.validationStatus}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Auto-submit</dt>
                        <dd className="mt-0.5 font-medium text-foreground">Disabled always</dd>
                      </div>
                    </dl>

                    {scenario.review.kind === "SENSITIVE_ANSWER" && !session.approved ? (
                      <div className="mt-4 space-y-2">
                        <p className="text-xs font-medium text-foreground">
                          {scenario.review.questionPrompt}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {scenario.review.suggestedChoices?.map((choice) => {
                            const picked = session.sensitiveAnswer === choice
                            return (
                              <button
                                key={choice}
                                type="button"
                                aria-pressed={picked}
                                onClick={() =>
                                  updateSession((curr) => ({ ...curr, sensitiveAnswer: choice }))
                                }
                                className={cn(
                                  "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  picked
                                    ? "border-brand-500 bg-brand-500/12 text-foreground"
                                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                                )}
                              >
                                {choice}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}

                    {session.approved ? (
                      <motion.div
                        initial={isReducedMotion ? false : { opacity: 0, y: 8, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: isReducedMotion ? 0 : 0.22, ease: EASE_OUT }}
                        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-500/30 bg-green-500/8 p-3"
                      >
                        <p className="flex items-center gap-2 text-xs font-medium text-green-700 dark:text-green-400">
                          <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          Preparation approved and staged. Nothing was submitted automatically.
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setAutoWalk(false)
                            setStageIndex(4)
                          }}
                        >
                          Open application board
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </motion.div>
                    ) : (
                      <div className="mt-4 space-y-3">
                        <label className="flex cursor-pointer items-start gap-2.5 text-xs text-foreground">
                          <input
                            type="checkbox"
                            checked={session.acknowledged}
                            onChange={(event) =>
                              updateSession((curr) => ({
                                ...curr,
                                acknowledged: event.target.checked,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 rounded accent-brand-600"
                          />
                          <span className="leading-relaxed">
                            {scenario.review.acknowledgementLabel}
                          </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={!reviewReady}
                            onClick={() => {
                              updateSession((curr) => ({ ...curr, approved: true }))
                            }}
                          >
                            {scenario.review.kind === "SENSITIVE_ANSWER"
                              ? "Save answer & stage package"
                              : "Approve preparation"}
                          </Button>
                          {!reviewReady ? (
                            <span className="text-[11px] text-muted-foreground">
                              {scenario.review.kind === "SENSITIVE_ANSWER" && !session.sensitiveAnswer
                                ? "Pick an answer and confirm the checkbox first."
                                : "Confirm the checkbox to approve staging."}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* STEP 5: TRACK (LIVE APPLICATION BOARD PIPELINE) */}
              {stageIndex === 4 && (
                <motion.div
                  key={`${scenarioId}-track`}
                  {...panelMotion}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground">Daily application goal</p>
                      <p className="text-[11px] text-muted-foreground">
                        {session.submitted
                          ? "3 of 3 logged today. Follow-up reminder scheduled for 5 days."
                          : "2 of 3 logged today. Mark your staged package submitted once you send it."}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-28">
                        <AnimatedProgress
                          value={session.submitted ? 3 : 2}
                          max={3}
                          size="md"
                          color={session.submitted ? "success" : "brand"}
                          label="Daily application goal"
                          isReducedMotion={isReducedMotion}
                        />
                      </div>
                      <Badge variant={session.submitted ? "success" : "info"} size="md">
                        {session.submitted ? "3 / 3 Goal met" : "2 / 3 Today"}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {(
                      [
                        { id: "interested", label: "Interested", dot: "bg-blue-500" },
                        { id: "staged", label: "Staged", dot: "bg-brand-500" },
                        { id: "applied", label: "Applied", dot: "bg-violet-500" },
                        { id: "interview", label: "Interview", dot: "bg-amber-500" },
                      ] as const
                    ).map((col) => {
                      const staticCards = scenario.existingPipeline.filter(
                        (card) => card.column === col.id,
                      )
                      const includesActiveLead = activeLeadColumn === col.id
                      const total = staticCards.length + (includesActiveLead ? 1 : 0)

                      return (
                        <div key={col.id} className="rounded-lg border border-border bg-card p-2.5">
                          <div className="mb-2.5 flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-semibold text-foreground">
                              <span className={cn("h-2 w-2 rounded-full", col.dot)} aria-hidden="true" />
                              {col.label}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {total}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {includesActiveLead ? (
                              <motion.div
                                layout={!isReducedMotion}
                                transition={SPRING_PILL}
                                className="rounded-lg border border-brand-500/70 bg-brand-500/10 p-2.5"
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <p className="truncate text-xs font-semibold text-foreground">
                                    {selectedLead.org}
                                  </p>
                                  <Badge variant="success" size="sm">
                                    ATS {tailorMetrics.score}
                                  </Badge>
                                </div>
                                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                  {selectedLead.title}
                                </p>

                                <div className="mt-2.5">
                                  {!session.approved ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 w-full text-[11px]"
                                      onClick={() => setStageIndex(3)}
                                    >
                                      Approve in Review
                                    </Button>
                                  ) : !session.submitted ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      className="h-7 w-full text-[11px]"
                                      onClick={() =>
                                        updateSession((curr) => ({ ...curr, submitted: true }))
                                      }
                                    >
                                      Mark as submitted
                                    </Button>
                                  ) : (
                                    <Badge variant="success" size="sm" className="w-full justify-center">
                                      Submitted · Follow-up in 5d
                                    </Badge>
                                  )}
                                </div>
                              </motion.div>
                            ) : null}

                            {staticCards.map((card) => (
                              <div
                                key={card.id}
                                className="rounded-lg border border-border bg-background/60 p-2.5"
                              >
                                <p className="truncate text-xs font-semibold text-foreground">
                                  {card.org}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {card.role}
                                </p>
                                <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                                  {card.meta}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </motion.div>
              )}
          </div>

          {/* Step navigation footer inside the workbench */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <span className="text-[11px] text-muted-foreground">
              Step {stageIndex + 1} of 5 · Click any sidebar route or stage card above to jump directly.
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={stageIndex === 0}
                onClick={() => {
                  setAutoWalk(false)
                  setStageIndex((prev) => Math.max(0, prev - 1) as StageIndex)
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={stageIndex === 4}
                onClick={() => {
                  setAutoWalk(false)
                  setStageIndex((prev) => Math.min(4, prev + 1) as StageIndex)
                }}
              >
                Next step
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
          </AppFrame>
        </div>
      </ScrollDepthFrame>
    </section>
  )
}
