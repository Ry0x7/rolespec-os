import { logger } from "@/shared/lib/logger"
import { providerLabel } from "../../constants/providers"
import type { DiscoveryQuery, DiscoveryRunContext, RawPosting, SourceAdapter } from "../../types"
import {
  formatStructuredSalary,
  interleaveBoards,
  isPhilippinesCountry,
  reportBoardOutcomes,
  type BoardSearchOutcome,
} from "./board-utils"
import { ADAPTER_FETCH_BUDGET_MS, fetchMemoized, isAbortError } from "./fetch-memo"

/**
 * Himalayas source adapter.
 *
 * Himalayas publishes a free, key-less search endpoint
 * (`GET https://himalayas.app/jobs/api/search`) whose `robots.txt` explicitly
 * allows `/jobs/api/*`. Live probe (2026-12-26) verified:
 * - `?q=<role>&sort=recent&limit=25` returns fresh (same-day) remote jobs.
 *   Sending extra keywords severely narrows results (2,502 → 11), so only
 *   `query.role` is sent.
 * - `?employment_type=Contractor` returns live contract/freelance roles for
 *   Find Clients.
 * - `?country=Philippines` returns PH-eligible remote roles, fetched alongside
 *   the global search for PH profiles and deduped by `guid`.
 *
 * Source etiquette: memoized per URL via `fetchMemoized`, capped at one page
 * per URL, honest User-Agent. Everything returned is untrusted input.
 */

const log = logger("discovery")

export const HIMALAYAS_ENDPOINT = "https://himalayas.app/jobs/api/search"

/** Stored on saved jobs as `sourceProvider`. */
export const HIMALAYAS_PROVIDER_ID = "himalayas"

/** Per-query ceiling. One page, never walked. */
export const HIMALAYAS_RESULT_LIMIT = 25

const USER_AGENT = "RoleSpec-Discovery/1.0 (+https://rolespec.app; job discovery for one user)"

export interface HimalayasJob {
  guid?: unknown
  applicationLink?: unknown
  title?: unknown
  companyName?: unknown
  excerpt?: unknown
  description?: unknown
  employmentType?: unknown
  minSalary?: unknown
  maxSalary?: unknown
  salaryPeriod?: unknown
  currency?: unknown
  seniority?: unknown
  locationRestrictions?: unknown
  categories?: unknown
  pubDate?: unknown
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

const MAX_NAMED_LOCATIONS = 4

function asLocation(value: unknown, preferredCountry?: string | null): string {
  if (!Array.isArray(value)) return "Worldwide (remote)"
  const parts = value
    .map((entry) => asString(entry))
    .filter((entry): entry is string => Boolean(entry))
  if (parts.length === 0) return "Worldwide (remote)"
  if (parts.length <= MAX_NAMED_LOCATIONS) return parts.join(", ")

  // Keep long multi-country lists scannable on cards while preserving the
  // user's country token (e.g. Philippines) for market-fit matching.
  if (isPhilippinesCountry(preferredCountry)) {
    const ph = parts.find((entry) => entry.toLowerCase().includes("philippines"))
    if (ph) return `${ph}, +${parts.length - 1} countries`
  }
  return `${parts.slice(0, 3).join(", ")}, +${parts.length - 3} more`
}

function asPostedAt(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value * 1000).toISOString()
  }
  const text = asString(value)
  if (!text) return undefined
  if (/^\d{9,11}$/.test(text)) {
    return new Date(Number(text) * 1000).toISOString()
  }
  return text
}

/** Formats Himalayas structured compensation fields into parseable salary text. */
export function himalayasSalaryText(job: HimalayasJob): string | undefined {
  return formatStructuredSalary({
    min: typeof job.minSalary === "number" || typeof job.minSalary === "string" ? job.minSalary : null,
    max: typeof job.maxSalary === "number" || typeof job.maxSalary === "string" ? job.maxSalary : null,
    currency: asString(job.currency),
    period: asString(job.salaryPeriod),
  })
}

/**
 * Maps one Himalayas job entry. Returns null when missing id, title, company or
 * URL — a provider shape change thins the list rather than crashing the run.
 */
