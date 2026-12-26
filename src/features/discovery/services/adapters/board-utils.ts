import type { AdapterStatus, DiscoveryRunContext, RawPosting } from "../../types"

/**
 * Shared helpers for multi-board/multi-endpoint adapters: fair round-robin
 * interleaving, honest aggregated status reporting, and common field helpers.
 */

export interface BoardSearchOutcome {
  status: AdapterStatus
  detail?: string
  postings: RawPosting[]
}

/**
 * Interleaves postings round-robin across boards before slicing to `limit`, so
 * an early high-volume board (e.g. GitLab/Stripe) cannot starve later watched
 * companies out of the result budget.
 */
export function interleaveBoards<T>(boards: readonly (readonly T[])[], limit: number): T[] {
  if (limit <= 0) return []
  const out: T[] = []
  let maxLen = 0
  for (const board of boards) {
    if (board.length > maxLen) maxLen = board.length
  }

  for (let index = 0; index < maxLen && out.length < limit; index += 1) {
    for (const board of boards) {
      if (index < board.length) {
        out.push(board[index] as T)
        if (out.length >= limit) break
      }
    }
  }

  return out
}

/**
 * Summarizes per-board (or per-endpoint) outcomes into a single honest
 * `context.reportStatus` call for the adapter.
 *
 * - If at least one request returned a genuine 200-OK parse, reports `"ok"`
 *   (attaching a failure summary detail if other boards failed).
 * - Otherwise, if any board failed with a non-abort error, reports `"error"`.
 * - Otherwise, if any board timed out / aborted, reports `"timeout"`.
 * - Otherwise reports `"skipped"`.
 */
export function reportBoardOutcomes(
  provider: string,
  outcomes: readonly BoardSearchOutcome[],
  context?: DiscoveryRunContext
): void {
  if (!context?.reportStatus) return
  if (outcomes.length === 0) {
    context.reportStatus(provider, "skipped", "empty-watchlist")
    return
  }

  const okCount = outcomes.filter((outcome) => outcome.status === "ok").length
  const errorOutcomes = outcomes.filter((outcome) => outcome.status === "error")
  const timeoutCount = outcomes.filter((outcome) => outcome.status === "timeout").length

  if (okCount > 0) {
    const failedCount = errorOutcomes.length + timeoutCount
    context.reportStatus(
      provider,
      "ok",
      failedCount > 0 ? `${failedCount}/${outcomes.length} boards failed` : undefined
    )
    return
  }

  if (errorOutcomes.length > 0) {
    context.reportStatus(provider, "error", errorOutcomes[0]?.detail)
    return
  }

  if (timeoutCount > 0) {
    context.reportStatus(provider, "timeout")
    return
  }

  context.reportStatus(provider, "skipped", outcomes[0]?.detail)
}

/** True when `country` refers to the Philippines ("PH" or "Philippines", case-insensitive). */
export function isPhilippinesCountry(country: string | null | undefined): boolean {
  const normalized = country?.trim().toLowerCase()
  return normalized === "ph" || normalized === "philippines"
}

/**
 * Normalizes a structured salary period ("yearly", "monthly", "hourly", etc.)
 * into the unit form `salary.ts` parses cleanly (`"/ year"`, `"/ month"`, etc.).
 */
export function formatStructuredSalary(input: {
  min?: number | string | null
  max?: number | string | null
  currency?: string | null
  period?: string | null
}): string | undefined {
  const parseAmount = (value: number | string | null | undefined): number | undefined => {
    if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : undefined
    if (typeof value === "string") {
      const cleaned = value.replace(/,/g, "").trim()
      if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return undefined
      const parsed = Number(cleaned)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
    }
    return undefined
  }

  const min = parseAmount(input.min)
  const max = parseAmount(input.max)
  if (min === undefined && max === undefined) return undefined

  const formatNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))
  const range =
    min !== undefined && max !== undefined && min !== max
      ? `${formatNum(min)} - ${formatNum(max)}`
      : formatNum((min ?? max)!)

  const currency = input.currency?.trim().toUpperCase() || undefined
  const rawPeriod = input.period?.trim().toLowerCase()
  let periodUnit: string | undefined
  if (rawPeriod) {
    if (/^(?:year|yearly|annual|annually|yr|per\s+year)$/.test(rawPeriod)) periodUnit = "year"
    else if (/^(?:month|monthly|mo|per\s+month)$/.test(rawPeriod)) periodUnit = "month"
    else if (/^(?:week|weekly|wk|per\s+week)$/.test(rawPeriod)) periodUnit = "week"
    else if (/^(?:day|daily|per\s+day)$/.test(rawPeriod)) periodUnit = "day"
    else if (/^(?:hour|hourly|hr|per\s+hour)$/.test(rawPeriod)) periodUnit = "hour"
    else periodUnit = rawPeriod
  }

  return [currency, range, periodUnit && `/ ${periodUnit}`].filter(Boolean).join(" ")
}

/** True when a job-type string denotes contractor/freelance/part-time engagement. */
export function isContractorJobType(value: string | undefined): boolean {
  return Boolean(value && /\b(?:contract(?:or)?|freelance|part[\s-]?time|gig)\b/i.test(value))
}
