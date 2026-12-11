import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/features/auth/config"
import {
  canInstallClisLocally,
  isCliManagedProvider,
  runCliInstall,
} from "@/features/onboarding/lib/cli-installer"
import { diagnoseProvider } from "@/features/onboarding/lib/provider-diagnostics"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

const bodySchema = z.object({
  provider: z.string(),
})

/**
 * Streams live installation output (SSE) for an allowlisted local AI CLI.
 */
export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  if (!canInstallClisLocally()) {
    return NextResponse.json(
      {
        error:
          "In-app CLI installation is only available in the desktop or local version of RoleSpec.",
      },
      { status: 400 }
    )
  }

  let parsedBody: z.infer<typeof bodySchema>
  try {
    parsedBody = bodySchema.parse(await request.json())
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
  }

  if (!isCliManagedProvider(parsedBody.provider)) {
    return NextResponse.json(
      { error: "This provider cannot be installed from inside RoleSpec." },
      { status: 400 }
    )
  }

  const provider = parsedBody.provider
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
        } catch {
          // Stream closed by client.
        }
      }

      const result = await runCliInstall(
        provider,
        (line) => send({ type: "log", line }),
        request.signal
      )

      const diagnostic = await diagnoseProvider(provider).catch(() => null)
      send({
        type: result.ok ? "done" : "error",
        ok: result.ok,
        message: result.message,
        ...(diagnostic ? { diagnostic } : {}),
      })
      try {
        controller.close()
      } catch {
        // Already closed.
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  })
}
