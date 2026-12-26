import type { SourceAdapter } from "../../types"
import { arbeitnowAdapter } from "./arbeitnow.adapter"
import { ashbyAdapter } from "./ashby.adapter"
import { bamboohrAdapter } from "./bamboohr.adapter"
import { firecrawlAdapter } from "./firecrawl.adapter"
import { freshteamAdapter } from "./freshteam.adapter"
import { greenhouseAdapter } from "./greenhouse.adapter"
import { himalayasAdapter } from "./himalayas.adapter"
import { jobicyAdapter } from "./jobicy.adapter"
import { kalibrrAdapter } from "./kalibrr.adapter"
import { leverAdapter } from "./lever.adapter"
import { onlinejobsAdapter } from "./onlinejobs.adapter"
import { weworkremotelyAdapter } from "./weworkremotely.adapter"
import { workdayAdapter } from "./workday.adapter"

/**
 * Every source the pipeline is allowed to run. Adding a provider means adding a
 * file and one entry here; nothing downstream knows which adapter produced a
 * candidate beyond its `provider` id.
 *
 * `remotiveAdapter` is intentionally omitted: Remotive's `robots.txt` disallows
 * `/api/*` and `/*search=`, and its edge cache ignores `?search=` and serves
 * the same stale 11 jobs for every query (verified live on 2026-12-26). It is
 * replaced here by three live-verified, `robots.txt`-compliant remote boards:
 * Himalayas, Jobicy, and We Work Remotely.
 */
export const SOURCE_ADAPTERS: readonly SourceAdapter[] = [
  himalayasAdapter,
  jobicyAdapter,
  weworkremotelyAdapter,
  arbeitnowAdapter,
  kalibrrAdapter,
  onlinejobsAdapter,
  greenhouseAdapter,
  leverAdapter,
  ashbyAdapter,
  bamboohrAdapter,
  freshteamAdapter,
  workdayAdapter,
  firecrawlAdapter,
]
