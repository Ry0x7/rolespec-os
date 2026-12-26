/**
 * Discovery source configuration.
 *
 * The ATS adapters (Greenhouse, Lever, Ashby, BambooHR, Freshteam, Workday) have
 * no cross-company search endpoint — every request is scoped to one company's
 * board — so they need a list of boards to scan. This is only the starting list: the effective watchlist is a
 * per-user setting (`preferences.atsWatchlist`) and this is what a user who has
 * never edited it gets. Slugs are the company's own board id in that ATS's URL
 * space; every one below returned HTTP 200 with a parseable jobs payload when
 * fetched live on 2026-09-07.
 *
 * Ashby is kept deliberately short. Its board endpoint always inlines every
 * description, so one big board is a multi-megabyte response where a Greenhouse
 * one is ~160KB; six boards is already the sensible ceiling for a default.
 *
 * The BambooHR default (`kumu`), Lever (`coins` — Coins.ph, `ninjavan`),
 * Greenhouse (`canonical` — Home Based APAC), and Ashby (`supabase` — 100%
 * remote / APAC) ensure the PH-first pipeline returns live openings on a fresh
 * account. `freshteam` starts empty because Freshworks sunsetted Freshteam
 * (renewals halted Mar–Jun 2026; formerly-live boards now serve an 889B
 * soft-404). `workday` starts empty because a Workday entry is a full board URL
 * that only the user can know — see `parseWorkdayBoardUrl`.
 *
 * This list reaches a user exactly once, when they have no stored watchlist at
 * all. `atsWatchlistSchema` defaults every later-added source to `[]`, so
 * nothing here is ever merged into a watchlist somebody has already edited.
 */
export const DEFAULT_ATS_COMPANY_WATCHLIST: {
  greenhouse: string[]
  lever: string[]
  ashby: string[]
  bamboohr: string[]
  freshteam: string[]
  /** Board URLs, not slugs. */
  workday: string[]
} = {
  greenhouse: [
    "gitlab",
    "stripe",
    "airbnb",
    "dropbox",
    "coinbase",
    "robinhood",
    "figma",
    "databricks",
    "cloudflare",
    "reddit",
    "canonical",
  ],
  // `veeva` was dropped on 2026-09-14 (hung past the 7 s budget). `spotify`
  // and `qonto` (both returning `[]`) and `binance` (near-dead, 4 stale roles)
  // were replaced on 2026-12-26 with live-verified `coins` (Coins.ph — PH/SG/APAC),
  // `outreach`, and `wealthfront`.
  lever: [
    "ro",
    "palantir",
    "gopuff",
    "toptal",
    "paytm",
    "ninjavan",
    "coins",
    "outreach",
    "wealthfront",
  ],
  // Each returned HTTP 200 with a non-empty `jobs` array when fetched live
  // (`supabase` verified 2026-12-26: 77 jobs, 100% remote, APAC/PH eligible).
  ashby: ["linear", "clickup", "ashby", "vanta", "ramp", "supabase"],
  // Kumu (Makati) returned active postings from `/careers/list` live on 2026-12-26.
  bamboohr: ["kumu"],
  // Freshworks sunsetted Freshteam in 2026; `thinkingmachines` and other
  // probed boards now return an HTTP 200 soft-404 (`invalid-domain-wrapper`).
  freshteam: [],
  workday: [],
}
