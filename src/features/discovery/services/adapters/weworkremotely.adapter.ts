import { logger } from "@/shared/lib/logger"
import { providerLabel } from "../../constants/providers"
import type { DiscoveryQuery, DiscoveryRunContext, RawPosting, SourceAdapter } from "../../types"
import { decodeHtmlEntities } from "../normalize.service"
import { isContractorJobType } from "./board-utils"
import { ADAPTER_FETCH_BUDGET_MS, fetchMemoized, isAbortError } from "./fetch-memo"
import { buildQueryMatcher, matchesQuery } from "./query-match"

/**
 * We Work Remotely RSS source adapter.
 *
 * We Work Remotely publishes a fast (~230ms), `robots.txt`-allowed master RSS
 * feed (`GET https://weworkremotely.com/remote-jobs.rss`) carrying ~100 fresh
 * remote roles (~80 Full-Time, ~20 Contract). Each `<item>` contains
 * `<title>` ("Company: Role Title"), `<guid>`, `<link>`, `<region>`, `<type>`,
 * `<category>`, `<pubDate>`, and `<description>` (HTML).
 *
 * The feed is memoized once per run via `fetchMemoized` and filtered locally
 * with role-primary `matchesQuery` (plus `<type>` contractor filtering when
 * `context.employmentType === "CONTRACTOR"`). Parsed with lightweight XML
 * regex over `<item>` blocks rather than adding an XML parser dependency.
 * Everything returned is untrusted input.
 */

const log = logger("discovery")

export const WEWORKREMOTELY_ENDPOINT = "https://weworkremotely.com/remote-jobs.rss"

/** Stored on saved jobs as `sourceProvider`. */
export const WEWORKREMOTELY_PROVIDER_ID = "weworkremotely"

/** Per-query ceiling, applied after local filtering. */
export const WEWORKREMOTELY_RESULT_LIMIT = 25

/** Fallback company label when an RSS `<title>` does not follow `"Company: Role"`. */
export const WWR_FALLBACK_COMPANY = "We Work Remotely employer"

const USER_AGENT = "RoleSpec-Discovery/1.0 (+https://rolespec.app; job discovery for one user)"

const ITEM_PATTERN = /<item\b[^>]*>([\s\S]*?)<\/item>/gi
const FEED_ROOT_PATTERN = /<(?:rss|channel|feed)\b/i

/** Unwraps `<![CDATA[...]]>` wrappers if present. */
function unwrapCdata(raw: string): string {
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim()
}

function readRawTag(block: string, tagName: string): string | undefined {
  const pattern = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, "i")
  const match = pattern.exec(block)
  if (!match?.[1]) return undefined
  const unwrapped = unwrapCdata(match[1])
  return unwrapped || undefined
}

function readTextTag(block: string, tagName: string): string | undefined {
  const value = readRawTag(block, tagName)
  if (!value) return undefined
  const decoded = decodeHtmlEntities(value).replace(/\s+/g, " ").trim()
  return decoded || undefined
}

function readHtmlTag(block: string, tagName: string): string | undefined {
  const value = readRawTag(block, tagName)
  if (!value) return undefined
  // Some RSS feeds emit entity-escaped HTML inside <description> instead of CDATA.
  if (/&lt;\/?[a-z]/i.test(value) && !/<[a-z/]/i.test(value)) {
    return decodeHtmlEntities(value)
  }
  return value
}

/**
 * Splits We Work Remotely's `"Company: Role Title"` RSS `<title>` on the first
 * colon. Falls back cleanly when a title carries no colon.
 */
export function splitWwrTitle(rawTitle: string): { companyName: string; title: string } {
  const trimmed = rawTitle.trim()
  const colonIdx = trimmed.indexOf(":")
  if (colonIdx > 0 && colonIdx < trimmed.length - 1) {
    const companyName = trimmed.slice(0, colonIdx).trim()
    const title = trimmed.slice(colonIdx + 1).trim()
    if (companyName && title) return { companyName, title }
  }
  return { companyName: WWR_FALLBACK_COMPANY, title: trimmed }
}

export interface ParsedWwrItem {
  posting: RawPosting
  category?: string
}

