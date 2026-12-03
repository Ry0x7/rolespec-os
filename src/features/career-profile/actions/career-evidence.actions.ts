"use server"

import { revalidatePath } from "next/cache"
import {
  CareerEvidenceSource,
  CareerEvidenceStatus,
} from "@/generated/prisma/enums"
import { prisma } from "@/shared/lib/prisma"
import {
  createEvidenceSchema,
  restoreEvidenceSchema,
  updateEvidenceSchema,
} from "../schemas/career-profile.schema"
import {
  CAREER_PROFILE_PATH,
  parseDateInput,
  resolveOwnProfileId,
  trimToNull,
} from "./shared"

export async function createEvidence(formData: FormData) {
  const owner = await resolveOwnProfileId()
  if ("error" in owner) return { error: owner.error }

  const input = Object.fromEntries(formData)
  // An ordinary form is parsed by the base schema, which strips provenance and
  // keeps the current fixed defaults. Only `restore=1` opts into the extra
  // state schema, so other callers keep their previous behavior exactly.
  const parsed = createEvidenceSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  const restore = input.restore === "1" || input.restore === "true"
  let source: CareerEvidenceSource | undefined
  let status: CareerEvidenceStatus | undefined
  let confirmedAt: string | undefined
  let sourceUrl: string | undefined
  if (restore) {
    const restored = restoreEvidenceSchema.safeParse(input)
    if (!restored.success) {
      return { error: restored.error.issues[0]?.message ?? "Invalid input" }
    }
    source = restored.data.source
    status = restored.data.status
    confirmedAt = restored.data.confirmedAt
    sourceUrl = restored.data.sourceUrl
  }

  const { kind, title, organization, details, outcome, startDate, endDate } = parsed.data

  const start = parseDateInput(startDate)
  const end = parseDateInput(endDate)
  if (start && end && end < start) {
    return { error: "The end date cannot be before the start date." }
  }

  // Ordinary creation is always first-party. A CSV restore is the one path
  // allowed to carry exported provenance, so it cannot silently promote a
  // candidate fact back to USER_ENTERED/CONFIRMED.
  const restoredSource = restore ? source ?? CareerEvidenceSource.USER_ENTERED : CareerEvidenceSource.USER_ENTERED
  const restoredStatus = restore ? status ?? CareerEvidenceStatus.CONFIRMED : CareerEvidenceStatus.CONFIRMED
  const restoredConfirmedAt = restore
    ? confirmedAt
      ? new Date(confirmedAt)
      : restoredStatus === CareerEvidenceStatus.CONFIRMED
        ? new Date()
        : null
    : new Date()

  try {
    await prisma.careerEvidence.create({
      data: {
        careerProfileId: owner.profileId,
        kind,
        title,
        organization: trimToNull(organization),
        details: trimToNull(details),
        outcome: trimToNull(outcome),
        startDate: start,
        endDate: end,
        source: restoredSource,
        status: restoredStatus,
        confirmedAt: restoredConfirmedAt,
        // A web-scan candidate's public page is provenance the manual form
        // cannot set, so only the restore path recreates it, and only when
        // the backup recorded one.
        ...(restore && sourceUrl ? { metadata: { sourceUrl } } : {}),
      },
      select: { id: true },
    })

    revalidatePath(CAREER_PROFILE_PATH)
    return { success: true as const }
  } catch {
    return { error: "Something went wrong. Please try again." }
  }
}

/**
 * Corrects the editable fields of a row the caller owns.
 *
 * `source`, `status` and `confirmedAt` are never written here: fixing a typo in
 * a confirmed row must not silently re-confirm it, and must not let a candidate
 * promote itself by being edited. `confirmEvidence` stays the only promotion.
 */
export async function updateEvidence(formData: FormData) {
  const owner = await resolveOwnProfileId()
  if ("error" in owner) return { error: owner.error }

  const parsed = updateEvidenceSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  const { id, kind, title, organization, details, outcome, startDate, endDate } = parsed.data

  const start = parseDateInput(startDate)
  const end = parseDateInput(endDate)
  if (start && end && end < start) {
    return { error: "The end date cannot be before the start date." }
  }

  try {
    const result = await prisma.careerEvidence.updateMany({
      where: { id, careerProfileId: owner.profileId },
      data: {
        kind,
        title,
        organization: trimToNull(organization),
        details: trimToNull(details),
        outcome: trimToNull(outcome),
        startDate: start,
        endDate: end,
      },
    })
    if (result.count === 0) return { error: "Not found" }

    revalidatePath(CAREER_PROFILE_PATH)
    return { success: true as const }
  } catch {
    return { error: "Something went wrong. Please try again." }
  }
}

/**
 * The one and only way a CANDIDATE becomes CONFIRMED. It requires an explicit
 * user action on a row the user owns; nothing parses, imports or promotes
 * automatically.
 */
export async function confirmEvidence(id: string) {
  const owner = await resolveOwnProfileId()
  if ("error" in owner) return { error: owner.error }
  if (!id) return { error: "Not found" }

  const result = await prisma.careerEvidence.updateMany({
    where: {
      id,
      careerProfileId: owner.profileId,
      status: CareerEvidenceStatus.CANDIDATE,
    },
    data: { status: CareerEvidenceStatus.CONFIRMED, confirmedAt: new Date() },
  })
  if (result.count === 0) return { error: "Not found" }

  revalidatePath(CAREER_PROFILE_PATH)
  return { success: true as const }
}

export async function deleteEvidence(id: string) {
  const owner = await resolveOwnProfileId()
  if ("error" in owner) return { error: owner.error }
  if (!id) return { error: "Not found" }

  const result = await prisma.careerEvidence.deleteMany({
    where: { id, careerProfileId: owner.profileId },
  })
  if (result.count === 0) return { error: "Not found" }

  revalidatePath(CAREER_PROFILE_PATH)
  return { success: true as const }
}
