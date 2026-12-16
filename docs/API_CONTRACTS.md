# API contracts

Updated: 2026-11-12. Normative for route handlers. Existing routes are not renamed or removed. Exact field lists are the Zod schemas in `src/features/<domain>/schemas`.

## Conventions

- **Identity:** `resolveApiUserId(req)` (`src/features/auth/api-auth.ts`) accepts a cookie session or bearer token. Never read `userId` from the body or query.
- **CSRF:** cookie writes must be same-origin (`403`, or `401` where only the resolver checks). Bearer calls are exempt.
- **Owner scoping:** every query is scoped. A foreign id returns `404`.
- **Dates:** ISO `YYYY-MM-DD` or full timestamps. Calendar logic uses `src/shared/lib/user-day.ts`.
- **Rate limits:** defined in `src/shared/lib/rate-limit.ts`.
- **Privacy:** personal data is sent `private, no-store`. Keys, token hashes and answer ciphertext never leave the server.
- **AI is optional:** without a key, routes return a deterministic result or ask for input, never `500`.
- **Streams:** server-sent events that re-read persisted state every 750 ms.

## Errors

```json
{ "error": "Human-readable message", "code": "MACHINE_CODE", "fields": { "title": "Required" } }
```

| Status | Meaning |
| --- | --- |
| `200` / `201` / `202` / `204` | OK / created / queued / deleted |
| `400` | Validation |
| `401` / `403` | No identity / cross-origin write |
| `404` | Missing or not yours |
| `409` | Illegal state change (includes current state) |
| `422` | Legal action, unusable input |
| `429` | Rate limited |
| `500` | Unexpected |

## Routes

`/api/ai/*` setup helpers are not covered here.

