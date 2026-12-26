import { randomUUID } from "node:crypto"

import { ADAPTER_FETCH_BUDGET_MS, isAbortError } from "@/features/discovery/services/adapters/fetch-memo"
import { freelancerAdapter } from "@/features/discovery/services/adapters/freelancer.adapter"
import { himalayasAdapter } from "@/features/discovery/services/adapters/himalayas.adapter"
import { jobicyAdapter } from "@/features/discovery/services/adapters/jobicy.adapter"
import { kalibrrAdapter } from "@/features/discovery/services/adapters/kalibrr.adapter"
import { onlinejobsAdapter } from "@/features/discovery/services/adapters/onlinejobs.adapter"
import { weworkremotelyAdapter } from "@/features/discovery/services/adapters/weworkremotely.adapter"
import { resolveBoardCountry } from "@/features/discovery/services/board-search-links.service"
import { dedupeKey, normalizeBatch } from "@/features/discovery/services/normalize.service"
import type {
  AdapterStatus,
  DiscoveryRunContext,
  NormalizedPosting,
  RawPosting,
  SourceAdapter,
} from "@/features/discovery/types"
import { assessJobRiskHeuristics } from "@/features/jobs/services/job-risk.service"
import { logger } from "@/shared/lib/logger"

import type { ClientService } from "../data/services"
import { effectiveWorkType, scoreClientLead, type ClientArrangement, type LeadScore } from "../lib/lead-score"

const log = logger("clients")

/** The whole search stops waiting after this, whatever the sources do. */
export const CLIENT_SEARCH_TIMEOUT_MS = 12_000

/** Most leads returned to the page, best first. */
export const MAX_CLIENT_LEADS = 40

/**
 * Live-verified, robots.txt-compliant public sources that publish freelance,
 * contract, or local work. Remote/Any queries Freelancer.com + contract-filtered
 * remote boards (Himalayas, Jobicy, We Work Remotely) + OnlineJobs.ph.
 * On-site queries Freelancer.com (with `local_jobs_only=true`) + Kalibrr
 * (filtered strictly to ONSITE/HYBRID + service relevance).
 */
export function clientSourcesFor(arrangement: ClientArrangement): readonly SourceAdapter[] {
  return arrangement === "ONSITE"
    ? [freelancerAdapter, kalibrrAdapter]
    : [freelancerAdapter, himalayasAdapter, jobicyAdapter, weworkremotelyAdapter, onlinejobsAdapter]
}

const EMPTY_WATCHLIST: DiscoveryRunContext["atsWatchlist"] = {
  greenhouse: [],
  lever: [],
  ashby: [],
  bamboohr: [],
  freshteam: [],
  workday: [],
}

/** Worst-wins precedence across a provider's queries: error < timeout < ok < skipped. */
const STATUS_RANK: Record<AdapterStatus, number> = {
  error: 0,
  timeout: 1,
  ok: 2,
  skipped: 3,
}

function worseStatus(a: AdapterStatus, b: AdapterStatus): AdapterStatus {
  return STATUS_RANK[a] <= STATUS_RANK[b] ? a : b
}

export interface ClientLead extends Omit<NormalizedPosting, "postedAt"> {
  /** ISO string, so the lead can cross the server-action boundary. */
  postedAt?: string
  key: string
  fit: LeadScore
}

export interface ClientSourceReport {
  provider: string
  label: string
  /** Displayed leads from this source (aligned with the capped `leads` array). */
  count: number
  /** Relevant leads matched from this source before capping to {@link MAX_CLIENT_LEADS}. */
  matchedCount: number
  /** Slowest query call latency for this source, in milliseconds. */
  ms: number
  status: AdapterStatus
  /** True when at least one query succeeded while another timed out for this source. */
  partialTimeout?: boolean
}

export interface ClientLeadSearchResult {
  leads: ClientLead[]
  /** Relevant leads found before the list was cut to {@link MAX_CLIENT_LEADS}. */
  matchedCount: number
  /** Same as `matchedCount`; explicit alias alongside `displayedCount`. */
  totalMatched: number
  /** Number of leads returned after capping (`leads.length`). */
  displayedCount: number
  /** Posts the sources returned that never mention the service or conflict with arrangement. */
  unrelatedCount: number
  sources: ClientSourceReport[]
}

interface AdapterCallRecord {
  status: AdapterStatus
  ms: number
}

/**
 * Asks each client source for each of the service's queries, normalizes and
 * dedupes the posts, and scores every one against the service. Never throws for
 * a source failure: a dead source reports itself and contributes nothing.
 */
