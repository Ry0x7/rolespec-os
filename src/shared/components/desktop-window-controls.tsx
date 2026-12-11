"use client"

import { useCallback, useEffect, useState, useSyncExternalStore, type MouseEvent } from "react"
import { Copy, Minus, Square, X } from "lucide-react"
import { LogoMark } from "@/features/marketing/components/logo-mark"
import { cn } from "@/shared/lib/utils"

interface TauriWindowHandle {
  minimize: () => Promise<void>
  toggleMaximize: () => Promise<void>
  close: () => Promise<void>
  startDragging: () => Promise<void>
  isMaximized: () => Promise<boolean>
}

interface TauriGlobal {
  window?: {
    getCurrentWindow?: () => TauriWindowHandle
  }
}

function getTauriWindow(): TauriWindowHandle | null {
  if (typeof window === "undefined") return null
  const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__
  return tauri?.window?.getCurrentWindow?.() ?? null
}

function subscribeNoop(): () => void {
  return () => {}
}

/** True only inside the Tauri desktop shell (after hydration, SSR-safe). */
export function useIsDesktopWindow(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => getTauriWindow() !== null,
    () => false
  )
}

const INTERACTIVE_SELECTOR =
  "a, button, input, select, textarea, label, summary, [role='button'], [role='menuitem'], [role='tab'], [data-no-drag]"

/**
 * Mouse-down handler for merged title bar / brand header regions. Starts a
 * native OS window drag on bare header space, or toggles maximize on double
 * click — ignoring interactive controls inside the bar.
 */
export function startDesktopWindowDrag(event: MouseEvent<HTMLElement>) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement | null
  if (target?.closest(INTERACTIVE_SELECTOR)) return

  const win = getTauriWindow()
  if (!win) return

  if (event.detail >= 2) {
    void win.toggleMaximize().catch(() => {})
    return
  }

  void win.startDragging().catch(() => {})
}

/**
 * Native-style Minimize / Maximize-Restore / Close controls rendered flush on
 * the right edge of the merged title bar when running in the Tauri desktop app.
 * Renders nothing in ordinary web browsers.
 */
export function DesktopWindowControls({ className }: { className?: string }) {
  const isDesktop = useIsDesktopWindow()
  const [maximized, setMaximized] = useState(false)

  const syncMaximized = useCallback(() => {
    const win = getTauriWindow()
    if (!win) return
    void win
      .isMaximized()
      .then((value) => setMaximized(value))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!isDesktop) return
    syncMaximized()
    window.addEventListener("resize", syncMaximized)
    return () => window.removeEventListener("resize", syncMaximized)
  }, [isDesktop, syncMaximized])

  if (!isDesktop) return null

  return (
    <div
      data-no-drag
      className={cn("flex shrink-0 items-center", className)}
      role="group"
      aria-label="Window controls"
    >
      <button
        type="button"
        aria-label="Minimize window"
        title="Minimize"
        onClick={() => void getTauriWindow()?.minimize().catch(() => {})}
        className="flex h-10 w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={maximized ? "Restore window" : "Maximize window"}
        title={maximized ? "Restore" : "Maximize"}
        onClick={() =>
          void getTauriWindow()
            ?.toggleMaximize()
            .then(syncMaximized)
            .catch(() => {})
        }
        className="flex h-10 w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {maximized ? (
          <Copy className="h-3.5 w-3.5 -scale-x-100" aria-hidden="true" />
        ) : (
          <Square className="h-3 w-3" aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        aria-label="Close window"
        title="Close"
        onClick={() => void getTauriWindow()?.close().catch(() => {})}
        className="flex h-10 w-11 items-center justify-center text-muted-foreground transition-colors hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Slim top drag bar + window controls for full-screen routes outside the app
 * shell (Onboarding, Unlock) so the borderless Tauri window is always movable
 * and closable. Renders nothing in normal browsers.
 */
export function DesktopTitleBarOverlay({ title = "RoleSpec OS" }: { title?: string }) {
  const isDesktop = useIsDesktopWindow()
  if (!isDesktop) return null

  return (
    <div
      data-tauri-drag-region
      onMouseDown={startDesktopWindowDrag}
      className="fixed inset-x-0 top-0 z-[var(--z-overlay)] flex h-10 select-none items-center justify-between border-b border-border/50 bg-background/75 pl-3 backdrop-blur-xl"
    >
      <div className="pointer-events-none flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <LogoMark className="h-4 w-4" />
        <span>{title}</span>
      </div>
      <DesktopWindowControls />
    </div>
  )
}
