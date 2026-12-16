import React, { useRef, useState } from "react"
import { motion } from "framer-motion"
import { Check, Container, Copy, Download, Monitor, Terminal } from "lucide-react"
import { version } from "../../../package.json"
import { Badge } from "@/shared/ui/badge"
import { Button, buttonVariants } from "@/shared/ui/button"
import { Card, CardContent } from "@/shared/ui/card"
import { cn } from "@/shared/lib/utils"
import { EASE_OUT, SPRING_PILL, ScrollReveal } from "./motion-primitives"

type TabKey = "desktop" | "docker" | "node"

const TABS: Array<{
  key: TabKey
  label: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  { key: "desktop", label: "Windows desktop", icon: Monitor },
  { key: "docker", label: "Docker Compose", icon: Container },
  { key: "node", label: "Source / Node.js", icon: Terminal },
]

const COMMANDS: Record<Exclude<TabKey, "desktop">, string> = {
  docker: [
    "git clone https://github.com/Ry0x7/rolespec-os.git",
    "cd rolespec-os",
    "cp .env.docker.example .env.docker",
    "# Set AUTH_SECRET and ENCRYPTION_KEY in .env.docker",
    "docker compose up -d --build",
    "# Open http://localhost:3000",
  ].join("\n"),
  node: [
    "git clone https://github.com/Ry0x7/rolespec-os.git",
    "cd rolespec-os",
    "npm install",
    "cp .env.example .env",
    "# Set DATABASE_URL, AUTH_SECRET and ENCRYPTION_KEY in .env",
    "npx prisma migrate deploy",
    "npm run dev",
    "# Open http://localhost:3100",
  ].join("\n"),
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const textarea = document.createElement("textarea")
      textarea.value = text
      textarea.style.position = "fixed"
      textarea.style.opacity = "0"
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand("copy")
      textarea.remove()
      return ok
    } catch {
      return false
    }
  }
}

export function QuickstartTabs({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [activeTab, setActiveTab] = useState<TabKey>("desktop")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [copyFailed, setCopyFailed] = useState(false)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const onCopy = async (text: string, key: string) => {
    const ok = await copyText(text)
    setCopyFailed(!ok)
    if (ok) {
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey(null), 2000)
    }
  }

  function onTabKeyDown(event: React.KeyboardEvent, index: number) {
    let next: number | null = null
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = TABS.length - 1
    if (next !== null) {
      event.preventDefault()
      setActiveTab(TABS[next].key)
      tabRefs.current[next]?.focus()
    }
  }

  return (
    <section
      id="quickstart"
      aria-labelledby="quickstart-heading"
      className="mx-auto w-full max-w-4xl scroll-mt-20 px-4 py-20 sm:px-6"
    >
      <ScrollReveal>
        <div className="text-center">
          <Badge variant="brand" size="md" className="mb-3">
            Get started
          </Badge>
          <h2
            id="quickstart-heading"
            className="text-balance text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
          >
            Install RoleSpec OS
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-base text-muted-foreground">
            Run the Windows desktop installer with a bundled database, or self-host via Docker or
            Node.js.
          </p>
        </div>

        <div className="mt-8 flex justify-center">
          <div
            role="tablist"
            aria-label="Install methods"
            className="inline-flex flex-wrap justify-center gap-1 rounded-lg border border-border bg-muted p-1"
          >
            {TABS.map((tab, idx) => {
              const Icon = tab.icon
              const selected = activeTab === tab.key
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  id={`quickstart-tab-${tab.key}`}
                  aria-selected={selected}
                  aria-controls={`quickstart-panel-${tab.key}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(event) => onTabKeyDown(event, idx)}
                  className={cn(
                    "relative inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-10",
                    selected
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {selected ? (
                    isReducedMotion ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-card shadow-sm"
                      />
                    ) : (
                      <motion.span
                        layoutId="quickstart-tab-pill"
                        aria-hidden="true"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-md bg-card shadow-sm"
                      />
                    )
                  ) : null}
                  <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <Card className="showcase-card-hover mt-5">
          <CardContent>
            {activeTab === "desktop" && (
              <motion.div
                key="desktop"
                role="tabpanel"
                id="quickstart-panel-desktop"
                aria-labelledby="quickstart-tab-desktop"
                initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                className="space-y-5"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-foreground">
                        RoleSpec OS for Windows
                      </h3>
                      <Badge variant="neutral" size="sm" className="font-mono">
                        v{version}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Bundled PostgreSQL 17, frameless desktop app, single-owner local workspace.
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Windows 10/11 x64 · WebView2 · Unsigned installer
                    </p>
                  </div>
                  <a
                    href="https://github.com/Ry0x7/rolespec-os/releases/latest"
                    target="_blank"
                    rel="noreferrer"
                    className={cn(buttonVariants({ variant: "default", size: "lg" }), "shrink-0")}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Latest release
                  </a>
                </div>

                <ol className="list-decimal space-y-1.5 border-t border-border pt-4 pl-5 text-sm leading-relaxed text-muted-foreground">
                  <li>
                    Run the installer, then launch RoleSpec OS. First boot sets up your private local
                    PostgreSQL cluster automatically.
                  </li>
                  <li>
                    Pick your AI provider in Settings (local Ollama, CLI sign-in, or your own API
                    key), or use every core workflow without AI.
                  </li>
                </ol>
              </motion.div>
            )}

            {activeTab === "docker" && (
              <motion.div
                key="docker"
                role="tabpanel"
                id="quickstart-panel-docker"
                aria-labelledby="quickstart-tab-docker"
                initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">
                    App + PostgreSQL in one local Compose stack
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onCopy(COMMANDS.docker, "docker")}
                  >
                    {copiedKey === "docker" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy commands
                      </>
                    )}
                  </Button>
                </div>
                <pre className="code-block">
                  <code>{COMMANDS.docker}</code>
                </pre>
              </motion.div>
            )}

            {activeTab === "node" && (
              <motion.div
                key="node"
                role="tabpanel"
                id="quickstart-panel-node"
                aria-labelledby="quickstart-tab-node"
                initial={isReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: isReducedMotion ? 0 : 0.18, ease: EASE_OUT }}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-muted-foreground">
                    Node.js 22+ against your own PostgreSQL instance
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onCopy(COMMANDS.node, "node")}
                  >
                    {copiedKey === "node" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-green-500" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy commands
                      </>
                    )}
                  </Button>
                </div>
                <pre className="code-block">
                  <code>{COMMANDS.node}</code>
                </pre>
              </motion.div>
            )}

            <p
              aria-live="polite"
              className={cn(
                "mt-3 min-h-5 text-xs font-medium",
                copyFailed ? "text-amber-600 dark:text-amber-400" : "text-green-600 dark:text-green-400",
              )}
            >
              {copyFailed
                ? "Copy failed. Select the commands manually."
                : copiedKey
                  ? "Commands copied to clipboard."
                  : ""}
            </p>
          </CardContent>
        </Card>
      </ScrollReveal>
    </section>
  )
}
