import React, { useEffect, useState } from "react"
import { version } from "../../../package.json"

const STORAGE_KEY = "rolespec-support-card"
const DAY_MS = 86_400_000
const DWELL_MS = 25_000 // shown after this long on the page...
const ENGAGED_MS = 8_000 // ...or this long after the first scroll, click or key press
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
    return !!pref.never || (pref.until ?? 0) > Date.now()
  } catch {
    return false
  }
}

function remember(pref: Pref) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pref))
  } catch {
    // Private mode: the card simply comes back next visit.
  }
}

/**
 * A quiet, dismissible support card in the bottom-right corner. It never
 * blocks the page or takes focus, appears once per snooze window, and stays
 * away for good after "Don't show again".
 */
export function SupportCard() {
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
    <aside className="support-card" aria-label="Support RoleSpec OS">
      <p className="support-card-title">Enjoying RoleSpec OS?</p>
      <p className="support-card-copy">
        It is free for personal use and built by one person. If it helped your search, you can chip in. Nothing is locked behind it.
      </p>
      <div className="support-card-links">
        <a className="support-card-link" href={SPONSORS_URL} target="_blank" rel="noreferrer" onClick={() => snooze(SNOOZE_DAYS.supported)}>
          GitHub Sponsors
        </a>
        <a className="support-card-link" href={KOFI_URL} target="_blank" rel="noreferrer" onClick={() => snooze(SNOOZE_DAYS.supported)}>
          Ko-fi
        </a>
      </div>
      <div className="support-card-foot">
        <span>v{version}</span>
        <button type="button" className="support-card-btn" onClick={() => snooze(SNOOZE_DAYS.later)}>
          Maybe later
        </button>
        <button type="button" className="support-card-btn" onClick={() => close({ never: true })}>
          Don&apos;t show again
        </button>
      </div>
    </aside>
  )
}
