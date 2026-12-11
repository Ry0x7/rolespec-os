import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/features/auth/config"
import {
  isCliManagedProvider,
  launchCliLogin,
} from "@/features/onboarding/lib/cli-installer"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const bodySchema = z.object({
  provider: z.string(),
})

/**
 * Launches the official sign-in flow for an allowlisted local AI CLI.
 */
export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let parsedBody: z.infer<typeof bodySchema>
  try {
    parsedBody = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  if (!isCliManagedProvider(parsedBody.provider)) {
    return NextResponse.json(
      { error: "This provider does not use a local CLI login." },
      { status: 400 }
    )
  }

  const result = launchCliLogin(parsedBody.provider)
  return NextResponse.json(result, { status: result.ok ? 200 : 400 })
}
