import React from "react"
import { CheckCircle2, Heart } from "lucide-react"
import { version } from "../../../package.json"
import { LogoMark } from "@/features/marketing/components/logo-mark"
import { Badge } from "@/shared/ui/badge"
import { ScrollReveal } from "./motion-primitives"

const PRODUCT_LINKS = [
  { href: "#pipeline", label: "Interactive demo" },
  { href: "#features", label: "Core capabilities" },
  { href: "#beyond", label: "Find clients & fields" },
  { href: "#models", label: "AI providers" },
  { href: "#quickstart", label: "Install options" },
  { href: "#faq", label: "FAQ" },
]

const PROJECT_LINKS = [
  { href: "https://github.com/Ry0x7/rolespec-os", label: "GitHub source" },
  { href: "https://github.com/Ry0x7/rolespec-os/releases/latest", label: "Latest release" },
  { href: "https://github.com/Ry0x7/rolespec-os/blob/main/LICENSE", label: "Personal-use license" },
  { href: "https://github.com/Ry0x7", label: "Publisher: Chryypt" },
]

const SUPPORT_LINKS = [
  { href: "https://github.com/sponsors/Ry0x7", label: "GitHub Sponsors" },
  { href: "https://ko-fi.com/ry0x7", label: "Support on Ko-fi" },
]

export function ShowcaseFooter({
  isReducedMotion,
  onToggleMotion,
}: {
  isReducedMotion: boolean
  onToggleMotion: () => void
}) {
  return (
    <footer className="border-t border-border bg-background py-14">
      <ScrollReveal>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5">
              <LogoMark className="h-6 w-6" />
              <span className="text-sm font-semibold text-foreground">RoleSpec OS</span>
              <Badge variant="neutral" size="sm" className="font-mono">
                v{version}
              </Badge>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              A private, local-first career workspace for job searches, resume tailoring, and
              freelance client outreach. Published by Chryypt Inc.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onToggleMotion}
                aria-pressed={isReducedMotion}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Motion:</span>
                <span className="font-semibold text-foreground">
                  {isReducedMotion ? "Reduced" : "Full"}
                </span>
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Product
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Project
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {PROJECT_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              Support
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {SUPPORT_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
              Single-owner and local-first. Zero telemetry.
            </p>
            <p>© {new Date().getFullYear()} RoleSpec OS · Personal use only</p>
          </div>
        </div>
      </ScrollReveal>
    </footer>
  )
}
