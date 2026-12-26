/**
 * Minimal Firecrawl REST client for job discovery. No AI, no heavy SDK —
 * plain fetch against the Firecrawl v1 API.
 *
 * Two operations:
 * - `firecrawlSearch` / `firecrawlSearchWithOutcome`: `/v1/search` for a role
 *   query → list of hits (url/title/description).
 * - `firecrawlScrape`: `/v1/scrape` for one posting URL → markdown/html of the page.
 *
 * Both return null (or `{ status: "unconfigured" }`) when no key is configured
 * so callers fall back to the direct-fetch pipeline. The key and optional
 * self-hosted address come from the Settings-backed integration row first, then
 * the environment. Results are cached in-memory for 15 minutes and failures are
 * never cached. Runtime config lookups are deduplicated per run (and across
 * concurrent callers) so a multi-query run never triggers redundant DB reads
 * when Firecrawl is disabled.
 */

import {
  getFirecrawlRuntimeConfig,
  type FirecrawlRuntimeConfig,
} from "@/features/settings/services/integration-settings.service";
import { isAbortError } from "./adapters/fetch-memo";

function firecrawlBase(configuredBaseUrl: string | null): string {
  const raw = configuredBaseUrl?.trim().replace(/\/$/, "") || "https://api.firecrawl.dev";
  // Accept either the host root (…firecrawl.dev) or a versioned root (…/v1)
  // so the client agrees with `POST /api/jobs/scrape` and `.env.example`.
  return raw.replace(/\/v1\/?$/, "") + "/v1";
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const RUN_CONFIG_TTL_MS = 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const searchCache = new Map<string, CacheEntry<FirecrawlHit[]>>();
const scrapeCache = new Map<string, CacheEntry<string>>();
const runConfigCache = new Map<string, CacheEntry<Promise<FirecrawlRuntimeConfig>>>();
let inFlightConfig: Promise<FirecrawlRuntimeConfig> | null = null;

async function resolveRuntimeConfig(runId?: string): Promise<FirecrawlRuntimeConfig> {
  if (runId) {
    const existing = runConfigCache.get(runId);
    if (existing && existing.expiresAt > Date.now()) {
      return existing.value;
    }
    if (runConfigCache.size >= 100) {
      const oldest = runConfigCache.keys().next().value;
      if (oldest) runConfigCache.delete(oldest);
    }
    const promise = getFirecrawlRuntimeConfig().catch((err) => {
      runConfigCache.delete(runId);
      throw err;
    });
    runConfigCache.set(runId, { expiresAt: Date.now() + RUN_CONFIG_TTL_MS, value: promise });
    return promise;
  }

  if (inFlightConfig) return inFlightConfig;
  const promise = getFirecrawlRuntimeConfig().finally(() => {
    if (inFlightConfig === promise) inFlightConfig = null;
  });
  inFlightConfig = promise;
  return promise;
}

/** True when the Firecrawl path can run at all (Settings row or environment). */
export async function isFirecrawlConfigured(runId?: string): Promise<boolean> {
  return (await resolveRuntimeConfig(runId)).apiKey !== null;
}

function getCached<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(cache: Map<string, CacheEntry<T>>, key: string, value: T): void {
  // Small bound so one run cannot grow the map without limit.
  if (cache.size > 200) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

/** Test seam — clears the in-memory caches between cases. */
export function clearFirecrawlCache(): void {
  searchCache.clear();
  scrapeCache.clear();
  runConfigCache.clear();
  inFlightConfig = null;
}

export interface FirecrawlHit {
  url: string;
  title?: string;
  description?: string;
  markdown?: string;
}

export type FirecrawlSearchOutcome =
  | { status: "unconfigured" }
  | { status: "ok"; hits: FirecrawlHit[] }
  | { status: "timeout" }
  | { status: "error"; detail: string };

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function mapSearchBody(body: unknown): FirecrawlHit[] | null {
  if (!body || typeof body !== "object") return null;
  const data = (body as { data?: unknown }).data;
  const list = Array.isArray(data) ? data : (body as { results?: unknown }).results;
  if (!Array.isArray(list)) return null;
  const hits: FirecrawlHit[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const url = asString((item as Record<string, unknown>).url);
    if (!url) continue;
    hits.push({
      url,
      title: asString((item as Record<string, unknown>).title),
      description:
        asString((item as Record<string, unknown>).description) ??
        asString((item as Record<string, unknown>).snippet),
      markdown: asString((item as Record<string, unknown>).markdown),
    });
  }
  return hits;
}

/**
 * Search the web for postings matching `query`, returning a structured outcome
 * so callers can distinguish unconfigured, HTTP/parse error, timeout, and empty
 * 200-OK results. Non-OK responses and network errors are never cached.
 */
export async function firecrawlSearchWithOutcome(
  query: string,
  limit: number,
  signal: AbortSignal,
  options?: { runId?: string }
): Promise<FirecrawlSearchOutcome> {
  let config: FirecrawlRuntimeConfig;
  try {
    config = await resolveRuntimeConfig(options?.runId);
  } catch {
    return { status: "error", detail: "config-error" };
  }

  const key = config.apiKey;
  if (!key) return { status: "unconfigured" };
  const term = query.trim();
  if (!term) return { status: "ok", hits: [] };

  const cacheKey = `search:${term.toLowerCase()}:${limit}`;
  const cached = getCached(searchCache, cacheKey);
  if (cached) return { status: "ok", hits: cached };

  const out: FirecrawlHit[] = [];
  let hadFailure = false;
  let failureDetail: string | undefined;

  try {
    for (let page = 1; page <= 2; page += 1) {
      const response = await fetch(`${firecrawlBase(config.baseUrl)}/search`, {
        method: "POST",
        signal,
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({ query: term, limit, page }),
      });

      if (!response.ok) {
        hadFailure = true;
        failureDetail = `http-${response.status}`;
        break;
      }

      const body: unknown = await response.json().catch(() => null);
      const hits = mapSearchBody(body);
      if (hits === null) {
        hadFailure = true;
        failureDetail = "invalid-payload";
        break;
      }

      if (hits.length === 0) break;
      out.push(...hits);
      if (hits.length < limit) break;
      if (out.length >= limit * 2) break;
    }
  } catch (err) {
    if (signal.aborted || isAbortError(err)) {
      return { status: "timeout" };
    }
    return { status: "error", detail: "network-error" };
  }

  if (hadFailure && out.length === 0) {
    return { status: "error", detail: failureDetail ?? "search-failed" };
  }

  const sliced = out.slice(0, limit * 2);
  // Never cache a failed or partial-failure search response.
  if (!hadFailure) {
    setCached(searchCache, cacheKey, sliced);
  }
  return { status: "ok", hits: sliced };
}

/**
 * Search the web for postings matching `query`. Paginates up to two pages
 * (`limit` per page, Firecrawl `page` param) and concatenates. Returns null
 * when unconfigured; returns [] on any failure so a dead source costs an
 * empty list, never an error screen.
 */
export async function firecrawlSearch(
  query: string,
  limit: number,
  signal: AbortSignal
): Promise<FirecrawlHit[] | null> {
  const outcome = await firecrawlSearchWithOutcome(query, limit, signal);
  if (outcome.status === "unconfigured") return null;
  if (outcome.status === "ok") return outcome.hits;
  return [];
}

/**
 * Scrape one public URL. Markdown is the default because it is compact and
 * readable; portfolio pages ask for HTML so their project headings and links
 * can still be extracted. Returns null when unconfigured or when the scrape
 * produced nothing usable, so callers can fall back to the direct-fetch path.
 */
export async function firecrawlScrape(
  url: string,
  signal?: AbortSignal,
  format: "markdown" | "html" = "markdown"
): Promise<string | null> {
  const config = await resolveRuntimeConfig();
  const key = config.apiKey;
  if (!key) return null;

  const cacheKey = `${format}:${url}`;
  const cached = getCached(scrapeCache, cacheKey);
  if (cached) return cached;

  try {
    const response = await fetch(`${firecrawlBase(config.baseUrl)}/scrape`, {
      method: "POST",
      ...(signal ? { signal } : {}),
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ url, formats: ["markdown", "html"] }),
    });
    if (!response.ok) return null;
    const body = (await response.json().catch(() => null)) as {
      data?: { markdown?: unknown; html?: unknown };
    } | null;
    const preferred = asString(body?.data?.[format]);
    const fallback = asString(body?.data?.markdown) ?? asString(body?.data?.html);
    const text = preferred ?? fallback ?? null;
    if (!text) return null;
    setCached(scrapeCache, cacheKey, text);
    return text;
  } catch {
    return null;
  }
}

/**
 * Tiny concurrency limiter (p-limit equivalent, no dependency). Runs at most
 * `concurrency` promises at once, keeps input order in the output.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(Math.max(concurrency, 1), items.length) },
    async () => {
      for (;;) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        out[index] = await fn(items[index] as T, index);
      }
    }
  );
  await Promise.all(workers);
  return out;
}
