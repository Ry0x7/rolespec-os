import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import * as esbuild from "esbuild"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { CAPABILITIES, FAQ, SITE, jsonLd } from "../src/showcase/seo-content"

const ROOT_DIR = path.resolve(__dirname, "..")
const OUT_DIR = path.resolve(ROOT_DIR, "dist-showcase")

const FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

const contentHash = (data: Buffer | string) =>
  crypto.createHash("sha256").update(data).digest("hex").slice(0, 10)

/**
 * Crawlable copy that ships inside #root. It is real HTML (one H1, headings,
 * lists, the FAQ) so search engines index the page without running any script,
 * and it paints before the bundle arrives. React replaces it on mount.
 */
function seoShell() {
  const features = CAPABILITIES.map(
    (c) => `<li><strong>${esc(c.title)}.</strong> ${esc(c.body)}</li>`,
  ).join("")
  const faq = FAQ.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join("")
  return `<div id="seo-shell">
    <div class="seo-shell-header">
      <a href="${SITE.url}">${SITE.name}</a>
      <nav aria-label="Primary"><a href="#pipeline">Interactive demo</a><a href="#features">Features</a><a href="#models">AI models</a><a href="#faq">FAQ</a></nav>
      <a href="${SITE.releases}">Download</a>
    </div>
    <main>
      <section class="mx-auto max-w-5xl px-4 pb-12 pt-16 text-center sm:px-6 sm:pt-20">
        <h1 class="text-balance text-4xl font-semibold leading-[1.06] tracking-[-0.03em] sm:text-6xl">Your job search,<br>in one private place.</h1>
        <p class="mx-auto mt-5 max-w-2xl text-balance text-base leading-relaxed sm:text-lg" style="color:var(--text-2)">Rank jobs with explainable evidence, tailor your resume with live ATS scoring, find freelance clients, and track every application on your own machine.</p>
        <div class="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"><a href="${SITE.releases}">Download for Windows</a></div>
        <p class="mt-6 text-xs" style="color:var(--text-3)">Free for personal use · Runs offline · Zero telemetry</p>
      </section>
      <section class="seo-shell-more" id="features">
        <h2>A private job search tool for jobs and freelance work</h2>
        <ul>${features}</ul>
        <h2 id="faq">Frequently asked questions</h2>
        ${faq}
      </section>
    </main>
  </div>`
}

