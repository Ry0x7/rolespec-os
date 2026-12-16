import React, { useState } from "react"
import { motion } from "framer-motion"
import {
  CheckCircle2,
  Database,
  FileText,
  Globe,
  HardDrive,
  KeyRound,
  Lock,
  Sparkles,
  WifiOff,
} from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card"
import { SegmentedControl } from "@/shared/ui/segmented-control"
import { cn } from "@/shared/lib/utils"
import {
  AnimatedProgress,
  EASE_OUT,
  ScrollReveal,
  StaggerGroup,
  StaggerItem,
} from "./motion-primitives"

type TemplateKey = "harvard" | "elegant" | "modern"

const TEMPLATES: Array<{
  value: TemplateKey
  label: string
  tagline: string
  headerAlign: string
  fontClass: string
  accentRule: string
}> = [
  {
    value: "harvard",
    label: "Harvard",
    tagline: "Classic serif layout tuned for high-volume ATS parsers.",
    headerAlign: "text-center",
    fontClass: "font-serif",
    accentRule: "border-b border-foreground/60",
  },
  {
    value: "elegant",
    label: "Elegant",
    tagline: "Balanced typography with calm section spacing for senior roles.",
    headerAlign: "text-left",
    fontClass: "font-sans",
    accentRule: "border-b border-brand-500/50",
  },
  {
    value: "modern",
    label: "Modern",
    tagline: "Structured two-tone metadata for engineering and product teams.",
    headerAlign: "text-left",
    fontClass: "font-sans",
    accentRule: "border-l-2 border-brand-500 pl-2.5",
  },
]

const RESUME_SECTIONS = [
  { index: "01", title: "Contact", meta: "5 fields" },
  { index: "02", title: "Executive Summary", meta: "Tailored" },
  { index: "03", title: "Work Experience", meta: "3 roles" },
  { index: "04", title: "Technical Skills", meta: "18 skills" },
  { index: "05", title: "Featured Projects", meta: "2 links" },
]

/**
 * Focused capability grid built from RoleSpec OS's own `Card`, `Badge`,
 * `Progress`, and `SegmentedControl` primitives. Highlights capabilities that
 * complement the interactive walkthrough without repeating the same views.
 */
