// Drives the built showcase in a real browser. Run after `npm run showcase:build`:
//   node scripts/test-showcase.mjs   -> prints SHOWCASE-DEMO-OK
// Checks every viewport and theme for console errors and sideways scroll, then
// exercises the slim navbar, hero workspace preview, 5-step interactive
// walkthrough & playground (bullet toggles, review gate, Full AI personal
// question pause, pipeline submit), feature bento, beyond jobs, theme toggle,
// reduced motion, wide fonts, and the dismissible support card.
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUT = path.join(ROOT, "dist-showcase")
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".xml": "application/xml",
  ".txt": "text/plain",
}
const SECTIONS = ["#pipeline", "#features", "#beyond", "#models", "#quickstart", "#faq"]
const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
]
const IGNORED =
  /fonts\.(googleapis|gstatic)\.com|ERR_TUNNEL|ERR_PROXY|ERR_NAME_NOT_RESOLVED|Failed to load resource/

const failures = []
function check(condition, message) {
  if (!condition) failures.push(message)
}

function serve() {
  if (!fs.existsSync(path.join(OUT, "index.html"))) {
    console.error("FAIL: dist-showcase/index.html is missing; run npm run showcase:build first")
    process.exit(1)
  }
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname)
    const file = path.join(OUT, pathname.endsWith("/") ? `${pathname}index.html` : pathname)
    if (!file.startsWith(OUT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" })
    fs.createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)))
}

async function open(browser, url, options = {}) {
  const { supportCard, ...contextOptions } = options
  const context = await browser.newContext(contextOptions)
  if (!supportCard) {
    await context.addInitScript(() =>
      localStorage.setItem("rolespec-support-card", JSON.stringify({ never: true })),
    )
  }
  const page = await context.newPage()
  const errors = []
  const failedAssets = []
  page.on("pageerror", (err) => errors.push(err.message))
  page.on("console", (msg) => {
    if (msg.type() === "error" && !IGNORED.test(msg.text())) errors.push(msg.text())
  })
  page.on("response", (res) => {
    if (res.url().startsWith("http://127.0.0.1:") && res.status() >= 400) {
      failedAssets.push(`${res.status()} ${res.url()}`)
    }
  })
  await page.goto(url, { waitUntil: "load" })
  await page.waitForSelector("#hero-heading")
  return { context, page, errors, failedAssets }
}

