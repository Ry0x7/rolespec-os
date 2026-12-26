import { logger } from "@/shared/lib/logger"
import { providerLabel } from "../../constants/providers"
import type { DiscoveryQuery, DiscoveryRunContext, RawPosting, SourceAdapter } from "../../types"
import { decodeHtmlEntities } from "../normalize.service"
import {
  formatStructuredSalary,
  isContractorJobType,
  isPhilippinesCountry,
  reportBoardOutcomes,
  type BoardSearchOutcome,
} from "./board-utils"
import { ADAPTER_FETCH_BUDGET_MS, fetchMemoized, isAbortError } from "./fetch-memo"
import { buildQueryMatcher, matchesQuery } from "./query-match"

/**
 * Jobicy source adapter.
 *
 * Jobicy publishes a free, key-less JSON feed
 * (`GET https://jobicy.com/api/v2/remote-jobs`) allowed by `robots.txt`.
 * Multi-word `tag=` returns 0 results live (2026-12-26), so the adapter fetches
 * a memoized global feed (`?count=50`) once per run and applies local
 * role-primary `matchesQuery` filtering. For Philippine profiles, a second
 * memoized `?count=25&geo=philippines` feed is fetched in parallel and merged
 * (deduped by `id`) before local filtering so PH-eligible remote roles are
 * guaranteed.
 *
 * Attribution notice (Jobicy API terms): RoleSpec credits Jobicy as the source
 * provider and links directly to Jobicy's job URL. Everything returned is
 * untrusted input.
 */

const log = logger("discovery")

export const JOBICY_ENDPOINT = "https://jobicy.com/api/v2/remote-jobs"

/** Stored on saved jobs as `sourceProvider`. */
export const JOBICY_PROVIDER_ID = "jobicy"

/** Per-query ceiling, applied after local filtering. */
export const JOBICY_RESULT_LIMIT = 25

const GLOBAL_FEED_URL = `${JOBICY_ENDPOINT}?count=50`
const PH_FEED_URL = `${JOBICY_ENDPOINT}?count=25&geo=philippines`

const USER_AGENT = "RoleSpec-Discovery/1.0 (+https://rolespec.app; job discovery for one user)"

