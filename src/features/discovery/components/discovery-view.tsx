"use client"

import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Fragment, memo, useCallback, useState, useTransition } from "react"
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ExternalLink,
  Info,
  Link as LinkIcon,
  Search,
  Settings2,
  Telescope,
  UserRoundCheck,
  X,
} from "lucide-react"
import { toast } from "sonner"

import type { JobType, WorkType } from "@/generated/prisma/enums"
import type { JobRequirementFlag } from "@/features/jobs/services/job-requirements.service"
import type { AtsWatchlist } from "@/features/settings/schemas/preferences.schema"
import { JobFeedbackControl } from "@/features/feedback/components/job-feedback-control"
import { OpportunityFilterPanel } from "@/features/opportunity/components/opportunity-filter-panel"
import {
  defaultCriteria,
  groupOpportunities,
  parseFilterParams,
  sortOpportunities,
  writeFilterParams,
  type FilterableOpportunity,
  type OpportunityFilterCriteria,
} from "@/features/opportunity/filters"
import { seniorityFromTitle } from "@/features/ranking/fit-factors"
import { parseStoredSalary } from "@/features/ranking/salary"
import { Badge } from "@/shared/ui/badge"
import { Button } from "@/shared/ui/button"
import { Input } from "@/shared/ui/input"
import { Select } from "@/shared/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card"
import { EmptyState } from "@/shared/components/empty-state"
import { cn, formatDate } from "@/shared/lib/utils"
import { jobDetailHref } from "@/features/jobs/lib/job-detail-href"

import {
  addJobByUrl,
  runDiscovery,
  saveDiscoveredJob,
  saveDiscoveredJobs,
  type DiscoveryCandidate,
  type DiscoverySourceReport,
  type DiscoverySourceStatus,
  type ListingSummary,
} from "../actions/discovery.actions"
import {
  MAX_BATCH_SAVE_JOBS,
  MAX_CUSTOM_QUERY_KEYWORDS,
  MAX_CUSTOM_QUERY_ROLE_LENGTH,
  type SaveDiscoveredJobInput,
} from "../schemas/discovery.schema"
import { providerLabel } from "../constants/providers"
import {
  groupCandidatesByRole,
  variantLocationLabels,
  type RoleGroup,
} from "../lib/group-locations"
import {
  isPostedWithin,
  POSTED_WITHIN_OPTIONS,
  type PostedWithin,
} from "../lib/posted-within"
import type { DiscoveryCoverage } from "../lib/coverage"
import type { DiscoveryPresetView, PresetRoleOption } from "../presets/types"
import { DiscoveryCoverageSummary } from "./discovery-coverage-summary"
import { DiscoveryPresets } from "./discovery-presets"
import { DiscoveryRoleOptIns } from "./discovery-role-opt-ins"
import { OpportunityValueSummary } from "./opportunity-value-summary"
import { QualificationSummary } from "./qualification-summary"
import { WatchlistDialog } from "./watchlist-dialog"

interface Props {
  /** Query terms derived from the profile's active target roles, in run order. */
  queries: string[]
  /**
   * How many ACTIVE target roles the profile has. More than `queries.length`
   * means the run was capped, which the user is told rather than left to
   * notice: the roles that missed out are theirs to reorder.
   */
  activeTargetRoleCount: number
  /** The user's saved ATS board watchlist, as the dialog should first show it. */
  atsWatchlist: AtsWatchlist
  /**
   * True only when the profile answered "yes" to needing sponsorship. An
   * unanswered question never puts a chip on a row.
   */
  requiresSponsorship: boolean
  /**
   * The country the profile's locations resolve to, or null when they name none
   * this build recognises. Only used to say what the ranking is doing.
   */
  marketCountry: string | null
  /** The caller's saved searches and their alert cadence. */
  presets?: DiscoveryPresetView[]
  /** Active target roles with their provenance, for explicit opt-ins. */
  roleOptions?: PresetRoleOption[]
}

/** How a resolved market reads in the results header. */
const MARKET_COUNTRY_LABEL: Record<string, string> = {
  PH: "Philippines-first",
}

/** Preserve server Fit → MarketFit → Confidence → BM25 order unless the user picks another sort. */
const DISCOVERY_FILTER_OPTIONS = { defaultSort: "RELEVANCE" } as const

/** The saved job a row links to once it is on the board. */
type SavedMap = Record<string, string>

function candidateKey(candidate: DiscoveryCandidate): string {
  return candidate.canonicalUrl || `${candidate.provider}:${candidate.externalId}`
}

function toSavePayload(candidate: DiscoveryCandidate): SaveDiscoveredJobInput {
  return {
    provider: candidate.provider,
    externalId: candidate.externalId,
    title: candidate.title,
    companyName: candidate.companyName,
    url: candidate.url,
    location: candidate.location,
    workType: candidate.workType,
    jobType: candidate.jobType,
    salaryText: candidate.salaryText,
    description: candidate.description,
    postedAt: candidate.postedAt,
  }
}

function matchesKeywordFilter(candidate: DiscoveryCandidate, rawQuery: string): boolean {
  const tokens = rawQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = [
    candidate.title,
    candidate.companyName,
    candidate.location ?? "",
    candidate.description ?? "",
    candidate.salaryText ?? "",
    providerLabel(candidate.provider),
  ]
    .join(" ")
    .toLowerCase()
  return tokens.every((token) => haystack.includes(token))
}

/**
 * One discovered posting, in the shared filter vocabulary.
 *
 * Discovery rows carry pay as text rather than structured fields, so the same
 * server-side parser the ranking uses reads it here too. A sentence it cannot
 * read stays `null` — the filter then says "unknown" instead of guessing.
 */
function toFilterable(candidate: DiscoveryCandidate): FilterableOpportunity {
  const salary = parseStoredSalary({ salaryText: candidate.salaryText ?? null })
  return {
    id: candidateKey(candidate),
    salary: {
      min: salary?.min ?? null,
      max: salary?.max ?? null,
      currency: salary?.currency ?? null,
      period: salary?.period ?? null,
      termMonths: salary?.termMonths ?? null,
    },
    workType: candidate.workType ?? null,
    location: candidate.location ?? null,
    experience: seniorityFromTitle(candidate.title),
    // The qualification already ran the same risk heuristics a saved job gets;
    // null means the heuristics had nothing to score, not "safe".
    risk: candidate.qualification.risk.level ?? null,
    ageDays: candidate.postedAt
      ? Math.max(0, Math.floor((Date.now() - new Date(candidate.postedAt).getTime()) / 86_400_000))
      : null,
    value: candidate.opportunityValue ?? null,
  }
}

