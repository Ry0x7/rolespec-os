import { logger } from "@/shared/lib/logger"
import { providerLabel } from "../../constants/providers"
import type {
  DiscoveryQuery,
  DiscoveryRunContext,
  PostingCompetition,
  RawPosting,
  SourceAdapter,
} from "../../types"
import { isAbortError } from "./fetch-memo"

/**
 * Freelancer.com source adapter — client projects, not employer job ads.
 *
 * Freelancer publishes a key-less, read-only search over open projects:
 * `GET https://www.freelancer.com/api/projects/0.1/projects/active/?query=…`
 * which answers `{ status: "success", result: { projects: [...], total_count } }`.
 * Each project carries `id` (number), `title`, `seo_url`
 * ("zapier/Integrasi-Gmail-WhatsApp-Instagram"), `description` (plain text with
 * `full_description=true`), `type` ("fixed" | "hourly"), `budget`
 * ({ minimum, maximum }), `currency` ({ code, sign }), `bid_stats`
 * ({ bid_count, bid_avg }), `time_submitted` (Unix seconds), `local` (boolean;
 * an on-site job), `location` ({ country: { name }, city }) and, with
 * `job_details=true`, `jobs` (skill tags, `{ id, name }`).
 * The public page for a project is `https://www.freelancer.com/projects/{seo_url}`.
 *
 * Source etiquette: `robots.txt` does not disallow `/api/`. One request per
 * query, a capped `limit`, no pagination walk and a User-Agent that says who is
 * calling. Everything it returns is untrusted input.
 */

const log = logger("discovery")

const FREELANCER_ENDPOINT = "https://www.freelancer.com/api/projects/0.1/projects/active/"
const FREELANCER_PROJECT_ORIGIN = "https://www.freelancer.com/projects/"

/** Stored on saved jobs as `sourceProvider`. */
export const FREELANCER_PROVIDER_ID = "freelancer"

/** Per-query ceiling. One page, never walked. */
export const FREELANCER_RESULT_LIMIT = 25

/** The public read hides the buyer, so a lead names the marketplace instead. */
export const FREELANCER_CLIENT_NAME = "Freelancer.com client"

const USER_AGENT = "RoleSpec-Discovery/1.0 (+https://rolespec.app; client discovery for one user)"

interface FreelancerProject {
  id?: unknown
  title?: unknown
  seo_url?: unknown
  description?: unknown
  preview_description?: unknown
  type?: unknown
  budget?: { minimum?: unknown; maximum?: unknown } | null
  currency?: { code?: unknown; sign?: unknown } | null
  bid_stats?: { bid_count?: unknown; bid_avg?: unknown } | null
  time_submitted?: unknown
  local?: unknown
  location?: { country?: { name?: unknown } | null; city?: unknown } | null
  jobs?: unknown
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

function asAmount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined
}

