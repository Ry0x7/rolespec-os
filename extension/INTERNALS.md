# Job Clipper internals

## Permissions

`activeTab`, `contextMenus`, `identity`, `scripting`, `storage`, `sidePanel`, `tabs`. The manifest has no `host_permissions` or `content_scripts`. Per-site access comes from `optional_host_permissions`. `tabs` reads the page URL and title. Posting text needs your click or a per-site grant. The token is kept in `chrome.storage.local`.

## Constraints that are easy to break

- **Injected functions must be self-contained.** `extractJobPosting`, `extractLinkedInProfile` and the autofill page functions are stringified by `chrome.scripting.executeScript`, so no module-scope references.
- **Toolbar click:** `openPanelOnActionClick` must stay `false`, or `action.onClicked` never fires. Call `chrome.sidePanel.open()` synchronously so the user gesture survives.
- **Context menus** are recreated on install. A booting panel misses the first message, so it's resent after 400 ms with a `clickId` to drop duplicates.
- **Badge script** is a classic IIFE (content scripts can't be modules), built by a second Vite entry. It never fetches; the service worker does.
- **Badge grants:** wildcard origins are refused.

## Data flow

**Sign-in** (`connect.ts`): a random `state`, `launchWebAuthFlow`, then the token from the redirect fragment. A wrong state or a token without `rspec_` is rejected.

**Extraction:** schema.org `JobPosting` JSON-LD first, then `og:*` and `document.title`, then the text selection.

**LinkedIn** (`linkedin-extractor.ts`) tries, per field: embedded Voyager JSON, older selectors, `og:*`. Newer server-driven pages have none of those, so it falls back to `[data-sdui-screen]` structure. A selection of 200+ characters wins for About. The `sources` record is logged with `console.debug`.

**Badges:** verdicts are cached in `chrome.storage.session` for 6 hours. Uncached postings go in batches of up to 40. Each badge is a `<span>` with a closed shadow root.

## API calls

All use the bearer token.

| Endpoint | Notes |
| --- | --- |
| `POST /api/extension/jobs` | 401, 429 and 400 are shown to the user. Optional `risk` is parsed defensively |
| `GET /api/extension/resumes` | 10 s timeout. Failure keeps **Latest resume** |
| `POST /api/extension/cold-email` | 70 s timeout. May return `grounding` warnings for skills not in your resume |
| `POST /api/extension/email-reply` | Same. Optional fields are only sent when set, for older servers |
| `POST /api/extension/qualify` | Fit badges |

## Layout

| File in `src/` | Holds |
| --- | --- |
| `extractor.ts`, `linkedin-extractor.ts` | Page readers |
| `sidepanel.ts`, `options.ts`, `background.ts` | Entry points |
| `autofill-*.ts`, `ats-*.ts`, `approved-answers.ts` | Autofill, vendor matrix and answer cache |
| `badge*.ts`, `verdict-badges.ts` | Fit badges |
| `api.ts`, `settings.ts`, `connect.ts` | Network, settings, sign-in |

Tests sit next to their files, with page fixtures in `__fixtures__/`. The extension has its own `package.json` and is not part of the Next.js build.