export function FeatureBento({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [template, setTemplate] = useState<TemplateKey>("elegant")
  const activeTemplate = TEMPLATES.find((item) => item.value === template) ?? TEMPLATES[1]

  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-16 border-t border-border/70 py-20"
      style={{ background: "var(--surface)" }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="max-w-2xl">
            <Badge variant="neutral" size="md" className="mb-3">
              Core capabilities
            </Badge>
            <h2
              id="features-heading"
              className="text-balance text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
            >
              Built for the whole search, not just one prompt.
            </h2>
            <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
              Your master resume stays independent, your browser extension clips real postings in one
              click, and every database record stays local on your own machine.
            </p>
          </div>
        </ScrollReveal>

        <StaggerGroup className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Card 1: Resume Studio with live template preview */}
          <StaggerItem className="lg:col-span-7">
            <Card className="showcase-card-hover h-full">
              <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-brand-400" aria-hidden="true" />
                    <CardTitle className="text-base">Resume Studio &amp; 8 PDF templates</CardTitle>
                  </div>
                  <CardDescription>
                    Edit structured sections, keep one master source of truth, and export clean PDFs
                    that match your live preview.
                  </CardDescription>
                </div>
                <SegmentedControl
                  value={template}
                  onChange={setTemplate}
                  label="Resume template preview"
                  size="sm"
                  options={TEMPLATES.map((t) => ({ value: t.value, label: t.label }))}
                />
              </CardHeader>

              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="space-y-2 sm:col-span-5">
                  {RESUME_SECTIONS.map((section, idx) => (
                    <div
                      key={section.index}
                      className={cn(
                        "flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs",
                        idx === 2
                          ? "border-brand-500/50 bg-brand-500/8 text-foreground"
                          : "border-border bg-background/60 text-muted-foreground",
                      )}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {section.index}
                        </span>
                        <span className="truncate font-medium text-foreground">{section.title}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px]">{section.meta}</span>
                    </div>
                  ))}
                  <p className="pt-1 text-[11px] text-muted-foreground">{activeTemplate.tagline}</p>
                </div>

                <div className="rounded-xl border border-border bg-background p-4 sm:col-span-7">
                  <motion.div
                    key={template}
                    initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                  >
                    <div className={cn("pb-2.5", activeTemplate.accentRule, activeTemplate.headerAlign)}>
                      <p className={cn("text-sm font-bold text-foreground", activeTemplate.fontClass)}>
                        Alex Morgan
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Staff Software Engineer · San Francisco (Remote)
                      </p>
                    </div>

                    <div className={cn("mt-3 space-y-2.5 text-[11px]", activeTemplate.fontClass)}>
                      <div>
                        <p className="font-sans text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Summary
                        </p>
                        <p className="mt-1 leading-relaxed text-foreground/90">
                          8+ years architecting distributed data pipelines, PostgreSQL infrastructure,
                          and reliable developer platforms scaling past 10M users.
                        </p>
                      </div>

                      <div>
                        <p className="font-sans text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Experience
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 font-semibold text-foreground">
                          <span>Veloce Cloud · Staff Infrastructure Engineer</span>
                          <span className="font-mono text-[10px] font-normal text-muted-foreground">
                            2022 - Now
                          </span>
                        </div>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                          <li>Engineered multi-region PostgreSQL sync cutting read latency 42%.</li>
                          <li>Cut AWS compute spend by $180k/yr via ARM64 Graviton migration.</li>
                        </ul>
                      </div>
                    </div>
                  </motion.div>
                </div>
              </CardContent>
            </Card>
          </StaggerItem>

          {/* Card 2: Browser Extension Clipper */}
          <StaggerItem className="lg:col-span-5">
            <Card className="showcase-card-hover flex h-full flex-col">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-brand-400" aria-hidden="true" />
                    <CardTitle className="text-base">Chrome &amp; Edge clipper</CardTitle>
                  </div>
                  <Badge variant="info" size="sm">
                    Local API
                  </Badge>
                </div>
                <CardDescription>
                  Clip postings from Greenhouse, Lever, Ashby, or LinkedIn straight into your local
                  workspace with instant ATS field scanning.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-3">
                <div className="space-y-3 rounded-lg border border-border bg-background/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      boards.greenhouse.io/stripe
                    </span>
                    <Badge variant="success" size="sm">
                      Clipped
                    </Badge>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Staff Infrastructure Engineer · Stripe
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      14 profile fields mapped · 1 personal question flagged
                    </p>
                  </div>
                  <AnimatedProgress
                    value={92}
                    size="sm"
                    color="success"
                    label="ATS field mapping"
                    isReducedMotion={isReducedMotion}
                  />
                  <ul className="space-y-1.5 border-t border-border pt-2.5 text-[11px]">
                    <li className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Contact &amp; work links</span>
                      <span className="font-mono text-green-600 dark:text-green-400">Career profile</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Tailored resume PDF</span>
                      <span className="font-mono text-green-600 dark:text-green-400">Ready to attach</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Work authorization</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">Paused for you</span>
                    </li>
                  </ul>
                </div>
                <p className="text-xs text-muted-foreground">
                  Sensitive questions and file attachments stay in your hands. Nothing is submitted
                  silently.
                </p>
              </CardContent>
            </Card>
          </StaggerItem>

          {/* Card 3: Deterministic Grounding & Zero Fabrication */}
          <StaggerItem className="lg:col-span-5">
            <Card className="showcase-card-hover h-full">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-brand-400" aria-hidden="true" />
                  <CardTitle className="text-base">Grounded tailoring, zero fiction</CardTitle>
                </div>
                <CardDescription>
                  RoleSpec validates every tailored resume claim against your Career Profile. AI is
                  completely optional for editing, importing, and tracking.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {[
                  { label: "Master resume stays job-independent", status: "Protected" },
                  { label: "Every bullet maps to verified evidence", status: "Checked" },
                  { label: "PDF/DOCX import works without AI", status: "Offline" },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs"
                  >
                    <span className="flex items-center gap-2 text-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-green-500" aria-hidden="true" />
                      {row.label}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {row.status}
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </StaggerItem>

          {/* Card 4: Local-first privacy architecture */}
          <StaggerItem className="lg:col-span-7">
            <Card className="showcase-card-hover h-full">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-brand-400" aria-hidden="true" />
                    <CardTitle className="text-base">Single-owner &amp; local-first by default</CardTitle>
                  </div>
                  <Badge variant="success" size="sm">
                    Zero telemetry
                  </Badge>
                </div>
                <CardDescription>
                  No account registration, no cloud lock-in, and no subscription paywall. The Windows
                  installer bundles PostgreSQL 17 privately on first boot.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  {
                    icon: Database,
                    title: "Bundled PostgreSQL",
                    body: "Stored in your local user folder with full JSON backup and export.",
                  },
                  {
                    icon: KeyRound,
                    title: "Encrypted keys",
                    body: "API keys stay encrypted at rest on your disk and talk directly to providers.",
                  },
                  {
                    icon: WifiOff,
                    title: "Offline capable",
                    body: "Write resumes, rank saved roles, and manage interviews without network access.",
                  },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={item.title}
                      className="rounded-lg border border-border bg-background/70 p-3"
                    >
                      <Icon className="h-4 w-4 text-brand-400" aria-hidden="true" />
                      <p className="mt-2 text-xs font-semibold text-foreground">{item.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                  )
                })}
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground sm:col-span-3">
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden="true" />
                  <span>
                    Data path stays yours across desktop updates, or self-host via Docker Compose on
                    macOS and Linux.
                  </span>
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        </StaggerGroup>
      </div>
    </section>
  )
}
