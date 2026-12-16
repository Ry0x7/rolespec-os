import React, { useId } from "react"
import { motion } from "framer-motion"
import {
  BellRing,
  Briefcase,
  CalendarCheck,
  FileText,
  Handshake,
  Heart,
  IdCard,
  LayoutDashboard,
  LayoutPanelTop,
  ListChecks,
  PanelLeftClose,
  Search,
  Settings,
  Telescope,
  UserRoundCheck,
} from "lucide-react"
import { LogoMark } from "@/features/marketing/components/logo-mark"
import { Badge } from "@/shared/ui/badge"
import { SegmentedControl } from "@/shared/ui/segmented-control"
import { cn } from "@/shared/lib/utils"
import { SPRING_PILL } from "./motion-primitives"
import type { AppRouteId, WorkflowModeValue } from "../data/walkthrough-data"

interface SidebarItem {
  id: AppRouteId | "profile" | "linkedin" | "saved" | "planner"
  label: string
  icon: React.ComponentType<{ className?: string }>
  interactiveRoute?: AppRouteId
}

const SIDEBAR_GROUPS: Array<{ label: string | null; items: SidebarItem[] }> = [
  {
    label: null,
    items: [
      { id: "home", label: "Home", icon: LayoutDashboard, interactiveRoute: "home" },
      { id: "review", label: "Needs review", icon: ListChecks, interactiveRoute: "review" },
    ],
  },
  {
    label: "Career",
    items: [
      { id: "profile", label: "Career profile", icon: UserRoundCheck },
      { id: "resumes", label: "My resumes", icon: FileText, interactiveRoute: "resumes" },
      { id: "linkedin", label: "LinkedIn", icon: IdCard },
    ],
  },
  {
    label: "Opportunities",
    items: [
      { id: "discover", label: "Find jobs", icon: Telescope, interactiveRoute: "discover" },
      { id: "clients", label: "Find clients", icon: Handshake, interactiveRoute: "clients" },
      { id: "saved", label: "Saved jobs", icon: Briefcase },
    ],
  },
  {
    label: "Activity",
    items: [
      { id: "planner", label: "Daily plan", icon: CalendarCheck },
      { id: "board", label: "Application board", icon: LayoutPanelTop, interactiveRoute: "board" },
    ],
  },
]

const MODE_OPTIONS: Array<{ value: WorkflowModeValue; label: string }> = [
  { value: "MANUAL", label: "Manual" },
  { value: "AGENT_ASSISTED", label: "Agent-assisted" },
  { value: "AUTONOMOUS", label: "Full AI" },
]

export interface AppFrameProps {
  activeRoute: AppRouteId
  title: string
  breadcrumb?: string
  mode: WorkflowModeValue
  onModeChange?: (mode: WorkflowModeValue) => void
  onRouteSelect?: (route: AppRouteId) => void
  enabledRoutes?: AppRouteId[]
  reviewCount?: number
  ariaLabel: string
  children: React.ReactNode
}

/**
 * Authentic RoleSpec OS desktop shell built directly from the shared UI
 * primitives (`LogoMark`, `SegmentedControl`, `Badge`, Lucide icons) and exact
 * sidebar hierarchy from `src/config/navigation.ts`.
 */
