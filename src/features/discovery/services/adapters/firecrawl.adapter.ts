import { logger } from "@/shared/lib/logger";
import { providerLabel } from "../../constants/providers";
import type { DiscoveryQuery, DiscoveryRunContext, RawPosting, SourceAdapter } from "../../types";
import { firecrawlSearchWithOutcome, mapWithConcurrency } from "../firecrawl.client";

/**
 * Firecrawl web-search source adapter. No AI required.
 *
 * Each discovery query becomes one `firecrawlSearchWithOutcome` call (paginated
 * inside the client, capped at 2 pages). Hits are mapped straight to
 * `RawPosting` and normalized/deduped downstream like every other source.
 *
 * Graceful when no Firecrawl key is saved in Settings and none is in the
 * environment: `search` reports `"skipped"` (`"unconfigured"`) and returns `[]`
 * so the run continues on the free adapters. Config lookup is memoized per run
 * (`context.runId`) so multi-query runs never perform redundant DB reads.
 */

/** Stored on saved jobs as `sourceProvider`. */
export const FIRECRAWL_PROVIDER_ID = "firecrawl";

/** Per-query ceiling (client may return up to 2 pages of this). */
export const FIRECRAWL_RESULT_LIMIT = 15;

/** Keeps one run from hammering the API with parallel searches. */
export const FIRECRAWL_CONCURRENCY = 3;

const log = logger("discovery");

function asText(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  return undefined;
}

function inferCompany(title: string | undefined, url: string): string {
  // Best-effort only: normalization still drops rows without a real company,
  // so a wrong guess here thins the list rather than misfiling a job.
  if (!title) return hostName(url);
  const atParts = title.split(/\s+at\s+/i);
  if (atParts.length >= 2) {
    const company = atParts[atParts.length - 1]?.trim().replace(/\s+[-–—|].*$/, "").trim();
    if (company && company.length >= 2 && company.toLowerCase() !== title.toLowerCase()) {
      return company;
    }
  }
  return hostName(url);
}

function hostName(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

function cleanTitle(title: string | undefined, fallback: string): string {
  const cleaned = (title ?? "").replace(/\s+[—–|]\s+.*$/, "").replace(/\s+/g, " ").trim();
  return cleaned || fallback;
}

export function mapFirecrawlHit(
  hit: { url: string; title?: string; description?: string; markdown?: string },
  queryRole: string
): RawPosting | null {
  const url = asText(hit.url);
  if (!url) return null;
  const title = cleanTitle(hit.title, queryRole);
  if (!title) return null;
  const companyName = inferCompany(hit.title, url);
  if (!companyName) return null;
  const description = asText(hit.markdown) ?? asText(hit.description);
  return {
    provider: FIRECRAWL_PROVIDER_ID,
    externalId: url.slice(0, 200),
    title: title.slice(0, 200),
    companyName: companyName.slice(0, 200),
    url: url.slice(0, 2000),
    description,
    raw: { ...hit, queryRole },
  };
}

export const firecrawlAdapter: SourceAdapter = {
  id: FIRECRAWL_PROVIDER_ID,
  label: providerLabel(FIRECRAWL_PROVIDER_ID),

  async search(query: DiscoveryQuery, signal: AbortSignal, context: DiscoveryRunContext) {
    const term = [query.role, ...(query.keywords ?? []).slice(0, 3)]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ");
    if (!term) {
      context?.reportStatus?.(FIRECRAWL_PROVIDER_ID, "skipped", "empty-query");
      return [];
    }

    const outcome = await firecrawlSearchWithOutcome(
      `${term} jobs hiring`,
      FIRECRAWL_RESULT_LIMIT,
      signal,
      { runId: context?.runId }
    );

    if (outcome.status === "unconfigured") {
      context?.reportStatus?.(FIRECRAWL_PROVIDER_ID, "skipped", "unconfigured");
      return [];
    }
    if (outcome.status === "timeout") {
      context?.reportStatus?.(FIRECRAWL_PROVIDER_ID, "timeout");
      return [];
    }
    if (outcome.status === "error") {
      context?.reportStatus?.(FIRECRAWL_PROVIDER_ID, "error", outcome.detail);
      return [];
    }

    context?.reportStatus?.(FIRECRAWL_PROVIDER_ID, "ok");
    if (outcome.hits.length === 0) return [];

    // Cap the mapping work; normalization/dedupe downstream handles the rest.
    const slice = outcome.hits.slice(0, FIRECRAWL_RESULT_LIMIT * 2);
    const mapped = await mapWithConcurrency(slice, FIRECRAWL_CONCURRENCY, async (hit) =>
      mapFirecrawlHit(hit, query.role)
    );
    const postings: RawPosting[] = [];
    for (const posting of mapped) {
      if (posting) postings.push(posting);
    }
    if (postings.length === 0) {
      log.info("Firecrawl search produced no mappable postings", { term });
    }
    return postings;
  },
};