async function main() {
  const server = await serve()
  const url = `http://127.0.0.1:${server.address().port}/`
  const executablePath = process.env.SHOWCASE_CHROMIUM_PATH || undefined
  const browser = await chromium.launch({
    executablePath,
    args: executablePath ? ["--headless=new", "--no-sandbox"] : [],
  })

  try {
    // 1. Viewport x theme sweep: layout integrity, zero sideways overflow, zero errors
    for (const viewport of VIEWPORTS) {
      for (const colorScheme of ["light", "dark"]) {
        const label = `${viewport.width}px ${colorScheme}`
        const { context, page, errors, failedAssets } = await open(browser, url, { viewport, colorScheme })
        check(
          (await page.getAttribute("html", "data-theme")) === colorScheme,
          `${label}: theme does not follow the system`,
        )
        for (const id of SECTIONS) {
          check((await page.locator(id).count()) === 1, `${label}: section ${id} is missing`)
        }
        check((await page.locator("canvas").count()) === 0, `${label}: unexpected WebGL canvas found`)
        await page.waitForTimeout(250)
        const topOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        )
        check(topOverflow <= 0, `${label}: page scrolls sideways by ${topOverflow}px at top`)
        const height = await page.evaluate(() => document.documentElement.scrollHeight)
        for (let y = 0; y < height; y += viewport.height / 2) {
          await page.evaluate((top) => window.scrollTo(0, top), y)
          await page.waitForTimeout(30)
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        )
        check(overflow <= 0, `${label}: page scrolls sideways by ${overflow}px after scroll`)
        check(
          failedAssets.length === 0,
          `${label}: failed asset responses: ${failedAssets.join(" | ")}`,
        )
        check(errors.length === 0, `${label}: console errors: ${errors.join(" | ")}`)
        await context.close()
      }
    }

    // 2. Desktop end-to-end interactive product flows + cache-busting & scroll reveal checks
    {
      const { context, page, errors, failedAssets } = await open(browser, url, {
        viewport: { width: 1440, height: 900 },
        colorScheme: "dark",
      })

      // Cache-busting asset URLs in served HTML
      const indexHtml = fs.readFileSync(path.join(OUT, "index.html"), "utf8")
      check(
        /href="styles\.css\?v=[a-f0-9]{10}"/.test(indexHtml),
        "index.html missing content-hashed styles.css?v=<hash>",
      )
      check(
        /src="bundle\.js\?v=[a-f0-9]{10}"/.test(indexHtml),
        "index.html missing content-hashed bundle.js?v=<hash>",
      )
      check(
        failedAssets.length === 0,
        `desktop flow had failed asset responses: ${failedAssets.join(" | ")}`,
      )

      // Scroll progress bar starts near zero at top of page
      const progressBar = page.getByTestId("scroll-progress-bar")
      check((await progressBar.count()) === 1, "scroll progress bar missing under full motion")
      const topBarBox = await progressBar.boundingBox()
      check(
        topBarBox !== null && topBarBox.width < 120,
        `scroll progress bar should start near 0 width at top, got ${topBarBox?.width}`,
      )

      // Slim navbar: exactly 4 core desktop links and a clean Support menu
      const desktopNavLinks = await page.locator("header nav[aria-label='Main'] a").count()
      check(desktopNavLinks === 4, `expected 4 slim desktop nav links, got ${desktopNavLinks}`)
      await page.locator("header").getByRole("button", { name: "Support" }).click()
      check(
        await page.locator("header [role='menu'] a[href='https://github.com/sponsors/Ry0x7']").isVisible(),
        "navbar support menu missing GitHub Sponsors",
      )
      check(
        await page.locator("header [role='menu'] a[href='https://ko-fi.com/ry0x7']").isVisible(),
        "navbar support menu missing Ko-fi",
      )
      await page.keyboard.press("Escape")

      // Hero interactive app preview: toggle Pipeline board & return
      const heroRegion = page.getByRole("region", { name: "Interactive RoleSpec OS Home preview" })
      await heroRegion.getByRole("button", { name: "Pipeline board" }).click()
      check(await heroRegion.getByText("Workspace").isVisible(), "hero pipeline board view did not open")
      await heroRegion.getByRole("button", { name: "Back to Home" }).click()

      // Interactive Walkthrough (#pipeline): scenario switching + keyboard nav + full 5-step flow
      const pipeline = page.locator("#pipeline")
      await pipeline.scrollIntoViewIfNeeded()

      const tabs = pipeline.locator("[role=tab]")
      check((await tabs.count()) === 3, "walkthrough should offer three scenarios")
      check((await pipeline.locator(".walkthrough-stages li").count()) === 5, "walkthrough should list five stages")

      // Discover -> click Inspect fit -> lands on Rank
      await pipeline.getByRole("button", { name: "Inspect fit" }).first().click()
      check(await pipeline.getByText("Why this rank?").isVisible(), "Inspect fit did not open Rank stage")

      // Rank -> click Tailor resume -> lands on Tailor
      await pipeline.getByRole("button", { name: "Tailor resume" }).click()
      const atsBefore = await pipeline.locator(".walkthrough-stages li").nth(2).innerText()
      check(atsBefore.includes("ATS 91%"), `expected initial ATS 91%, got: ${atsBefore}`)

      // Toggle the 3rd grounded bullet ON -> ATS jumps from 91% to 95%
      await pipeline.locator("#pipeline-panel input[type='checkbox']").nth(2).click()
      const atsAfter = await pipeline.locator(".walkthrough-stages li").nth(2).innerText()
      check(atsAfter.includes("ATS 95%"), `expected live ATS 95% after bullet toggle, got: ${atsAfter}`)

      // Tailor -> Continue to review -> Approve preparation
      await pipeline.getByRole("button", { name: "Continue to review" }).click()
      const approveBtn = pipeline.getByRole("button", { name: "Approve preparation" })
      check(await approveBtn.isDisabled(), "Approve preparation should stay disabled until acknowledged")
      await pipeline.locator("#pipeline-panel input[type='checkbox']").click()
      check(await approveBtn.isEnabled(), "Approve preparation should enable once acknowledged")
      await approveBtn.click()
      check(
        await pipeline.getByText("Preparation approved and staged.").isVisible(),
        "approval confirmation did not appear",
      )

      // Open application board -> Mark as submitted -> Daily goal met
      await pipeline.getByRole("button", { name: "Open application board" }).click()
      await pipeline.getByRole("button", { name: "Mark as submitted" }).click()
      check(await pipeline.getByText("3 / 3 Goal met").isVisible(), "daily goal did not update after submit")

      // Scenario tabs switch by click (Find clients) and ArrowRight (Full AI)
      const blurb = () => pipeline.locator(".walkthrough-blurb").innerText()
      const firstBlurb = await blurb()
      await tabs.nth(1).click()
      check((await tabs.nth(1).getAttribute("aria-selected")) === "true", "Find clients tab not selected")
      check((await blurb()) !== firstBlurb, "scenario blurb did not change")
      // Return to Discover on Find clients to confirm scam warning is shown
      await pipeline.locator(".walkthrough-stages li button").nth(0).click()
      check(
        await pipeline.getByText(/starter-kit/i).isVisible(),
        "Find clients scam warning is not visible",
      )

      await tabs.nth(1).focus()
      await page.keyboard.press("ArrowRight")
      check((await tabs.nth(2).getAttribute("aria-selected")) === "true", "ArrowRight did not select Full AI")
      check(
        await tabs.nth(2).evaluate((el) => el === document.activeElement),
        "ArrowRight did not move focus to Full AI tab",
      )
      // Step 4 in Full AI must show Sensitive answer stop
      await pipeline.locator(".walkthrough-stages li button").nth(3).click()
      check(
        await pipeline.getByRole("heading", { name: /require sponsorship/i }).isVisible(),
        "Full AI personal question stop is missing",
      )

      // Beyond Jobs mode switch
      const beyond = page.locator("#beyond")
      await beyond.scrollIntoViewIfNeeded()
      const modes = beyond.locator("[aria-label='Preparation mode']")
      await modes.getByRole("button", { name: "Agent-assisted" }).click()
      check(await beyond.getByText("Waiting for you").isVisible(), "Agent-assisted mode did not show Waiting for you")
      await modes.getByRole("button", { name: "Full AI" }).click()
      check(await beyond.getByText("Approved by policy").isVisible(), "Full AI mode did not show Approved by policy")
      check(
        (await modes.getByRole("button", { name: "Full AI" }).getAttribute("aria-pressed")) === "true",
        "Full AI button is not pressed",
      )

      // Scroll through every remaining section and verify scroll reveals settle to opacity 1 and FAQ toggles cleanly
      for (const selector of ["#pipeline", "#features", "#beyond", "#models", "#quickstart", "#faq", "footer"]) {
        const el = page.locator(selector)
        const heading = el.locator("h2")
        if ((await heading.count()) > 0) {
          await heading.first().scrollIntoViewIfNeeded()
        } else {
          await el.scrollIntoViewIfNeeded()
        }
        const frame = el.locator(".app-window-frame")
        if ((await frame.count()) > 0) {
          await frame.first().scrollIntoViewIfNeeded()
        }
        await el.evaluate((node) => node.scrollIntoView({ block: "end" }))
        try {
          await page.waitForFunction(
            (sel) => {
              const node = document.querySelector(sel)
              if (!node) return false
              const targets = [
                node,
                ...node.querySelectorAll("h2, .showcase-card-hover, .faq-item, .app-window-frame, [style*='opacity']"),
              ]
              return targets.every((t) => parseFloat(getComputedStyle(t).opacity) >= 0.99)
            },
            selector,
            { timeout: 1800 },
          )
        } catch {
          // Fall through to report exact stuck elements
        }
        const stuckCount = await el.evaluate((node) => {
          const targets = [
            node,
            ...node.querySelectorAll("h2, .showcase-card-hover, .faq-item, .app-window-frame, [style*='opacity']"),
          ]
          return targets.filter((t) => parseFloat(getComputedStyle(t).opacity) < 0.99).length
        })
        check(stuckCount === 0, `desktop ${selector} has ${stuckCount} element(s) stuck below opacity 1`)
      }

      // Scroll progress bar expands near full width at bottom of page
      const bottomBarBox = await progressBar.boundingBox()
      check(
        bottomBarBox !== null && bottomBarBox.width > 1100,
        `scroll progress bar should expand near full width near bottom, got ${bottomBarBox?.width}`,
      )

      // FAQ accordion opens on click and shows its answer text
      const firstFaqBtn = page.locator("#faq .faq-item-trigger").first()
      await firstFaqBtn.click()
      check(
        (await firstFaqBtn.getAttribute("aria-expanded")) === "true",
        "FAQ button did not expand on click",
      )
      check(
        await page.locator("#faq .faq-item-answer").first().isVisible(),
        "FAQ answer did not become visible after click",
      )

      // Theme toggle flips both data-theme and dark/light classes
      const beforeTheme = await page.getAttribute("html", "data-theme")
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.getByRole("button", { name: /Switch to (dark|light) appearance/ }).click()
      const afterTheme = await page.getAttribute("html", "data-theme")
      check(beforeTheme !== afterTheme, "theme toggle did not change data-theme")
      check(errors.length === 0, `desktop interactive flow console errors: ${errors.join(" | ")}`)
      await context.close()
    }

    // 2b. Mobile (390px) scroll reveal visibility sweep: zero sections/cards stuck invisible
    {
      const { context, page, errors } = await open(browser, url, {
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
      })
      for (const selector of ["#pipeline", "#features", "#beyond", "#models", "#quickstart", "#faq", "footer"]) {
        const el = page.locator(selector)
        const heading = el.locator("h2")
        if ((await heading.count()) > 0) {
          await heading.first().scrollIntoViewIfNeeded()
        } else {
          await el.scrollIntoViewIfNeeded()
        }
        const frame = el.locator(".app-window-frame")
        if ((await frame.count()) > 0) {
          await frame.first().scrollIntoViewIfNeeded()
        }
        await el.evaluate((node) => node.scrollIntoView({ block: "end" }))
        try {
          await page.waitForFunction(
            (sel) => {
              const node = document.querySelector(sel)
              if (!node) return false
              const targets = [
                node,
                ...node.querySelectorAll("h2, .showcase-card-hover, .faq-item, .app-window-frame, [style*='opacity']"),
              ]
              return targets.every((t) => parseFloat(getComputedStyle(t).opacity) >= 0.99)
            },
            selector,
            { timeout: 1800 },
          )
        } catch {
          // Fall through to report exact stuck elements
        }
        const stuckCount = await el.evaluate((node) => {
          const targets = [
            node,
            ...node.querySelectorAll("h2, .showcase-card-hover, .faq-item, .app-window-frame, [style*='opacity']"),
          ]
          return targets.filter((t) => parseFloat(getComputedStyle(t).opacity) < 0.99).length
        })
        check(stuckCount === 0, `mobile 390px ${selector} has ${stuckCount} element(s) stuck below opacity 1`)
      }
      check(errors.length === 0, `mobile scroll sweep console errors: ${errors.join(" | ")}`)
      await context.close()
    }

    // 3. Reduced motion: honors preference, hides scroll progress bar & Auto-walk, renders sections visible immediately
    {
      const { context, page, errors } = await open(browser, url, {
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      })
      check(
        await page.evaluate(() => document.documentElement.classList.contains("reduce-motion")),
        "reduced motion class missing on html",
      )
      check(
        (await page.getByTestId("scroll-progress-bar").count()) === 0,
        "scroll progress bar should be hidden under reduced motion",
      )
      check(
        (await page.locator("#pipeline").getByRole("button", { name: /Auto-walk/i }).count()) === 0,
        "Auto-walk button should be hidden under reduced motion",
      )
      for (const selector of SECTIONS) {
        const op = await page.locator(selector).evaluate((el) => getComputedStyle(el).opacity)
        check(op === "1", `reduced motion section ${selector} should immediately have opacity 1, got ${op}`)
      }
      check(errors.length === 0, `reduced motion console errors: ${errors.join(" | ")}`)
      await context.close()
    }

    // 4. Wide system font check at 768px and 1024px (navbar must never overflow)
    for (const width of [768, 1024]) {
      const { context, page } = await open(browser, url, { viewport: { width, height: 1024 } })
      await page.addStyleTag({ content: "*{font-family:Verdana,'DejaVu Sans',sans-serif !important}" })
      await page.waitForTimeout(250)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      check(overflow <= 0, `wide font at ${width}px: page scrolls sideways by ${overflow}px`)
      await context.close()
    }

    // 5. Support card timing, links, version, touch targets, and snooze persistence
    {
      const fresh = await open(browser, url, {
        viewport: { width: 390, height: 844 },
        supportCard: true,
      })
      const never = await open(browser, url, { viewport: { width: 1440, height: 900 } })
      for (const { page } of [fresh, never]) await page.mouse.wheel(0, 600)
      const card = fresh.page.locator(".support-card")
      await card.waitFor({ timeout: 15000 })
      check(
        (await card.locator("a[href='https://github.com/sponsors/Ry0x7']").count()) === 1,
        "support card is missing GitHub Sponsors",
      )
      check(
        (await card.locator("a[href='https://ko-fi.com/ry0x7']").count()) === 1,
        "support card is missing Ko-fi",
      )
      check(/v\d+\.\d+\.\d+/.test(await card.innerText()), "support card does not show the version")
      const box = await card.boundingBox()
      check(
        box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844,
        `support card overflows the 390px viewport: ${JSON.stringify(box)}`,
      )
      check(
        await fresh.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        "support card causes sideways scroll",
      )
      for (const control of await card.locator("a, button").all()) {
        const h = (await control.boundingBox())?.height ?? 0
        check(h >= 44, `support card control is only ${h}px tall`)
      }
      check(
        !(await never.page.locator(".support-card").count()),
        "support card shows after Don't show again",
      )
      await card.getByRole("button", { name: "Maybe later" }).click()
      check((await card.count()) === 0, "Maybe later does not close the card")
      const stored = await fresh.page.evaluate(() =>
        JSON.parse(localStorage.getItem("rolespec-support-card") ?? "{}"),
      )
      const days = ((stored.until ?? 0) - Date.now()) / 86_400_000
      check(
        days > 6.9 && days < 7.1,
        `Maybe later should snooze about 7 days, got ${days.toFixed(2)}`,
      )
      for (const { context } of [fresh, never]) await context.close()
    }
  } finally {
    await browser.close()
    server.close()
  }

  if (failures.length) {
    for (const failure of failures) console.error(`FAIL: ${failure}`)
    process.exit(1)
  }
  console.log("SHOWCASE-DEMO-OK")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
