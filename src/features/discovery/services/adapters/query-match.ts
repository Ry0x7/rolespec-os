import type { DiscoveryQuery } from "../../types"

/**
 * Local query matching for sources that cannot search server-side (or whose
 * server-side search ignores query parameters).
 *
 * Matching is whole-token (never raw substring `.includes`), strips stopwords
 * and standalone seniority words, preserves technical tokens (`c++`, `c#`,
 * `node.js`, `next.js`, `.net`, `full-stack` ↔ `fullstack`), and keeps the
 * query's role primary so generic nouns or unrelated capability keywords cannot
 * pull unrelated disciplines into the result set.
 */

const STOPWORDS = new Set([
  "of",
  "the",
  "and",
  "for",
  "in",
  "at",
  "to",
  "with",
  "on",
  "or",
  "by",
  "as",
  "an",
  "from",
  "is",
  "be",
  "our",
  "we",
  "remote",
  "hybrid",
  "onsite",
  "job",
  "role",
  "position",
])

/** Level/seniority modifiers stripped from standalone matching. */
const SENIORITY_WORDS = new Set([
  "senior",
  "sr",
  "junior",
  "jr",
  "lead",
  "staff",
  "principal",
  "mid",
  "entry",
  "associate",
  "intern",
  "internship",
  "head",
  "director",
  "vp",
  "chief",
  "executive",
])

/**
 * Broad role nouns that do not specify a discipline on their own. When a query
 * role carries a specific discipline token (e.g. "frontend" in "Frontend
 * Engineer"), matching solely on one of these nouns is rejected.
 */
const GENERIC_ROLE_NOUNS = new Set([
  "engineer",
  "developer",
  "programmer",
  "coder",
  "manager",
  "specialist",
  "assistant",
  "analyst",
  "consultant",
  "coordinator",
  "administrator",
  "architect",
  "technician",
  "designer",
  "officer",
  "representative",
  "supervisor",
  "operator",
  "worker",
  "agent",
  "member",
  "team",
  "tester",
])

/**
 * Compatible role-noun families used only when a posting title contains a
 * profile keyword alongside a role noun from the same family (e.g. `{ role:
 * "Frontend Engineer", keywords: ["react"] }` matching `"React Developer"`).
 */
const ROLE_NOUN_FAMILIES: readonly (readonly string[])[] = [
  ["engineer", "developer", "programmer", "coder", "architect", "swe"],
  ["manager", "coordinator", "producer"],
  ["designer", "artist", "illustrator"],
  ["analyst", "scientist", "researcher"],
  ["assistant", "specialist", "coordinator", "representative", "associate", "support"],
  ["writer", "editor", "copywriter", "author"],
]

const ROLE_FAMILY_MAP = new Map<string, ReadonlySet<string>>()
for (const family of ROLE_NOUN_FAMILIES) {
  const set = new Set(family)
  for (const noun of family) {
    const existing = ROLE_FAMILY_MAP.get(noun)
    if (existing) {
      ROLE_FAMILY_MAP.set(noun, new Set([...existing, ...set]))
    } else {
      ROLE_FAMILY_MAP.set(noun, set)
    }
  }
}

/**
 * Collapses common hyphen/space spellings of compound role terms so
 * `"Full-Stack"`, `"Full Stack"`, and `"Fullstack"` always share one token.
 */
function normalizeCompounds(input: string): string {
  return input
    .toLowerCase()
    .replace(/\bfront[\s-]+end\b/g, "frontend")
    .replace(/\bback[\s-]+end\b/g, "backend")
    .replace(/\bfull[\s-]+stack\b/g, "fullstack")
    .replace(/\be[\s-]+commerce\b/g, "ecommerce")
}

/** Cleans sentence-boundary dots while preserving `.net`, `node.js`, `next.js`, `c++`, `c#`. */
function cleanToken(raw: string): string {
  let token = raw.replace(/\.+$/, "")
  if (token.startsWith(".") && token !== ".net") {
    token = token.replace(/^\.+/, "")
  }
  return token
}

