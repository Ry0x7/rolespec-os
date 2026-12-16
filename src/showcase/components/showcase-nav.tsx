import React, { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { Download, ExternalLink, Heart, Menu, Moon, Sun, X } from "lucide-react"
import { version } from "../../../package.json"
import { LogoMark } from "@/features/marketing/components/logo-mark"
import { buttonVariants } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"
import { EASE_OUT, SPRING_PILL, ScrollProgressBar } from "./motion-primitives"

interface ShowcaseNavProps {
  isReducedMotion: boolean
  onToggleMotion: () => void
  theme: "light" | "dark"
  onToggleTheme: () => void
}

const NAV_LINKS = [
  { href: "#pipeline", label: "Interactive demo" },
  { href: "#features", label: "Features" },
  { href: "#models", label: "AI models" },
  { href: "#faq", label: "FAQ" },
] as const

const RELEASES_URL = "https://github.com/Ry0x7/rolespec-os/releases/latest"
const SPONSORS_URL = "https://github.com/sponsors/Ry0x7"
const KOFI_URL = "https://ko-fi.com/ry0x7"

/**
 * Slim, uncluttered top navigation bar: brand mark, 4 core links, a quiet
 * Support popover (GitHub Sponsors + Ko-fi), theme switcher, and one primary
 * Download CTA. Secondary links and motion controls live in the footer and
 * mobile drawer so desktop never crowds or wraps.
 */
export function ShowcaseNav({
  isReducedMotion,
  onToggleMotion,
  theme,
  onToggleTheme,
}: ShowcaseNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [activeHref, setActiveHref] = useState<string | null>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const supportRef = useRef<HTMLDivElement>(null)
  const wasMobileOpen = useRef(false)

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 12)
      if (y < 140) setActiveHref(null)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.IntersectionObserver !== "function") return
    const ids = NAV_LINKS.map((item) => item.href.slice(1))
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (!elements.length) return

    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        if (window.scrollY < 140) {
          setActiveHref(null)
          return
        }
        const match = ids.find((id) => visible.has(id))
        if (match) setActiveHref(`#${match}`)
      },
      { rootMargin: "-24% 0px -55% 0px", threshold: 0 },
    )

    for (const el of elements) observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!mobileOpen && !supportOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false)
        setSupportOpen(false)
      }
    }
    function onPointerDown(event: MouseEvent) {
      if (supportOpen && supportRef.current && !supportRef.current.contains(event.target as Node)) {
        setSupportOpen(false)
      }
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onPointerDown)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onPointerDown)
    }
  }, [mobileOpen, supportOpen])

  useEffect(() => {
    if (!mobileOpen && wasMobileOpen.current) {
      menuTriggerRef.current?.focus()
    }
    wasMobileOpen.current = mobileOpen
  }, [mobileOpen])

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-[border-color,box-shadow] duration-200",
        scrolled ? "border-border shadow-md" : "border-border/70",
      )}
      style={{
        background: "var(--nav-bg)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
      }}
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a
          href="#"
          aria-label="RoleSpec OS home"
          className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-lg text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogoMark className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight">RoleSpec OS</span>
        </a>

        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => {
            const active = activeHref === link.href
            return (
              <a
                key={link.href}
                href={link.href}
                className={cn(
                  "relative rounded-md px-1 py-1 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {link.label}
                {active && !isReducedMotion ? (
                  <motion.span
                    layoutId="showcase-nav-active"
                    aria-hidden="true"
                    transition={SPRING_PILL}
                    className="absolute inset-x-1 -bottom-0.5 h-[2px] rounded-full bg-brand-500"
                  />
                ) : active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-1 -bottom-0.5 h-[2px] rounded-full bg-brand-500"
                  />
                ) : null}
              </a>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div ref={supportRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setSupportOpen((prev) => !prev)}
              aria-expanded={supportOpen}
              aria-haspopup="menu"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "gap-1.5 text-xs text-muted-foreground hover:text-foreground",
              )}
            >
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Support</span>
            </button>

            <AnimatePresence>
              {supportOpen ? (
                <motion.div
                  role="menu"
                  aria-label="Support RoleSpec OS"
                  initial={isReducedMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: isReducedMotion ? 0 : 0.16, ease: EASE_OUT }}
                  style={{ transformOrigin: "top right" }}
                  className="absolute right-0 top-10 z-50 w-64 rounded-xl border border-border bg-card p-3 shadow-lg"
                >
                  <p className="text-xs font-semibold text-foreground">Support RoleSpec OS</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Free for personal use and built independently. Nothing is behind a paywall.
                  </p>
                  <div className="mt-3 flex flex-col gap-1.5">
                    <a
                      role="menuitem"
                      href={SPONSORS_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setSupportOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full justify-between text-xs",
                      )}
                    >
                      <span>GitHub Sponsors</span>
                      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    </a>
                    <a
                      role="menuitem"
                      href={KOFI_URL}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setSupportOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full justify-between text-xs",
                      )}
                    >
                      <span>Support on Ko-fi</span>
                      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="mt-2.5 border-t border-border pt-2 font-mono text-[11px] text-muted-foreground">
                    RoleSpec OS v{version}
                  </p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light appearance" : "Switch to dark appearance"}
            aria-pressed={theme === "dark"}
            title={theme === "dark" ? "Switch to light appearance" : "Switch to dark appearance"}
            className="hidden h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "h-9 shrink-0 gap-1.5 max-sm:min-h-9 max-sm:px-3",
            )}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download</span>
          </a>

          <button
            ref={menuTriggerRef}
            type="button"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="showcase-mobile-menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.nav
            id="showcase-mobile-menu"
            aria-label="Mobile"
            initial={isReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
            className="overflow-hidden border-t border-border bg-background md:hidden"
          >
            <ul className="mx-auto w-full max-w-6xl space-y-1 px-4 py-3 sm:px-6">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-foreground hover:bg-muted"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="border-t border-border pt-2">
                <a
                  href={SPONSORS_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 items-center justify-between rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <span>GitHub Sponsors</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={KOFI_URL}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 items-center justify-between rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <span>Support on Ko-fi</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </li>
              <li className="border-t border-border pt-2">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-sm text-foreground hover:bg-muted"
                >
                  <span>Dark appearance</span>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {theme === "dark" ? "On" : "Off"}
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onToggleMotion}
                  className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-sm text-foreground hover:bg-muted"
                >
                  <span>Reduce motion</span>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {isReducedMotion ? "On" : "Off"}
                  </span>
                </button>
              </li>
            </ul>
          </motion.nav>
        ) : null}
      </AnimatePresence>

      <ScrollProgressBar isReducedMotion={isReducedMotion} />
    </header>
  )
}
