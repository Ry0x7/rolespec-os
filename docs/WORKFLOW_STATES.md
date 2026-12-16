# Workflow states

Updated: 2026-11-12. Normative for workflow, review, submission and follow-up code. A `WorkflowRun` is one attempt at a job. It is not your application status, which stays in `JobApplication.status` (`INTERESTED`, `APPLIED`, `SCREENING`, `INTERVIEW`, `OFFER`, `REJECTED`, `WITHDRAWN`).

## Entities

| Entity | What it is |
| --- | --- |
| `WorkflowRun` | One execution with an immutable input snapshot |
| `WorkflowStep` | One row per `(runId, name)`; retries update it |
| `WorkflowEvent` | Append-only history |
| `ReviewTask` | A question the system must not answer |
| `SubmissionAttempt` | One staged application with evidence |
| `FollowUpTask` | Email or LinkedIn reminder |
| `OutreachSequence` / `OutreachTouch` | Manual recruiter plan |

The create API accepts only `kind: APPLICATION`; other kinds are reserved.

## Run states

| State | Meaning |
| --- | --- |
| `MANUAL` | You're doing it; no worker touches it |
| `ASSISTED` | A step is running or ready |
| `AWAITING_REVIEW` | Needs your answer |
| `PAUSED` | You stopped it or dismissed a review |
| `FAILED` | Attempts exhausted; reason and manual path shown |
| `COMPLETED` | All required output saved |
| `CANCELLED` | Abandoned |

`COMPLETED` and `CANCELLED` are final. A re-run is a new run.

| From | Can go to |
| --- | --- |
| `MANUAL` | `ASSISTED`, `COMPLETED`, `CANCELLED` |
| `ASSISTED` | `AWAITING_REVIEW`, `PAUSED`, `FAILED`, `COMPLETED`, `CANCELLED` |
| `AWAITING_REVIEW` | `ASSISTED`, `PAUSED`, `CANCELLED` |
| `PAUSED` | `AWAITING_REVIEW` (open task), `ASSISTED`, `CANCELLED` |
| `FAILED` | `ASSISTED` (`RETRY`), `CANCELLED` |
| `COMPLETED` | `ASSISTED`, as a new run only |

## Pipeline

```text
PROFILE → DISCOVER → RANK → RESEARCH → TAILOR → VALIDATE
        → PREPARE_ATS → HUMAN_REVIEW → SUBMISSION_STAGING → TRACKING → FOLLOW_UP
```

`DISCOVER` and `FOLLOW_UP` are optional. Step statuses: `PENDING`, `RUNNING`, `WAITING_FOR_USER`, `COMPLETED`, `FAILED`, `CANCELLED`, `SKIPPED`.

Modes share the same records. `AGENT_ASSISTED` stops to ask. `AUTONOMOUS` never stops: an optional step that would ask is skipped, a required one fails, and staging still ends at `STAGED`.

## Worker

- One loop per server process, claiming up to three runs per tick and two steps per run.
- A conditional update claims a run, with a 60-second lease renewed every 20.
- A step result commits with its event only if the lease is still held. Stale output is discarded.
- Retries back off from 2 to 30 seconds, up to the cap in `pipeline.ts`.
- Each step has a timeout.
- Missing information means `WAITING_FOR_USER`, not `FAILED`. A failed validation is `FAILED`.

## Tailoring

| Status | Meaning |
| --- | --- |
| `PENDING`, `RUNNING` | In progress |
| `COMPLETED` | Clean draft saved |
| `NEEDS_REVIEW` | Saved with warnings, or no clean draft after 3 tries |
| `FAILED` | Provider or save error |
| `CANCELLED` | Abandoned |

A `FAIL` report writes no resume. Snapshots are immutable and rollback reads them. Validation results are append-only. Tailoring never selects or submits.

## Review tasks

`OPEN` becomes `RESOLVED`, `DISMISSED` or `EXPIRED` (run cancelled or job archived).

| Kind | Resolved by |
| --- | --- |
| `SENSITIVE_ANSWER` | Your answer; reuse is opt-in, encrypted |
| `UNKNOWN_FIELD` | Filling it on the page |
| `MISSING_PROFILE_FACT` | Editing your profile |
| `RESTRICTED_ACCESS` | Granting the site or entering manually |
| `AMBIGUOUS_TAILORING` | Editing or discarding |
| `SUBMISSION_CONFIRMATION` | Confirming you submitted |

Each task names the exact question and why it's blocked.

## Submission

| From | To | Note |
| --- | --- | --- |
| `STAGED` | `SUBMITTED` | Your confirmation only |
| `STAGED` | `NOT_SUBMITTED`, `ABANDONED` | Status unchanged |
| `NOT_SUBMITTED` | `SUBMITTED` | Late confirmation |
| `SUBMITTED` | `NOT_SUBMITTED` | Refused, `409 TERMINAL` |

Only an `INTERESTED` application advances to `APPLIED`.

## Follow-ups and outreach

`APPLIED` creates an email task (+5 business days) and a LinkedIn task (+12). Weekends are skipped; holidays aren't.

| Item | States |
| --- | --- |
| Follow-up | `PENDING`, `DONE`, `DISMISSED`, `CANCELLED` |
| Sequence | `DRAFT`, `ACTIVE`, `COMPLETED`, `CANCELLED` |
| Touch | `PENDING`, `DONE`, `SKIPPED`, `CANCELLED` |

`DONE` means you did it. The app sends nothing.

## Intake

| Run state | Meaning |
| --- | --- |
| `PENDING`, `RUNNING` | Queued, working |
| `COMPLETED` | All sources succeeded |
| `PARTIAL`, `FAILED` | Some or all failed; retryable |
| `CANCELLED` | Retryable |

Patches are `PENDING`, `CONFLICT`, `APPLIED` or `REJECTED`. Only your apply action writes to the profile, and applied evidence stays `CANDIDATE`.

## Invariants

1. Every row is owner-scoped.
2. A state change and its record commit together.
3. Replayed steps don't repeat side effects.
4. `AWAITING_REVIEW` always has an open task.
5. `FAILED` always has a reason and a manual path.
6. A posting never creates a capability, and a model never creates an employer.
7. A review answer applies only to its own question.
8. No transition submits, accepts terms or sends a message.
