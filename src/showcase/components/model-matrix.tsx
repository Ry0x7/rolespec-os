import React from "react"
import { CheckCircle2, Cpu, KeyRound, Terminal } from "lucide-react"
import { Badge } from "@/shared/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card"
import { ScrollReveal, StaggerGroup, StaggerItem } from "./motion-primitives"

const CATEGORIES = [
  {
    title: "Local, offline",
    subtitle: "Zero network traffic and zero per-token cost.",
    icon: Cpu,
    models: [
      {
        name: "Ollama",
        desc: "Llama 3.3, DeepSeek-R1, Qwen 2.5 Coder on your own hardware",
        status: "Zero network",
      },
      {
        name: "LM Studio",
        desc: "Local OpenAI-compatible server with GPU acceleration",
        status: "Localhost",
      },
      {
        name: "Local vLLM",
        desc: "High-throughput self-hosted inference endpoint",
        status: "Self-hosted",
      },
    ],
  },
  {
    title: "Your subscriptions",
    subtitle: "Reuse tools you already pay for on your desktop.",
    icon: Terminal,
    models: [
      {
        name: "Claude Code CLI",
        desc: "Sign in with your Claude account directly from Settings",
        status: "Integrated",
      },
      {
        name: "Codex CLI",
        desc: "Local command-line generation and resume tailoring",
        status: "Integrated",
      },
      {
        name: "OpenCode",
        desc: "Connect your OpenCode workspace and hosted models",
        status: "Active",
      },
    ],
  },
  {
    title: "Bring your own key",
    subtitle: "Direct official SDK calls with zero SaaS markup.",
    icon: KeyRound,
    models: [
      { name: "Anthropic", desc: "Claude models with extended thinking", status: "Official SDK" },
      { name: "OpenAI", desc: "Structured JSON outputs and tailoring", status: "Official SDK" },
      { name: "Google Gemini", desc: "Large context over full career portfolios", status: "Official SDK" },
      { name: "DeepSeek", desc: "Low-cost reasoning and ATS analysis", status: "BYOK key" },
    ],
  },
] as const

export function ModelMatrix() {
  return (
    <section
      id="models"
      aria-labelledby="models-heading"
      className="scroll-mt-16 border-t border-border/70 py-20"
      style={{ background: "var(--surface)" }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <ScrollReveal>
          <div className="max-w-2xl">
            <Badge variant="neutral" size="md" className="mb-3">
              Flexible AI setup
            </Badge>
            <h2
              id="models-heading"
              className="text-balance text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
            >
              Run AI your way, or skip it completely.
            </h2>
            <p className="mt-3 text-pretty text-base leading-relaxed text-muted-foreground">
              Swap providers per task in Settings. Run free and offline locally, reuse your existing
              CLI subscription, or pay API providers directly with zero markup.
            </p>
          </div>
        </ScrollReveal>

        <StaggerGroup className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {CATEGORIES.map((category) => {
            const Icon = category.icon
            return (
              <StaggerItem key={category.title}>
                <Card className="showcase-card-hover flex h-full flex-col">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-400">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <CardTitle className="text-base">{category.title}</CardTitle>
                    </div>
                    <CardDescription>{category.subtitle}</CardDescription>
                  </CardHeader>

                  <CardContent className="flex-1">
                    <ul className="divide-y divide-border">
                      {category.models.map((model) => (
                        <li key={model.name} className="py-3.5 first:pt-0 last:pb-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-foreground">{model.name}</span>
                            <Badge variant="success" size="sm">
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              {model.status}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {model.desc}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              </StaggerItem>
            )
          })}
        </StaggerGroup>
      </div>
    </section>
  )
}