| Methods | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/account/export` | Download your data |
| `GET` `POST` | `/api/activity` | Activity feed |
| `GET` `POST` | `/api/applications` | Applications |
| `GET` `PATCH` `DELETE` | `/api/applications/:id` | One application |
| `POST` `DELETE` | `/api/applications/:id/followup` | Legacy follow-up date |
| `POST` | `/api/career-profile/import-linkedin` | Import LinkedIn PDF |
| `GET` | `/api/cron/prune-exports`, `prune-rate-limits` | Cleanup, needs `CRON_SECRET` |
| `GET` | `/api/exports/*` | Stored export, ownership re-checked |
| `GET` `PATCH` | `/api/follow-ups`, `/:id` | Reminders |
| `GET` | `/api/health` | Public liveness check |
| `GET` `POST` | `/api/intake` | Intake runs |
| `GET` | `/api/intake/:id`, `/:id/stream` | One run |
| `POST` | `/api/intake/upload`, `/chat` | File upload, chat preview |
| `POST` | `/api/intake/:id/cancel`, `/retry` | Control a run |
| `POST` `PATCH` `DELETE` | `/api/intake/:id/patches/:patchId` | Apply, correct, reject |
| `GET` `POST` | `/api/jobs` | Jobs |
| `GET` `PATCH` `DELETE` | `/api/jobs/:id` | One job |
| `POST` | `/api/jobs/scrape` | Extract a posting from a URL |
| `POST` | `/api/linkedin/assist`, `/rating` | Suggestions, PDF rating |
| `GET` `POST` | `/api/notes`, `/api/todos` | Notes and todos |
| `PATCH` `DELETE` | `/api/notes/:id`, `/api/todos/:id` | One note or todo |
| `GET` `POST` | `/api/outreach/sequences` | Outreach plans |
| `GET` `PATCH` | `/api/outreach/sequences/:id` | One plan |
| `PATCH` | `/api/outreach/touches/:id` | `DONE` or `SKIPPED` |
| `GET` `POST` | `/api/ranking` | Ranked jobs |
| `POST` | `/api/resume/parse` | Parse PDF or DOCX |
| `GET` `POST` | `/api/review-tasks` | Review queue |
| `PATCH` | `/api/review-tasks/:id` | Resolve or dismiss |
| `GET` `PUT` `DELETE` | `/api/settings/ai-stages` | Per-stage AI overrides |
| `GET` `POST` | `/api/submission-attempts` | Staged applications |
| `GET` `PATCH` | `/api/submission-attempts/:id` | Confirm or deny |
| `GET` `POST` | `/api/workflows` | Workflow runs |
| `GET` | `/api/workflows/:id`, `/events`, `/stream` | Run, history, progress |
| `POST` | `/api/workflows/:id/advance` | Start, pause, retry, cancel |

Extension routes (bearer token only):

| Methods | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/extension/jobs` | Save a clipped job; dedupes by URL |
| `POST` | `/api/extension/qualify` | Fit badges, 40 postings max |
| `POST` | `/api/extension/cold-email`, `email-reply`, `essay-draft` | Drafts for review |
| `GET` | `/api/extension/profile`, `resumes`, `search-links` | Panel data |
| `GET` | `/api/extension/resumes/:id/pdf` | Resume PDF |
| `GET` `POST` | `/api/extension/ats/preparations` | Fill plans |
| `GET` `PATCH` | `/api/extension/ats/preparations/:id` | One preparation |
| `GET` `POST` `DELETE` | `/api/extension/ats/answers` | Approved answers |
| `GET` `PATCH` | `/api/extension/review-tasks`, `/:id` | Review queue |

## Intake

```json
{ "requests": [{ "source": "GITHUB", "input": { "url": "https://github.com/handle", "consent": true } }],
  "idempotencyKey": "optional" }
```

- One request per source: `RESUME`, `GITHUB`, `LINKEDIN`, `WEB`, `CHAT`, `VOICE`.
- `GITHUB` and `WEB` need `consent: true`.
- Uploads: resume 10 MB (PDF, DOCX), LinkedIn 5 MB (PDF).
- A collision returns `status: "CONFLICT"` until you send `disposition`: `KEEP_EXISTING`, `ACCEPT_INCOMING` or `KEEP_BOTH` (evidence only).
- Raw source text is never returned. Retry re-runs failed sources only.

## Workflows and review

```json
{ "jobApplicationId": "cuid", "mode": "AGENT_ASSISTED", "kind": "APPLICATION" }
{ "action": "START | RESUME | RETRY | PAUSE | CANCEL | COMPLETE_STEP", "stepName": "PROFILE" }
{ "action": "RESOLVE", "value": { "approved": true } }
```

Runs begin in `MANUAL`. One active run per application. `COMPLETE_STEP` is for manual runs. See [WORKFLOW_STATES.md](WORKFLOW_STATES.md).

## ATS preparations

```json
{ "sourceUrl": "https://…", "vendor": "greenhouse", "fields": [], "results": [] }
{ "action": "CONFIRM_SUBMISSION", "submitted": true }
```

Other actions: `RECORD_RESULTS`, `ATTACH_RESUME`, `ABANDON`.

- Up to 150 fields. The server classifies each one and ignores the client's opinion.
- Re-scanning the same vendor and URL returns the same preparation.
- Only confirmation marks it submitted, and that can't be undone.
- Answers are encrypted. A different value needs `replace: true`.

## Submissions, follow-ups, outreach

Confirming a submission moves an `INTERESTED` application to `APPLIED` and creates email (+5 business days) and LinkedIn (+12) reminders. Nothing is ever sent; outreach responses report `sent: false`.

## Ranking

```json
{ "topK": 20, "minScore": 40, "lexicalWeight": 0.4, "rerank": false }
```

All fields are optional. Unknown factors score nothing. Rerank may reorder, never add or drop.

## Server actions

Tailoring, rollback, diff, history, save and export are server actions, not HTTP routes. A tailoring `FAIL` writes no resume. `saveResume` with a stale `baseVersion` returns a conflict.

## Idempotency and tests

Intake, workflows, outreach, submissions, clipped jobs and ATS preparations are replay-safe. Each new route needs tests for `401`, foreign `404`, `400`, `409`, success and replay.