export interface JobicyJob {
  id?: unknown
  url?: unknown
  jobTitle?: unknown
  companyName?: unknown
  jobIndustry?: unknown
  jobType?: unknown
  jobGeo?: unknown
  jobLevel?: unknown
  jobExcerpt?: unknown
  jobDescription?: unknown
  pubDate?: unknown
  salaryMin?: unknown
  salaryMax?: unknown
  salaryCurrency?: unknown
  salaryPeriod?: unknown
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

function asDecodedString(value: unknown): string | undefined {
  const raw = asString(value)
  return raw ? decodeHtmlEntities(raw).replace(/\s+/g, " ").trim() || undefined : undefined
}

function asStringArray(value: unknown): string[] {
  if (typeof value === "string") {
    const cleaned = asDecodedString(value)
    return cleaned ? [cleaned] : []
  }
  if (!Array.isArray(value)) return []
  return value
    .map((entry) => asDecodedString(entry))
    .filter((entry): entry is string => Boolean(entry))
}

/** Formats Jobicy structured compensation fields into parseable salary text. */
export function jobicySalaryText(job: JobicyJob): string | undefined {
  return formatStructuredSalary({
    min: typeof job.salaryMin === "number" || typeof job.salaryMin === "string" ? job.salaryMin : null,
    max: typeof job.salaryMax === "number" || typeof job.salaryMax === "string" ? job.salaryMax : null,
    currency: asString(job.salaryCurrency),
    period: asString(job.salaryPeriod),
  })
}

/**
 * Maps one Jobicy entry. Returns null when missing id, url, title or company.
 */
export function mapJobicyJob(job: JobicyJob): RawPosting | null {
  const externalId = asString(job.id)
  const url = asString(job.url)
  const title = asDecodedString(job.jobTitle)
  const companyName = asDecodedString(job.companyName)
  if (!externalId || !url || !title || !companyName) return null

  const jobTypes = asStringArray(job.jobType)

  return {
    provider: JOBICY_PROVIDER_ID,
    externalId,
    title,
    companyName,
    url,
    location: asDecodedString(job.jobGeo),
    workTypeHint: "remote",
    jobTypeHint: jobTypes.length > 0 ? jobTypes.join(", ") : undefined,
    salaryText: jobicySalaryText(job),
    description: asString(job.jobDescription) ?? asString(job.jobExcerpt),
    postedAt: asString(job.pubDate),
    raw: job as Record<string, unknown>,
  }
}

/** Extracts raw Jobicy job objects from a response body, or null if unrecognised. */
export function extractJobicyJobs(body: unknown): JobicyJob[] | null {
  if (!body || typeof body !== "object") return null
  const jobs = (body as { jobs?: unknown }).jobs
  if (!Array.isArray(jobs)) return null
  return jobs.filter((item): item is JobicyJob => Boolean(item && typeof item === "object"))
}

/**
 * Filters and maps Jobicy jobs against `query` (and optional contractor-only
 * employment mode). Returns null when the response body has no `jobs` array.
 */
export function parseJobicyResponse(
  body: unknown,
  query: DiscoveryQuery,
  options?: { contractorOnly?: boolean }
): RawPosting[] | null {
  const rawJobs = extractJobicyJobs(body)
  if (rawJobs === null) return null
  return filterAndMapJobicyJobs(rawJobs, query, options)
}

function filterAndMapJobicyJobs(
  rawJobs: readonly JobicyJob[],
  query: DiscoveryQuery,
  options?: { contractorOnly?: boolean }
): RawPosting[] {
  const matcher = buildQueryMatcher(query)
  const postings: RawPosting[] = []
  const seen = new Set<string>()

  for (const entry of rawJobs) {
    const id = asString(entry.id)
    if (!id || seen.has(id)) continue
    seen.add(id)

    const mapped = mapJobicyJob(entry)
    if (!mapped) continue
    if (options?.contractorOnly && !isContractorJobType(mapped.jobTypeHint)) continue
    const industries = asStringArray(entry.jobIndustry)
    if (!matchesQuery(matcher, [mapped.title, ...industries])) continue
    postings.push(mapped)
  }

  return postings
}

interface RawJobicyOutcome {
  status: BoardSearchOutcome["status"]
  detail?: string
  jobs: JobicyJob[]
}

async function fetchJobicyFeed(
  url: string,
  role: string,
  signal: AbortSignal
): Promise<RawJobicyOutcome> {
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
      log.warn("Jobicy feed returned a non-OK status", { status: response.status, role, url })
      return { status: "error", detail: `http-${response.status}`, jobs: [] }
    }

    const body: unknown = JSON.parse(response.text)
    const jobs = extractJobicyJobs(body)
    if (jobs === null) {
      log.warn("Jobicy response shape was not recognised", { role, url })
      return { status: "error", detail: "invalid-payload", jobs: [] }
    }

    return { status: "ok", jobs }
  } catch (err) {
    const aborted = signal.aborted || isAbortError(err)
    log.warn("Jobicy search failed", { err, role, url })
    return aborted
      ? { status: "timeout", jobs: [] }
      : { status: "error", detail: "network-error", jobs: [] }
  }
}

export const jobicyAdapter: SourceAdapter = {
  id: JOBICY_PROVIDER_ID,
  label: providerLabel(JOBICY_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const matcher = buildQueryMatcher(query)
    if (matcher.allTokens.length === 0) {
      context?.reportStatus?.(JOBICY_PROVIDER_ID, "skipped", "empty-query")
      return []
    }

    const urls = isPhilippinesCountry(context?.country)
      ? [PH_FEED_URL, GLOBAL_FEED_URL]
      : [GLOBAL_FEED_URL]

    const outcomes = await Promise.all(urls.map((url) => fetchJobicyFeed(url, query.role, signal)))
    reportBoardOutcomes(
      JOBICY_PROVIDER_ID,
      outcomes.map((o) => ({ status: o.status, detail: o.detail, postings: [] })),
      context
    )

    const mergedRaw = outcomes.flatMap((o) => o.jobs)
    const postings = filterAndMapJobicyJobs(mergedRaw, query, {
      contractorOnly: context?.employmentType === "CONTRACTOR",
    })
    return postings.slice(0, JOBICY_RESULT_LIMIT)
  },
}
