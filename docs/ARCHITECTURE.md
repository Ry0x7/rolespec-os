# Architecture

RoleSpec is a single-owner job-search workspace. The web app, Windows desktop shell and browser extension share one set of data. Code, tests and migrations define behaviour; this page records the boundaries. Remaining work is in [ROADMAP.md](ROADMAP.md).

## Code and runtime

Install converts three Inter 6 faces from WOFF2 to TrueType once. Next.js includes them in standalone builds so PDF exports work offline.

| Path | Holds |
| --- | --- |
| `src/app` | Routes and thin API handlers |
| `src/features` | Domain services, actions, components, tests |
| `src/shared` | UI, infrastructure, AI, validation |
| `prisma` | One PostgreSQL schema and migration history |
| `extension` | Manifest V3 companion |
| `desktop` | Tauri shell ([DESKTOP.md](DESKTOP.md)) |

The desktop app runs the same Next.js build with bundled Node.js and PostgreSQL, bound to loopback. There is no second runtime, queue service or database. State lives in PostgreSQL and an in-process worker advances it.

## Product loop

`Profile → Discover → Rank → Research → Tailor → Autofill → Review → Stage → Track → Follow up`

A **master resume** is job-independent. Role-family and job-tailored resumes derive from it. A **job** is the listing; an **application** is your activity on it.

Four rules:

1. A posting never creates a capability, and a model never creates an employer.
2. Every automated step has a manual path that works without AI.
3. A blocked step becomes a review task, not a failure.
4. Nothing is submitted or sent for the user.

## Intake

`source → adapter → patch → you apply it → candidate fact`

Six adapters (resume, LinkedIn export, GitHub, web page, chat, voice transcript) return patches and never touch the database. Intake never writes a confirmed fact, and collisions ask you to keep, accept or keep both. GitHub and web reads need consent. LinkedIn is never scraped. Intake runs are request-scoped: after a crash, cancel and retry.

## Workflow engine

One run per application, with eleven steps:

```text
PROFILE → DISCOVER → RANK → RESEARCH → TAILOR → VALIDATE
        → PREPARE_ATS → HUMAN_REVIEW → SUBMISSION_STAGING → TRACKING → FOLLOW_UP
```

- Order, timeouts and attempt limits are in `features/workflows/pipeline.ts`.
- Modes are `MANUAL`, `AGENT_ASSISTED` and `AUTONOMOUS`. Autonomous skips the human stop under a recorded policy, never guesses an answer about you and still only stages.
- Workers hold a 60-second lease, renewed every 20. Steps can run twice after a crash, so each commits its result, event and lease check in one transaction.
- Model calls never happen inside a transaction.

States and transitions are in [WORKFLOW_STATES.md](WORKFLOW_STATES.md), endpoints in [API_CONTRACTS.md](API_CONTRACTS.md).

## Matching and tailoring

- **Ranking:** BM25 plus seven factors, built only from confirmed profile data. Missing data is `UNKNOWN`. An optional AI rerank may only reorder, with a quote from the posting.
- **Fit and confidence are separate.** A stale listing isn't proof of a scam.
- **Research:** company facts need an independent source. Culture claims are labelled verified, stated in posting or unknown.
- **Tailoring** only selects, reorders and rephrases. A deterministic validator rejects unsupported numbers, names and skills, and failed drafts are not saved. Rollback restores the captured snapshot.
- **Find clients** reuses the discovery adapters and never contacts anyone.

## ATS preparation

The extension sends field labels and types, not values. The **server** classifies each field, so a client can't relabel a sensitive one. Sensitive questions, essays, choices and files become review tasks. Approved answers are encrypted and revocable. Staging is not submission: only your explicit yes marks an application submitted. See [ATS_SUPPORT.md](ATS_SUPPORT.md).

## Security

- One owner, no accounts. Every query is scoped to the owner id.
- `local` mode is passwordless on loopback only. Other hosts need `unlock` mode and `ROLSPEC_ACCESS_KEY`.
- Extension tokens are stored as SHA-256 hashes.
- Cookie writes require a same-origin `Origin`.
- Postings, uploads and model output are untrusted. A model can't assert a qualification, answer a sensitive question or submit.
- Web fetches block private addresses, including redirects.
- Logs hold ids and states, never resume text, answers or credentials.

## AI

All calls go through `src/shared/lib/ai-generate.ts`. Keys are encrypted, and providers can be set per stage. CLI tools and local model servers are not bundled.

## Verification status

See [VERIFICATION.md](VERIFICATION.md). Not yet done: a live employer fill or submit, a verified upgrade of this revision, and a large load test.
