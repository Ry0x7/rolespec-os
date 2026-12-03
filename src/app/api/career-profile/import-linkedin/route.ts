import { NextResponse } from "next/server"

import { isSameOriginRequest } from "@/features/auth/api-auth"
import { auth } from "@/features/auth/config"
import {
  extractCareerFacts,
  persistCareerImport,
} from "@/features/career-profile/services/import-linkedin.service"
import {
  extractLinkedinFacts,
  type LinkedinFacts,
} from "@/features/intake/adapters/linkedin.adapter"
import { readLinkedinPdfUpload } from "@/features/linkedin/services/linkedin-upload"
import { CAREER_IMPORT_RATE_LIMIT } from "@/features/settings/constants/data"
import { AiDailyLimitError, AiKeyRequiredError } from "@/shared/lib/ai-provider"
import { errorCode, logger } from "@/shared/lib/logger"
import { RATE_LIMIT_BUCKETS, consumeRateLimit } from "@/shared/lib/rate-limit"

const log = logger("career-profile")

/**
 * PDF extract → a blocking `extractCareerFacts` model call. Same shape and same
 * reasoning as the 60s on the LinkedIn rating route.
 */
export const maxDuration = 60

export async function POST(req: Request) {
  // ── Auth ────────────────────────────────────────────────────────────────
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 }
    )
  }

  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 })
  }

  const userId = session.user.id

  // ── File validation, rate limit (max 5 per 10 min), then text extraction ──
  // The limit is consumed inside the upload read, before the PDF is parsed, so
  // a throttled caller never pays for extraction and a bad PDF costs nothing.
  const upload = await readLinkedinPdfUpload(req, {
    isLimited: async () =>
      !(await consumeRateLimit(
        RATE_LIMIT_BUCKETS.CAREER_IMPORT,
        userId,
        CAREER_IMPORT_RATE_LIMIT
      )),
    error: "Too many imports. Please wait a few minutes and try again.",
  })

  if (!upload.ok) {
    return NextResponse.json(
      { error: upload.error, code: upload.code },
      { status: upload.status }
    )
  }

  // ── Extract ──────────────────────────────────────────────────────────────
  let extracted
  let warnings: string[] = []
  let mode: "ai" | LinkedinFacts["mode"] = "ai"
  try {
    extracted = await extractCareerFacts(upload.text, userId)
  } catch (err) {
    // Only an unavailable provider or the daily cap degrade to the deterministic
    // read. Any other AI failure keeps its previous 500 path instead of silently
    // turning into a partial import.
    if (!(err instanceof AiKeyRequiredError || err instanceof AiDailyLimitError)) {
      log.error("LinkedIn career import AI extraction failed", {
        err,
        errorCode: errorCode(err),
        stage: "ai",
        source: "LINKEDIN",
        fileName: upload.fileName.slice(0, 255),
        characters: upload.text.length,
      })
      return NextResponse.json(
        { error: "Import failed. Please try again.", code: "IMPORT_FAILED" },
        { status: 500 }
      )
    }

    log.warn("LinkedIn career import AI extraction unavailable; using deterministic extraction", {
      err,
      errorCode: errorCode(err),
      stage: "ai",
      source: "LINKEDIN",
      fileName: upload.fileName.slice(0, 255),
      characters: upload.text.length,
      reason: "ai-unavailable",
    })
    try {
      const facts = extractLinkedinFacts(
        upload.text,
        upload.fileName.slice(0, 255),
        err.message
      )
      extracted = facts.extraction
      warnings = facts.warnings
      mode = facts.mode
    } catch (fallbackErr) {
      log.error("LinkedIn career import deterministic extraction failed", {
        err: fallbackErr,
        aiErr: err,
        errorCode: errorCode(fallbackErr),
        stage: "extract",
        source: "LINKEDIN",
        fileName: upload.fileName.slice(0, 255),
        characters: upload.text.length,
      })
      return NextResponse.json(
        { error: "Import failed. Please try again.", code: "IMPORT_FAILED" },
        { status: 500 }
      )
    }
  }

  // ── Persist as candidates ────────────────────────────────────────────────
  try {
    const counts = await persistCareerImport(userId, extracted)
    // No `revalidatePath` here: no other route handler in this app invalidates
    // the router cache, and the caller refreshes with `router.refresh()`.
    return NextResponse.json({ data: counts, warnings, mode }, { status: 200 })
  } catch (err) {
    log.error("persisting LinkedIn career import failed", {
      err,
      errorCode: errorCode(err),
      stage: "persist",
      source: "LINKEDIN",
      fileName: upload.fileName.slice(0, 255),
    })
    return NextResponse.json(
      { error: "Import failed. Please try again.", code: "IMPORT_FAILED" },
      { status: 500 }
    )
  }
}