/** Maps one RSS `<item>` block into a `RawPosting`, or null if missing required fields. */
export function mapWwrItem(block: string): ParsedWwrItem | null {
  const rawTitle = readTextTag(block, "title")
  const guid = readTextTag(block, "guid")
  const link = readTextTag(block, "link")
  const externalId = guid ?? link
  const url = link ?? (guid && /^https?:\/\//i.test(guid) ? guid : undefined)
  if (!rawTitle || !externalId || !url) return null

  const { companyName, title } = splitWwrTitle(rawTitle)
  if (!title || !companyName) return null

  const region = readTextTag(block, "region")
  const type = readTextTag(block, "type")
  const category = readTextTag(block, "category")
  const pubDate = readTextTag(block, "pubDate")
  const description = readHtmlTag(block, "description")

  return {
    posting: {
      provider: WEWORKREMOTELY_PROVIDER_ID,
      externalId,
      title,
      companyName,
      url,
      location: region,
      workTypeHint: "remote",
      jobTypeHint: type,
      description,
      postedAt: pubDate,
      raw: {
        guid,
        link,
        rawTitle,
        region,
        type,
        category,
        pubDate,
      },
    },
    category,
  }
}

/**
 * Parses a We Work Remotely RSS feed and filters locally against `query`.
 * Returns null when the document is not a recognised RSS/XML feed.
 */
export function parseWwrFeed(
  xml: string,
  query: DiscoveryQuery,
  options?: { contractorOnly?: boolean }
): RawPosting[] | null {
  if (!xml || !FEED_ROOT_PATTERN.test(xml)) return null

  const matcher = buildQueryMatcher(query)
  const postings: RawPosting[] = []
  ITEM_PATTERN.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = ITEM_PATTERN.exec(xml)) !== null) {
    const block = match[1]
    if (!block) continue
    const parsed = mapWwrItem(block)
    if (!parsed) continue
    if (options?.contractorOnly && !isContractorJobType(parsed.posting.jobTypeHint)) continue
    if (!matchesQuery(matcher, [parsed.posting.title, parsed.category])) continue
    postings.push(parsed.posting)
  }

  return postings
}

export const weworkremotelyAdapter: SourceAdapter = {
  id: WEWORKREMOTELY_PROVIDER_ID,
  label: providerLabel(WEWORKREMOTELY_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const matcher = buildQueryMatcher(query)
    if (matcher.allTokens.length === 0) {
      context?.reportStatus?.(WEWORKREMOTELY_PROVIDER_ID, "skipped", "empty-query")
      return []
    }

    try {
      const response = await fetchMemoized(
        WEWORKREMOTELY_ENDPOINT,
        {
          signal,
          cache: "no-store",
          headers: {
            accept: "application/rss+xml, application/xml, text/xml",
            "user-agent": USER_AGENT,
          },
        },
        WEWORKREMOTELY_ENDPOINT,
        ADAPTER_FETCH_BUDGET_MS
      )

      if (!response.ok) {
        log.warn("We Work Remotely RSS returned a non-OK status", {
          status: response.status,
          role: query.role,
        })
        context?.reportStatus?.(WEWORKREMOTELY_PROVIDER_ID, "error", `http-${response.status}`)
        return []
      }

      const postings = parseWwrFeed(response.text, query, {
        contractorOnly: context?.employmentType === "CONTRACTOR",
      })
      if (postings === null) {
        log.warn("We Work Remotely RSS feed shape was not recognised", { role: query.role })
        context?.reportStatus?.(WEWORKREMOTELY_PROVIDER_ID, "error", "invalid-payload")
        return []
      }

      context?.reportStatus?.(WEWORKREMOTELY_PROVIDER_ID, "ok")
      return postings.slice(0, WEWORKREMOTELY_RESULT_LIMIT)
    } catch (err) {
      const aborted = signal.aborted || isAbortError(err)
      log.warn("We Work Remotely RSS search failed", { err, role: query.role })
      context?.reportStatus?.(
        WEWORKREMOTELY_PROVIDER_ID,
        aborted ? "timeout" : "error",
        aborted ? undefined : "network-error"
      )
      return []
    }
  },
}