/**
 * Work-mode wording for the collapsed card. Short on purpose — the chip sits in
 * a row that already carries the provider and the posted date.
 */
const WORK_MODE_CHIP: Record<WorkType, string> = {
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  ONSITE: "On-site",
}

/** Engagement/employment-type wording for the card chip when stated by the source. */
const JOB_TYPE_CHIP: Record<JobType, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  FREELANCE: "Freelance",
  TEMPORARY: "Temporary",
}

/** The posting statements that settle the sponsorship question either way. */
const SPONSORSHIP_FLAGS: JobRequirementFlag[] = [
  "SPONSORSHIP_AVAILABLE",
  "NO_SPONSORSHIP",
]

/**
 * True when the user needs sponsorship and this posting said nothing about it.
 * Silence is the answer the user has to chase themselves, so the row says so
 * rather than leaving it inside the collapsed "Why?".
 *
 * The qualification decides whether the question is live at all: a posting that
 * hires where the user already is does not raise one, and a chip on every such
 * row is noise the user has to learn to ignore.
 */
function isSponsorshipUnknown(
  candidate: DiscoveryCandidate,
  requiresSponsorship: boolean
): boolean {
  if (!requiresSponsorship) return false
  if (candidate.qualification.sponsorshipRelevant === false) return false
  return !candidate.qualification.requirementFlags.some((flag) =>
    SPONSORSHIP_FLAGS.includes(flag)
  )
}

/** Past this many the line counts the rest rather than naming them. */
const MAX_NAMED_VARIANT_LOCATIONS = 3

/**
 * What the collapsed group line says. Named locations are the point — a board
 * that posted the same role in ten cities is only worth one row, and the user
 * decides from the list whether any of them is theirs. A posting is only ever
 * folded when it brings a location the group has not shown, so the line always
 * has something to name.
 */
function variantSummary(group: RoleGroup<DiscoveryCandidate>): string {
  const locations = variantLocationLabels(group)
  const named = locations.slice(0, MAX_NAMED_VARIANT_LOCATIONS).join(", ")
  const rest = locations.length - MAX_NAMED_VARIANT_LOCATIONS
  return `Also posted in ${named}${rest > 0 ? `, +${rest} more` : ""}`
}

interface RowProps {
  candidate: DiscoveryCandidate
  /** Set once this candidate is on the board, so the row links to it. */
  savedJobId?: string
  isSaving: boolean
  /** Precomputed by the parent so the memoized row compares on a boolean. */
  sponsorshipUnknown: boolean
  /** Stable key the user's own feedback is stored under. */
  feedbackKey?: string
  /** `open` sends the user to the saved job once the save lands. */
  onSave: (candidate: DiscoveryCandidate, options?: { open?: boolean }) => void
}

/**
 * One candidate in the result list.
 *
 * Memoized because a run returns a couple of hundred of these and saving one
 * changes exactly one row: without this, every `saved`/`savingKey` update
 * re-renders the whole list. The props are the only things a row draws from, so
 * the default shallow compare is the correct one — `candidate` objects come
 * straight out of the result array and are never rebuilt, and `onSave` is
 * stable.
 */
