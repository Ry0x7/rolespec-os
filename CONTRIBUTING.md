# Contributing to RoleSpec

This repo holds a Next.js app, a Windows desktop shell and a Chrome MV3 extension.

- Security problem? **Don't open an issue.** Follow [SECURITY.md](SECURITY.md).
- Unsure where a change belongs? Open an issue first.

## What helps

Bugs with reproduction steps, tests for confirmed bugs, fixes to wrong docs, and features that remove a step from the job search. See [docs/ROADMAP.md](docs/ROADMAP.md). Comment on an issue before you start it.

## Prerequisites

| Area | Needs |
| :--- | :--- |
| Web app | Node.js 22+, npm, PostgreSQL |
| Extension (`extension/`) | Node.js 22+, Chrome, Brave or Edge |
| Desktop (`desktop/`) | Windows x64, Rust stable, [Tauri prerequisites](https://tauri.app/start/prerequisites/) |

## Setup

```bash
git clone https://github.com/Ry0x7/rolespec-os.git
cd rolespec-os
npm install
cp .env.example .env        # set DATABASE_URL and AUTH_SECRET
npx prisma migrate dev
npx prisma db seed          # optional demo data
npm run dev                 # http://localhost:3100
```

`.env.example` explains every variable. Changing `AUTH_SECRET` or `ENCRYPTION_KEY` later makes saved credentials unreadable.

Extension:

```bash
cd extension && npm ci && npm run build && npm test
```

Desktop:

```bash
npm run desktop:postgres    # once, ~250 MB
npm run desktop:build
npm run desktop:run
```

Never point a desktop build at `.next`. It uses `.next-desktop` because a running dev server owns `.next`.

## Before you open a PR

CI runs these. Run them locally first.

| Check | Command |
| :--- | :--- |
| `types` | `npx tsc --noEmit` |
| `lint` (no warnings) | `npm run lint` |
| `test` | `npm test` |
| `build` | `npm run build` |
| `extension` | `cd extension && npm ci && npm run build && npm test` |
| `audit` | `npm audit --audit-level=high --omit=dev` |
| `CodeQL` | automatic |

Desktop changes also run `npm run desktop:check` and `desktop:test` on Windows.

A passing build isn't proof. Use the thing you changed and say what you ran.

## Layout

```
src/app/        thin routes
src/features/   code by domain
src/shared/     lib, ui, prompts
src/config/     configuration
extension/      browser extension
desktop/        Tauri shell
prisma/         one schema, one migration history
```

## Rules reviews enforce

1. Scope all user data to the signed-in user. Never trust an id from the request body, and re-check ownership on downloads.
2. A job description is evidence about the employer, never about the user.
3. AI calls go through `src/shared/lib/ai-generate.ts`. No second credential store.
4. One Prisma schema and migration history. No SQLite or desktop-only schema.
5. Don't break working flows. A behaviour change needs a reason.
6. Don't claim features that don't exist and aren't tested.

**Database:** run `npx prisma migrate dev --name your_change` and commit the migration. Never edit a shipped migration, and there are no down migrations.

**UI:** match the existing style. Add before and after screenshots (light and dark if both change) and check narrow screens.

## Commits and pull requests

- Branch from `main`, such as `fix/resume-export-404`.
- Imperative subject lines, one logical change per commit.
- Don't commit `.env`, `.freebuff/`, build output or generated Prisma files.
- Keep PRs focused and fill in the template.
- `main` is protected, including for admins. The branch must be up to date and all checks green before review.
- PRs are squash-merged. Maintainers may push small fixes to your branch.

## Releases (maintainers)

Bump the version in `package.json` and its lockfile, `desktop/src-tauri/Cargo.toml` and `tauri.conf.json`. Push a matching `v*` tag from a green `main` commit. The workflow publishes the installer. `latest.json` is published only when the updater signing key is set. See [DESKTOP.md](docs/DESKTOP.md).

## License

Contributions fall under the [RoleSpec OS Personal Use License](LICENSE). By opening a PR you confirm you may license the code that way, and you grant Chryypt Inc the rights in its contributions section.