export function mapHimalayasJob(
  job: HimalayasJob,
  preferredCountry?: string | null
): RawPosting | null {
  const guid = asString(job.guid)
  const applicationLink = asString(job.applicationLink)
  const externalId = guid ?? applicationLink
  const url = (guid && /^https?:\/\//i.test(guid) ? guid : undefined) ?? applicationLink
  const title = asString(job.title)
  const companyName = asString(job.companyName)
  if (!externalId || !url || !title || !companyName) return null

  return {
    provider: HIMALAYAS_PROVIDER_ID,
    externalId,
    title,
    companyName,
    url,
    location: asLocation(job.locationRestrictions, preferredCountry),
    workTypeHint: "remote",
    jobTypeHint: asString(job.employmentType),
    salaryText: himalayasSalaryText(job),
    description: asString(job.description) ?? asString(job.excerpt),
    postedAt: asPostedAt(job.pubDate),
    raw: job as Record<string, unknown>,
  }
}

/** Pulls the `jobs` array out of a Himalayas response body, or null if unrecognised. */
export function parseHimalayasResponse(
  body: unknown,
  preferredCountry?: string | null
): RawPosting[] | null {
  if (!body || typeof body !== "object") return null
  const jobs = (body as { jobs?: unknown }).jobs
  if (!Array.isArray(jobs)) return null

  const postings: RawPosting[] = []
  for (const item of jobs) {
    if (!item || typeof item !== "object") continue
    const mapped = mapHimalayasJob(item as HimalayasJob, preferredCountry)
    if (mapped) postings.push(mapped)
  }
  return postings
}

function buildSearchUrl(
  role: string,
  options: { contractor?: boolean; country?: string }
): string {
  const url = new URL(HIMALAYAS_ENDPOINT)
  url.searchParams.set("q", role)
  url.searchParams.set("sort", "recent")
  url.searchParams.set("limit", String(HIMALAYAS_RESULT_LIMIT))
  if (options.contractor) url.searchParams.set("employment_type", "Contractor")
  if (options.country) url.searchParams.set("country", options.country)
  return url.toString()
}

async function fetchHimalayasUrl(
  url: string,
  role: string,
  signal: AbortSignal,
  preferredCountry?: string | null
): Promise<BoardSearchOutcome> {
  try {
    const response = await fetchMemoized(
      url,
      {
        signal,
        cache: "no-store",
        headers: { accept: "application/json", "user-agent": USER_AGENT },
      },
      url,
      ADAPTER_FETCH_BUDGET_MS
    )

    if (!response.ok) {
      log.warn("Himalayas search returned a non-OK status", { status: response.status, role })
      return { status: "error", detail: `http-${response.status}`, postings: [] }
    }

    const body: unknown = JSON.parse(response.text)
    const postings = parseHimalayasResponse(body, preferredCountry)
    if (postings === null) {
      log.warn("Himalayas response shape was not recognised", { role })
      return { status: "error", detail: "invalid-payload", postings: [] }
    }

    return { status: "ok", postings }
  } catch (err) {
    const aborted = signal.aborted || isAbortError(err)
    log.warn("Himalayas search failed", { err, role })
    return aborted
      ? { status: "timeout", postings: [] }
      : { status: "error", detail: "network-error", postings: [] }
  }
}

function dedupeByExternalId(postings: RawPosting[]): RawPosting[] {
  const seen = new Set<string>()
  const out: RawPosting[] = []
  for (const posting of postings) {
    if (seen.has(posting.externalId)) continue
    seen.add(posting.externalId)
    out.push(posting)
  }
  return out
}

export const himalayasAdapter: SourceAdapter = {
  id: HIMALAYAS_PROVIDER_ID,
  label: providerLabel(HIMALAYAS_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const role = query.role.trim()
    if (!role) {
      context?.reportStatus?.(HIMALAYAS_PROVIDER_ID, "skipped", "empty-query")
      return []
    }

    const isContractor = context?.employmentType === "CONTRACTOR"
    const includePh = isPhilippinesCountry(context?.country) && !isContractor

    const urls = includePh
      ? [
          buildSearchUrl(role, { country: "Philippines" }),
          buildSearchUrl(role, {}),
        ]
      : [buildSearchUrl(role, { contractor: isContractor })]

    const outcomes = await Promise.all(
      urls.map((url) => fetchHimalayasUrl(url, role, signal, context?.country))
    )
    reportBoardOutcomes(HIMALAYAS_PROVIDER_ID, outcomes, context)

    const merged = dedupeByExternalId(
      interleaveBoards(
        outcomes.map((outcome) => outcome.postings),
        HIMALAYAS_RESULT_LIMIT * 2
      )
    )
    return merged.slice(0, HIMALAYAS_RESULT_LIMIT)
  },
}
