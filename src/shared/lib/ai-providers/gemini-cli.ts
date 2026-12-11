/**
 * Google Gemini CLI (`gemini`, installed from `@google/gemini-cli`) as an AI
 * SDK LanguageModelV4 provider.
 *
 * Uses headless JSON mode with the prompt piped over stdin so long resumes and
 * job descriptions never hit OS command-line limits:
 *
 *   gemini --output-format json --model <id>
 *
 * Runs inside an empty temporary scratch directory with no write/shell consent,
 * using the Google account or API key the CLI already has configured.
 *
 * IMPORTANT: spawns a local binary — local-development / desktop only, never
 * Vercel serverless.
 */

import { spawn } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import type {
  LanguageModelV4,
  LanguageModelV4CallOptions,
  LanguageModelV4FinishReason,
  LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart,
  LanguageModelV4StreamResult,
  LanguageModelV4Usage,
} from "@ai-sdk/provider"
import { AI_PROVIDER_META } from "./constants"
import { logger } from "@/shared/lib/logger"

const log = logger("ai-provider/gemini-cli")

const DEFAULT_TIMEOUT_MS = 180_000
const SYSTEM_INSTRUCTION =
  "You are the text generation engine for RoleSpec, a career workspace. " +
  "Follow the user's instructions exactly. You are not a coding agent: never " +
  "call tools, never read or write files, and never run commands. Return only " +
  "the requested output, with no preamble or explanation unless asked for it."

export class GeminiCliError extends Error {
  readonly data: { message: string; stderr?: string; exitCode?: number }