export async function searchClientLeads(input: {
  service: ClientService
  arrangement: ClientArrangement
  location?: string
  now?: Date
}): Promise<ClientLeadSearchResult> {
  const adapters = clientSourcesFor(input.arrangement)
  const queries = input.service.queries.slice(0, 3).map((role) => ({ role }))
  const runId = randomUUID()
  const country = resolveBoardCountry(input.location)
  const localOnly = input.arrangement === "ONSITE"

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CLIENT_SEARCH_TIMEOUT_MS)
  const callsByProvider = new Map<string, AdapterCallRecord[]>()
  let raw: RawPosting[] = []

  const recordCall = (provider: string, status: AdapterStatus, ms: number) => {
    const existing = callsByProvider.get(provider)
    if (existing) existing.push({ status, ms })
    else callsByProvider.set(provider, [{ status, ms }])
  }

  try {
    const settled = await Promise.allSettled(
      adapters.flatMap((adapter) =>
        queries.map(async (query) => {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(ADAPTER_FETCH_BUDGET_MS)])
          const startedAt = performance.now()
          let reportedStatus: AdapterStatus | null = null
          const context: DiscoveryRunContext = {
            atsWatchlist: EMPTY_WATCHLIST,
            runId,
            country,
            employmentType: "CONTRACTOR",
            localOnly,
            reportStatus: (_provider, status) => {
              reportedStatus = reportedStatus ? worseStatus(reportedStatus, status) : status
            },
          }
          try {
            const postings = await adapter.search(query, signal, context)
            const elapsed = Math.max(0, Math.round(performance.now() - startedAt))
            const status: AdapterStatus = reportedStatus ?? (signal.aborted ? "timeout" : "ok")
            recordCall(adapter.id, status, elapsed)
            return postings
          } catch (err) {
            const elapsed = Math.max(0, Math.round(performance.now() - startedAt))
            const status: AdapterStatus = signal.aborted || isAbortError(err) ? "timeout" : "error"
            recordCall(adapter.id, status, elapsed)
            throw err
          }
        })
      )
    )
    for (const result of settled) {
      if (result.status === "fulfilled") raw = raw.concat(result.value)
      else log.warn("A client source rejected", { err: result.reason })
    }
  } finally {
    clearTimeout(timer)
  }

  const normalized = normalizeBatch(raw).postings
  const now = input.now ?? new Date()
  let unrelatedCount = 0
  const leads: ClientLead[] = []

  for (const posting of normalized) {
    let risk: ReturnType<typeof assessJobRiskHeuristics> = null
    try {
      risk = assessJobRiskHeuristics({
        jobTitle: posting.title,
        companyName: posting.companyName,
        jobDescription: posting.description,
        jobLink: posting.url,
        location: posting.location,
      })
    } catch (err) {
      log.warn("Lead risk check failed", { err })
    }
    const fit = scoreClientLead(posting, {
      service: input.service,
      arrangement: input.arrangement,
      location: input.location,
      risk,
      now,
    })
    if (!fit.relevant) {
      unrelatedCount += 1
      continue
    }

    const workType = effectiveWorkType(posting)
    // A remote search must not surface local on-site projects.
    if (input.arrangement === "REMOTE" && workType === "ONSITE") {
      unrelatedCount += 1
      continue
    }
    // An on-site search strictly keeps ONSITE/HYBRID leads.
    if (input.arrangement === "ONSITE" && workType !== "ONSITE" && workType !== "HYBRID") {
      unrelatedCount += 1
      continue
    }

    leads.push({ ...posting, postedAt: posting.postedAt?.toISOString(), key: dedupeKey(posting), fit })
  }

  leads.sort(
    (a, b) =>
      b.fit.score - a.fit.score ||
      (b.postedAt ?? "").localeCompare(a.postedAt ?? "") ||
      a.title.localeCompare(b.title)
  )

  const displayed = leads.slice(0, MAX_CLIENT_LEADS)
  const matchedCounts = new Map<string, number>()
  for (const lead of leads) matchedCounts.set(lead.provider, (matchedCounts.get(lead.provider) ?? 0) + 1)

  const displayedCounts = new Map<string, number>()
  for (const lead of displayed) displayedCounts.set(lead.provider, (displayedCounts.get(lead.provider) ?? 0) + 1)

  return {
    leads: displayed,
    matchedCount: leads.length,
    totalMatched: leads.length,
    displayedCount: displayed.length,
    unrelatedCount,
    sources: adapters.map((adapter) => {
      const adapterCalls = callsByProvider.get(adapter.id) ?? []
      const status = adapterCalls.reduce<AdapterStatus>(
        (worst, call) => worseStatus(worst, call.status),
        "skipped"
      )
      const ms = adapterCalls.reduce((slowest, call) => Math.max(slowest, call.ms), 0)
      const hasOk = adapterCalls.some((call) => call.status === "ok")
      const hasTimeout = adapterCalls.some((call) => call.status === "timeout")
      return {
        provider: adapter.id,
        label: adapter.label,
        count: displayedCounts.get(adapter.id) ?? 0,
        matchedCount: matchedCounts.get(adapter.id) ?? 0,
        ms,
        status,
        ...(hasOk && hasTimeout ? { partialTimeout: true } : {}),
      }
    }),
  }
}
