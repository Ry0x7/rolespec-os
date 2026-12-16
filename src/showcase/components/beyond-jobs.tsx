import React, { useState } from "react"
import { motion } from "framer-motion"
import { AlertTriangle, Check, Handshake, ShieldCheck, SlidersHorizontal } from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card"
import { SegmentedControl } from "@/shared/ui/segmented-control"
import { cn } from "@/shared/lib/utils"
import {
  EASE_OUT,
  SPRING_PILL,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "./motion-primitives"

type ServiceFilter = "va" | "automation" | "design"
type Mode = "MANUAL" | "AGENT_ASSISTED" | "AUTONOMOUS"
type CareerCategory = "all" | "office" | "services" | "licensed"

const SERVICE_LEADS: Record<
  ServiceFilter,
  Array<{
    title: string
    source: string
    meta: string
    band: string
    score: number
    tone: "success" | "info" | "warning"
  }>
> = {
  va: [
    {
      title: "Virtual assistant for inbox and calendar",
      source: "Freelancer.com",
      meta: "Hourly · $18-$26 USD · 3h ago",
      band: "Strong lead",
      score: 94,
      tone: "success",
    },
    {
      title: "Part-time executive assistant",
      source: "Remotive",
      meta: "Part time · Remote · 1d ago",
      band: "Worth a pitch",
      score: 76,
      tone: "info",
    },
    {
      title: "Data entry, start today",
      source: "Hiring post",
      meta: "Asks for a starter-kit fee",
      band: "Check first",
      score: 18,
      tone: "warning",
    },
  ],
  automation: [
    {
      title: "n8n lead enrichment & CRM sync workflow",
      source: "Upwork search",
      meta: "Fixed · $1,200 USD · 4h ago",
      band: "Strong lead",
      score: 92,
      tone: "success",
    },
    {
      title: "AI support ticket triage automation",
      source: "OnlineJobs.ph",
      meta: "Retainer · Remote · 1d ago",
      band: "Worth a pitch",
      score: 81,
      tone: "info",
    },
    {
      title: "Crypto bot setup via Telegram",
      source: "Hiring post",
      meta: "Off-platform escrow deposit asked",
      band: "Check first",
      score: 14,
      tone: "warning",
    },
  ],
  design: [
    {
      title: "SaaS landing page redesign in Figma",
      source: "Freelancer.com",
      meta: "Fixed · $1,800 USD · 6h ago",
      band: "Strong lead",
      score: 91,
      tone: "success",
    },
    {
      title: "Brand kit & pitch deck refresh",
      source: "Reddit r/forhire",
      meta: "Project · Remote · 2d ago",
      band: "Worth a pitch",
      score: 79,
      tone: "info",
    },
    {
      title: "Unpaid spec contest for full app",
      source: "Hiring post",
      meta: "No budget listed · spec work",
      band: "Check first",
      score: 21,
      tone: "warning",
    },
  ],
}

const MARKETPLACE_LINKS = [
  "Upwork",
  "OnlineJobs.ph",
  "LinkedIn posts",
  "Reddit r/forhire",
  "Maps near you",
]

const MODES: Array<{ value: Mode; label: string }> = [
  { value: "MANUAL", label: "Manual" },
  { value: "AGENT_ASSISTED", label: "Agent-assisted" },
  { value: "AUTONOMOUS", label: "Full AI" },
]

const REVIEW_STATE: Record<
  Mode,
  { label: string; note: string; variant: "neutral" | "warning" | "success" }
> = {
  MANUAL: {
    label: "Your step",
    note: "You complete each step yourself while RoleSpec tracks fit and drafts.",
    variant: "neutral",
  },
  AGENT_ASSISTED: {
    label: "Waiting for you",
    note: "The agent stops here and waits for your explicit approval before staging.",
    variant: "warning",
  },
  AUTONOMOUS: {
    label: "Approved by policy",
    note: "Runs end to end without review stops. Questions only you can answer pause the run instead of being guessed.",
    variant: "success",
  },
}

const CAREER_FIELDS: Array<{
  name: string
  category: Exclude<CareerCategory, "all">
  licensed?: boolean
}> = [
  { name: "Engineering", category: "office" },
  { name: "Data & analytics", category: "office" },
  { name: "Product", category: "office" },
  { name: "Design", category: "office" },
  { name: "AI & automation", category: "office" },
  { name: "Security", category: "office" },
  { name: "Marketing", category: "office" },
  { name: "Finance & bookkeeping", category: "office" },
  { name: "Admin & virtual support", category: "services" },
  { name: "Operations", category: "services" },
  { name: "Sales", category: "services" },
  { name: "People & HR", category: "services" },
  { name: "Writing & content", category: "services" },
  { name: "Hospitality & retail", category: "services" },
  { name: "Logistics", category: "services" },
  { name: "Registered nurse", category: "licensed", licensed: true },
  { name: "Electrician", category: "licensed", licensed: true },
  { name: "Teacher", category: "licensed", licensed: true },
  { name: "Accountant (CPA)", category: "licensed", licensed: true },
  { name: "Delivery driver", category: "licensed", licensed: true },
]

export function BeyondJobs({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [service, setService] = useState<ServiceFilter>("va")
  const [mode, setMode] = useState<Mode>("AUTONOMOUS")
  const [careerFilter, setCareerFilter] = useState<CareerCategory>("all")

  const review = REVIEW_STATE[mode]
  const steps = ["Research", "Tailor", "Validate", "Review", "Stage package"]
  const visibleFields =
    careerFilter === "all"
      ? CAREER_FIELDS
      : CAREER_FIELDS.filter((item) => item.category === careerFilter)

  return (
    <section
      id="beyond"
      aria-labelledby="beyond-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6"
    >
      <ScrollReveal>
        <div className="max-w-2xl">
          <Badge variant="neutral" size="md" className="mb-3">
            Jobs, clients &amp; every field
          </Badge>
          <h2
            id="beyond-heading"
            className="text-balance text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
          >
            Not only tech job applications.
          </h2>
          <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
            Find freelance clients with deterministic scam screening, choose how much the agent
            prepares, and evaluate readiness across 48 roles in 18 fields.
          </p>
        </div>
      </ScrollReveal>

      <StaggerGroup className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Find Clients card */}
        <StaggerItem className="lg:col-span-7">
          <Card className="showcase-card-hover h-full">
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Handshake className="h-4 w-4 text-brand-400" aria-hidden="true" />
                  <CardTitle className="text-base">Find clients for freelance &amp; service work</CardTitle>
                </div>
                <CardDescription>
                  Public client posts scored for fit, freshness, and scam signals, paired with
                  ready-made marketplace and local searches.
                </CardDescription>
              </div>
              <SegmentedControl
                value={service}
                onChange={setService}
                label="Client service category"
                size="sm"
                options={[
                  { value: "va", label: "Virtual assistant" },
                  { value: "automation", label: "AI automation" },
                  { value: "design", label: "Design" },
                ]}
              />
            </CardHeader>

            <CardContent className="space-y-3">
              <motion.ul
                key={service}
                initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                className="space-y-2"
              >
                {SERVICE_LEADS[service].map((lead) => (
                  <li
                    key={lead.title}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5",
                      lead.tone === "warning"
                        ? "border-amber-500/40 bg-amber-500/5"
                        : "border-border bg-background/70",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums",
                          lead.tone === "success"
                            ? "bg-green-500/12 text-green-600 dark:text-green-400"
                            : lead.tone === "info"
                              ? "bg-blue-500/12 text-blue-600 dark:text-blue-400"
                              : "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                        )}
                      >
                        {lead.score}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">{lead.title}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {lead.source} · {lead.meta}
                        </p>
                      </div>
                    </div>
                    <Badge variant={lead.tone} size="sm" className="shrink-0">
                      {lead.tone === "warning" ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : null}
                      {lead.band}
                    </Badge>
                  </li>
                ))}
              </motion.ul>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="mr-1 text-[11px] text-muted-foreground">Built-in searches:</span>
                {MARKETPLACE_LINKS.map((label) => (
                  <Badge key={label} variant="outline" size="sm">
                    {label}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Preparation modes card */}
        <StaggerItem className="lg:col-span-5">
          <Card className="showcase-card-hover h-full">
            <CardHeader>
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-brand-400" aria-hidden="true" />
                <CardTitle className="text-base">Preparation modes</CardTitle>
              </div>
              <CardDescription>
                Switch between Manual, Agent-assisted, and Full AI at any time. Final submit always
                stays yours.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <SegmentedControl
                value={mode}
                onChange={setMode}
                options={MODES}
                label="Preparation mode"
                size="sm"
              />

              <ol className="space-y-2">
                {steps.map((step) => {
                  const isReview = step === "Review"
                  const done =
                    mode !== "MANUAL" &&
                    (!isReview || mode === "AUTONOMOUS") &&
                    !(mode === "AGENT_ASSISTED" && step === "Stage package")

                  return (
                    <li
                      key={step}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs transition-colors duration-150"
                    >
                      <span className="flex items-center gap-2.5 font-medium text-foreground">
                        <span
                          className={cn(
                            "inline-flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-200",
                            done
                              ? "border-green-500/40 bg-green-500/15 text-green-600 dark:text-green-400"
                              : "border-border bg-muted text-transparent",
                          )}
                        >
                          {done ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                        </span>
                        {step}
                      </span>
                      {isReview ? (
                        <Badge variant={review.variant} size="sm">
                          {review.label}
                        </Badge>
                      ) : null}
                    </li>
                  )
                })}
              </ol>

              <motion.p
                key={mode}
                initial={isReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: isReducedMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="text-xs leading-relaxed text-muted-foreground"
                aria-live="polite"
              >
                {review.note}
              </motion.p>
            </CardContent>
          </Card>
        </StaggerItem>

        {/* Full-width career catalogue card */}
        <StaggerItem className="lg:col-span-12">
          <Card className="showcase-card-hover">
            <CardHeader className="flex-row flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-brand-400" aria-hidden="true" />
                  <CardTitle className="text-base">
                    48 roles in 18 fields, from office to licensed trades
                  </CardTitle>
                </div>
                <CardDescription>
                  Readiness checks real role requirements. Licensed roles verify credentials before
                  marking a match.
                </CardDescription>
              </div>

              <SegmentedControl
                value={careerFilter}
                onChange={setCareerFilter}
                label="Filter career fields"
                size="sm"
                options={[
                  { value: "all", label: "All" },
                  { value: "office", label: "Office & tech" },
                  { value: "services", label: "Services & ops" },
                  { value: "licensed", label: "Licensed" },
                ]}
              />
            </CardHeader>

            <CardContent>
              <ul aria-label="Career fields" className="flex flex-wrap gap-2">
                {visibleFields.map((field) => (
                  <motion.li
                    key={field.name}
                    layout={!isReducedMotion}
                    initial={isReducedMotion ? false : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={isReducedMotion ? { duration: 0 } : SPRING_PILL}
                  >
                    <Badge variant={field.licensed ? "brand" : "neutral"} size="md">
                      {field.name}
                      {field.licensed ? (
                        <span className="ml-1 rounded bg-brand-500/15 px-1 text-[10px] uppercase">
                          licence
                        </span>
                      ) : null}
                    </Badge>
                  </motion.li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </StaggerItem>
      </StaggerGroup>
    </section>
  )
}
