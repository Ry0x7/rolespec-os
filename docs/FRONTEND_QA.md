# Frontend verification and release limits

Updated 23 November 2026. This is a **conditional local beta assessment**, not production certification. Tested tree `4b1faad` with Chromium 158.0.8127.18 (Playwright 1.65) and an isolated PostgreSQL database on loopback. CI skips the browser download, so browser checks are not CI gates.

## Release audit, 23 November 2026

| Gate | Result | Evidence |
| --- | --- | --- |
| TypeScript, ESLint | PASS | exit 0 |
| Root tests | PASS | 374 files, 5,582 tests |
| Production build | PASS | 10 Turbopack warnings |
| Prisma | PASS | All 78 migrations on a fresh database |
| Extension | PASS | 21 files, 318 tests; build |
| Desktop shell | PASS | `cargo check`; 18 tests (compile evidence only) |
| Dependency audit | PASS | 0 vulnerabilities |
| Browser checks | PASS | 175 of 175 across six drivers |
| Live employer ATS fill | NOT TESTED | Planning only |
| Screen readers, non-Chromium | NOT TESTED | |
| Load and soak | NOT TESTED | |

The browser checks covered:

- 320 to 1920 px, dark and light, nine routes: no horizontal page scroll, including a 200% zoom proxy.
- Focus rings at least 8.78:1 dark and 5.03:1 light; muted text at least 5.05:1.
- Keyboard order, drawer focus trap and reduced motion.
- Onboarding, filters, presets, currency conversion, feedback rollback, ranking and tracking.
- An injected exchange-rate outage: the app showed last known rates with their date.

Fixed in this pass: hourly pay annualisation, quick toggles resetting pay policy, malformed `paymin` URLs, onboarding seniority overwriting profile edits, low contrast, a dropped connection replacing the page and a migration that dropped two legacy tables.

Still open (not blockers): the pay floor and filter compare different points of a range, paused roles appear in growth notices, setup has no unsaved-exit warning, the command palette input has no focus ring, dark form borders are under 3:1 and 200% text-only resize can reflow grids.

## Windows install and upgrade (23 November 2026)

v2.0.2 on Windows 11 Pro x64, with test data roots so the real `RoleSpecData` stayed untouched.

| Run | Result |
| --- | --- |
| Clean install | 78 migrations, health and onboarding `200`, window opened, uninstall kept data |
| Upgrade from v2.0.1 | 75 to 78 migrations, marker row and `secrets.json` unchanged |

| Installer | SHA-256 (matched release) |
| --- | --- |
| v2.0.2 | `5a38e579dabb530ebb637d2fbdd64c8c4c8d0c2cb65c290e69be5c8035e35e06` |
| v2.0.1 | `c8227cb35704e789faec9d0a22c541895d929c3fc960a51ab73d734341c5af1b` |

Not covered: a clean Windows image, Authenticode trust, the WebView with a screen reader or uninstall while running.

## Not verified

- Live employer filling, attachment and submission.
- Desktop WebView visuals and accessibility.
- Fresh onboarding on an empty database, a real LinkedIn export, live GitHub extraction and microphone capture.
- The native PDF viewer and all eight templates.
- Other browser engines, full WCAG audit and performance.
- Replacing or revoking approved answers end to end.

## Earlier coverage (12 November 2026)

A real provider run covered preparation with pause, cancel, retry and restart, all intake sources, discovery through PDF export and rollback, review to tracking, extension reads and responsive and keyboard checks. Nothing was submitted or sent.

## Dashboard visual regression

With a dev server running:

```bash
npm run test:visual              # 390px and 1440px, default and worst case
npm run test:visual -- --update  # new baselines
```

The fixture at `/visual/dashboard` (404 in production) fails on horizontal overflow. Baselines are in `screenshots/visual-regression/`.

## Reproducing checks

```bash
npx tsc --noEmit
npx eslint src scripts --max-warnings=0
npx vitest run
npx prisma validate
npm run build
npm --prefix extension test
cargo test --manifest-path desktop/src-tauri/Cargo.toml
```

The browser drivers in `scripts/qa/` change data, so run them against a disposable database clone with a production build:

```bash
QA_BASE_URL=http://127.0.0.1:3100 node scripts/qa/release-matrix.cjs
```

The others are `release-journeys`, `opportunity-filters`, `discovery-feedback`, `career-path` and `fx-failure` (needs the preload in `fx-failure-preload.cjs`). Raw evidence stays local under `.unlazy/qa/`.
