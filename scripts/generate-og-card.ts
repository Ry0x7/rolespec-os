import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"
import { findSafeZoneViolations, OG_CANVAS, OG_SAFE_MARGIN } from "../src/showcase/og-safe-zone"

/**
 * Renders the 1200x630 link-preview card from scripts/og-card/card.html.
 *
 * One render feeds both surfaces so they never drift:
 *   - screenshots/og-card.png        -> GitHub Pages showcase (og:image)
 *   - src/app/opengraph-image.png    -> Next.js app (file-based metadata)
 *
 * Fonts are inlined from @fontsource so the render is offline and repeatable.
 * The run fails if any [data-safe] block crosses the safe margin, which is what
 * keeps text and the product frame from being clipped by platform crops.
 *
 * Usage: npx tsx scripts/generate-og-card.ts
 */

const ROOT = process.cwd()
const TEMPLATE = path.join(ROOT, "scripts", "og-card", "card.html")
const OUTPUTS = [
  path.join(ROOT, "screenshots", "og-card.png"),
  path.join(ROOT, "src", "app", "opengraph-image.png"),
]

function fontFaces(): string {
  const dir = path.join(ROOT, "node_modules", "@fontsource", "inter", "files")
  return [400, 500, 600, 700, 800]
    .map((weight) => {
      const data = fs.readFileSync(path.join(dir, `inter-latin-${weight}-normal.woff2`)).toString("base64")
      return `@font-face{font-family:"Inter";font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${data}) format("woff2");}`
    })
    .join("\n")
}

async function main() {
  const html = fs.readFileSync(TEMPLATE, "utf8").replace("<style>", `<style>\n${fontFaces()}\n`)

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: OG_CANVAS, deviceScaleFactor: 1 })
    await page.setContent(html, { waitUntil: "load" })
    await page.evaluate(() => document.fonts.ready)

    const boxes = await page.$$eval("[data-safe] *, [data-safe]", (els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        const label = `${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}`
        return { label, left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      })
    )
    const violations = findSafeZoneViolations(boxes, OG_CANVAS, OG_SAFE_MARGIN)
    if (violations.length) {
      throw new Error(`OG card breaks the ${OG_SAFE_MARGIN}px safe margin:\n  ${violations.join("\n  ")}`)
    }

    const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, ...OG_CANVAS } })
    for (const out of OUTPUTS) {
      fs.writeFileSync(out, png)
      console.log(`wrote ${path.relative(ROOT, out)} (${Math.round(png.length / 1024)} KB)`)
    }
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
