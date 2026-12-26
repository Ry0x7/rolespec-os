import { logger } from "@/shared/lib/logger"
import { providerLabel } from "../../constants/providers"
import type { DiscoveryQuery, DiscoveryRunContext, RawPosting, SourceAdapter } from "../../types"
import { isAbortError } from "./fetch-memo"
import { buildQueryMatcher, matchesQuery } from "./query-match"

/**
 * Remotive source adapter.
 *
 * Remotive publishes a free, key-less JSON endpoint
 * (`GET https://remotive.com/api/remote-jobs?search=…&limit=…`) whose response
 * is `{ "0-legal-notice", "job-count", "total-job-count", jobs: [...] }`.
 *
 * Note: Remotive is no longer registered in `SOURCE_ADAPTERS` because its
 * `robots.txt` disallows `/api/*` and its Cloudflare edge cache ignores
 * `?search=` (returning the same stale jobs for every query). The module stays
 * intact for backwards compatibility and applies local `matchesQuery` filtering
 * so any direct caller still receives relevant results.
 */

const log = logger("discovery")

const REMOTIVE_ENDPOINT = "https://remotive.com/api/remote-jobs"

/** Stored on saved jobs as `sourceProvider`. */
export const REMOTIVE_PROVIDER_ID = "remotive"

/** Per-query ceiling. One page, never walked. */
export const REMOTIVE_RESULT_LIMIT = 25

const USER_AGENT = "RoleSpec-Discovery/1.0 (+https://rolespec.app; job discovery for one user)"

/** Remotive lists remote roles only, so the work type is known up front. */
const REMOTIVE_WORK_TYPE_HINT = "remote"

interface RemotiveJob {
  id?: unknown
  url?: unknown
  title?: unknown
  company_name?: unknown
  category?: unknown
  tags?: unknown
  job_type?: unknown
  candidate_required_location?: unknown
  salary?: unknown
  description?: unknown
  publication_date?: unknown
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

function asTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((tag): tag is string => typeof tag === "string")
}

/**
 * Maps one entry of the `jobs` array. Returns null when the entry is missing an
 * id, title, company or URL — a posting without those cannot become a job, and
 * a provider shape change should thin the list rather than crash the run.
 */
export function mapRemotiveJob(job: RemotiveJob): RawPosting | null {
  const externalId = asString(job.id)
  const title = asString(job.title)
  const companyName = asString(job.company_name)
  const url = asString(job.url)
  if (!externalId || !title || !companyName || !url) return null

  return {
    provider: REMOTIVE_PROVIDER_ID,
    externalId,
    title,
    companyName,
    url,
    location: asString(job.candidate_required_location),
    workTypeHint: REMOTIVE_WORK_TYPE_HINT,
    jobTypeHint: asString(job.job_type),
    salaryText: asString(job.salary),
    description: asString(job.description),
    postedAt: asString(job.publication_date),
    raw: job as Record<string, unknown>,
  }
}

/**
 * Pulls the `jobs` array out of a response body, or null if it is not there.
 * When `query` is provided, filters locally via role-primary `matchesQuery`.
 */
export function parseRemotiveResponse(body: unknown, query?: DiscoveryQuery): RawPosting[] | null {
  if (!body || typeof body !== "object") return null
  const jobs = (body as { jobs?: unknown }).jobs
  if (!Array.isArray(jobs)) return null

  const matcher = query ? buildQueryMatcher(query) : null
  const postings: RawPosting[] = []
  for (const job of jobs) {
    if (!job || typeof job !== "object") continue
    const entry = job as RemotiveJob
    if (
      matcher &&
      !matchesQuery(matcher, [asString(entry.title), ...asTags(entry.tags), asString(entry.category)])
    ) {
      continue
    }
    const mapped = mapRemotiveJob(entry)
    if (mapped) postings.push(mapped)
  }
  return postings
}

function buildSearchTerm(query: DiscoveryQuery): string {
  return [query.role, ...(query.keywords ?? [])]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ")
}

export const remotiveAdapter: SourceAdapter = {
  id: REMOTIVE_PROVIDER_ID,
  label: providerLabel(REMOTIVE_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const search = buildSearchTerm(query)
    if (!search) {
      context?.reportStatus?.(REMOTIVE_PROVIDER_ID, "skipped", "empty-query")
      return []
    }

    const url = new URL(REMOTIVE_ENDPOINT)
    url.searchParams.set("search", search)
    url.searchParams.set("limit", String(REMOTIVE_RESULT_LIMIT))

    try {
      const response = await fetch(url, {
        signal,
        cache: "no-store",
        headers: { accept: "application/json", "user-agent": USER_AGENT },
      })

      if (!response.ok) {
        log.warn("Remotive search returned a non-OK status", {
          status: response.status,
          search,
        })
        context?.reportStatus?.(REMOTIVE_PROVIDER_ID, "error", `http-${response.status}`)
        return []
      }

      const body: unknown = await response.json()
      const postings = parseRemotiveResponse(body, query)
      if (postings === null) {
        log.warn("Remotive response shape was not recognised", { search })
        context?.reportStatus?.(REMOTIVE_PROVIDER_ID, "error", "invalid-payload")
        return []
      }

      context?.reportStatus?.(REMOTIVE_PROVIDER_ID, "ok")
      return postings.slice(0, REMOTIVE_RESULT_LIMIT)
    } catch (err) {
      // Includes the AbortError from the caller's timeout. A dead source costs
      // the user an empty list, never an error screen.
      const aborted = signal.aborted || isAbortError(err)
      log.warn("Remotive search failed", { err, search })
      context?.reportStatus?.(
        REMOTIVE_PROVIDER_ID,
        aborted ? "timeout" : "error",
        aborted ? undefined : "network-error"
      )
      return []
    }
  },
}
