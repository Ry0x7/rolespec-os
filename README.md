# RoleSpec OS

![RoleSpec OS: a private, local-first job-search workspace](screenshots/banner-2.1.webp)

A private workspace for finding work of any kind, on your own computer. Build resumes, check them against job posts, find jobs and client leads, and track applications. Published by **Chryypt**.

[Website](https://www.rolespec.cv/) · [Download for Windows](https://github.com/Ry0x7/rolespec-os/releases/latest) · [Issues](https://github.com/Ry0x7/rolespec-os/issues) · [Personal-use license](LICENSE) · [Sponsor on GitHub](https://github.com/sponsors/Ry0x7) · [Support on Ko-fi](https://ko-fi.com/ry0x7)

It's a **single-owner** app with no accounts, backed by a PostgreSQL database you control. AI is optional. When it's on, the agent can research a company, tailor a resume and draft answers. **It never submits an application for you.**

## Features

- **Resumes:** master, role and job-tailored versions, eight PDF templates, PDF/DOCX import.
- **ATS matching:** job-match scores with fixes you can apply and re-check.
- **Jobs:** discovery, explained ranking, a pipeline board and follow-up reminders.
- **Find clients:** public posts for freelance and service work, scored for fit and scam signals.
- **Any career:** 48 roles in 18 fields, remote or on site.
- **Browser extension:** save a job posting from Chrome or Edge.

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="screenshots/dashboard.png" alt="Dashboard with today's application status, next action and ranked roles" width="100%"></td>
    <td width="50%"><img src="screenshots/jobs.png" alt="Job applications board" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/resume-editor.png" alt="Resume editor with live preview" width="100%"></td>
    <td width="50%"><img src="screenshots/job-prepare.png" alt="Apply with the agent preparation panel" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/job-ats.png" alt="ATS analysis drawer" width="100%"></td>
    <td width="50%"><img src="screenshots/workspace.png" alt="Application pipeline" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/discover.png" alt="Live job discovery with quick search, source filters and fit ranking" width="100%"></td>
    <td width="50%"><img src="screenshots/clients.png" alt="Find clients with live freelance leads, budgets and source filters" width="100%"></td>
  </tr>
  <tr>
    <td width="50%"><img src="screenshots/clients-dark.png" alt="Find clients in dark mode" width="100%"></td>
    <td width="50%"><img src="screenshots/dashboard-dark.png" alt="Dashboard in dark mode" width="100%"></td>
  </tr>
</table>

## Install

### Windows (recommended)

Download the [latest release](https://github.com/Ry0x7/rolespec-os/releases/latest) for Windows 10/11 x64. The database is included, so there's nothing else to set up.

The installer is **unsigned**, so SmartScreen may warn you. Updates can be turned off in **Settings → Preferences → Desktop updates**.

### Docker

```bash
git clone https://github.com/Ry0x7/rolespec-os.git
cd rolespec-os
cp .env.docker.example .env.docker   # set AUTH_SECRET and ENCRYPTION_KEY
docker compose up -d --build         # http://localhost:3000
```

### Node.js 22+ and PostgreSQL

```bash
npm install                         # generates Prisma Client and PDF fonts
cp .env.example .env                 # set DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY
npx prisma migrate deploy
npm run dev -- --hostname 127.0.0.1  # http://localhost:3100
```

For the extension, see the [extension guide](extension/README.md).

## AI providers

| Option | Setup |
| --- | --- |
| Codex CLI / Claude Code | Install the CLI and sign in |
| OpenCode | Install it. Free model limits can change |
| Google Antigravity CLI | Install and sign in, no API key |
| Ollama / LM Studio | Run a local model server |
| OpenAI / Anthropic / DeepSeek / Google | Your own API key. Provider charges apply |

Choose one in **Settings → AI**.

## Privacy

Your data stays in your database. Text goes to an AI provider only if you choose a hosted one. Stored keys are encrypted.

A public deployment must use `unlock` mode with `ROLSPEC_ACCESS_KEY` (16+ characters). Use one private instance per person, and never publish your own workspace as a demo.

Scores and scam signals are guidance, not guarantees.

## Docs

[Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Release notes](docs/releases/v2.4.0.md) · [Desktop](docs/DESKTOP.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Support

RoleSpec OS is free and built by one person. If it helped your search, support it on [GitHub Sponsors](https://github.com/sponsors/Ry0x7) or [Ko-fi](https://ko-fi.com/ry0x7).

[![Sponsor RoleSpec OS on GitHub](https://img.shields.io/badge/GitHub%20Sponsors-Sponsor-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Ry0x7)
[![Support RoleSpec OS on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20RoleSpec-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/ry0x7)

## License

[RoleSpec OS Personal Use License 1.0](LICENSE): **personal, non-commercial use only**. No commercial use, monetization, redistribution, sublicensing or patent claims. It is not an open-source license.
