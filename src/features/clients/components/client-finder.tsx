"use client"

import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import {
  AlertTriangle,
  Banknote,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Lock,
  Search,
  Users,
  X,
} from "lucide-react"
import { toast } from "sonner"

import { saveDiscoveredJob } from "@/features/discovery/actions/discovery.actions"
import { providerLabel } from "@/features/discovery/constants/providers"
import { Badge } from "@/shared/ui/badge"
import { Button, buttonVariants } from "@/shared/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card"
import { Input } from "@/shared/ui/input"
import { SegmentedControl } from "@/shared/ui/segmented-control"
import { Select } from "@/shared/ui/select"

import { findClientLeads, type FindClientLeadsResult } from "../actions/client-leads.actions"
import {
  CLIENT_SERVICE_GROUP_LABELS,
  CLIENT_SERVICES,
  customClientService,
  findClientService,
  type ClientServiceGroup,
} from "../data/services"
import {
  CLIENT_LINK_KIND_LABELS,
  buildClientSearchLinks,
  type ClientLinkKind,
} from "../lib/client-search-links"
import {
  LEAD_ENGAGEMENT_LABELS,
  type ClientArrangement,
  type LeadBand,
  type LeadEngagement,
} from "../lib/lead-score"
import type { ClientSourceReport } from "../services/client-leads.service"

const BAND_LABELS: Record<LeadBand, string> = {
  STRONG: "Strong lead",
  GOOD: "Worth a pitch",
  LONG_SHOT: "Long shot",
}

const BAND_VARIANTS: Record<LeadBand, "success" | "info" | "neutral"> = {
  STRONG: "success",
  GOOD: "info",
  LONG_SHOT: "neutral",
}

const ARRANGEMENT_LABELS: Record<ClientArrangement, string> = {
  REMOTE: "Remote",
  ONSITE: "On site",
  ANY: "Either",
}

const GROUP_ORDER: ClientServiceGroup[] = ["ADMIN_SUPPORT", "AI_TECH", "MARKETING_CREATIVE", "FINANCE", "EDUCATION", "LOCAL"]
const LINK_KIND_ORDER: ClientLinkKind[] = ["MARKETPLACE", "HIRING_POSTS", "LOCAL"]

type Lead = FindClientLeadsResult["leads"][number]
type BandFilter = "ALL" | LeadBand
type EngagementFilter = "ALL" | Exclude<LeadEngagement, "UNKNOWN">
type LeadSort = "BEST_MATCH" | "NEWEST" | "FEWEST_PROPOSALS"

interface SearchSnapshot {
  serviceId: string
  customService: string
  arrangement: ClientArrangement
  location: string
}

function postedLabel(iso?: string): string | null {
  if (!iso) return null
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return "Posted today"
  if (days === 1) return "Posted yesterday"
  return `Posted ${days} days ago`
}