export function AppFrame({
  activeRoute,
  title,
  breadcrumb,
  mode,
  onModeChange,
  onRouteSelect,
  enabledRoutes,
  reviewCount = 0,
  ariaLabel,
  children,
}: AppFrameProps) {
  const frameId = useId()
  const pillLayoutId = `app-frame-active-${frameId}`

  const canClickRoute = (route?: AppRouteId): route is AppRouteId => {
    if (!route || !onRouteSelect) return false
    if (!enabledRoutes) return true
    return enabledRoutes.includes(route)
  }

  return (
    <div
      className="app-window-frame flex min-w-0 overflow-hidden text-left"
      role="region"
      aria-label={ariaLabel}
    >
      {/* Desktop sidebar rail matching src/shared/components/sidebar.tsx */}
      <aside
        aria-label="Workspace navigation preview"
        className="hidden w-[196px] shrink-0 flex-col border-r border-border bg-sidebar lg:flex"
      >
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3.5">
          <LogoMark className="h-5 w-5" />
          <span className="text-xs font-bold tracking-tight text-foreground">RoleSpec</span>
          <PanelLeftClose className="ml-auto h-3.5 w-3.5 text-muted-foreground/70" aria-hidden="true" />
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-2.5 py-3">
          {SIDEBAR_GROUPS.map((group, idx) => (
            <div
              key={group.label ?? `top-${idx}`}
              className={cn("space-y-0.5", idx > 0 && "border-t border-border/70 pt-3")}
            >
              {group.label ? (
                <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </p>
              ) : null}
              {group.items.map((item) => {
                const Icon = item.icon
                const active = item.id === activeRoute
                const clickable = canClickRoute(item.interactiveRoute)
                const content = (
                  <>
                    {active ? (
                      <motion.span
                        layoutId={pillLayoutId}
                        aria-hidden="true"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-lg bg-muted"
                      />
                    ) : null}
                    <Icon
                      className={cn(
                        "relative z-10 h-3.5 w-3.5 shrink-0",
                        active ? "text-foreground" : "text-muted-foreground",
                      )}
                      aria-hidden="true"
                    />
                    <span className="relative z-10 truncate">{item.label}</span>
                    {item.id === "review" && reviewCount > 0 ? (
                      <Badge variant="warning" size="sm" className="relative z-10 ml-auto px-1.5 text-[10px]">
                        {reviewCount}
                      </Badge>
                    ) : null}
                  </>
                )

                const baseClasses = cn(
                  "relative flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs transition-[color,transform] duration-150",
                  active
                    ? "font-medium text-foreground"
                    : clickable
                      ? "text-muted-foreground hover:bg-muted/60 hover:text-foreground active:scale-[0.98]"
                      : "text-muted-foreground/65",
                )

                if (clickable && item.interactiveRoute) {
                  const target = item.interactiveRoute
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onRouteSelect?.(target)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        baseClasses,
                        "text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      )}
                    >
                      {content}
                    </button>
                  )
                }

                return (
                  <div key={item.id} className={baseClasses} aria-hidden="true">
                    {content}
                  </div>
                )
              })}
            </div>
          ))}
        </div>

        <div className="shrink-0 space-y-1 border-t border-border px-2.5 py-2.5 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-1.5 px-2 pb-1 text-[10px] text-muted-foreground/80">
            <span>Press</span>
            <kbd className="rounded border border-border bg-muted px-1 font-mono text-[9px] text-foreground">
              ⌘K
            </kbd>
            <span>quick actions</span>
          </div>
          <div className="flex items-center gap-2 rounded-md px-2 py-1">
            <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Support RoleSpec</span>
          </div>
          <div className="flex items-center gap-2 rounded-md px-2 py-1">
            <Settings className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Settings</span>
          </div>
        </div>
      </aside>

      {/* Main app content area */}
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        {/* Merged top bar matching src/shared/components/header.tsx */}
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border bg-card/60 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <LogoMark className="h-5 w-5 lg:hidden" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold leading-tight text-foreground">{title}</p>
              {breadcrumb ? (
                <p className="truncate text-[11px] text-muted-foreground">{breadcrumb}</p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onModeChange ? (
              <div className="hidden sm:block">
                <SegmentedControl
                  value={mode}
                  onChange={onModeChange}
                  options={MODE_OPTIONS}
                  label="Preparation mode"
                  size="sm"
                  className="p-0.5 [&>button]:h-7 [&>button]:px-2.5 [&>button]:text-[11px]"
                />
              </div>
            ) : (
              <Badge variant="neutral" size="sm" className="hidden sm:inline-flex">
                {MODE_OPTIONS.find((item) => item.value === mode)?.label}
              </Badge>
            )}

            <div className="hidden items-center gap-1.5 md:flex">
              <span
                className="relative inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground"
                aria-hidden="true"
              >
                <BellRing className="h-3.5 w-3.5" />
                {reviewCount > 0 ? (
                  <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500" />
                ) : null}
              </span>
              <span
                className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-muted/70 px-2 text-[11px] text-muted-foreground"
                aria-hidden="true"
              >
                <Search className="h-3 w-3" />
                <span className="hidden xl:inline">Quick actions</span>
                <kbd className="rounded border border-border bg-background px-1 font-mono text-[9px] text-foreground">
                  ⌘K
                </kbd>
              </span>
              <span
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-muted text-[11px] font-semibold text-foreground"
                aria-hidden="true"
              >
                A
              </span>
            </div>
          </div>
        </div>

        {/* Workspace body */}
        <div className="min-w-0 flex-1 p-4 sm:p-5">{children}</div>
      </div>
    </div>
  )
}