  constructor(message: string, data: { stderr?: string; exitCode?: number } = {}) {
    super(message)
    this.name = "GeminiCliError"
    this.data = { message, ...data }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function textFromParts(content: unknown): string[] {
  if (typeof content === "string") return content.trim() ? [content] : []
  if (!Array.isArray(content)) return []

  const parts: string[] = []
  for (const rawPart of content) {
    const part = asRecord(rawPart)
    if (!part) continue
    switch (part.type) {
      case "text":
        if (typeof part.text === "string" && part.text.trim()) parts.push(part.text)
        break
      case "file":
        parts.push(`[attached file omitted: ${String(part.mediaType ?? "unknown")}]`)
        break
      case "reasoning":
        break
      case "tool-call":
        parts.push(`[tool call requested: ${String(part.toolName ?? "unknown")}]`)
        break
      case "tool-result":
        parts.push(`[tool result: ${String(part.toolName ?? "unknown")}]`)
        break
      default:
        break
    }
  }
  return parts
}

/** Flattens the AI SDK prompt into the single text turn Gemini CLI reads on stdin. */
export function buildGeminiCliPrompt(options: LanguageModelV4CallOptions): string {
  const system: string[] = []
  const conversation: string[] = []

  for (const message of options.prompt) {
    if (message.role === "system") {
      if (message.content.trim()) system.push(message.content.trim())
      continue
    }
    const parts = textFromParts(message.content)
    if (parts.length === 0) continue
    conversation.push(`${message.role.toUpperCase()}:\n${parts.join("\n")}`)
  }

  const format =
    options.responseFormat?.type === "json"
      ? [
          "RESPONSE FORMAT",
          "Return exactly one JSON value and nothing else. Do not wrap it in Markdown code fences and do not add commentary.",
          options.responseFormat.name ? `Output name: ${options.responseFormat.name}` : "",
          options.responseFormat.description
            ? `Output description: ${options.responseFormat.description}`
            : "",
          options.responseFormat.schema
            ? `JSON Schema:\n${JSON.stringify(options.responseFormat.schema)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n")
      : ""

  return [
    `SYSTEM:\n${SYSTEM_INSTRUCTION}`,
    system.length > 0 ? `ADDITIONAL INSTRUCTIONS:\n${system.join("\n\n")}` : "",
    conversation.join("\n\n"),
    format,
  ]
    .filter((section) => section.length > 0)
    .join("\n\n")
}

function stripFence(text: string, isJson: boolean): string {
  if (!isJson) return text
  const match = text.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  return match ? match[1].trim() : text.trim()
}

function emptyUsage(): LanguageModelV4Usage {
  return {
    inputTokens: {
      total: undefined,
      noCache: undefined,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: undefined,
      text: undefined,
      reasoning: undefined,
    },
  }
}

function extractGeminiUsage(record: Record<string, unknown> | null): LanguageModelV4Usage {
  if (!record) return emptyUsage()
  const stats = asRecord(record.stats)
  const models = asRecord(stats?.models)
  if (!models) return emptyUsage()

  let inputTotal = 0
  let outputTotal = 0
  let cachedTotal = 0
  let found = false

  for (const modelEntry of Object.values(models)) {
    const tokens = asRecord(asRecord(modelEntry)?.tokens)
    if (!tokens) continue
    const promptTokens = asNumber(tokens.prompt) ?? asNumber(tokens.input)
    const candidatesTokens = asNumber(tokens.candidates) ?? asNumber(tokens.output)
    const cachedTokens = asNumber(tokens.cached) ?? 0
    if (promptTokens !== undefined || candidatesTokens !== undefined) {
      found = true
      inputTotal += promptTokens ?? 0
      outputTotal += candidatesTokens ?? 0
      cachedTotal += cachedTokens
    }
  }

  if (!found) return emptyUsage()
  return {
    inputTokens: {
      total: inputTotal,
      noCache: Math.max(0, inputTotal - cachedTotal),
      cacheRead: cachedTotal,
      cacheWrite: 0,
    },
    outputTokens: {
      total: outputTotal,
      text: outputTotal,
      reasoning: 0,
    },
  }
}

export interface ParsedGeminiCliOutput {
  text: string
  usage: LanguageModelV4Usage
  error?: string
}

/**
 * Parses `gemini --output-format json` output (or falls back to plain text when
 * an older version prints raw text). Ignores any non-JSON prelude lines printed
 * before the JSON payload.
 */
export function parseGeminiCliOutput(
  stdout: string,
  isJson = false
): ParsedGeminiCliOutput {
  const trimmed = stdout.trim()
  if (!trimmed) {
    return { text: "", usage: emptyUsage() }
  }

  // Locate the JSON object payload even if the CLI printed a startup notice.
  const firstBrace = trimmed.indexOf("{")
  const lastBrace = trimmed.lastIndexOf("}")
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    const candidateJson = trimmed.slice(firstBrace, lastBrace + 1)
    try {
      const parsed = asRecord(JSON.parse(candidateJson))
      if (parsed) {
        const errorObj = asRecord(parsed.error)
        const errorMessage =
          asString(errorObj?.message) ??
          (typeof parsed.error === "string" ? parsed.error : undefined)
        if (errorMessage) {
          return { text: "", usage: extractGeminiUsage(parsed), error: errorMessage }
        }
        const response = asString(parsed.response) ?? asString(parsed.text)
        if (response !== undefined) {
          return {
            text: stripFence(response, isJson),
            usage: extractGeminiUsage(parsed),
          }
        }
      }
    } catch {
      // Fall back to treating stdout as raw text below.
    }
  }

  return {
    text: stripFence(trimmed, isJson),
    usage: emptyUsage(),
  }
}

function commandEnv(): NodeJS.ProcessEnv {
  const home = os.homedir()
  const extras = [
    process.env.APPDATA ? path.join(process.env.APPDATA, "npm") : null,
    path.join(home, ".local", "bin"),
  ].filter((entry): entry is string => Boolean(entry))

  return {
    ...process.env,
    NO_COLOR: "1",
    PATH: [...extras, process.env.PATH ?? ""].join(path.delimiter),
  }
}

function runGeminiCli({
  prompt,
  modelId,
  isJson,
  abortSignal,
}: {
  prompt: string
  modelId: string
  isJson: boolean
  abortSignal?: AbortSignal
}): Promise<ParsedGeminiCliOutput & { finishReason: LanguageModelV4FinishReason }> {
  return new Promise((resolve, reject) => {
    if (!/^[a-zA-Z0-9._:/-]+$/.test(modelId)) {
      reject(
        new GeminiCliError(
          `"${modelId}" is not a valid Gemini model id. Leave the model field blank to use the default.`
        )
      )
      return
    }

    const scratch = mkdtempSync(path.join(os.tmpdir(), "rolespec-gemini-"))
    const timeoutMs = Number(process.env.GEMINI_CLI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
    const command = process.env.GEMINI_CLI_PATH?.trim() || "gemini"
    const args = ["--output-format", "json", "--model", modelId]

    const child = spawn(command, args, {
      cwd: scratch,
      env: commandEnv(),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      shell: process.platform === "win32",
    })

    let stdout = ""
    let stderr = ""
    let aborted = false
    let timedOut = false
    let settled = false

    const cleanup = () => {
      clearTimeout(timeout)
      abortSignal?.removeEventListener("abort", onAbort)
      rmSync(scratch, { recursive: true, force: true })
    }

    const timeout = setTimeout(() => {
      timedOut = true
      child.kill()
    }, timeoutMs)

    const onAbort = () => {
      aborted = true
      child.kill()
    }
    if (abortSignal) {
      if (abortSignal.aborted) {
        clearTimeout(timeout)
        rmSync(scratch, { recursive: true, force: true })
        reject(new DOMException("Request aborted", "AbortError"))
        return
      }
      abortSignal.addEventListener("abort", onAbort, { once: true })
    }

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8")
    })
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8")
    })

    child.on("error", (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(
        error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT"
          ? new GeminiCliError(
              "The gemini command was not found. Install Gemini CLI (`npm i -g @google/gemini-cli`) and sign in once, then try again."
            )
          : new GeminiCliError(error.message)
      )
    })

    child.on("close", (code) => {
      if (settled) return
      settled = true
      cleanup()

      if (aborted) {
        reject(new DOMException("Request aborted", "AbortError"))
        return
      }
      if (timedOut) {
        reject(
          new GeminiCliError("Gemini CLI timed out before finishing.", {
            exitCode: code ?? undefined,
            ...(stderr.trim() ? { stderr: stderr.trim() } : {}),
          })
        )
        return
      }

      const parsed = parseGeminiCliOutput(stdout, isJson)
      if (parsed.error) {
        log.warn("Gemini CLI reported an error", { model: modelId })
        reject(
          new GeminiCliError(parsed.error, {
            exitCode: code ?? undefined,
            ...(stderr.trim() ? { stderr: stderr.trim() } : {}),
          })
        )
        return
      }
      if (code !== 0) {
        reject(
          new GeminiCliError(
            `Gemini CLI exited with code ${code ?? "unknown"}.`,
            {
              exitCode: code ?? undefined,
              ...(stderr.trim() ? { stderr: stderr.trim() } : {}),
            }
          )
        )
        return
      }
      if (!parsed.text) {
        reject(
          new GeminiCliError("Gemini CLI returned an empty response.", {
            ...(stderr.trim() ? { stderr: stderr.trim() } : {}),
          })
        )
        return
      }

      resolve({ ...parsed, finishReason: { unified: "stop", raw: "stop" } })
    })

    child.stdin.on("error", () => {
      // Suppress EPIPE if the child exits early; close handler reports the cause.
    })
    child.stdin.write(prompt)
    child.stdin.end()
  })
}

class GeminiCliLanguageModel implements LanguageModelV4 {
  readonly specificationVersion = "v4" as const
  readonly provider = "gemini-cli"
  readonly modelId: string
  readonly supportedUrls = {}

  constructor(modelId: string) {
    this.modelId = modelId
  }

  async doGenerate(
    options: LanguageModelV4CallOptions
  ): Promise<LanguageModelV4GenerateResult> {
    const isJson = options.responseFormat?.type === "json"
    const result = await runGeminiCli({
      prompt: buildGeminiCliPrompt(options),
      modelId: this.modelId,
      isJson,
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    })

    return {
      content: [{ type: "text", text: result.text }],
      ...(isJson ? { structuredOutputText: result.text } : {}),
      finishReason: result.finishReason,
      usage: result.usage,
      warnings: [],
      request: { body: { model: this.modelId } },
      response: {
        timestamp: new Date(),
        modelId: this.modelId,
      },
    }
  }

  async doStream(
    options: LanguageModelV4CallOptions
  ): Promise<LanguageModelV4StreamResult> {
    const result = await this.doGenerate(options)
    const id = "gemini-cli-text"
    const text = result.content
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("")

    return {
      stream: new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: result.warnings })
          controller.enqueue({
            type: "response-metadata",
            timestamp: result.response?.timestamp ?? new Date(),
            modelId: result.response?.modelId ?? "gemini-cli",
          })
          controller.enqueue({ type: "text-start", id })
          controller.enqueue({ type: "text-delta", id, delta: text })
          controller.enqueue({ type: "text-end", id })
          controller.enqueue({
            type: "finish",
            usage: result.usage,
            finishReason: result.finishReason,
          })
          controller.close()
        },
      }),
      request: { body: { model: this.modelId } },
    }
  }
}

export function resolveGeminiCliModelId(modelId?: string): string {
  return (
    modelId?.trim() ||
    process.env[AI_PROVIDER_META["gemini-cli"].modelEnvVar]?.trim() ||
    AI_PROVIDER_META["gemini-cli"].defaultModel
  )
}

export function getGeminiCliModel(modelId?: string): LanguageModelV4 {
  return new GeminiCliLanguageModel(resolveGeminiCliModelId(modelId))
}
