// Verifies the showcase output and design-system gates. Usage:
//   node scripts/verify-showcase.mjs           -> all checks, prints SHOWCASE-VERIFY-OK
//   node scripts/verify-showcase.mjs classes   -> prints SHOWCASE-CLASSES-OK
//   node scripts/verify-showcase.mjs commands  -> prints SHOWCASE-COMMANDS-OK
//   node scripts/verify-showcase.mjs design    -> prints SHOWCASE-DESIGN-OK
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const OUT = path.join(ROOT, "dist-showcase")
const SRC = path.join(ROOT, "src", "showcase")

function fail(msg) {
  console.error(`FAIL: ${msg}`)
  process.exit(1)
}

function fileHash(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex").slice(0, 10)
}

function readTree(dir, exts) {
  const files = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "__tests__") continue
      files.push(...readTree(full, exts))
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      files.push(full)
    }
  }
  return files
}

function checkDeployable() {
  const required = [
    "CNAME",
    "index.html",
    "bundle.js",
    "styles.css",
    ".nojekyll",
    "robots.txt",
    "sitemap.xml",
    "favicon.svg",
    path.join("RoleSpecOS", "banner-2.1.webp"),
    path.join("RoleSpecOS", "og-card.png"),
  ]
  for (const rel of required) {
    if (!fs.existsSync(path.join(OUT, rel))) fail(`missing deploy artifact: ${rel}`)
  }
  // PNG IHDR: width and height are big-endian u32 at bytes 16 and 20.
  const ogPng = fs.readFileSync(path.join(OUT, "RoleSpecOS", "og-card.png"))
  if (ogPng.readUInt32BE(16) !== 1200 || ogPng.readUInt32BE(20) !== 630) {
    fail(`og-card.png must be 1200x630, got ${ogPng.readUInt32BE(16)}x${ogPng.readUInt32BE(20)}`)
  }
  if (fs.readFileSync(path.join(OUT, "CNAME"), "utf8").trim() !== "www.rolespec.cv") {
    fail("CNAME mismatch")
  }
  if (!fs.existsSync(path.join(OUT, "_next"))) fail("missing _next dir")
  const stylesHash = fileHash(path.join(OUT, "styles.css"))
  const bundleHash = fileHash(path.join(OUT, "bundle.js"))
  for (const htmlFile of ["index.html", "RoleSpecOS.html"]) {
    const htmlPath = path.join(OUT, htmlFile)
    if (!fs.existsSync(htmlPath)) fail(`missing deploy artifact: ${htmlFile}`)
    const html = fs.readFileSync(htmlPath, "utf8")
    if (!html.includes(`href="styles.css?v=${stylesHash}"`)) {
      fail(`${htmlFile} missing versioned styles.css?v=${stylesHash}`)
    }
    if (!html.includes(`src="bundle.js?v=${bundleHash}"`)) {
      fail(`${htmlFile} missing versioned bundle.js?v=${bundleHash}`)
    }
    if (html.includes('href="styles.css"') || html.includes('src="bundle.js"')) {
      fail(`${htmlFile} still references unversioned styles.css or bundle.js`)
    }
    if (!html.includes('rel="icon"') || !html.includes("favicon.svg")) {
      fail(`${htmlFile} does not reference favicon.svg`)
    }
  }

  const favicon = fs.readFileSync(path.join(OUT, "favicon.svg"), "utf8")
  const bannerPath = path.join(ROOT, "public", "banner.svg")
  if (fs.existsSync(bannerPath) && favicon === fs.readFileSync(bannerPath, "utf8")) {
    fail("favicon.svg is the README banner; expected public/icon.svg")
  }
  if (!favicon.includes("<svg") || !favicon.includes("viewBox")) {
    fail("favicon.svg is not an SVG with a viewBox")
  }
  const iconSource = fs.readFileSync(path.join(ROOT, "public", "icon.svg"), "utf8")
  if (favicon !== iconSource) fail("favicon.svg was not copied from public/icon.svg")
}

