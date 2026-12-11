"use client"

import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Check } from "lucide-react"
import { cn } from "@/shared/lib/utils"

export interface TaskTabItem {
  id: string
  label: string
  /** Optional completion indicator (renders a subtle check or hollow dot). */
  complete?: boolean | null
}

/** Keeps form drafts mounted while exposing one task at a time. Hash links reveal their panel. */
export function TaskTabs({
  label,
  items,
  defaultId,
  variant = "underline",
  children,
}: {
  label: string
  items: TaskTabItem[]
  /** Tab shown on first render. A matching URL hash still takes precedence. */
  defaultId?: string
  /** `underline` for primary page sections, `pills` for nested sub-views. */
  variant?: "underline" | "pills"
  children: ReactNode
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const initialIndex = defaultId ? items.findIndex((item) => item.id === defaultId) : -1
  const [active, setActive] = useState(initialIndex >= 0 ? initialIndex : 0)
  const panels = Children.toArray(children)
  useEffect(() => {
    let frame = 0
    function reveal(targetId: string) {
      const target = document.getElementById(targetId)
      const index = items.findIndex((_, i) => {
        const panel = root.current?.querySelector(`:scope > [data-task-panel="${i}"]`)
        return panel?.contains(target) || items[i].id === targetId
      })
      if (index < 0) return false
      setActive(index)
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (target?.isConnected) target.scrollIntoView?.({ block: "start" })
      })
      return true
    }
    function fragment(hash: string) {
      try { return decodeURIComponent(hash.slice(1)) } catch { return "" }
    }
    const onHash = () => reveal(fragment(window.location.hash))
    function onClick(event: MouseEvent) {
      if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      const anchor = (event.target as Element).closest?.('a[href*="#"]')
      if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== location.origin || anchor.pathname !== location.pathname || anchor.search !== location.search) return
      if (reveal(fragment(anchor.hash))) {
        event.preventDefault()
        if (location.hash !== anchor.hash) history.pushState(null, "", anchor.hash)
      }
    }
    onHash()
    window.addEventListener("hashchange", onHash)
    window.addEventListener("popstate", onHash)
    document.addEventListener("click", onClick)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("hashchange", onHash)
      window.removeEventListener("popstate", onHash)
      document.removeEventListener("click", onClick)
    }
  }, [items])
  return (
    <div ref={root} className="min-w-0 space-y-5">
      <div
        role="tablist"
        aria-label={label}
        className={cn(
          variant === "pills"
            ? "inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1"
            : "flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar border-b border-border"
        )}
      >
        {items.map((item, index) => {
          const isSelected = active === index
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`${id}-tab-${index}`}
              aria-selected={isSelected}
              aria-controls={`${id}-panel-${index}`}
              tabIndex={isSelected ? 0 : -1}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                variant === "pills"
                  ? cn(
                      "min-h-9 rounded-md px-3 py-1.5",
                      isSelected
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )
                  : cn(
                      "-mb-px min-h-10 border-b-2 px-3 py-2",
                      isSelected
                        ? "border-brand-500 text-foreground"
                        : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                    )
              )}
              onClick={() => {
                setActive(index)
                history.pushState(null, "", `#${item.id}`)
              }}
              onKeyDown={(event) => {
                const next =
                  event.key === "ArrowRight"
                    ? (index + 1) % items.length
                    : event.key === "ArrowLeft"
                      ? (index + items.length - 1) % items.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? items.length - 1
                          : -1
                if (next < 0) return
                event.preventDefault()
                setActive(next)
                history.pushState(null, "", `#${items[next].id}`)
                document.getElementById(`${id}-tab-${next}`)?.focus()
                document.getElementById(`${id}-tab-${next}`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
              }}
            >
              {typeof item.complete === "boolean" && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border",
                    item.complete
                      ? "border-green-600/40 bg-green-600/15 text-green-600 dark:border-green-500/40 dark:bg-green-500/15 dark:text-green-400"
                      : "border-border/80 bg-transparent"
                  )}
                >
                  {item.complete && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                </span>
              )}
              {item.label}
            </button>
          )
        })}
      </div>
      {panels.map((panel, index) => (
        <div
          key={items[index].id}
          data-task-panel={index}
          id={`${id}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`}
          hidden={active !== index}
          tabIndex={0}
          className="min-w-0 space-y-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {panel}
        </div>
      ))}
    </div>
  )
}
