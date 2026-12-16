import React, { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Heart } from "lucide-react"
import { version } from "../../../package.json"
import { buttonVariants } from "@/shared/ui/button"
import { cn } from "@/shared/lib/utils"
import { EASE_OUT } from "./motion-primitives"

const STORAGE_KEY = "rolespec-support-card"
const DAY_MS = 86_400_000
const DWELL_MS = 25_000
const ENGAGED_MS = 8_000
const SNOOZE_DAYS = { later: 7, supported: 30 }

const SPONSORS_URL = "https://github.com/sponsors/Ry0x7"
const KOFI_URL = "https://ko-fi.com/ry0x7"

interface Pref {
  never?: boolean
  until?: number
}

function suppressed(): boolean {
  try {
    const pref = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Pref
    return Boolean(pref.never) || (pref.until ?? 0) > Date.now()
  } catch {
    return false
  }
}

function remember(pref: Pref) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
  } catch {
    // Private browsing mode: card falls back to appearing next visit.
  }
}

/**
 * Quiet, dismissible bottom-right support card. Appears after 25s dwell or 8s
 * after engagement, offers both GitHub Sponsors and Ko-fi alongside the app
 * version, snoozes for 7 days on "Maybe later", 30 days after clicking a
 * support link, and stays permanently hidden on "Don't show again".
 */
export function SupportCard({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (suppressed()) return
    const timers: number[] = []
    const show = () => {
      cleanup()
      setVisible(true)
    }
    const engage = () => {
      window.removeEventListener("scroll", engage)
      window.removeEventListener("pointerdown", engage)
      window.removeEventListener("keydown", engage)
      timers.push(window.setTimeout(show, ENGAGED_MS))
    }
    const cleanup = () => {
      timers.forEach(window.clearTimeout)
      window.removeEventListener("scroll", engage)
      window.removeEventListener("pointerdown", engage)
      window.removeEventListener("keydown", engage)
    }
    timers.push(window.setTimeout(show, DWELL_MS))
    window.addEventListener("scroll", engage, { passive: true })
    window.addEventListener("pointerdown", engage, { passive: true })
    window.addEventListener("keydown", engage)
    return cleanup
  }, [])

  if (!visible) return null

  const close = (pref: Pref) => {
    remember(pref)
    setVisible(false)
  }
  const snooze = (days: number) => close({ until: Date.now() + days * DAY_MS })

  return (
    <motion.aside
      initial={isReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: isReducedMotion ? 0 : 0.24, ease: EASE_OUT }}
      className="support-card"
      aria-label="Support RoleSpec OS"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Heart className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
          Enjoying RoleSpec OS?
        </p>
        <span className="font-mono text-[11px] text-muted-foreground">v{version}</span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
        Free for personal use and built independently. If it helped your search, you can chip in.
        Nothing is locked behind it.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          href={SPONSORS_URL}
          target="_blank"
          rel="noreferrer"
          onClick={() => snooze(SNOOZE_DAYS.supported)}
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "min-h-11 w-full text-xs",
          )}
        >
          GitHub Sponsors
        </a>
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noreferrer"
          onClick={() => snooze(SNOOZE_DAYS.supported)}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "min-h-11 w-full text-xs",
          )}
        >
          Ko-fi
        </a>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-border pt-2">
        <button
          type="button"
          onClick={() => snooze(SNOOZE_DAYS.later)}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Maybe later
        </button>
        <button
          type="button"
          onClick={() => close({ never: true })}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Don&apos;t show again
        </button>
      </div>
    </motion.aside>
  )
}