function formatAmount(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

/**
 * "$15–25 USD per hour" / "$250–750 USD fixed price". Built only from the
 * project's own budget fields, so the salary parser downstream reads the
 * buyer's numbers and nothing else. No budget → no salary text.
 */
export function freelancerBudgetText(project: FreelancerProject): string | undefined {
  const min = asAmount(project.budget?.minimum)
  const max = asAmount(project.budget?.maximum)
  if (min === undefined && max === undefined) return undefined
  const sign = asString(project.currency?.sign) ?? ""
  const code = asString(project.currency?.code)
  const range =
    min !== undefined && max !== undefined && max !== min
      ? `${sign}${formatAmount(min)}–${formatAmount(max)}`
      : `${min === undefined ? "up to " : max === undefined ? "from " : ""}${sign}${formatAmount((min ?? max)!)}`
  const unit = project.type === "hourly" ? "per hour" : "fixed price"
  return [range, code, unit].filter(Boolean).join(" ")
}

function extractCompetition(bidStats: FreelancerProject["bid_stats"]): PostingCompetition | undefined {
  if (!bidStats || typeof bidStats !== "object") return undefined
  const count = bidStats.bid_count
  if (typeof count !== "number" || !Number.isFinite(count) || count < 0) return undefined
  const avg = bidStats.bid_avg
  const bidAvg =
    typeof avg === "number" && Number.isFinite(avg) && avg >= 0 ? avg : undefined
  return bidAvg !== undefined
    ? { bidCount: Math.round(count), bidAvg }
    : { bidCount: Math.round(count) }
}

function skillNames(jobs: unknown): string[] {
  if (!Array.isArray(jobs)) return []
  return jobs
    .map((job) =>
      job && typeof job === "object" ? asString((job as { name?: unknown }).name) : undefined
    )
    .filter((name): name is string => Boolean(name))
}

/**
 * Maps one project. Returns null without an id, title or page slug — a project
 * without those cannot become a lead the user can open, and a shape change
 * should thin the list rather than crash the run.
 */
export function mapFreelancerProject(project: FreelancerProject): RawPosting | null {
  const externalId = asString(project.id)
  const title = asString(project.title)
  const slug = asString(project.seo_url)
  if (!externalId || !title || !slug) return null

  const isLocal = project.local === true
  const city = asString(project.location?.city)
  const country = asString(project.location?.country?.name)
  const place = [city, country].filter(Boolean).join(", ")
  const skills = skillNames(project.jobs)
  const body = asString(project.description) ?? asString(project.preview_description)
  const description = [
    body,
    skills.length > 0 ? `Skills requested: ${skills.join(", ")}` : undefined,
  ]
    .filter(Boolean)
    .join("\n\n")

  const submitted =
    typeof project.time_submitted === "number" && Number.isFinite(project.time_submitted)
      ? new Date(project.time_submitted * 1000).toISOString()
      : undefined
  const competition = extractCompetition(project.bid_stats)

  return {
    provider: FREELANCER_PROVIDER_ID,
    externalId,
    title,
    companyName: FREELANCER_CLIENT_NAME,
    url: `${FREELANCER_PROJECT_ORIGIN}${slug.split("/").map(encodeURIComponent).join("/")}`,
    location: isLocal
      ? place || "On-site (location in the project)"
      : place
        ? `Remote · client in ${place}`
        : "Remote",
    workTypeHint: isLocal ? "onsite" : "remote",
    jobTypeHint: project.type === "hourly" ? "hourly freelance" : "fixed freelance",
    salaryText: freelancerBudgetText(project),
    description: description || undefined,
    postedAt: submitted,
    ...(competition ? { competition } : {}),
    raw: {
      type: asString(project.type) ?? null,
      local: isLocal,
      skills,
    },
  }
}

/** Pulls the project list out of a response body, or null if it is not there. */
export function parseFreelancerResponse(body: unknown): RawPosting[] | null {
  if (!body || typeof body !== "object") return null
  const result = (body as { result?: unknown }).result
  if (!result || typeof result !== "object") return null
  const projects = (result as { projects?: unknown }).projects
  if (!Array.isArray(projects)) return null

  const postings: RawPosting[] = []
  for (const project of projects) {
    if (!project || typeof project !== "object") continue
    const mapped = mapFreelancerProject(project as FreelancerProject)
    if (mapped) postings.push(mapped)
  }
  return postings
}

/**
 * Role only — appending many profile capability keywords causes Freelancer's
 * query matching to silently drop to zero hits.
 */
function buildSearchTerm(query: DiscoveryQuery): string {
  return query.role.trim()
}

export const freelancerAdapter: SourceAdapter = {
  id: FREELANCER_PROVIDER_ID,
  label: providerLabel(FREELANCER_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const search = buildSearchTerm(query)
    if (!search) {
      context?.reportStatus?.(FREELANCER_PROVIDER_ID, "skipped", "empty-query")
      return []
    }

    const url = new URL(FREELANCER_ENDPOINT)
    url.searchParams.set("query", search)
    url.searchParams.set("limit", String(FREELANCER_RESULT_LIMIT))
    url.searchParams.set("full_description", "true")
    url.searchParams.set("job_details", "true")
    if (context?.localOnly === true) {
      url.searchParams.set("local_jobs_only", "true")
    }

    try {
      const response = await fetch(url, {
        signal,
        cache: "no-store",
        headers: { accept: "application/json", "user-agent": USER_AGENT },
      })

      if (!response.ok) {
        log.warn("Freelancer search returned a non-OK status", { status: response.status, search })
        context?.reportStatus?.(FREELANCER_PROVIDER_ID, "error", `http-${response.status}`)
        return []
      }

      const postings = parseFreelancerResponse(await response.json())
      if (postings === null) {
        log.warn("Freelancer response shape was not recognised", { search })
        context?.reportStatus?.(FREELANCER_PROVIDER_ID, "error", "invalid-payload")
        return []
      }

      context?.reportStatus?.(FREELANCER_PROVIDER_ID, "ok")
      return postings.slice(0, FREELANCER_RESULT_LIMIT)
    } catch (err) {
      // Includes the AbortError from the caller's timeout. A dead source costs
      // the user an empty list, never an error screen.
      const aborted = signal.aborted || isAbortError(err)
      log.warn("Freelancer search failed", { err, search })
      context?.reportStatus?.(
        FREELANCER_PROVIDER_ID,
        aborted ? "timeout" : "error",
        aborted ? undefined : "network-error"
      )
      return []
    }
  },
}