async function build() {
  console.log("Building RoleSpec OS Showcase...")

  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true, force: true })
  }
  fs.mkdirSync(OUT_DIR, { recursive: true })
  fs.mkdirSync(path.join(OUT_DIR, "_next"), { recursive: true })
  fs.mkdirSync(path.join(OUT_DIR, "RoleSpecOS"), { recursive: true })

  // 1. Compile CSS offline using the locally installed @tailwindcss/postcss + esbuild minifier
  console.log("Compiling styles with @tailwindcss/postcss...")
  const stylesSrc = path.join(ROOT_DIR, "src", "showcase", "styles.css")
  const stylesOut = path.join(OUT_DIR, "styles.css")
  const rawCss = fs.readFileSync(stylesSrc, "utf8")
  const processed = await postcss([tailwindcss({ base: ROOT_DIR })]).process(rawCss, {
    from: stylesSrc,
    to: stylesOut,
  })
  const minifiedCss = await esbuild.transform(processed.css, {
    loader: "css",
    minify: true,
  })
  fs.writeFileSync(stylesOut, minifiedCss.code)
  const stylesHash = contentHash(minifiedCss.code)

  // 2. Bundle React 19 + Framer Motion + shared UI components + Lucide with esbuild
  console.log("Bundling showcase app with esbuild...")
  const entryPoint = path.join(ROOT_DIR, "src", "showcase", "index.tsx")

  await esbuild.build({
    entryPoints: { bundle: entryPoint },
    bundle: true,
    splitting: true,
    minify: true,
    sourcemap: false,
    format: "esm",
    target: ["es2020"],
    outdir: OUT_DIR,
    entryNames: "[name]",
    chunkNames: "chunks/[name]-[hash]",
    tsconfig: path.join(ROOT_DIR, "tsconfig.json"),
    define: {
      "process.env.NODE_ENV": '"production"',
    },
    loader: {
      ".png": "file",
      ".svg": "file",
    },
  })

  const bundleOut = path.join(OUT_DIR, "bundle.js")
  const bundleHash = contentHash(fs.readFileSync(bundleOut))
  const bundleSize = (fs.statSync(bundleOut).size / 1024).toFixed(1)
  const chunksDir = path.join(OUT_DIR, "chunks")
  const chunkSizes = fs.existsSync(chunksDir)
    ? fs.readdirSync(chunksDir).map(
        (f) => `${f} ${(fs.statSync(path.join(chunksDir, f)).size / 1024).toFixed(1)} KB`,
      )
    : []
  console.log(
    `Bundle built: ${bundleSize} KB (v=${bundleHash}), styles (v=${stylesHash})${chunkSizes.length ? ` + ${chunkSizes.join(", ")}` : ""}`,
  )

  // 3. Copy social assets.
  console.log("Copying social assets...")
  const screenshotsDir = path.join(ROOT_DIR, "screenshots")
  const targetRoleSpecDir = path.join(OUT_DIR, "RoleSpecOS")
  const bannerPath = path.join(screenshotsDir, "banner-2.1.webp")
  if (!fs.existsSync(bannerPath)) {
    throw new Error("Missing showcase banner: screenshots/banner-2.1.webp")
  }
  fs.copyFileSync(bannerPath, path.join(targetRoleSpecDir, "banner-2.1.webp"))

  const ogCardPath = path.join(screenshotsDir, "og-card.png")
  if (!fs.existsSync(ogCardPath)) {
    throw new Error("Missing social card: screenshots/og-card.png")
  }
  fs.copyFileSync(ogCardPath, path.join(targetRoleSpecDir, "og-card.png"))

  const publicFavicon = path.join(ROOT_DIR, "public", "icon.svg")
  if (!fs.existsSync(publicFavicon)) {
    throw new Error("Missing app icon: public/icon.svg")
  }
  fs.copyFileSync(publicFavicon, path.join(OUT_DIR, "favicon.svg"))
  fs.copyFileSync(publicFavicon, path.join(targetRoleSpecDir, "icon.svg"))

  // 4. Generate CNAME, .nojekyll, robots.txt, sitemap.xml
  fs.writeFileSync(path.join(OUT_DIR, "CNAME"), "rolespec.ry0x7.dev\n")
  fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "")
  fs.writeFileSync(
    path.join(OUT_DIR, "robots.txt"),
    "User-agent: *\nAllow: /\nSitemap: https://rolespec.ry0x7.dev/sitemap.xml\n",
  )
  fs.writeFileSync(
    path.join(OUT_DIR, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://rolespec.ry0x7.dev/</loc>
    <lastmod>${new Date().toISOString().split("T")[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`,
  )

  // 5. Generate index.html
  const version = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"))
    .version as string
  const ld = JSON.stringify(jsonLd(version)).replace(/</g, "\\u003c")
  const htmlContent = `<!DOCTYPE html>
<html lang="en" class="motion-full">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(SITE.title)}</title>
  <meta name="description" content="${esc(SITE.description)}">
  <link rel="canonical" href="${SITE.url}">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <meta name="theme-color" content="#000000">
  <meta name="application-name" content="${SITE.name}">

  <!-- Open Graph / Social Media -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE.name}">
  <meta property="og:locale" content="en_US">
  <meta property="og:url" content="${SITE.url}">
  <meta property="og:title" content="${esc(SITE.ogTitle)}">
  <meta property="og:description" content="${esc(SITE.ogDescription)}">
  <meta property="og:image" content="${SITE.ogImage}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="RoleSpec OS: your job search, in one private place.">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(SITE.ogTitle)}">
  <meta name="twitter:description" content="${esc(SITE.ogDescription)}">
  <meta name="twitter:image" content="${SITE.ogImage}">

  <script type="application/ld+json">${ld}</script>

  <link rel="icon" type="image/svg+xml" href="favicon.svg?v=2">
  <link rel="apple-touch-icon" href="favicon.svg?v=2">
  <link rel="stylesheet" href="styles.css?v=${stylesHash}">
  <!-- Fonts load without blocking first paint; system fonts show until they arrive. -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${FONTS_URL}" media="print" onload="this.media='all'">
  <noscript><link rel="stylesheet" href="${FONTS_URL}"></noscript>
  <script type="module" src="bundle.js?v=${bundleHash}"></script>

  <!-- Pre-paint: apply stored/system theme + motion preference before first paint -->
  <script>
    (function() {
      try {
        var root = document.documentElement;
        var theme = localStorage.getItem('rolespec-theme');
        if (theme !== 'dark' && theme !== 'light') {
          theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }
        root.setAttribute('data-theme', theme);
        root.classList.toggle('dark', theme === 'dark');
        root.classList.toggle('light', theme === 'light');
        var motion = localStorage.getItem('rolespec-motion');
        var prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (motion === 'reduced' || (!motion && prefersReduced)) {
          root.classList.add('reduce-motion');
          root.classList.remove('motion-full');
        } else {
          root.classList.add('motion-full');
          root.classList.remove('reduce-motion');
        }
      } catch (e) {}
    })();
  </script>
</head>
<body style="margin:0;min-height:100vh;font-family:system-ui,sans-serif">
  <div id="root">${seoShell()}</div>
</body>
</html>`

  fs.writeFileSync(path.join(OUT_DIR, "index.html"), htmlContent)
  fs.writeFileSync(path.join(OUT_DIR, "RoleSpecOS.html"), htmlContent)
  fs.writeFileSync(path.join(OUT_DIR, "_next", ".keep"), "")

  console.log("Showcase build complete. Output in dist-showcase/")
}

build().catch((err) => {
  console.error("Build failed:", err)
  process.exit(1)
})
