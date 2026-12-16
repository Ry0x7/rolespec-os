# RoleSpec OS Job Clipper (Chrome MV3)

A side panel that saves the job posting in your tab to your RoleSpec OS tracker. Needs **Chrome 114+**.

## Build and load

```bash
cd extension
npm install
npm run build      # type-checks, then writes dist/
npm test
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick `extension/dist`.
3. After a rebuild, press **Reload** on the card.

## Connect

Press **Connect RoleSpec OS** in the side panel. Set **App URL** first if your app isn't at `http://localhost:3100`. Or paste a token from **Settings → API access** under **Advanced**.

## Clip a job

Open a posting, click the extension icon, check the form and press **Save to RoleSpec OS**. Nothing is sent before that. Company and job title are required. Selecting the description first helps on some sites.

If the panel can't read a page, press **Allow RoleSpec OS to read <host>**. It covers that site only (remove it under **Details → Site access**). Browser pages (`chrome://`, `file://`, `about:`) can't be read.

## Autofill

On an application form, switch to **Autofill**, press **Scan this page**, then **Fill fields**, check the preview and **Confirm fill**.

- Greenhouse, Lever and Ashby are tested. Check every value on other vendors. See [ATS support](../docs/ATS_SUPPORT.md).
- Work authorization, visa, salary, demographic and criminal-history questions, essays, choices and file uploads are **never filled**. You answer them as review tasks.
- **Attach** puts the chosen resume PDF into the form, or downloads it if the page refuses.
- A temporary guard blocks accidental submits until you press **Release submit guard**. RoleSpec OS never clicks Submit.

## Email and replies

Needs a connected token and a resume in RoleSpec OS. Nothing is saved. Also in the right-click menu.

- **Cold email:** open a LinkedIn profile, press **Read profile from page**, correct it and generate an email, a 200-character connection note or a DM.
- **Reply:** paste the email you got, set tone and length, then **Generate reply**.

## Fit badges

On JobStreet, SEEK, Indeed and LinkedIn, press **Show fit badges on <host>** to label each job **Strong fit**, **Worth a look**, **Weak fit** or **Blocked**, plus **risk** for likely scams. No AI is used.

While you're signed in, badges send title, company, location, link and (on job pages) the description to **your** server only. Revoke site access to turn them off.

Nothing is granted at install and `<all_urls>` is never requested. Permissions and code notes: [INTERNALS.md](INTERNALS.md).
