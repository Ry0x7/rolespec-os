import { z } from "zod"
import { JobType, WorkType } from "@/generated/prisma/enums"
import { isHttpUrl } from "@/shared/lib/url"

/**
 * The payload the client is allowed to hand back when saving a candidate.
 *
 * Candidates are never persisted during a run, so a save posts the row back.
 * That means the client is a source of untrusted input like any other: the
 * caps mirror `createJobApplicationSchema` (200 for short fields, 20000 for the
 * description) and the server re-derives `canonicalUrl` rather than trusting
 * the one it is given.
 */
export const saveDiscoveredJobSchema = z.object({
  provider: z.string().min(1).max(50),
  externalId: z.string().min(1).max(200),
  title: z.string().trim().min(1, "Job title is required").max(200),
  companyName: z.string().trim().min(1, "Company name is required").max(200),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((v) => isHttpUrl(v), "Must be a valid http(s) URL"),
  location: z.string().max(200).optional(),
  workType: z.nativeEnum(WorkType).optional(),
  /**
   * Present when the source or posting explicitly states the engagement type
   * (e.g. full-time, contract, part-time, freelance).
   */
  jobType: z.nativeEnum(JobType).optional(),
  salaryText: z.string().max(200).optional(),
  description: z.string().max(20000).optional(),
  /** ISO string; the client only ever echoes back what the server sent it. */
  postedAt: z.string().datetime().optional(),
})

export type SaveDiscoveredJobInput = z.infer<typeof saveDiscoveredJobSchema>

/** Maximum postings accepted by a single batched save call. */
export const MAX_BATCH_SAVE_JOBS = 25

/** Payload for the batched `saveDiscoveredJobs` action. */
export const saveDiscoveredJobsSchema = z
  .array(saveDiscoveredJobSchema)
  .min(1, "Select at least one posting to save")
  .max(MAX_BATCH_SAVE_JOBS, `You can save up to ${MAX_BATCH_SAVE_JOBS} postings at once`)

/** Maximum length of an ad-hoc quick-search role title. */
export const MAX_CUSTOM_QUERY_ROLE_LENGTH = 100

/** Maximum number of optional keywords for an ad-hoc quick search. */
export const MAX_CUSTOM_QUERY_KEYWORDS = 6

/** Maximum length of one ad-hoc quick-search keyword. */
export const MAX_CUSTOM_QUERY_KEYWORD_LENGTH = 60

/**
 * Ad-hoc quick job search input. Runs the exact same discovery pipeline without
 * modifying the user's Career Profile or persisted target roles.
 */
export const customDiscoveryQuerySchema = z.object({
  role: z
    .string()
    .trim()
    .min(1, "Enter a role to search")
    .max(
      MAX_CUSTOM_QUERY_ROLE_LENGTH,
      `Role must be ${MAX_CUSTOM_QUERY_ROLE_LENGTH} characters or fewer`
    ),
  keywords: z
    .array(z.string().trim().max(MAX_CUSTOM_QUERY_KEYWORD_LENGTH))
    .max(
      MAX_CUSTOM_QUERY_KEYWORDS,
      `Enter at most ${MAX_CUSTOM_QUERY_KEYWORDS} keywords`
    )
    .transform((list) => list.filter((term) => term.length > 0))
    .optional(),
})

export type CustomDiscoveryQueryInput = z.infer<typeof customDiscoveryQuerySchema>

/**
 * The one field "Add by URL" takes. Only the length is checked here — the
 * scheme and host guard lives in `fetch-posting.service`, which is also what a
 * redirect target has to pass, so there is one implementation of it.
 */
export const addJobByUrlSchema = z.object({
  url: z.string().trim().min(1, "Paste a posting URL").max(2000),
})

/** Longest company name worth deriving a board slug from. */
export const MAX_COMPANY_NAME_LENGTH = 100

/**
 * The one field the company → board probe takes. A name, not a slug: turning it
 * into candidate slugs is `deriveBoardSlugs`' job, and the user is not expected
 * to know what the board is called — that is the whole point of the probe.
 */
export const probeCompanyBoardsSchema = z.object({
  name: z.string().trim().min(1, "Enter a company name").max(MAX_COMPANY_NAME_LENGTH),
})