function formatLatency(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.max(0, Math.round(ms))}ms`
}

function formatSourceSummary(source: ClientSourceReport): string {
  const latencySuffix = source.ms > 0 ? ` · ${formatLatency(source.ms)}` : ""
  if (source.status === "ok") {
    return `${source.label} · ${source.count}${latencySuffix}`
  }
  if (source.status === "timeout") {
    if (source.partialTimeout || source.count > 0) {
      return `${source.label} · ${source.count} · partial timeout${latencySuffix}`
    }
    return `${source.label} · timed out${latencySuffix}`
  }
  if (source.status === "error") {
    if (source.count > 0) {
      return `${source.label} · ${source.count} · partial error${latencySuffix}`
    }
    return `${source.label} · unavailable${latencySuffix}`
  }
  return `${source.label} · skipped (cooldown)`
}

function sourceStatusTone(source: ClientSourceReport): string {
  if (source.status === "error") {
    return "border-red-600/30 text-red-700 dark:border-red-500/30 dark:text-red-400"
  }
  if (source.status === "timeout") {
    return "border-amber-600/30 text-amber-700 dark:border-amber-500/30 dark:text-amber-400"
  }
  if (source.status === "skipped") {
    return "border-border text-muted-foreground"
  }
  return "border-border text-foreground"
}

function competitionVariant(bidCount: number): "success" | "warning" | "neutral" {
  if (bidCount < 10) return "success"
  if (bidCount >= 50) return "warning"
  return "neutral"
}

export function ClientFinder({ defaultLocation }: { defaultLocation?: string | null }) {
  const [serviceId, setServiceId] = useState("virtual-assistant")
  const [customService, setCustomService] = useState("")
  const [arrangement, setArrangement] = useState<ClientArrangement>("REMOTE")
  const [arrangementHint, setArrangementHint] = useState<string | null>(null)
  const [location, setLocation] = useState(defaultLocation ?? "")
  const [result, setResult] = useState<FindClientLeadsResult | null>(null)
  const [lastSearch, setLastSearch] = useState<SearchSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searching, startSearch] = useTransition()
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [savedIds, setSavedIds] = useState<Record<string, string>>({})
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})

  // Client-side filter & sort state over the loaded result.
  const [sourceFilter, setSourceFilter] = useState<string>("ALL")
  const [bandFilter, setBandFilter] = useState<BandFilter>("ALL")
  const [engagementFilter, setEngagementFilter] = useState<EngagementFilter>("ALL")
  const [budgetOnly, setBudgetOnly] = useState(false)
  const [hideSaved, setHideSaved] = useState(false)
  const [keywordFilter, setKeywordFilter] = useState("")
  const [sortBy, setSortBy] = useState<LeadSort>("BEST_MATCH")

  const service = serviceId === "custom" ? customClientService(customService) : findClientService(serviceId)
  const trimmedLocation = location.trim()
  // Links cost no request, so they update as the form changes.
  const links = service ? buildClientSearchLinks({ service, arrangement, location: trimmedLocation || undefined }) : []

  function resetClientFilters() {
    setSourceFilter("ALL")
    setBandFilter("ALL")
    setEngagementFilter("ALL")
    setBudgetOnly(false)
    setHideSaved(false)
    setKeywordFilter("")
    setSortBy("BEST_MATCH")
  }

  function handleServiceChange(nextServiceId: string) {
    setServiceId(nextServiceId)
    const nextService =
      nextServiceId === "custom" ? customClientService(customService) : findClientService(nextServiceId)
    if (nextService && !nextService.remoteFriendly && arrangement === "REMOTE") {
      setArrangement("ONSITE")
      setArrangementHint(`${nextService.label} is usually done in person, so we switched to On site.`)
    } else {
      setArrangementHint(null)
    }
  }

  function handleArrangementChange(nextArrangement: ClientArrangement) {
    setArrangement(nextArrangement)
    if (service && !service.remoteFriendly && nextArrangement === "REMOTE") {
      setArrangementHint(
        `${service.label} is usually delivered in person — switch to On site or Either for local leads.`
      )
    } else {
      setArrangementHint(null)
    }
  }

  function search() {
    if (!service || searching) return
    setError(null)
    const snapshot: SearchSnapshot = {
      serviceId,
      customService: customService.trim(),
      arrangement,
      location: trimmedLocation,
    }
    startSearch(async () => {
      const response = await findClientLeads({
        serviceId: snapshot.serviceId,
        ...(snapshot.serviceId === "custom" ? { customService: snapshot.customService } : {}),
        arrangement: snapshot.arrangement,
        ...(snapshot.location ? { location: snapshot.location } : {}),
      })
      if ("error" in response) {
        setError(response.error)
        return
      }
      setResult(response)
      setLastSearch(snapshot)
      setExpandedKeys({})
      resetClientFilters()
    })
  }

  async function save(lead: Lead) {
    setSavingKey(lead.key)
    try {
      const response = await saveDiscoveredJob({
        provider: lead.provider,
        externalId: lead.externalId,
        title: lead.title,
        companyName: lead.companyName,
        url: lead.url,
        ...(lead.location && { location: lead.location }),
        ...(lead.workType && { workType: lead.workType }),
        ...(lead.fit.jobType && { jobType: lead.fit.jobType }),
        ...(lead.salaryText && { salaryText: lead.salaryText }),
        ...(lead.description && { description: lead.description }),
        ...(lead.postedAt && { postedAt: lead.postedAt }),
      })
      if ("error" in response) {
        toast.error(response.error)
        return
      }
      setSavedIds((current) => ({ ...current, [lead.key]: response.id }))
      toast.success(response.duplicate ? "Already in your saved opportunities" : "Lead saved to your opportunities")
    } finally {
      setSavingKey(null)
    }
  }

  function toggleBrief(key: string) {
    setExpandedKeys((current) => ({ ...current, [key]: !current[key] }))
  }

  const hasActiveFilters =
    sourceFilter !== "ALL" ||
    bandFilter !== "ALL" ||
    engagementFilter !== "ALL" ||
    budgetOnly ||
    hideSaved ||
    keywordFilter.trim().length > 0

  const bandCounts = useMemo(() => {
    const counts = { STRONG: 0, GOOD: 0, LONG_SHOT: 0 }
    for (const lead of result?.leads ?? []) {
      counts[lead.fit.band] += 1
    }
    return counts
  }, [result])

  const filteredLeads = useMemo(() => {
    const leads = result?.leads ?? []
    const needle = keywordFilter.trim().toLowerCase()

    const filtered = leads.filter((lead) => {
      if (sourceFilter !== "ALL" && lead.provider !== sourceFilter) return false
      if (bandFilter !== "ALL" && lead.fit.band !== bandFilter) return false
      if (engagementFilter !== "ALL" && lead.fit.engagement !== engagementFilter) return false
      if (budgetOnly && !lead.salaryText?.trim()) return false
      if (hideSaved && Boolean(savedIds[lead.key] ?? lead.saved?.applicationId)) return false
      if (needle) {
        const haystack = [lead.title, lead.companyName, lead.location, lead.salaryText, lead.description]
          .filter(Boolean)
          .join("\n")
          .toLowerCase()
        if (!haystack.includes(needle)) return false
      }
      return true
    })

    if (sortBy === "BEST_MATCH") return filtered

    const sorted = [...filtered]
    if (sortBy === "NEWEST") {
      sorted.sort((a, b) => {
        const dateOrder = (b.postedAt ?? "").localeCompare(a.postedAt ?? "")
        if (dateOrder !== 0) return dateOrder
        return b.fit.score - a.fit.score
      })
    } else if (sortBy === "FEWEST_PROPOSALS") {
      sorted.sort((a, b) => {
        const bidsA = a.competition?.bidCount ?? Number.POSITIVE_INFINITY
        const bidsB = b.competition?.bidCount ?? Number.POSITIVE_INFINITY
        if (bidsA !== bidsB) return bidsA - bidsB
        return b.fit.score - a.fit.score
      })
    }
    return sorted
  }, [result, sourceFilter, bandFilter, engagementFilter, budgetOnly, hideSaved, keywordFilter, sortBy, savedIds])

  const resultsAreStale = Boolean(
    result &&
      lastSearch &&
      !searching &&
      (lastSearch.serviceId !== serviceId ||
        (serviceId === "custom" && lastSearch.customService !== customService.trim()) ||
        lastSearch.arrangement !== arrangement ||
        lastSearch.location !== trimmedLocation)
  )

  const totalMatched = result ? (result.totalMatched ?? result.matchedCount) : 0

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>What do you offer?</CardTitle>
          <CardDescription>
            Pick a service, say where you work, and RoleSpec searches public client posts and builds
            searches for the places clients hire. Nothing is sent to a client for you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)_auto] xl:items-start"
            onSubmit={(event) => {
              event.preventDefault()
              search()
            }}
          >
            <div className="min-w-0 space-y-2">
              <label htmlFor="client-service" className="block text-sm font-medium">
                Service
              </label>
              <Select
                id="client-service"
                value={serviceId}
                onChange={(event) => handleServiceChange(event.target.value)}
              >
                {GROUP_ORDER.map((group) => (
                  <optgroup key={group} label={CLIENT_SERVICE_GROUP_LABELS[group]}>
                    {CLIENT_SERVICES.filter((item) => item.group === group).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom">Something else…</option>
              </Select>
              {serviceId === "custom" ? (
                <Input
                  aria-label="Describe your service"
                  placeholder="e.g. Shopify store manager"
                  value={customService}
                  maxLength={80}
                  onChange={(event) => setCustomService(event.target.value)}
                />
              ) : (
                service && <p className="text-xs text-muted-foreground">{service.summary}</p>
              )}
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium">Where you work</span>
              <SegmentedControl
                label="Where you work"
                size="sm"
                value={arrangement}
                onChange={handleArrangementChange}
                options={[
                  { value: "REMOTE", label: "Remote" },
                  { value: "ONSITE", label: "On site" },
                  { value: "ANY", label: "Either" },
                ]}
              />
              {arrangementHint && (
                <p role="status" className="max-w-xs text-xs text-muted-foreground">
                  {arrangementHint}
                </p>
              )}
            </div>

            <div className="min-w-0 space-y-2">
              <label htmlFor="client-location" className="block text-sm font-medium">
                {arrangement === "REMOTE" ? "Your location (optional)" : "City or area"}
              </label>
              <Input
                id="client-location"
                placeholder={arrangement === "REMOTE" ? "e.g. Cebu City (includes local remote boards)" : "e.g. Cebu City"}
                value={location}
                maxLength={100}
                onChange={(event) => setLocation(event.target.value)}
              />
            </div>

            <Button type="submit" loading={searching} disabled={!service} className="md:col-span-2 xl:col-span-1 xl:mt-7">
              <Search className="h-4 w-4" aria-hidden="true" />
              Find clients
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="rounded-md border border-error/40 bg-error/10 p-3 text-sm text-error">
          {error}
        </p>
      )}

      {result && (
        <section
          aria-labelledby="client-leads-heading"
          aria-busy={searching}
          // A new search keeps the old results on screen until it answers; dim
          // them so they are not mistaken for the new service's leads.
          className={`space-y-4 transition-opacity ${searching ? "pointer-events-none opacity-50" : ""}`}
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="client-leads-heading" className="text-lg font-semibold">
                {result.leads.length === 0
                  ? `No open leads for ${result.serviceLabel.toLowerCase()} right now`
                  : hasActiveFilters
                    ? `Showing ${filteredLeads.length} of ${result.leads.length} leads for ${result.serviceLabel.toLowerCase()}`
                    : totalMatched > result.leads.length
                      ? `Best ${result.leads.length} of ${totalMatched} leads for ${result.serviceLabel.toLowerCase()}`
                      : `${result.leads.length} lead${result.leads.length === 1 ? "" : "s"} for ${result.serviceLabel.toLowerCase()}`}
              </h2>
              {result.unrelatedCount > 0 && (
                <p className="text-xs text-muted-foreground">
                  {result.unrelatedCount} unrelated post{result.unrelatedCount === 1 ? "" : "s"} hidden
                </p>
              )}
            </div>

            {resultsAreStale && lastSearch && (
              <p
                role="status"
                className="rounded-md border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
              >
                Showing leads for <span className="font-medium text-foreground">{result.serviceLabel}</span> (
                {ARRANGEMENT_LABELS[lastSearch.arrangement]}) — press Find clients to refresh.
              </p>
            )}

            {/* Inspectable source pills showing count, latency, and status/partial-timeout clarity */}
            <div
              role="group"
              aria-label="Filter by source"
              aria-live="polite"
              className="flex flex-wrap items-center gap-1.5"
            >
              {result.leads.length > 0 && (
                <button
                  type="button"
                  aria-pressed={sourceFilter === "ALL"}
                  onClick={() => setSourceFilter("ALL")}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    sourceFilter === "ALL"
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  }`}
                >
                  All sources · {result.leads.length}
                </button>
              )}
              {result.sources.map((source) => {
                const selected = sourceFilter === source.provider
                const clickable = result.leads.length > 0 && source.count > 0
                return (
                  <button
                    key={source.provider}
                    type="button"
                    disabled={!clickable && !selected}
                    aria-pressed={clickable || selected ? selected : undefined}
                    onClick={() => {
                      if (!clickable && !selected) return
                      setSourceFilter((current) => (current === source.provider ? "ALL" : source.provider))
                    }}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      selected
                        ? "border-foreground bg-foreground text-background"
                        : `${sourceStatusTone(source)} bg-card ${clickable ? "hover:border-foreground/40" : "cursor-default opacity-80"}`
                    }`}
                  >
                    {formatSourceSummary(source)}
                  </button>
                )
              })}
            </div>
          </div>

          {result.leads.length > 0 && (
            <div
              aria-label="Filter and sort leads"
              className="flex flex-col gap-3 rounded-xl border border-border bg-card/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl<BandFilter>
                  label="Filter by fit band"
                  size="sm"
                  value={bandFilter}
                  onChange={setBandFilter}
                  options={[
                    { value: "ALL", label: "All", count: result.leads.length },
                    { value: "STRONG", label: "Strong", count: bandCounts.STRONG },
                    { value: "GOOD", label: "Worth a pitch", count: bandCounts.GOOD },
                    { value: "LONG_SHOT", label: "Long shot", count: bandCounts.LONG_SHOT },
                  ]}
                />

                <div className="w-full sm:w-44">
                  <Select
                    aria-label="Filter by engagement"
                    value={engagementFilter}
                    onChange={(event) => setEngagementFilter(event.target.value as EngagementFilter)}
                    className="h-8 text-xs sm:h-8 sm:text-xs"
                  >
                    <option value="ALL">All engagements</option>
                    <option value="HOURLY">Hourly</option>
                    <option value="FIXED_PRICE">Fixed price</option>
                    <option value="PART_TIME">Part-time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="FULL_TIME">Full-time</option>
                  </Select>
                </div>

                <div className="w-full sm:w-44">
                  <Select
                    aria-label="Sort leads"
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value as LeadSort)}
                    className="h-8 text-xs sm:h-8 sm:text-xs"
                  >
                    <option value="BEST_MATCH">Sort: Best match</option>
                    <option value="NEWEST">Sort: Newest</option>
                    <option value="FEWEST_PROPOSALS">Sort: Fewest proposals</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[12rem] flex-1">
                  <Input
                    aria-label="Filter leads by keyword"
                    placeholder="Filter by keyword…"
                    value={keywordFilter}
                    onChange={(event) => setKeywordFilter(event.target.value)}
                    className="h-8 text-xs sm:h-8 sm:text-xs"
                  />
                </div>

                <button
                  type="button"
                  aria-pressed={budgetOnly}
                  onClick={() => setBudgetOnly((current) => !current)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    budgetOnly
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-foreground hover:border-foreground/40"
                  }`}
                >
                  <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                  Budget stated
                </button>

                <button
                  type="button"
                  aria-pressed={hideSaved}
                  onClick={() => setHideSaved((current) => !current)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    hideSaved
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-foreground hover:border-foreground/40"
                  }`}
                >
                  Hide saved
                </button>

                {hasActiveFilters && (
                  <Button type="button" variant="ghost" size="sm" onClick={resetClientFilters}>
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear filters
                  </Button>
                )}
              </div>
            </div>
          )}

          {result.leads.length === 0 && (
            <p className="max-w-prose text-sm text-muted-foreground">
              Try another service wording, switch where you work, or use the searches below — most
              clients post on marketplaces and social media first.
            </p>
          )}

          {result.leads.length > 0 && filteredLeads.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              <span>No leads match your current filters.</span>
              <Button type="button" variant="outline" size="sm" onClick={resetClientFilters}>
                Clear filters
              </Button>
            </div>
          )}

          {filteredLeads.length > 0 && (
            <ul className="grid gap-3 lg:grid-cols-2">
              {filteredLeads.map((lead) => {
                const savedId = savedIds[lead.key] ?? lead.saved?.applicationId
                const posted = postedLabel(lead.postedAt)
                const isExpanded = Boolean(expandedKeys[lead.key])
                const bidCount = lead.competition?.bidCount
                return (
                  <li key={lead.key} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={BAND_VARIANTS[lead.fit.band]}>
                        {BAND_LABELS[lead.fit.band]} · {lead.fit.score}
                      </Badge>
                      <Badge variant="outline">{providerLabel(lead.provider)}</Badge>
                      {lead.fit.engagement !== "UNKNOWN" && (
                        <Badge>{LEAD_ENGAGEMENT_LABELS[lead.fit.engagement]}</Badge>
                      )}
                      {lead.salaryText && (
                        <Badge
                          variant="outline"
                          className="border-emerald-700/30 bg-emerald-600/10 font-semibold text-emerald-800 tabular-nums dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                        >
                          <Banknote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {lead.salaryText}
                        </Badge>
                      )}
                      {bidCount !== undefined && (
                        <Badge variant={competitionVariant(bidCount)} className="tabular-nums">
                          <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {bidCount} {bidCount === 1 ? "bid" : "bids"}
                        </Badge>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="break-words font-semibold">
                        <a href={lead.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {lead.title}
                        </a>
                      </h3>
                      <p className="break-words text-sm text-muted-foreground">
                        {[lead.companyName, lead.location, posted].filter(Boolean).join(" · ")}
                      </p>
                    </div>

                    {lead.description && (
                      <div className="space-y-1">
                        <p
                          className={
                            isExpanded
                              ? "whitespace-pre-line break-words text-sm text-foreground/90"
                              : "line-clamp-3 break-words text-sm text-muted-foreground"
                          }
                        >
                          {lead.description}
                        </p>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleBrief(lead.key)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              Hide brief
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              Read full brief
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {lead.fit.reasons.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-5 text-sm">
                        {lead.fit.reasons.slice(0, 4).map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                    {lead.fit.cautions.length > 0 && (
                      <ul className="space-y-1 text-sm text-amber-700 dark:text-amber-400">
                        {lead.fit.cautions.slice(0, 3).map((caution) => (
                          <li key={caution} className="flex gap-2">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{caution}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-auto flex flex-wrap gap-2">
                      {savedId ? (
                        <>
                          <Link
                            href={`/jobs/${encodeURIComponent(savedId)}`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Open saved lead
                          </Link>
                          <Link
                            href={`/jobs/cover-letter/new?jobId=${encodeURIComponent(savedId)}`}
                            className={buttonVariants({ variant: "ghost", size: "sm" })}
                          >
                            <FileText className="h-4 w-4" aria-hidden="true" />
                            Draft a proposal
                          </Link>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          loading={savingKey === lead.key}
                          disabled={savingKey !== null}
                          onClick={() => void save(lead)}
                        >
                          Save lead
                        </Button>
                      )}
                      <a
                        href={lead.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                      >
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                        Open post
                      </a>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Search where clients hire</CardTitle>
          <CardDescription>
            Ready-made searches for {service ? service.label.toLowerCase() : "your service"}. They open on
            the site itself, signed in as you; nothing is fetched until you open one.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {links.length === 0 && <p className="text-sm text-muted-foreground">Describe your service to see searches.</p>}
          {LINK_KIND_ORDER.map((kind) => {
            const group = links.filter((link) => link.kind === kind)
            if (group.length === 0) return null
            return (
              <div key={kind} className="space-y-2">
                <h3 className="text-sm font-semibold">{CLIENT_LINK_KIND_LABELS[kind]}</h3>
                <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {group.map((link) => (
                    <li key={link.id}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex h-full min-h-11 items-start gap-3 rounded-lg border border-border p-3 text-sm transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block font-medium">{link.label}</span>
                          <span className="block text-xs text-muted-foreground">{link.hint}</span>
                          {link.signInRequired && (
                            <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              Needs your sign-in
                            </span>
                          )}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
          <p className="text-xs text-muted-foreground">
            Lead scores read only the post itself: whether it asks for your service, whether pay is
            stated upfront, how the work is engaged, competition when published, where it happens, how
            fresh it is, and common scam signals. A score is guidance, not a promise that a client will
            reply. Never pay a fee to get work.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