/** Expands safe technical and plural forms into a token list for whole-token matching. */
function expandToken(token: string, includeVariants: boolean): string[] {
  const out = [token]
  if (!includeVariants) return out

  // `node.js` ↔ `nodejs`, `next.js` ↔ `nextjs`, `vue.js` ↔ `vuejs`, etc.
  const jsMatch = /^([a-z0-9]+)\.js$/.exec(token)
  if (jsMatch?.[1]) {
    out.push(`${jsMatch[1]}js`)
  } else if (/^(?:node|next|vue|react|nuxt|express|nest|angular|three)js$/.test(token)) {
    out.push(`${token.slice(0, -2)}.js`)
  }

  // `asp.net` also satisfies `.net`.
  if (token.endsWith(".net") && token.length > 4) {
    out.push(".net")
  }

  // Regular plural role nouns ("engineers" → "engineer", "bookkeepers" → "bookkeeper").
  if (token.length >= 5 && /(?:ers|ors|ists|ants|ents|ians)$/.test(token)) {
    out.push(token.slice(0, -1))
  }

  return out
}

/** Splits free text into normalized whole tokens (length >= 2). */
export function tokenizeText(text: string, includeVariants = true): string[] {
  const normalized = normalizeCompounds(text)
  const rawParts = normalized.split(/[^a-z0-9+#.]+/)
  const tokens: string[] = []
  for (const part of rawParts) {
    const cleaned = cleanToken(part)
    if (cleaned.length <= 1) continue
    tokens.push(...expandToken(cleaned, includeVariants))
  }
  return tokens
}

function tokenizeFieldSet(fields: readonly (string | undefined)[]): Set<string> {
  const set = new Set<string>()
  for (const field of fields) {
    if (!field) continue
    for (const token of tokenizeText(field, true)) {
      set.add(token)
    }
  }
  return set
}

/** Structured token breakdown used for role-primary whole-token matching. */
export interface QueryMatcher {
  /** Discipline-defining tokens from `query.role` (e.g. "frontend", "bookkeeper", "video"). */
  specificRoleTokens: string[]
  /** Generic role nouns from `query.role` (e.g. "engineer", "developer", "assistant"). */
  genericRoleTokens: string[]
  /** Compatible role-family nouns for keyword + title-role fallback matching. */
  compatibleRoleNouns: Set<string>
  /** Meaningful tokens from `query.keywords` (stopwords, seniority, and generic nouns stripped). */
  keywordTokens: string[]
  /** Combined meaningful tokens, used for empty-query checks and `queryTokens()`. */
  allTokens: string[]
}

/** Builds a reusable matcher from a discovery query. */
export function buildQueryMatcher(query: DiscoveryQuery): QueryMatcher {
  const rawRole = tokenizeText(query.role ?? "", false)
  const nonStopRole = rawRole.filter((token) => !STOPWORDS.has(token))
  const withoutSeniority = nonStopRole.filter((token) => !SENIORITY_WORDS.has(token))

  let specificRoleTokens: string[] = []
  let genericRoleTokens: string[] = []

  if (withoutSeniority.length > 0) {
    specificRoleTokens = [
      ...new Set(withoutSeniority.filter((token) => !GENERIC_ROLE_NOUNS.has(token))),
    ]
    genericRoleTokens = [
      ...new Set(withoutSeniority.filter((token) => GENERIC_ROLE_NOUNS.has(token))),
    ]
  } else if (nonStopRole.length > 0) {
    // Queries whose role is purely a level word (e.g. `{ role: "Associate" }`)
    // fall back to matching that word so they do not silently become empty.
    genericRoleTokens = [...new Set(nonStopRole)]
  }

  const compatibleRoleNouns = new Set<string>()
  for (const noun of genericRoleTokens) {
    compatibleRoleNouns.add(noun)
    const family = ROLE_FAMILY_MAP.get(noun)
    if (family) {
      for (const member of family) compatibleRoleNouns.add(member)
    }
  }

  const rawKeywords = tokenizeText((query.keywords ?? []).join(" "), false)
  const keywordTokens = [
    ...new Set(
      rawKeywords.filter(
        (token) =>
          !STOPWORDS.has(token) && !SENIORITY_WORDS.has(token) && !GENERIC_ROLE_NOUNS.has(token)
      )
    ),
  ]

  const allTokens = [...new Set([...specificRoleTokens, ...genericRoleTokens, ...keywordTokens])]

  return {
    specificRoleTokens,
    genericRoleTokens,
    compatibleRoleNouns,
    keywordTokens,
    allTokens,
  }
}

/**
 * Meaningful lowercased whole tokens of a query (stopwords and standalone
 * seniority words stripped, technical tokens preserved).
 */
export function queryTokens(query: DiscoveryQuery): string[] {
  return buildQueryMatcher(query).allTokens
}

function isQueryMatcher(value: unknown): value is QueryMatcher {
  return (
    value !== null &&
    typeof value === "object" &&
    "specificRoleTokens" in value &&
    "genericRoleTokens" in value &&
    "allTokens" in value
  )
}

function isDiscoveryQuery(value: unknown): value is DiscoveryQuery {
  return value !== null && typeof value === "object" && "role" in value
}

/**
 * Role-primary whole-token query match against posting fields (title first,
 * followed by optional tags/categories).
 *
 * Accepts a prebuilt {@link QueryMatcher}, a {@link DiscoveryQuery}, or a plain
 * token list (for backwards-compatible callers).
 *
 * Rules when a query has specific role tokens (e.g. `"frontend"` in `"Senior
 * Frontend Engineer"`):
 * 1. Matches if any specific role token appears as a whole token in any field.
 * 2. Otherwise matches only if the title (`fields[0]`) carries BOTH a
 *    compatible role-family noun AND a query keyword (so `"React Developer"`
 *    matches `{ role: "Frontend Engineer", keywords: ["react"] }`, while
 *    `"Mechanical Engineer"`, `"Senior Accountant"`, and `"Account Executive"`
 *    with a `"React"` tag are all rejected).
 *
 * When the query role has no specific tokens (e.g. `{ role: "Engineer" }`),
 * matches any exact generic role token across the fields.
 */
export function matchesQuery(
  queryOrTokens: DiscoveryQuery | QueryMatcher | readonly string[],
  fields: (string | undefined)[]
): boolean {
  if (Array.isArray(queryOrTokens)) {
    if (queryOrTokens.length === 0) return false
    const haystackTokens = tokenizeFieldSet(fields)
    if (haystackTokens.size === 0) return false
    return queryOrTokens.some((token) => {
      const normalized = tokenizeText(token, false)
      return normalized.length > 0 && normalized.every((part) => haystackTokens.has(part))
    })
  }

  const matcher = isQueryMatcher(queryOrTokens)
    ? queryOrTokens
    : isDiscoveryQuery(queryOrTokens)
      ? buildQueryMatcher(queryOrTokens)
      : null
  if (!matcher || matcher.allTokens.length === 0) return false

  const allHaystackTokens = tokenizeFieldSet(fields)
  if (allHaystackTokens.size === 0) return false

  if (matcher.specificRoleTokens.length > 0) {
    if (matcher.specificRoleTokens.some((token) => allHaystackTokens.has(token))) {
      return true
    }

    if (matcher.keywordTokens.length > 0 && matcher.compatibleRoleNouns.size > 0 && fields[0]) {
      const titleTokens = tokenizeFieldSet([fields[0]])
      const hasRoleNoun = [...matcher.compatibleRoleNouns].some((noun) => titleTokens.has(noun))
      if (hasRoleNoun && matcher.keywordTokens.some((kw) => titleTokens.has(kw))) {
        return true
      }
    }

    return false
  }

  if (matcher.genericRoleTokens.length > 0) {
    return matcher.genericRoleTokens.some((token) => allHaystackTokens.has(token))
  }

  return matcher.keywordTokens.some((token) => allHaystackTokens.has(token))
}
