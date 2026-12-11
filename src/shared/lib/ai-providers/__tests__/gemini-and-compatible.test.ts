// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  buildGeminiCliPrompt,
  parseGeminiCliOutput,
  resolveGeminiCliModelId,
} from "../gemini-cli"
import { normalizeOpenAiBaseUrl } from "../openai-compatible"

describe("parseGeminiCliOutput", () => {
  it("extracts response text and token usage from JSON output", () => {
    const stdout = JSON.stringify({
      response: "Hello from Gemini",
      stats: {
        models: {
          "gemini-2.5-flash": {
            tokens: { prompt: 120, candidates: 35, cached: 20 },
          },
        },
      },
    })

    const parsed = parseGeminiCliOutput(stdout)
    expect(parsed.text).toBe("Hello from Gemini")
    expect(parsed.error).toBeUndefined()
    expect(parsed.usage.inputTokens.total).toBe(120)
    expect(parsed.usage.inputTokens.cacheRead).toBe(20)
    expect(parsed.usage.inputTokens.noCache).toBe(100)
    expect(parsed.usage.outputTokens.total).toBe(35)
  })

  it("unwraps markdown json fences when JSON mode is requested", () => {
    const stdout = JSON.stringify({
      response: "```json\n{\"ok\":true}\n```",
    })
    const parsed = parseGeminiCliOutput(stdout, true)
    expect(parsed.text).toBe('{"ok":true}')
  })

  it("reports CLI error payloads cleanly", () => {
    const stdout = JSON.stringify({
      error: { message: "Not logged in" },
    })
    const parsed = parseGeminiCliOutput(stdout)
    expect(parsed.error).toBe("Not logged in")
    expect(parsed.text).toBe("")
  })
})

describe("buildGeminiCliPrompt", () => {
  it("flattens system and user turns with JSON schema instructions", () => {
    const prompt = buildGeminiCliPrompt({
      prompt: [
        { role: "system", content: "Be brief." },
        { role: "user", content: [{ type: "text", text: "Say hi" }] },
      ],
      responseFormat: { type: "json", name: "Reply" },
    })
    expect(prompt).toContain("Be brief.")
    expect(prompt).toContain("Say hi")
    expect(prompt).toContain("RESPONSE FORMAT")
  })
})

describe("resolveGeminiCliModelId", () => {
  it("uses explicit model over default", () => {
    expect(resolveGeminiCliModelId("gemini-2.5-pro")).toBe("gemini-2.5-pro")
    expect(resolveGeminiCliModelId()).toBe("gemini-2.5-flash")
  })
})

describe("normalizeOpenAiBaseUrl", () => {
  it("accepts http(s) URLs and trims trailing slashes", () => {
    expect(normalizeOpenAiBaseUrl("https://api.together.xyz/v1///")).toBe(
      "https://api.together.xyz/v1"
    )
    expect(normalizeOpenAiBaseUrl("http://localhost:8000/v1/")).toBe(
      "http://localhost:8000/v1"
    )
  })

  it("rejects non-http protocols and invalid strings", () => {
    expect(normalizeOpenAiBaseUrl("file:///etc/passwd")).toBeNull()
    expect(normalizeOpenAiBaseUrl("javascript:alert(1)")).toBeNull()
    expect(normalizeOpenAiBaseUrl("not a url")).toBeNull()
    expect(normalizeOpenAiBaseUrl("")).toBeNull()
  })
})
