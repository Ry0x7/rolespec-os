# RoleSpec OS Job Clipper (Chrome MV3)

A side panel that reads the job posting in your tab, lets you edit it and saves it to your RoleSpec OS tracker. Needs **Chrome 114+**.

It has its own `package.json` and is not part of the Next.js build.

## Build and load

```bash
cd extension
npm install
npm run build      # type-checks, then writes dist/
npm test
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick `extension/dist`.
3. After any rebuild, press **Reload** on the card, or Chrome keeps the old build.

## Connect

Press **Connect RoleSpec OS** in the side panel or on the Options page. If your app isn't at `http://localhost:3100`, set **App URL** first.

You can also paste a token from **Settings → API access** into the extension's **Advanced** (manual token) section.

## Clip a job

Open a posting and click the extension icon. Check the pre-filled form, then press **Save to RoleSpec OS**. Nothing is sent before that. Company and job title are required. Selecting the description on the page first helps when a site has no structured data.

If the panel can't read a page, press **Allow RoleSpec OS to read <host>**. The grant covers that one site. Remove it under **Details → Site access**. Browser pages (`chrome://`, `file://`, `about:`) can't be read.

## Autofill

Open an application form, switch to **Autofill** and press **Scan this page**. Then **Fill fields**, check the preview and **Confirm fill**.

- Greenhouse, Lever and Ashby are tested. Other vendors need you to check every value. See [ATS support](../docs/ATS_SUPPORT.md).
- Work authorization, visa, salary, demographic and criminal-history questions, essays, choices and file uploads are **never filled**. They become review tasks you answer and approve.
- **Attach** puts the chosen resume PDF into the form, or downloads it if the page refuses.
- A temporary guard blocks accidental submits until you press **Release submit guard**. RoleSpec OS never clicks Submit.

## Email and replies

Needs a connected token and a resume in RoleSpec OS. Nothing is saved.

- **Cold email:** open a LinkedIn profile, press **Read profile from page**, correct it and generate an email, a 200-character connection note or a DM.
- **Reply:** paste the email you got, set tone and length, then **Generate reply**.

Right-click menus offer the same actions on a page or selected text.

## Fit badges

On JobStreet, SEEK, Indeed and LinkedIn, press **Show fit badges on <host>** to label each job **Strong fit**, **Worth a look**, **Weak fit** or **Blocked**, plus **risk** for likely scams. No AI is used.

Badges send job title, company, location and link (and the description on single-job pages) to **your** RoleSpec OS server only, while you're signed in. Revoke site access to turn them off.

## Permissions

No access is granted at install, and `<all_urls>` is never requested. `tabs` reads the page URL and title. Posting text needs your click or a per-site grant. The token is kept in `chrome.storage.local`.

For the code, see [INTERNALS.md](INTERNALS.md).
