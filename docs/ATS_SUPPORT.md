# ATS support

Updated: 2026-11-12. RoleSpec prepares an application. You submit it.

## Vendors

| Vendor | Form filling |
| --- | --- |
| Greenhouse, Lever, Ashby | Fixture-tested |
| Workable, BambooHR, SmartRecruiters, Jobvite, iCIMS, Workday, Recruitee, Teamtailor, Personio | Assisted: verify every value |
| Taleo | Manual |
| Any other host | Manual; scan only a form you opened |

All named vendors support clipping a posting. **Fixture-tested** means saved page markup passes the tests. It doesn't mean a live application was filled and submitted. Workday, iCIMS and BambooHR use frames, so scan each step. The matrix is `extension/src/ats-adapters.ts`.

## How it works

1. **Scan.** Press **Scan this page**. The extension reads labels, names, types and options, never existing values.
2. **Plan.** The server classifies every field and ignores the extension's opinion. Only stored identity, contact and link facts, or answers you approved, can fill.
3. **Fill.** Preview, then **Confirm fill**. A form that changed since planning is refused.
4. **Review.** Blocked questions become tasks with a reason and a manual fallback.
5. **Resume.** **Attach** puts your PDF in the file input. If the page refuses, the PDF downloads and you select it.
6. **Submit.** A temporary guard blocks form submits until you press **Release submit guard** or five minutes pass. Then click the employer's button yourself.
7. **Confirm.** Only your explicit yes marks it submitted. That can't be reversed.

Re-scanning a form returns the same preparation.

## Fields

| Category | Examples | Result |
| --- | --- | --- |
| `identity`, `contact`, `link` | Name, email, GitHub | Filled when stored |
| `work` | Current title | Review unless it's your stored current role |
| `education` | School, degree | Review |
| `compensation` | Salary | Never filled |
| `authorization`, `sponsorship` | Visa, right to work | Never filled |
| `demographic` | Gender, race, disability, age | Never filled |
| `legal` | Criminal history, tax id | Never filled |
| `essay` | "Why this role?" | Never filled; draft on request |
| `document` | Resume upload | Attach button only |
| `unknown` | Unrecognised | Never filled |

Dropdowns, radios, checkboxes and typeaheads that discard free text are never written.

## Saved answers

- You approve each answer. It is tied to the exact question.
- `APPLICATION` answers beat `GLOBAL` ones on that form.
- A conflicting edit needs `replace: true`.
- Revoked answers are never reused.
- Answers are encrypted at rest and kept out of plans, tasks and logs.

## Statuses

| Status | Meaning |
| --- | --- |
| `DRAFT` | No fields detected |
| `READY_FOR_REVIEW` | Open tasks remain |
| `READY_TO_SUBMIT` | Ready for your review |
| `SUBMITTED` / `NOT_SUBMITTED` | Your answer |
| `ABANDONED` | Dropped |

No page HTML, file bytes or answer values are stored in a preparation.

## When things fail

| Failure | What happens |
| --- | --- |
| Server offline | Download the PDF and apply manually |
| Form changed | Rescan |
| Field disappeared | Marked failed; the rest still fills |
| Resume fetch or upload fails | Select the file yourself |
| Rate limited | Wait and retry |

## Boundaries

No clicking Submit, accepting terms or bypassing CAPTCHAs and logins. The scanner doesn't read cookies, storage or page scripts.

## Evidence and limits

Tests cover the fixtures, sensitive-field rules, owner scoping, answer handling and the absence of submit calls. On 2026-11-12 a public Lever form was scanned: 24 fields, 6 safe fills, 18 for review (13 sensitive). Nothing was written.

Not covered: a live fill, attach and submission on a real employer form, Workday multi-step navigation, authenticated portals and scanned-image resumes.

Endpoints are in [API_CONTRACTS.md](API_CONTRACTS.md).