// Search-engine, speed, and zero-WebGL gates.
function checkSeo() {
  const html = fs.readFileSync(path.join(OUT, "index.html"), "utf8")
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) {
    fail("index.html must ship exactly one static <h1>")
  }
  for (const token of [
    '<link rel="canonical" href="https://www.rolespec.cv/">',
    'name="robots"',
    'property="og:image:width"',
    'name="description"',
  ]) {
    if (!html.includes(token)) fail(`index.html is missing ${token}`)
  }
  for (const token of [
    'content="https://www.rolespec.cv/RoleSpecOS/og-card.png"',
    'property="og:image:height" content="630"',
  ]) {
    if (!html.includes(token)) fail(`index.html is missing ${token}`)
  }
  const bundleHash = fileHash(path.join(OUT, "bundle.js"))
  if (!html.includes(`<script type="module" src="bundle.js?v=${bundleHash}">`)) {
    fail("bundle.js must load as a versioned deferred module script")
  }
  if (/<script\s+src="bundle\.js/.test(html)) {
    fail("bundle.js is still a render-blocking classic script")
  }
  if (!html.includes("job search")) fail("index.html copy no longer mentions 'job search'")
  const faqCount = (html.match(/<h3>/g) ?? []).length
  if (faqCount < 5) fail(`static FAQ looks incomplete (${faqCount} questions)`)

  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
  if (!match) fail("index.html has no JSON-LD block")
  let graph
  try {
    graph = JSON.parse(match[1])["@graph"]
  } catch {
    fail("JSON-LD does not parse")
  }
  for (const type of ["SoftwareApplication", "WebSite", "FAQPage"]) {
    if (!graph.some((node) => node["@type"] === type)) fail(`JSON-LD is missing ${type}`)
  }

  const css = fs.readFileSync(path.join(OUT, "styles.css"), "utf8")
  if (/@import[^;]*fonts\.googleapis/.test(css)) {
    fail("styles.css still @imports Google Fonts (render-blocking)")
  }

  // Abstract WebGL/three.js scenes were removed; ensure zero three.js ships anywhere.
  const bundleJs = fs.readFileSync(path.join(OUT, "bundle.js"), "utf8")
  if (bundleJs.includes("WebGLRenderer")) fail("three.js WebGLRenderer leaked into bundle.js")
  const chunkDir = path.join(OUT, "chunks")
  const chunks = fs.existsSync(chunkDir)
    ? fs.readdirSync(chunkDir).filter((f) => f.endsWith(".js"))
    : []
  for (const chunk of chunks) {
    if (fs.readFileSync(path.join(chunkDir, chunk), "utf8").includes("WebGLRenderer")) {
      fail(`three.js WebGLRenderer still present in chunk: ${chunk}`)
    }
  }
}

function checkClasses() {
  const banned = ["h-4.5", "w-4.5", "py-0.2", "text-gradient", "glow-box", "glass-card", "shadow-[0_0_"]
  const files = readTree(SRC, [".tsx", ".ts", ".css"])
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8")
    for (const token of banned) {
      if (content.includes(token)) {
        fail(`${path.relative(ROOT, file)} contains banned token: ${token}`)
      }
    }
    if (content.includes("\u2014")) {
      fail(`${path.relative(ROOT, file)} contains an em-dash; rewrite cleanly without em-dashes`)
    }
  }
}

function checkCommands() {
  const quickstart = fs.readFileSync(path.join(SRC, "components", "quickstart-tabs.tsx"), "utf8")
  const required = [
    ".env.docker.example",
    "docker compose up -d --build",
    "prisma migrate deploy",
    "localhost:3000",
    "localhost:3100",
  ]
  for (const token of required) {
    if (!quickstart.includes(token)) fail(`quickstart missing correct command token: ${token}`)
  }
  const banned = [
    "prisma migrate dev",
    "curl -sSL https://raw.githubusercontent.com/Ry0x7/rolespec-os/main/docker-compose.yml -o docker-compose.yml",
  ]
  for (const token of banned) {
    if (quickstart.includes(token)) fail(`quickstart still contains wrong command: ${token}`)
  }
  const index = fs.readFileSync(path.join(SRC, "index.tsx"), "utf8")
  if (index.includes("v1.0.5")) fail("showcase still pins stale v1.0.5")
  if (!index.includes("releases/latest")) fail("showcase download link does not point at releases/latest")
}

function checkDesignSystem() {
  const files = readTree(SRC, [".tsx", ".ts"])
  const combined = files.map((f) => fs.readFileSync(f, "utf8")).join("\n")
  for (const sharedImport of [
    "@/shared/ui/button",
    "@/shared/ui/badge",
    "@/shared/ui/card",
    "@/shared/ui/progress",
    "@/shared/ui/segmented-control",
    "@/features/marketing/components/logo-mark",
  ]) {
    if (!combined.includes(sharedImport)) {
      fail(`showcase does not use shared component library import: ${sharedImport}`)
    }
  }
  if (fs.existsSync(path.join(SRC, "webgl"))) {
    fail("src/showcase/webgl directory still exists after WebGL removal")
  }
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8")
    if (content.includes("<img")) {
      fail(`${path.relative(ROOT, file)} ships a raw <img> instead of live component UI`)
    }
  }
  const css = fs.readFileSync(path.join(SRC, "styles.css"), "utf8")
  if (!css.includes('@source "../shared/ui"')) {
    fail('styles.css missing @source "../shared/ui" for shared component classes')
  }
  if (!css.includes('[data-theme="light"]')) {
    fail("styles.css missing light theme override block")
  }
}

const mode = process.argv[2]
if (mode === "design" || mode === "dark" || mode === "apple") {
  checkDesignSystem()
  console.log("SHOWCASE-DESIGN-OK")
} else if (mode === "classes") {
  checkClasses()
  console.log("SHOWCASE-CLASSES-OK")
} else if (mode === "commands") {
  checkCommands()
  console.log("SHOWCASE-COMMANDS-OK")
} else if (mode === "seo") {
  checkSeo()
  console.log("SHOWCASE-SEO-OK")
} else {
  checkDeployable()
  checkSeo()
  checkClasses()
  checkCommands()
  checkDesignSystem()
  console.log("SHOWCASE-VERIFY-OK")
}