const CandidateRow = memo(function CandidateRow({
  candidate,
  savedJobId,
  isSaving,
  sponsorshipUnknown,
  feedbackKey,
  onSave,
}: RowProps) {
  const [showFullDescription, setShowFullDescription] = useState(false)
  const workMode = candidate.workType ? WORK_MODE_CHIP[candidate.workType] : null
  const jobTypeLabel = candidate.jobType ? JOB_TYPE_CHIP[candidate.jobType] : null
  const descriptionText = candidate.description?.trim()
  const canExpandDescription = Boolean(
    descriptionText && (descriptionText.length > 100 || descriptionText.includes("\n"))
  )

  return (
    <li className="space-y-3 rounded-md border border-border p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="break-words font-medium leading-snug">{candidate.title}</p>
          <p className="break-words text-sm text-muted-foreground">
            {candidate.companyName}
            {candidate.location ? ` · ${candidate.location}` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="neutral" size="sm">
              {providerLabel(candidate.provider)}
            </Badge>
            {workMode && (
              <Badge variant="neutral" size="sm">
                {workMode}
              </Badge>
            )}
            {jobTypeLabel && (
              <Badge variant="neutral" size="sm">
                {jobTypeLabel}
              </Badge>
            )}
            {sponsorshipUnknown && (
              <Badge variant="neutral" size="sm">
                Sponsorship unknown
              </Badge>
            )}
            <Badge variant="neutral" size="sm" title={candidate.qualification.marketFit.reason}>
              {candidate.qualification.marketFit.label}
            </Badge>
            {candidate.salaryText && (
              <span
                className="max-w-[26ch] truncate text-xs text-muted-foreground"
                title={candidate.salaryText}
              >
                {candidate.salaryText}
              </span>
            )}
            {candidate.postedAt && (
              <span className="text-xs text-muted-foreground">
                Posted {formatDate(candidate.postedAt)}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={candidate.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-400 underline-offset-4 hover:underline"
          >
            View
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          {savedJobId ? (
            <span className="inline-flex items-center gap-2">
              <Badge variant="success" size="sm">
                <Check className="h-3 w-3" aria-hidden="true" />
                Saved
              </Badge>
              <Link
                href={jobDetailHref(savedJobId)}
                className="text-sm font-medium text-brand-400 underline-offset-4 hover:underline"
              >
                Open
              </Link>
              <Link
                href={jobDetailHref(savedJobId, "prepare")}
                className="text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
              >
                Tailor
              </Link>
            </span>
          ) : (
            <>
              <Button
                size="sm"
                variant="secondary"
                loading={isSaving}
                onClick={() => onSave(candidate)}
              >
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={isSaving}
                onClick={() => onSave(candidate, { open: true })}
              >
                Save &amp; open
              </Button>
            </>
          )}
        </div>
      </div>

      {descriptionText && (
        <div className="space-y-1">
          <p
            className={cn(
              "whitespace-pre-line text-sm text-muted-foreground",
              !showFullDescription && "line-clamp-2"
            )}
          >
            {descriptionText}
          </p>
          {canExpandDescription && (
            <button
              type="button"
              onClick={() => setShowFullDescription((current) => !current)}
              aria-expanded={showFullDescription}
              className="text-xs font-medium text-brand-400 underline-offset-4 hover:underline"
            >
              {showFullDescription ? "Hide description" : "Show more"}
            </button>
          )}
        </div>
      )}

      <QualificationSummary
        qualification={candidate.qualification}
        confidence={candidate.confidence}
      />

      {candidate.opportunityValue ? (
        <OpportunityValueSummary value={candidate.opportunityValue} />
      ) : null}

      {feedbackKey ? (
        <JobFeedbackControl
          postingKey={feedbackKey}
          title={candidate.title}
          companyName={candidate.companyName}
          location={candidate.location ?? null}
          url={candidate.url}
          initialVerdict={candidate.feedback ?? null}
          hint="Applies to your next ranking and saved-search run."
        />
      ) : null}
    </li>
  )
})

/** Per-provider detail, one line each — the evidence behind the summary. */
const SOURCE_STATUS_SUFFIX: Record<DiscoverySourceStatus, string> = {
  ok: "",
  timeout: " (timed out)",
  error: " (failed)",
  skipped: " (not set up)",
}

/** Past this many unconfigured sources the line names none of them. */
const MAX_NAMED_SKIPPED_SOURCES = 4

/** The length past which the one-line source summary stops naming them. */
const MAX_SOURCE_LINE_CHARS = 120

function sourcesTooltip(sources: DiscoverySourceReport[]): string {
  return sources
    .map(
      (source) =>
        `${source.label} — ${source.count === 1 ? "1 posting" : `${source.count} postings`} · ` +
        `${source.ms} ms${SOURCE_STATUS_SUFFIX[source.status]}`
    )
    .join("\n")
}

/**
 * One muted line saying how the run's sources actually went.
 *
 * Sources that answered normally are a count, not a list — the point is the
 * ones that did not, so those are named. A provider that ran fine and simply
 * had nothing appears only in the tooltip: "0 postings" is not a problem the
 * user needs to act on, and listing it would read as a failure.
 */
function SourceSummary({ sources }: { sources: DiscoverySourceReport[] }) {
  if (sources.length === 0) return null

  const ok = sources.filter((source) => source.status === "ok")
  const timedOut = sources.filter((source) => source.status === "timeout")
  const failed = sources.filter((source) => source.status === "error")
  const skipped = sources.filter((source) => source.status === "skipped")
  const names = (list: DiscoverySourceReport[]) =>
    list.map((source) => source.label).join(", ")

  const segments = [
    sources.length === 1 ? "1 source" : `${sources.length} sources`,
    `${ok.length} ok`,
  ]
  if (timedOut.length > 0) {
    segments.push(`${timedOut.length} timed out (${names(timedOut)})`)
  }
  if (failed.length > 0) {
    segments.push(`${failed.length} failed (${names(failed)})`)
  }
  if (skipped.length > 0) {
    // A short list of unconfigured boards is more useful named than counted —
    // the user can only act on a name. Past a handful, or past a line that
    // still reads at a glance, fall back to the count; the tooltip still lists
    // every one of them.
    const named = `${skipped.length} not set up (${names(skipped)})`
    const withNames = [...segments, named].join(" · ")
    segments.push(
      skipped.length <= MAX_NAMED_SKIPPED_SOURCES &&
        withNames.length <= MAX_SOURCE_LINE_CHARS
        ? named
        : `${skipped.length} not set up`
    )
  }

  return (
    <p
      className="flex items-center gap-1.5 text-xs text-muted-foreground"
      title={sourcesTooltip(sources)}
    >
      {timedOut.length + failed.length > 0 && (
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{segments.join(" · ")}</span>
    </p>
  )
}

function formatSourceLatency(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`
}

const SOURCE_STATUS_DOT: Record<DiscoverySourceStatus, string> = {
  ok: "bg-green-500",
  timeout: "bg-amber-500",
  error: "bg-red-500",
  skipped: "bg-muted-foreground/50",
}

const SOURCE_STATUS_LABEL: Record<DiscoverySourceStatus, string | null> = {
  ok: null,
  timeout: "timed out",
  error: "error",
  skipped: "skipped",
}

/**
 * Inspectable, keyboard- and touch-accessible per-source breakdown. Every
 * pill shows the source's label, count, latency (when > 0), and status, and
 * doubles as a one-click filter over the loaded results.
 */
function SourceStatusStrip({
  sources,
  selectedSource,
  onSelect,
  totalCount,
  webCount,
}: {
  sources: DiscoverySourceReport[]
  selectedSource: string | null
  onSelect: (provider: string | null) => void
  totalCount: number
  webCount: number
}) {
  if (sources.length === 0) return null

  const hasWebSource = sources.some((source) => source.provider === "web")

  return (
    <div
      role="group"
      aria-label="Filter by source"
      className="flex flex-wrap items-center gap-1.5 pt-1"
    >
      <button
        type="button"
        aria-pressed={selectedSource === null}
        onClick={() => onSelect(null)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          selectedSource === null
            ? "border-brand-600 bg-brand-700 text-white"
            : "border-border bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <span>All sources</span>
        <span className="opacity-80">{totalCount}</span>
      </button>

      {sources.map((source) => {
        const selected = selectedSource === source.provider
        const statusText = SOURCE_STATUS_LABEL[source.status]
        return (
          <button
            key={source.provider}
            type="button"
            aria-pressed={selected}
            title={source.detail ? `${source.label}: ${source.detail}` : undefined}
            onClick={() => onSelect(selected ? null : source.provider)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "border-brand-600 bg-brand-700 text-white"
                : source.status === "error"
                  ? "border-red-500/40 bg-red-500/10 text-red-700 hover:bg-red-500/20 dark:text-red-300"
                  : source.status === "timeout"
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    : source.status === "skipped"
                      ? "border-border bg-muted/30 text-muted-foreground hover:bg-muted/60"
                      : "border-border bg-muted/60 text-foreground hover:bg-muted"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-1.5 w-1.5 shrink-0 rounded-full",
                selected ? "bg-white" : SOURCE_STATUS_DOT[source.status]
              )}
            />
            <span>{source.label}</span>
            <span className="opacity-80">{source.count}</span>
            {source.ms > 0 && (
              <span className="text-[11px] opacity-70">{formatSourceLatency(source.ms)}</span>
            )}
            {statusText && (
              <span className="text-[11px] opacity-85">· {statusText}</span>
            )}
          </button>
        )
      })}

      {webCount > 0 && !hasWebSource && (
        <button
          type="button"
          aria-pressed={selectedSource === "web"}
          onClick={() => onSelect(selectedSource === "web" ? null : "web")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            selectedSource === "web"
              ? "border-brand-600 bg-brand-700 text-white"
              : "border-border bg-muted/60 text-foreground hover:bg-muted"
          )}
        >
          <span>{providerLabel("web")}</span>
          <span className="opacity-80">{webCount}</span>
        </button>
      )}
    </div>
  )
}

/**
 * The discovery surface: run the profile-derived searches, look at what came
 * back, save the ones worth tracking. Nothing here applies to anything — a
 * candidate only ever becomes an INTERESTED job the user chose to save.
 */
export function DiscoveryView({
  queries,
  activeTargetRoleCount,
  atsWatchlist,
  requiresSponsorship,
  marketCountry,
  presets = [],
  roleOptions = [],
}: Props) {
  const [isSearching, startSearch] = useTransition()
  const [activeSearchMode, setActiveSearchMode] = useState<
    "profile" | "quick" | "preset" | null
  >(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [editingWatchlist, setEditingWatchlist] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [candidates, setCandidates] = useState<DiscoveryCandidate[]>([])
  /** Postings the Opportunity Value settings excluded; shown, never dropped. */
  const [excluded, setExcluded] = useState<DiscoveryCandidate[]>([])
  // How the run's sources behaved. Cleared implicitly by the next run.
  const [sources, setSources] = useState<DiscoverySourceReport[]>([])
  /** Honest counts of what the last run could verify, remove, or read. */
  const [coverage, setCoverage] = useState<DiscoveryCoverage | null>(null)
  const [runningPresetId, setRunningPresetId] = useState<string | null>(null)
  const [quickRole, setQuickRole] = useState("")
  const [quickKeywords, setQuickKeywords] = useState("")
  const [lastCustomQuery, setLastCustomQuery] = useState<{
    role: string
    keywords?: string[]
  } | null>(null)
  const [selectedSource, setSelectedSource] = useState<string | null>(null)
  const [keywordFilter, setKeywordFilter] = useState("")
  const [saved, setSaved] = useState<SavedMap>({})
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [showRuledOut, setShowRuledOut] = useState(false)
  // On by default for everyone: a posting that states it only hires somewhere
  // the user is not is noise in a list they are scanning, whether or not they
  // would relocate. Those postings are never dropped — the labelled count says
  // how many are hidden and one click puts them back. Client-side only:
  // nothing about this choice is stored.
  const [hideRestricted, setHideRestricted] = useState(true)
  // Freshness, off by default: a narrower window is the user's call, and it
  // hides every posting from a source that publishes no date.
  const [postedWithin, setPostedWithin] = useState<PostedWithin>("any")
  const [hideSaved, setHideSaved] = useState(false)
  const [isSavingAll, setIsSavingAll] = useState(false)
  // Which grouped roles have their other locations showing, keyed by the
  // primary row's key. Collapsed by default: the whole point of the fold is a
  // shorter list.
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
  // The ranking rule, on request. Collapsed by default so the header stays one
  // line for the user who already knows what the order means.
  const [showOrderHelp, setShowOrderHelp] = useState(false)
  const [urlInput, setUrlInput] = useState("")
  const [isAdding, startAdd] = useTransition()
  const [addError, setAddError] = useState<string | null>(null)
  // Set only when the pasted URL turned out to be a careers index. `sourceUrl`
  // is what the user actually typed, so "Fetch more" asks the same question
  // again with an offset rather than re-deriving the page it landed on.
  const [listing, setListing] = useState<(ListingSummary & { sourceUrl: string }) | null>(null)

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // The URL is the filter's source of truth, so a shared link, a reload and
  // Back all land on the same view. Default sort is `RELEVANCE`, preserving
  // server Fit → MarketFit → Confidence → BM25 ranking unless the user picks
  // another sort.
  const searchSignature = searchParams.toString()
  const [criteria, setCriteria] = useState<OpportunityFilterCriteria>(() =>
    parseFilterParams(searchParams, DISCOVERY_FILTER_OPTIONS)
  )
  // A soft navigation to another `/discovery?...` (a link, Back/Forward) keeps
  // this component mounted, so the URL can change under it. When the new URL is
  // not what the current criteria serialise to, it did not come from the write
  // below: re-read it. Adjusting during render, not in an effect, means the
  // write effect never sees the new URL with the old state and writes the old
  // filters back over it. Our own writes serialise to the same query, so they
  // are a no-op here. Same pattern as `useJobFilters`.
  const [lastObservedSignature, setLastObservedSignature] = useState(searchSignature)
  if (searchSignature !== lastObservedSignature) {
    setLastObservedSignature(searchSignature)
    const fromUrl = parseFilterParams(
      new URLSearchParams(searchSignature),
      DISCOVERY_FILTER_OPTIONS
    )
    // Compare meaning, not query-string order: Next may normalise the order of
    // our own write, and a string comparison would then treat it as an external
    // navigation and re-set state on every render.
    if (JSON.stringify(fromUrl) !== JSON.stringify(criteria)) {
      setCriteria(fromUrl)
    }
  }
  const updateCriteria = useCallback(
    (next: OpportunityFilterCriteria) => {
      setCriteria(next)
      const params = writeFilterParams(
        new URLSearchParams(searchSignature),
        next,
        DISCOVERY_FILTER_OPTIONS
      )
      const query = params.toString()
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    },
    [pathname, router, searchSignature]
  )

  // Stable, so the memoized rows do not all re-render on every state change.
  const handleSave = useCallback(
    (candidate: DiscoveryCandidate, options?: { open?: boolean }) => {
      const key = candidateKey(candidate)
      setSavingKey(key)

      void saveDiscoveredJob(toSavePayload(candidate))
        .then((result) => {
          if ("error" in result) {
            toast.error(result.error)
            return
          }
          setSaved((current) => ({ ...current, [key]: result.id }))
          toast.success(result.duplicate ? "Already on your board" : "Saved to your jobs")
          if (options?.open) router.push(jobDetailHref(result.id))
        })
        .finally(() => setSavingKey(null))
    },
    [router]
  )

  // One pasted URL joins the same list as a searched posting, at the top so the
  // user can see what came back without hunting for it. A careers index page
  // brings several at once and leaves a header saying where they came from.
  const runAddByUrl = useCallback((url: string, offset?: number) => {
    setAddError(null)
    startAdd(async () => {
      const result = await addJobByUrl(url, offset ? { offset } : undefined)

      if ("error" in result) {
        setAddError(result.error)
        return
      }

      setHasRun(true)

      if ("listing" in result) {
        const keys = new Set(result.candidates.map(candidateKey))
        setCandidates((current) => [
          ...result.candidates,
          ...current.filter((candidate) => !keys.has(candidateKey(candidate))),
        ])
        setExpandedGroups({})
        setSaved((current) => ({
          ...current,
          ...Object.fromEntries(
            result.candidates
              .filter((candidate) => candidate.savedJobId)
              .map((candidate) => [candidateKey(candidate), candidate.savedJobId as string])
          ),
        }))
        setListing({ ...result.listing, sourceUrl: url })
        setUrlInput("")
        toast.success(
          result.candidates.length === 1
            ? `Found 1 posting on ${result.listing.host}`
            : `Found ${result.candidates.length} postings on ${result.listing.host}`
        )
        return
      }

      const key = candidateKey(result.candidate)
      setCandidates((current) => [
        result.candidate,
        ...current.filter((candidate) => candidateKey(candidate) !== key),
      ])
      setExpandedGroups({})
      if (result.candidate.savedJobId) {
        setSaved((current) => ({ ...current, [key]: result.candidate.savedJobId as string }))
      }
      setUrlInput("")
      toast.success(
        result.extractionMethod === "ats-api"
          ? "Read the full posting from the company's job board"
          : result.extractionMethod === "json-ld"
            ? "Read the posting from the page"
            : "Added — the page had no posting data, so check the details"
      )
    })
  }, [])

  function applyRunResult(
    result: Exclude<Awaited<ReturnType<typeof runDiscovery>>, { error: string }>,
    label?: string
  ) {
    setHasRun(true)
    setSearchError(null)
    setCandidates(result.candidates)
    setExcluded(result.excluded ?? [])
    setExpandedGroups({})
    setSources(result.sources ?? [])
    setCoverage(result.coverage ?? null)
    setSelectedSource(null)
    setKeywordFilter("")
    setLastCustomQuery(result.customQuery ?? null)
    setSaved(
      Object.fromEntries(
        result.candidates
          .filter((candidate) => candidate.savedJobId)
          .map((candidate) => [candidateKey(candidate), candidate.savedJobId as string])
      )
    )

    toast.success(
      `${label ? `${label}: ` : ""}${
        result.candidates.length === 1
          ? "found 1 posting"
          : `found ${result.candidates.length} postings`
      }`
    )
  }

  const handleSearch = () => {
    setSearchError(null)
    setActiveSearchMode("profile")
    startSearch(async () => {
      try {
        const result = await runDiscovery()
        if ("error" in result) {
          setSearchError(result.error)
          toast.error(result.error)
          return
        }

        applyRunResult(result)
      } finally {
        setActiveSearchMode(null)
      }
    })
  }

  const handleQuickSearch = (event?: React.FormEvent) => {
    event?.preventDefault()
    const role = quickRole.trim()
    if (!role) return
    const keywords = quickKeywords
      .split(",")
      .map((term) => term.trim())
      .filter(Boolean)
      .slice(0, MAX_CUSTOM_QUERY_KEYWORDS)

    setSearchError(null)
    setActiveSearchMode("quick")
    startSearch(async () => {
      try {
        const result = await runDiscovery({
          customQuery: {
            role,
            ...(keywords.length > 0 ? { keywords } : {}),
          },
        })
        if ("error" in result) {
          setSearchError(result.error)
          toast.error(result.error)
          return
        }

        applyRunResult(result, role)
      } finally {
        setActiveSearchMode(null)
      }
    })
  }

  const handleRunPreset = (preset: DiscoveryPresetView) => {
    setSearchError(null)
    setActiveSearchMode("preset")
    setRunningPresetId(preset.id)
    startSearch(async () => {
      try {
        const result = await runDiscovery({ presetId: preset.id })
        if ("error" in result) {
          setSearchError(result.error)
          toast.error(result.error)
          return
        }
        applyRunResult(result, preset.name)
        // The server recorded lastRunAt and acknowledged the alert; refresh the
        // saved-search list without discarding the results held in this view.
        router.refresh()
      } finally {
        setRunningPresetId(null)
        setActiveSearchMode(null)
      }
    })
  }

  const handleAddByUrl = () => {
    const url = urlInput.trim()
    if (!url) return
    runAddByUrl(url)
  }

  // Batched save: send up to MAX_BATCH_SAVE_JOBS unsaved postings in one Server
  // Action roundtrip so `/jobs` revalidates once instead of N times.
  const handleSaveAllVisible = () => {
    const unsaved = eligibleCandidates.filter((c) => !saved[candidateKey(c)])
    if (unsaved.length === 0) return
    const batch = unsaved.slice(0, MAX_BATCH_SAVE_JOBS)
    setIsSavingAll(true)
    void saveDiscoveredJobs(batch.map(toSavePayload))
      .then((result) => {
        if ("error" in result) {
          toast.error(result.error)
          return
        }
        if (result.saved.length > 0) {
          setSaved((current) => ({
            ...current,
            ...Object.fromEntries(result.saved.map((entry) => [entry.key, entry.id])),
          }))
        }
        const newlySaved = result.saved.filter((entry) => !entry.duplicate).length
        const totalSaved = result.saved.length
        if (result.failed > 0 && totalSaved > 0) {
          toast.success(
            `Saved ${totalSaved} ${totalSaved === 1 ? "posting" : "postings"} (${result.failed} failed)`
          )
        } else if (result.failed > 0 && totalSaved === 0) {
          toast.error("Could not save the selected postings. Please try again.")
        } else if (newlySaved === 0 && totalSaved > 0) {
          toast.success("Already on your board")
        } else {
          toast.success(
            totalSaved === 1 ? "Saved 1 posting" : `Saved ${totalSaved} postings`
          )
        }
      })
      .finally(() => setIsSavingAll(false))
  }

  // Ruled-out postings stay in the result and out of the way: the verdict is a
  // heuristic, so the user must always be able to see what it hid.
  const ruledOutCount = candidates.filter(
    (candidate) => candidate.qualification.verdict === "BLOCKED"
  ).length
  const shortlist = showRuledOut
    ? candidates
    : candidates.filter((candidate) => candidate.qualification.verdict !== "BLOCKED")

  // Postings that stated they only hire somewhere else. Same rule as ruled-out:
  // they are filtered out of the way, never out of the result.
  const restrictedCount = shortlist.filter(
    (candidate) => candidate.qualification.marketFit.fit === "RESTRICTED"
  ).length
  const inMarket =
    hideRestricted && restrictedCount > 0
      ? shortlist.filter((candidate) => candidate.qualification.marketFit.fit !== "RESTRICTED")
      : shortlist

  // Freshness is a view choice, applied last so the counts above are unaffected.
  const fresh =
    postedWithin === "any"
      ? inMarket
      : inMarket.filter((candidate) => isPostedWithin(candidate.postedAt, postedWithin))
  const savedCount = fresh.filter((c) => saved[candidateKey(c)]).length
  const unarchived = hideSaved
    ? fresh.filter((candidate) => !saved[candidateKey(candidate)])
    : fresh
  const sourceFiltered =
    selectedSource === null
      ? unarchived
      : unarchived.filter((candidate) => candidate.provider === selectedSource)
  const visible =
    keywordFilter.trim() === ""
      ? sourceFiltered
      : sourceFiltered.filter((candidate) => matchesKeywordFilter(candidate, keywordFilter))
  const webCandidateCount = candidates.filter((candidate) => candidate.provider === "web").length
  // Some sources never publish a date (BambooHR/Freshteam list mode). A window
  // hides them, so say how many rather than let them disappear silently.
  const undatedHiddenCount =
    postedWithin === "any" ? 0 : inMarket.filter((candidate) => !candidate.postedAt).length

  // Compensation and Opportunity Value filter over the rows the view already
  // decided to show: a filter never resurrects a ruled-out or hidden posting.
  const byKey = new Map(visible.map((candidate) => [candidateKey(candidate), candidate]))
  const filtered = groupOpportunities(visible.map(toFilterable), criteria)
  const eligibleCandidates = sortOpportunities(filtered.eligible, criteria.sort, criteria.currency)
    .map((entry) => byKey.get(entry.id))
    .filter((candidate): candidate is DiscoveryCandidate => Boolean(candidate))
  const unknownCandidates = filtered.unknown
    .map((entry) => byKey.get(entry.id))
    .filter((candidate): candidate is DiscoveryCandidate => Boolean(candidate))

  // One excluded list: the server's settings-level exclusions and the ones this
  // screen's filters just made. Each keeps its reason.
  const seenExcluded = new Set<string>()
  const excludedEntries = [
    ...excluded.map((candidate) => ({
      candidate,
      reasons: (candidate.opportunityValue?.rejections ?? [])
        .filter((rejection) => rejection.severity === "BLOCK")
        .map((rejection) => rejection.message),
    })),
    ...filtered.excluded.map((entry) => ({
      candidate: byKey.get(entry.item.id) ?? null,
      reasons: entry.reasons,
    })),
  ].filter((entry): entry is { candidate: DiscoveryCandidate; reasons: string[] } => {
    if (!entry.candidate) return false
    const key = candidateKey(entry.candidate)
    if (seenExcluded.has(key)) return false
    seenExcluded.add(key)
    return true
  })

  const filterCounts = {
    eligible: eligibleCandidates.length,
    unknown: unknownCandidates.length,
    excluded: excludedEntries.length,
  }

  const shownCount = eligibleCandidates.length + unknownCandidates.length
  const isNarrowed = shownCount !== candidates.length
  const unsavedVisibleCount = eligibleCandidates.filter((c) => !saved[candidateKey(c)]).length
  const hasQuickViewFilters =
    selectedSource !== null ||
    keywordFilter.trim() !== "" ||
    postedWithin !== "any" ||
    hideSaved

  // Grouping is the last step, after every filter, so a variant that a filter
  // removed is never folded back in and the counts above are unaffected.
  const groups = groupCandidatesByRole(eligibleCandidates)
  // How much the fold actually hid, counted over the rows on screen. The
  // posting count in the title is over every candidate, so the two never mix.
  const foldedVariantCount = groups.reduce((total, group) => total + group.variants.length, 0)
  const foldedGroupCount = groups.filter((group) => group.variants.length > 0).length

  return (
    <div className="space-y-6">
      {editingWatchlist && (
        <WatchlistDialog
          watchlist={atsWatchlist}
          onClose={() => setEditingWatchlist(false)}
        />
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <CardTitle>Search jobs</CardTitle>
              <CardDescription>
                {queries.length > 0
                  ? "Run your active Career Profile target roles or type any role for a quick ad-hoc search."
                  : "Search any role below, paste a posting link, or add target roles in your Career Profile for one-click runs."}
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="shrink-0"
              onClick={() => setEditingWatchlist(true)}
            >
              <Settings2 className="h-4 w-4" aria-hidden="true" />
              Watched companies
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {queries.length > 0 ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {queries.map((query) => (
                    <Badge key={query} variant="brand">
                      {query}
                    </Badge>
                  ))}
                </div>
                {activeTargetRoleCount > queries.length && (
                  <p className="text-xs text-muted-foreground">
                    Searching the top {queries.length} of {activeTargetRoleCount} target
                    roles by priority —{" "}
                    <Link
                      href="/career-profile#target-roles"
                      className="font-medium text-brand-400 underline-offset-4 hover:underline"
                    >
                      reorder them in your Career Profile
                    </Link>
                  </p>
                )}
                <DiscoveryRoleOptIns roles={roleOptions} />
              </div>
              <Button
                onClick={handleSearch}
                loading={isSearching && activeSearchMode === "profile"}
                disabled={isSearching || isAdding}
              >
                {isSearching && activeSearchMode === "profile" ? null : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                {isSearching && activeSearchMode === "profile"
                  ? "Searching…"
                  : "Search profile roles"}
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 px-3 py-2.5 text-sm">
                <UserRoundCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="min-w-0 text-muted-foreground">
                  No active target roles in your Career Profile yet. Use Quick search
                  below, or{" "}
                  <Link
                    href="/career-profile"
                    className="font-medium text-brand-400 underline-offset-4 hover:underline"
                  >
                    add target roles in your Career Profile
                  </Link>{" "}
                  for one-click profile runs.
                </p>
              </div>
              <DiscoveryRoleOptIns roles={roleOptions} />
            </div>
          )}

          <form
            onSubmit={handleQuickSearch}
            className="space-y-2 border-t border-border pt-4"
          >
            <div className="space-y-0.5">
              <label htmlFor="quick-search-role" className="text-sm font-medium">
                Quick job search
              </label>
              <p className="text-xs text-muted-foreground">
                Search any role right now without changing your Career Profile.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="quick-search-role"
                type="text"
                maxLength={MAX_CUSTOM_QUERY_ROLE_LENGTH}
                placeholder='Role, e.g. "Frontend Developer", "Virtual Assistant", "DevOps Engineer"'
                value={quickRole}
                onChange={(event) => setQuickRole(event.target.value)}
                disabled={isSearching}
                className="sm:flex-[1.3]"
              />
              <Input
                id="quick-search-keywords"
                aria-label="Quick search keywords (optional)"
                type="text"
                placeholder="Optional keywords (comma-separated)"
                value={quickKeywords}
                onChange={(event) => setQuickKeywords(event.target.value)}
                disabled={isSearching}
                className="sm:flex-1"
              />
              <Button
                type="submit"
                variant={queries.length === 0 ? "default" : "secondary"}
                className="shrink-0"
                loading={isSearching && activeSearchMode === "quick"}
                disabled={isSearching || isAdding || !quickRole.trim()}
              >
                {isSearching && activeSearchMode === "quick" ? null : (
                  <Search className="h-4 w-4" aria-hidden="true" />
                )}
                {isSearching && activeSearchMode === "quick"
                  ? "Searching…"
                  : "Quick search"}
              </Button>
            </div>
          </form>

          <div className="space-y-2 border-t border-border pt-4">
            <label htmlFor="add-by-url" className="text-sm font-medium">
              Have a link already?
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="add-by-url"
                type="url"
                inputMode="url"
                placeholder="https://company.com/careers/engineer"
                value={urlInput}
                onChange={(event) => setUrlInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleAddByUrl()
                }}
                disabled={isAdding}
              />
              <Button
                variant="secondary"
                className="shrink-0"
                onClick={handleAddByUrl}
                loading={isAdding}
                disabled={!urlInput.trim()}
              >
                {isAdding ? null : <LinkIcon className="h-4 w-4" aria-hidden="true" />}
                {isAdding ? "Reading…" : "Add by URL"}
              </Button>
            </div>
            {addError && (
              <p className="text-sm text-destructive" role="alert">
                {addError} If the page blocks automated access, use the browser
                extension to clip it.
              </p>
            )}
          </div>

          {searchError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-error/30 bg-error/10 px-3 py-2.5 text-sm text-error"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="min-w-0 flex-1">{searchError}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <DiscoveryPresets
        presets={presets}
        roles={roleOptions}
        onRun={handleRunPreset}
        runningPresetId={runningPresetId}
        disabled={isSearching || isAdding}
      />

      {candidates.length > 0 && (
        <OpportunityFilterPanel
          criteria={criteria}
          onChange={updateCriteria}
          onReset={() => updateCriteria(defaultCriteria("RELEVANCE"))}
          defaultSort="RELEVANCE"
          storageKey="rolespec:opportunity-filters:discovery:v1"
          counts={filterCounts}
          disabled={isAdding}
        />
      )}

      {hasRun && !searchError && candidates.length === 0 && (
        <EmptyState
          icon={Telescope}
          title="No postings came back"
          description="The sources had nothing for these roles right now. Try a broader role in Quick search, try again later, or adjust your target roles."
        />
      )}

      {excludedEntries.length > 0 && (
        <Card data-testid="excluded-postings">
          <CardHeader>
            <CardTitle>
              {excludedEntries.length === 1
                ? "1 posting excluded"
                : `${excludedEntries.length} postings excluded`}
            </CardTitle>
            <CardDescription>
              These state pay or terms you asked to filter out, or fail a filter you
              set. They stay listed so you can see exactly what was hidden and why.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {excludedEntries.map(({ candidate, reasons }) => (
                <li key={candidateKey(candidate)} className="space-y-1 border-b border-border pb-2 last:border-0 last:pb-0">
                  <p className="text-sm font-medium">
                    {candidate.companyName} — {candidate.title}
                  </p>
                  <ul className="space-y-0.5">
                    {reasons.map((reason) => (
                      <li key={reason} className="text-xs text-red-400">
                        {reason}
                      </li>
                    ))}
                  </ul>
                  {candidate.url ? (
                    <a
                      href={candidate.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-brand-400 underline-offset-4 hover:underline"
                    >
                      View posting
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {candidates.length > 0 && (
        <Card
          aria-busy={isSearching}
          className={cn(
            "transition-opacity",
            isSearching && "pointer-events-none opacity-60"
          )}
        >
          <CardHeader>
            <CardTitle>
              {isNarrowed
                ? `Showing ${shownCount} of ${candidates.length} ${
                    candidates.length === 1 ? "posting" : "postings"
                  }`
                : candidates.length === 1
                  ? "1 posting"
                  : `${candidates.length} postings`}
            </CardTitle>
            <CardDescription>
              {lastCustomQuery ? `Quick search: "${lastCustomQuery.role}" · ` : ""}
              Ranked against your Career Profile, best first
              {marketCountry && MARKET_COUNTRY_LABEL[marketCountry]
                ? ` · ${MARKET_COUNTRY_LABEL[marketCountry]}`
                : ""}
              . Saving a posting tracks it as Interested. Nothing is ever applied
              to for you.{" "}
              <button
                type="button"
                onClick={() => setShowOrderHelp((current) => !current)}
                aria-expanded={showOrderHelp}
                aria-controls="discovery-order-help"
                className="inline-flex items-center gap-1 font-medium text-brand-400 underline-offset-4 hover:underline"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
                How this is ordered
              </button>
            </CardDescription>
            {showOrderHelp && (
              <p id="discovery-order-help" className="text-xs text-muted-foreground">
                Fit first, then where the role is open (Philippines, APAC,
                worldwide, then elsewhere), then how much evidence the posting is
                current and actionable. A Strong fit with low confidence sorts
                with Worth-a-look.
              </p>
            )}
            <SourceSummary sources={sources} />
            <SourceStatusStrip
              sources={sources}
              selectedSource={selectedSource}
              onSelect={setSelectedSource}
              totalCount={candidates.length}
              webCount={webCandidateCount}
            />
            {coverage ? <DiscoveryCoverageSummary coverage={coverage} /> : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {listing && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                <p className="min-w-0 flex-1 text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {listing.fetched === 1
                      ? `1 posting from ${listing.host}`
                      : `${listing.fetched} postings from ${listing.host}`}
                  </span>
                  {listing.remaining.length > 0 &&
                    ` · ${listing.remaining.length} more ${
                      listing.remaining.length === 1 ? "link" : "links"
                    } not fetched`}
                  {/* Links that were tried and answered with nothing — a 403, a
                      dead posting, or the page running out of the time budget. */}
                  {listing.skipped > 0 && ` · ${listing.skipped} could not be read`}
                </p>
                {listing.remaining.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => runAddByUrl(listing.sourceUrl, listing.fetched)}
                    loading={isAdding}
                  >
                    {isAdding ? "Reading…" : "Fetch more"}
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setListing(null)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Dismiss listing summary"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  aria-label="Filter loaded results"
                  placeholder="Filter by title, company, or skill…"
                  value={keywordFilter}
                  onChange={(event) => setKeywordFilter(event.target.value)}
                  className="h-8 pl-8 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                Posted
                <Select
                  aria-label="Posted within"
                  value={postedWithin}
                  onChange={(event) => setPostedWithin(event.target.value as PostedWithin)}
                  className="h-8 w-auto py-0 text-sm sm:h-8"
                >
                  {POSTED_WITHIN_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </label>
              {restrictedCount > 0 && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={hideRestricted}
                    onChange={(event) => setHideRestricted(event.target.checked)}
                    className="h-4 w-4 rounded border-border accent-brand-500"
                  />
                  Hide postings limited to other regions ({restrictedCount})
                </label>
              )}
              {savedCount > 0 && (
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={hideSaved}
                    onChange={(event) => setHideSaved(event.target.checked)}
                    className="h-4 w-4 rounded border-border accent-brand-500"
                  />
                  Hide saved ({savedCount})
                </label>
              )}
              {unsavedVisibleCount > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleSaveAllVisible}
                  loading={isSavingAll}
                  disabled={isSavingAll}
                >
                  {isSavingAll
                    ? "Saving…"
                    : unsavedVisibleCount > MAX_BATCH_SAVE_JOBS
                      ? `Save top ${MAX_BATCH_SAVE_JOBS} visible`
                      : `Save all visible (${unsavedVisibleCount})`}
                </Button>
              )}
            </div>
            {undatedHiddenCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {undatedHiddenCount} without a posted date hidden
              </p>
            )}
            {foldedVariantCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {foldedVariantCount === 1 ? "1 other location" : `${foldedVariantCount} other locations`}{" "}
                folded under {foldedGroupCount === 1 ? "1 role" : `${foldedGroupCount} roles`}
              </p>
            )}
            {ruledOutCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRuledOut((current) => !current)}
                aria-pressed={showRuledOut}
                className="text-sm font-medium text-brand-400 underline-offset-4 hover:underline"
              >
                {showRuledOut
                  ? `Hide ${ruledOutCount} ruled out`
                  : `Show ${ruledOutCount} ruled out`}
              </button>
            )}
            {groups.length === 0 && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <p>
                  No posting passes every filter. {unknownCandidates.length} need more
                  info and {excludedEntries.length} are excluded — both are listed on
                  this page, unchanged.
                </p>
                {hasQuickViewFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSource(null)
                      setKeywordFilter("")
                      setPostedWithin("any")
                      setHideSaved(false)
                    }}
                    className="text-sm font-medium text-brand-400 underline-offset-4 hover:underline"
                  >
                    Clear view filters
                  </button>
                )}
              </div>
            )}
            {unknownCandidates.length > 0 && (
              <section
                aria-labelledby="discovery-unknown-heading"
                className="space-y-2 rounded-md border border-border p-3"
              >
                <h3 id="discovery-unknown-heading" className="text-sm font-medium">
                  Needs more info ({unknownCandidates.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  These postings do not state enough for your filters to judge them.
                  Nothing was assumed.
                </p>
                <ul className="space-y-3">
                  {unknownCandidates.map((candidate) => {
                    const key = candidateKey(candidate)
                    return (
                      <CandidateRow
                        key={key}
                        candidate={candidate}
                        savedJobId={saved[key]}
                        isSaving={savingKey === key}
                        sponsorshipUnknown={isSponsorshipUnknown(
                          candidate,
                          requiresSponsorship
                        )}
                        feedbackKey={candidate.feedbackKey}
                        onSave={handleSave}
                      />
                    )
                  })}
                </ul>
              </section>
            )}
            <ul className="space-y-3">
              {groups.map((group) => {
                const key = candidateKey(group.primary)
                const expanded = expandedGroups[key] ?? false

                return (
                  <Fragment key={key}>
                    <CandidateRow
                      candidate={group.primary}
                      savedJobId={saved[key]}
                      isSaving={savingKey === key}
                      sponsorshipUnknown={isSponsorshipUnknown(
                        group.primary,
                        requiresSponsorship
                      )}
                      feedbackKey={group.primary.feedbackKey}
                      onSave={handleSave}
                    />
                    {group.variants.length > 0 && (
                      <li className="space-y-3 pl-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((current) => ({
                              ...current,
                              [key]: !expanded,
                            }))
                          }
                          aria-expanded={expanded}
                          className="inline-flex items-center gap-1 text-left text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                          <span className="min-w-0">{variantSummary(group)}</span>
                          <ChevronDown
                            className={cn(
                              "h-3 w-3 shrink-0 transition-transform",
                              expanded && "rotate-180"
                            )}
                            aria-hidden="true"
                          />
                        </button>
                        {expanded && (
                          <ul className="space-y-3 border-l border-border pl-3">
                            {group.variants.map((variant) => {
                              const variantKey = candidateKey(variant)

                              return (
                                <CandidateRow
                                  key={variantKey}
                                  candidate={variant}
                                  savedJobId={saved[variantKey]}
                                  isSaving={savingKey === variantKey}
                                  sponsorshipUnknown={isSponsorshipUnknown(
                                    variant,
                                    requiresSponsorship
                                  )}
                                  feedbackKey={variant.feedbackKey}
                                  onSave={handleSave}
                                />
                              )
                            })}
                          </ul>
                        )}
                      </li>
                    )}
                  </Fragment>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
