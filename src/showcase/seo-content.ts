/**
 * Single source for the copy search engines read. The build script renders it
 * into the static HTML (crawlable without running JavaScript) and into the
 * JSON-LD, and the React page renders the same arrays, so the two can never
 * drift apart. Every claim here is taken from README.md.
 */

export const SITE = {
  url: "https://rolespec.ry0x7.dev/",
  name: "RoleSpec OS",
  title: "RoleSpec OS: Private Job Search Tool, Resume Tailoring & Application Tracker",
  description:
    "Free private job search tool: rank jobs with explainable scores, tailor your resume to any role, check ATS match, find freelance clients and track every application. Runs offline.",
  ogTitle: "Your job search, in one private place",
  ogDescription:
    "Tailor resumes, find work and track every application, all on your own machine with zero telemetry.",
  ogImage: "https://rolespec.ry0x7.dev/RoleSpecOS/og-card.png",
  releases: "https://github.com/Ry0x7/rolespec-os/releases/latest",
  repo: "https://github.com/Ry0x7/rolespec-os",
} as const

/** What the product does, in the words people type into a search box. */
export const CAPABILITIES = [
  { title: "Explainable job ranking", body: "Every saved role gets a fit score, evidence coverage and a plain-language \"Why this rank?\" breakdown." },
  { title: "Resume tailoring and ATS matching", body: "Master, role-family and job-tailored resumes with a live ATS score, concrete fixes and PDF export." },
  { title: "Find freelance clients", body: "Public client posts scored for fit and scam signals, plus ready-made searches on freelance marketplaces, social hiring posts and local maps." },
  { title: "Agent-prepared applications", body: "The agent researches, tailors, validates and stages the package. You review it, and the final submit always stays with you." },
  { title: "Application tracker and pipeline", body: "Saved roles, applications, interviews, follow-ups and outcomes on a drag-and-drop pipeline with a daily goal." },
  { title: "Private and local-first", body: "Your data stays in a database you control. Works offline, with zero telemetry." },
] as const

export const FAQ = [
  {
    q: "What is RoleSpec OS?",
    a: "RoleSpec OS is a private, local-first workspace for finding work of any kind. It combines a resume studio, ATS matching, job discovery, client leads for freelance and service work, application tracking and agent-prepared applications.",
  },
  {
    q: "Is RoleSpec OS free?",
    a: "It is free for personal use under a personal-use license. Commercial use, monetization and redistribution are not permitted.",
  },
  {
    q: "Does it work offline, and is my data private?",
    a: "Yes. It runs against a database you control, works offline and sends zero telemetry. There is no account registration. AI is optional, and resume editing, importing, discovery and tracking all work without it.",
  },
  {
    q: "Will it submit job applications for me?",
    a: "No. The agent can research a company, tailor and validate a resume and prepare application answers, but it never submits silently and never answers personal questions it cannot know. The final submit stays with you.",
  },
  {
    q: "Which AI models can I use?",
    a: "Local models through Ollama, LM Studio or a local vLLM server, your own Claude Code or Codex CLI sign-in, or your own API key for Anthropic, OpenAI, Google Gemini or DeepSeek. There is no markup on tokens.",
  },
  {
    q: "Can it help me find freelance clients, not just jobs?",
    a: "Yes. Find clients scores public client posts for fit and scam signals and links ready-made searches on freelance marketplaces, social hiring posts and local maps, for roles such as virtual assistant, AI automation, support, design and tutoring.",
  },
  {
    q: "Which platforms does it run on?",
    a: "There is a Windows installer that bundles and sets up its own database on first launch. You can also run it from source with Docker.",
  },
] as const

/** Schema.org graph for the page: the app, the site and the FAQ. */
export function jsonLd(version: string) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE.url}#app`,
        name: SITE.name,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Job search and resume software",
        operatingSystem: "Windows",
        softwareVersion: version,
        description: SITE.description,
        url: SITE.url,
        downloadUrl: SITE.releases,
        image: SITE.ogImage,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@type": "Organization", name: "Chryypt Inc" },
        featureList: CAPABILITIES.map((c) => c.title),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE.url}#site`,
        url: SITE.url,
        name: SITE.name,
        description: SITE.description,
        inLanguage: "en",
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE.url}#faq`,
        mainEntity: FAQ.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  }
}
