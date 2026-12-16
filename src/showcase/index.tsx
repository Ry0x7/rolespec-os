import React, { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { MotionConfig, motion, useScroll, useTransform } from "framer-motion"
import { ArrowDownRight, Database, Download, Lock, WifiOff } from "lucide-react"
import { version } from "../../package.json"
import { Badge } from "@/shared/ui/badge"
import { buttonVariants } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"

import { ShowcaseNav } from "./components/showcase-nav"
import { HeroAppPreview } from "./components/hero-app-preview"
import { InteractiveWalkthrough } from "./components/interactive-walkthrough"
import { FeatureBento } from "./components/feature-bento"
import { BeyondJobs } from "./components/beyond-jobs"
import { ModelMatrix } from "./components/model-matrix"
import { QuickstartTabs } from "./components/quickstart-tabs"
import { Faq } from "./components/faq"
import { ShowcaseFooter } from "./components/showcase-footer"
import { SupportCard } from "./components/support-card"
import { EASE_OUT, ScrollDepthFrame } from "./components/motion-primitives"

const RELEASES_URL = "https://github.com/Ry0x7/rolespec-os/releases/latest"

export function ShowcaseApp() {
  const [isReducedMotion, setIsReducedMotion] = useState<boolean>(() => {
    if (typeof window === "undefined") return false
    const stored = localStorage.getItem("rolespec-motion")
    if (stored === "reduced") return true
    if (stored === "full") return false
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
  })

  useEffect(() => {
    const root = document.documentElement
    if (isReducedMotion) {
      root.classList.add("reduce-motion")
      root.classList.remove("motion-full")
    } else {
      root.classList.add("motion-full")
      root.classList.remove("reduce-motion")
    }
  }, [isReducedMotion])

  const heroRef = useRef<HTMLElement>(null)
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  })
  const heroCopyY = useTransform(heroScrollProgress, [0, 1], [0, -24])

  const intro = <T,>(from: T) => (isReducedMotion ? (false as const) : from)

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark"
    const stored = localStorage.getItem("rolespec-theme")
    if (stored === "dark" || stored === "light") return stored
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  })

  useEffect(() => {
    const root = document.documentElement
    root.setAttribute("data-theme", theme)
    root.classList.toggle("dark", theme === "dark")
    root.classList.toggle("light", theme === "light")
    localStorage.setItem("rolespec-theme", theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff")
  }, [theme])

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"))

  const toggleMotion = () => {
    setIsReducedMotion((prev) => {
      const next = !prev
      localStorage.setItem("rolespec-motion", next ? "reduced" : "full")
      return next
    })
  }

  return (
    <MotionConfig reducedMotion={isReducedMotion ? "always" : "never"}>
      <div className="relative min-h-screen bg-background text-foreground">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>

        <ShowcaseNav
          isReducedMotion={isReducedMotion}
          onToggleMotion={toggleMotion}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <main id="main-content" className="overflow-x-clip">
          {/* HERO: crisp desktop-software positioning, zero abstract 3D particles */}
          <section
            ref={heroRef}
            aria-labelledby="hero-heading"
            className="hero-ambient-surface relative border-b border-border/70 pb-16 pt-14 sm:pb-20 sm:pt-20"
          >
            <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
              <motion.div
                style={isReducedMotion ? undefined : { y: heroCopyY }}
                className="mx-auto max-w-3xl text-center"
              >
                <motion.div
                  initial={intro({ opacity: 0, y: 12 })}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, ease: EASE_OUT }}
                  className="mb-5 flex justify-center"
                >
                  <Badge variant="brand" size="md" className="gap-2 rounded-full px-3 py-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-400" aria-hidden="true" />
                    <span>Desktop workspace v{version} · Windows &amp; self-hosted</span>
                  </Badge>
                </motion.div>

                <motion.h1
                  id="hero-heading"
                  initial={intro({ opacity: 0, y: 16 })}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  className="text-balance text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-foreground sm:text-6xl"
                >
                  Your job search,
                  <br />
                  in one private place.
                </motion.h1>

                <motion.p
                  initial={intro({ opacity: 0, y: 16 })}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.06, ease: EASE_OUT }}
                  className="mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed text-muted-foreground sm:text-lg"
                >
                  Rank jobs with explainable evidence, tailor your resume with live ATS scoring,
                  find freelance clients, and track every application on your own machine.
                </motion.p>

                <motion.div
                  initial={intro({ opacity: 0, y: 14 })}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.12, ease: EASE_OUT }}
                  className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
                >
                  <a
                    href={RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(buttonVariants({ variant: "default", size: "lg" }), "w-full sm:w-auto")}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download for Windows
                  </a>
                  <a
                    href="#pipeline"
                    className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}
                  >
                    Try interactive walkthrough
                    <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
                  </a>
                </motion.div>

                <motion.ul
                  initial={intro({ opacity: 0 })}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4, delay: 0.18 }}
                  aria-label="Core privacy guarantees"
                  className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground"
                >
                  <li className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Free for personal use
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Runs offline
                  </li>
                  <li className="inline-flex items-center gap-1.5">
                    <Database className="h-3.5 w-3.5" aria-hidden="true" />
                    Zero telemetry
                  </li>
                </motion.ul>
              </motion.div>

              <motion.div
                initial={intro({ opacity: 0, y: 20 })}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.2, ease: EASE_OUT }}
                className="mx-auto mt-12 max-w-5xl"
              >
                <ScrollDepthFrame isReducedMotion={isReducedMotion} variant="hero">
                  <HeroAppPreview isReducedMotion={isReducedMotion} />
                </ScrollDepthFrame>
                <p className="mt-3 text-center text-xs text-muted-foreground">
                  Interactive preview of the RoleSpec OS workspace. Switch preparation modes in the
                  toolbar, inspect a ranked role, or toggle to the pipeline board.
                </p>
              </motion.div>
            </div>
          </section>

          <InteractiveWalkthrough isReducedMotion={isReducedMotion} />
          <FeatureBento isReducedMotion={isReducedMotion} />
          <BeyondJobs isReducedMotion={isReducedMotion} />
          <ModelMatrix />
          <QuickstartTabs isReducedMotion={isReducedMotion} />
          <Faq isReducedMotion={isReducedMotion} />
        </main>

        <ShowcaseFooter isReducedMotion={isReducedMotion} onToggleMotion={toggleMotion} />
        <SupportCard isReducedMotion={isReducedMotion} />
      </div>
    </MotionConfig>
  )
}

const rootElement = document.getElementById("root")
if (rootElement) {
  createRoot(rootElement).render(<ShowcaseApp />)
}
