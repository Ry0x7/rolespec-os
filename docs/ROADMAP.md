# Roadmap and known gaps

Updated: 2026-12-27. This lists remaining work. It doesn't claim every flow has been verified.

## Available today

Dashboard, resumes and PDF export, ATS analysis, application tracking, job discovery and ranking, Find clients, assisted and Full AI preparation runs with review checkpoints, follow-up reminders, the browser extension, Docker or Node self-hosting and a Windows x64 installer with in-app updates. v2.4.0 is current.

## Already checked

- 2026-12-26: live job discovery and Find clients ran end-to-end against public boards, ATS boards, freelance marketplaces, PostgreSQL and the running Next.js app (see [VERIFICATION.md](VERIFICATION.md)).
- 2026-11-12: a real provider-backed workflow ran from profile to follow-up, stopping at a staged, unsubmitted application.
- 2026-11-12: a live Lever form was scanned (24 fields, 6 safe fills, 18 for review). Nothing was written.
- Later frontend checks are in [FRONTEND_QA.md](FRONTEND_QA.md); commands and logs are in [VERIFICATION.md](VERIFICATION.md).

## Next

1. **Clean Windows install and upgrade** on a fresh Windows 11 VM: onboarding without AI, import, export, tracking, upgrade, uninstall and SmartScreen behaviour.
2. **Live ATS fill and attach** on real Greenhouse, Lever and Ashby pages. Fixtures don't count.
3. **Frontend coverage:** fresh onboarding, the desktop WebView, other browsers, screen readers and intake from your own sources.
4. **Load and soak tests** on the target deployment, including cancellation, timeouts and restart recovery.
5. **Failure paths:** cancelling during a real provider call, recovery under load and more provider combinations.
6. **Source coverage:** live job and client source coverage (including PH boards) was audited and verified on 2026-12-26; keep periodic checks before adding further adapters.
7. **Full AI live run** with a real provider, including a question that must stop the run.
8. **Extension regression:** capture, site grants and badges, without breaking logins or password managers.
9. **Signing:** Authenticode signing and reputation are needed to remove SmartScreen warnings.

## Open decisions

- Review Prisma 8 separately. Keep the CLI, client and PostgreSQL adapter on 7 until generation and migrations work across Node, Docker and desktop.

- Answer memory can only be managed from the extension.
- Nothing is submitted or emailed automatically, by design.
- No multi-user accounts or hosted billing.
- Resume attachment on employer pages varies, so manual file selection is the fallback.

## Distribution limits

- Desktop is Windows x64 only. Mac and Linux users self-host.
- Releases are unsigned, so SmartScreen or Smart App Control may block them.
- No clean-machine install of v2.2.0 is recorded. See [DESKTOP.md](DESKTOP.md).
- CLI and local AI models are installed separately.

## Hosted service: deferred

Loopback opens as the single owner. Any other host needs `ROLSPEC_ACCESS_MODE=unlock` and your key. Hosted accounts would need multi-tenant isolation, which isn't planned.

## Boundaries

- Master resumes stay job-independent. Tailoring is optional.
- Never invent qualifications from a job description.
- Application state is separate from the job listing, and profile fit from listing confidence.
- No auto-submit, auto-send or bypassing site access controls.
- One PostgreSQL schema for web and desktop.
- Finish the personal workflow before adding screens or generic AI chat.

## Done means

A user can keep their career evidence, build a resume, find and judge jobs, apply, follow up and record the outcome without losing anything. Editing, import and tracking work without AI, and the external flows above have real evidence.
