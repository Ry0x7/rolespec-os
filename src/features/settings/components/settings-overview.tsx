"use client"

import Link from "next/link"
import {
  Activity,
  ArrowUpRight,
  Compass,
  Database,
  KeyRound,
  Palette,
  SlidersHorizontal,
  Sparkles,
  User,
} from "lucide-react"

import { Badge } from "@/shared/ui/badge"
import { Button, buttonVariants } from "@/shared/ui/button"
import {
  Card,
  CardDescription,
  CardTitle,
} from "@/shared/ui/card"
import { cn } from "@/shared/lib/utils"

interface OverviewItem {
  label: string
  href: string
  description: string
  icon: React.ComponentType<{ className?: string }>
}

interface OverviewGroup {
  label: string
  description: string
  items: OverviewItem[]
}

const GROUPS: OverviewGroup[] = [
  {
    label: "Account & workspace",
    description: "Your details, job search defaults, and how the app looks.",
    items: [
      {
        label: "Profile",
        href: "/settings/profile",
        description: "Your name, email and the contact details employers see.",
        icon: User,
      },
      {
        label: "Job preferences",
        href: "/settings/preferences",
        description: "Daily goals, salary currency, desktop updates and AI instructions.",
        icon: SlidersHorizontal,
      },
      {
        label: "Appearance",
        href: "/settings/appearance",
        description: "Light or dark mode, colour theme, motion and notification sound.",
        icon: Palette,
      },
    ],
  },
  {
    label: "AI & connections",
    description: "Connect free CLIs, subscriptions, API keys, local models, or the browser extension.",
    items: [
      {
        label: "AI model",
        href: "/settings/ai",
        description: "Install CLIs with one click, connect an API key, or run local models.",
        icon: Sparkles,
      },
      {
        label: "AI by task",
        href: "/settings/ai-stages",
        description: "Pick a different model for research, writing or checking.",
        icon: SlidersHorizontal,
      },
      {
        label: "Usage",
        href: "/settings/usage",
        description: "See how many tokens you used and what it likely cost.",
        icon: Activity,
      },
      {
        label: "Browser extension",
        href: "/settings/api",
        description: "Connect the extension that fills employer forms with your answers.",
        icon: KeyRound,
      },
    ],
  },
  {
    label: "Privacy & data",
    description: "You control what is stored and what leaves the app.",
    items: [
      {
        label: "Privacy & data",
        href: "/settings/data",
        description: "Download a copy of everything, or erase it for good.",
        icon: Database,
      },
    ],
  },
]

interface SettingsOverviewProps {
  aiSummary?: {
    providerLabel: string
    model: string
    configured: boolean
  } | null
}

export function SettingsOverview({ aiSummary }: SettingsOverviewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">Settings</h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Manage your workspace, appearance, and AI connections. Everything stays
            private on your machine.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start sm:self-auto"
          onClick={() => window.dispatchEvent(new Event("rolespec:start-tour"))}
        >
          <Compass className="h-4 w-4" aria-hidden="true" />
          Replay guided tour
        </Button>
      </div>

      {aiSummary && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">AI Connection</p>
                <Badge
                  variant={aiSummary.configured ? "success" : "warning"}
                  size="sm"
                >
                  {aiSummary.configured ? "Configured" : "Not set up yet"}
                </Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {aiSummary.providerLabel} ·{" "}
                <span className="font-mono">{aiSummary.model}</span>
              </p>
            </div>
          </div>
          <Link
            href="/settings/ai"
            className={cn(
              buttonVariants({
                variant: aiSummary.configured ? "secondary" : "default",
                size: "sm",
              }),
              "shrink-0 self-start sm:self-auto"
            )}
          >
            {aiSummary.configured ? "Manage AI" : "Set up AI"}
          </Link>
        </Card>
      )}

      {GROUPS.map((group) => (
        <section key={group.label} className="space-y-3" aria-labelledby={`settings-${group.label}`}>
          <div className="space-y-0.5">
            <h3 id={`settings-${group.label}`} className="text-sm font-semibold">
              {group.label}
            </h3>
            <p className="text-xs text-muted-foreground">{group.description}</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {group.items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Card variant="interactive" className="h-full p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-brand-400">
                      <item.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{item.label}</CardTitle>
                        <ArrowUpRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                          aria-hidden="true"
                        />
                      </div>
                      <CardDescription>{item.description}</CardDescription>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
