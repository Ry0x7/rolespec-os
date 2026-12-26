# Backend and desktop verification

Frontend coverage and release limits are in [FRONTEND_QA.md](FRONTEND_QA.md). **VERIFIED** means a test, real run or built artifact proved it. A passing unit suite doesn't prove a live integration.

The 23 November release audit results are in [FRONTEND_QA.md](FRONTEND_QA.md#release-audit-23-november-2026), and the v2.0.2 install and upgrade run in [its install section](FRONTEND_QA.md#windows-install-and-upgrade-23-november-2026).

## Windows in-app update v2.1.1 → v2.1.2 (27 November 2026)

On Windows 11 x64 with no prior install, the published v2.1.1 offered the update, was accepted, installed and relaunched itself. Health, onboarding and settings returned `200`, the channel selector rendered and a manual check reported up to date. Uninstall removed the install folder, and existing data was restored intact. The installer is unsigned.

### Earlier runs the same day

- **v2.0.2 → v2.1.0:** update worked. The harness checked for relaunch too early and started the app itself.
- **v2.1.0 → v2.1.1:** update and relaunch worked once the harness waited for the installer.
- **Cleanup retry (shipped in v2.1.3):** a locally built shell removed a locked leftover installer folder after the lock cleared.

| Baseline installer | SHA-256 |
| --- | --- |
| 2.0.2 | `5A38E579DABB530EBB637D2FBDD64C8C4C8D0C2CB65C290E69BE5C8035E35E06` |
| 2.1.0 | `4CBB9AC7FE05A1947C09F71E30E5D14E988259AF5F743236F3541A65D13B49FB` |
| 2.1.1 | `341F03B039AC1B447EFA1A9ABAED9A415C9B32BFBCD8AE3D7746A8EBDB5B22D8` |

## Live job and freelance discovery (26 December 2026)

Live end-to-end runs against public job boards, ATS boards, freelance marketplaces, isolated PostgreSQL 17.11 and the Next.js app (no mocks).

| Flow | Live result |
| --- | --- |
| Job discovery (PH profile: Frontend + Full-Stack) | VERIFIED: 195–202 unique postings across Himalayas, Kalibrr, Greenhouse, OnlineJobs.ph, We Work Remotely, Ashby, Arbeitnow, Lever and Jobicy; 0 false risk flags |
| Job discovery (non-tech ad-hoc: Customer Support) | VERIFIED: 179 unique postings in 1.2–1.9s; 0 false risk flags |
| Find clients (web dev, VA, bookkeeping, AI, custom) | VERIFIED: 40 displayed (49–114 matched) per search in 0.4–1.2s across Freelancer.com, Himalayas, OnlineJobs.ph and We Work Remotely; 0 arrangement leaks |
| Find clients (on-site Manila) | VERIFIED: 11–21 on-site/hybrid leads across Kalibrr and Freelancer local jobs; 0 remote leaks; PH Indeed and JobStreet links |
| Browser E2E (`/jobs/discover` and `/clients`) | VERIFIED: search, quick search, source filters, brief expand and save to PostgreSQL (`salaryProvenance=POSTING_TEXT`, `riskLevel=NULL`); 0 console or 5xx errors |

**Source notes:** Himalayas, Jobicy, We Work Remotely RSS, Kalibrr, OnlineJobs.ph, Arbeitnow, Freelancer.com, Greenhouse (11 defaults), Lever (updated defaults incl. Coins.ph), Ashby (6 defaults incl. Supabase) and BambooHR (`kumu`) returned HTTP 200 live. Remotive (disallowed `/api/*` in `robots.txt`, stale edge cache), Freshteam (sunsetted, soft-404), Reddit (`Disallow: /`, HTTP 403/429) and The Muse (Cloudflare challenge) are excluded from automated fetching.

## Provider and workflow runs (12 and 13 November 2026)

Real `codex-cli` provider, real PostgreSQL.

| Area | Result |
| --- | --- |
| Assisted run, dev and production builds | VERIFIED: stopped for approval, then staged; nothing submitted |
| Provider not logged in | VERIFIED: retried, failed with manual fallback, wrote nothing |
| Manual run, no AI | VERIFIED: 11 of 11 steps, finished run rejects more steps |
| Assisted run, no key | VERIFIED: fails closed at `TAILOR` |
| Expired lease recovery and cancel | VERIFIED: finished output kept |
| Essay draft | VERIFIED: review required, nothing filled |
| Cancel during a provider call | NOT TESTED |

## Live ATS planning

A public Lever demo page, scanned with the shipped code: 24 fields, 6 safe fills, 18 review fields (13 sensitive), no submit action. Writing values and uploading a file on a real employer page are **NOT TESTED**.

## Performance baseline

Synthetic, single process. A regression baseline, not a capacity claim.

| Path | Pool | Best time |
| --- | --- | --- |
| `rankJobPool` | 1,000 / 5,000 | 357 ms / 1,861 ms |
| `qualifyCandidate` | 1,000 / 5,000 | 564 ms / 3,007 ms |
| `GET /api/workflows/:id` | 25 requests | p50 8.5 ms, p95 23.3 ms |

## Security and data

- Cross-origin writes return `403`.
- Account export returns 31 collections. A missing `rankingSnapshots` was found and fixed.
- ATS answers are stored encrypted; unreadable values export as `{unreadable: true}`.
- Confirmed submissions can't be downgraded.
- A database index allows one active workflow per application.

## Limits

| Item | Status |
| --- | --- |
| Live ATS fill and attach | NOT TESTED |
| Clean-VM install | NOT TESTED |
| Load, soak, recovery under a crash loop | NOT TESTED |
| Screen readers, non-Chromium | NOT TESTED |
| Live AI rerank | Unit tests only |
| Follow-ups after a real submission | Unit tests only |
| Auto-submit, hosted accounts | Excluded by design |

## Reproduce

```bash
npx prisma validate
npx tsc --noEmit
npx eslint src --max-warnings=0
npx vitest run
npm run build
cd extension && npm test && npm run build && cd ..
cargo test --manifest-path desktop/src-tauri/Cargo.toml
npm run desktop:build
```
