// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { aiSetupGroupForProvider } from "../../constants/ai-setup"
import { discoverModelsForProvider } from "../model-discovery"

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

beforeEach(() => {
  vi.unstubAllGlobals()
  delete process.env.OPENAI_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY
  delete process.env.OPENROUTER_API_KEY
  delete process.env.GROQ_API_KEY
  delete process.env.DEEPSEEK_API_KEY
  delete process.env.CUSTOM_OPENAI_BASE_URL
  delete process.env.CUSTOM_OPENAI_API_KEY
})

describe("ai-setup grouping", () => {
  it("places Google Antigravity CLI under Use Your Subscription", () => {
    expect(aiSetupGroupForProvider("antigravity-cli")).toBe("subscriptions")
    expect(aiSetupGroupForProvider("codex-cli")).toBe("subscriptions")
    expect(aiSetupGroupForProvider("claude-code")).toBe("subscriptions")
    expect(aiSetupGroupForProvider("gemini-cli")).toBe("free")
    expect(aiSetupGroupForProvider("opencode-cli")).toBe("free")
  })
})

describe("discoverModelsForProvider", () => {
  it("returns curated OpenAI presets when no API key is provided", async () => {
    const result = await discoverModelsForProvider({ provider: "openai" })

    expect(result.source).toBe("curated")
    expect(result.models.some((m) => m.id === "gpt-4o")).toBe(true)
    expect(result.defaultModel).toBe("gpt-4o")
  })

  it("queries OpenAI live and filters out non-chat models", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          data: [
            { id: "whisper-1" },
            { id: "text-embedding-3-small" },
            { id: "gpt-4.1-mini" },
            { id: "gpt-4o" },
            { id: "dall-e-3" },
          ],
        })
      )
    )

    const result = await discoverModelsForProvider({
      provider: "openai",
      apiKey: "sk-test-1234567890",
    })

    expect(result.source).toBe("live")
    expect(result.models.map((m) => m.id)).toEqual(["gpt-4o", "gpt-4.1-mini"])
    expect(result.defaultModel).toBe("gpt-4o")
  })

  it("queries Google Gemini via header auth and strips models/ prefix", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        models: [
          {
            name: "models/gemini-2.5-pro",
            displayName: "Gemini 2.5 Pro",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/gemini-2.5-flash",
            displayName: "Gemini 2.5 Flash",
            supportedGenerationMethods: ["generateContent"],
          },
          {
            name: "models/text-embedding-004",
            displayName: "Embedding",
            supportedGenerationMethods: ["embedContent"],
          },
        ],
      })
    )
    vi.stubGlobal("fetch", fetchMock)

    const result = await discoverModelsForProvider({
      provider: "google",
      apiKey: "AIza-test-key",
    })

    expect(result.source).toBe("live")
    expect(result.models.map((m) => m.id)).toEqual(["gemini-2.5-flash", "gemini-2.5-pro"])
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).not.toContain("AIza-test-key")
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-test-key")
  })

  it("discovers Ollama models with size hints and auto-selects the first installed model", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          models: [
            {
              name: "llama3.2:latest",
              size: 2_147_483_648,
              details: { parameter_size: "3B" },
            },
            {
              name: "qwen2.5:7b",
              size: 4_831_838_208,
              details: { parameter_size: "7B" },
            },
          ],
        })
      )
    )

    const result = await discoverModelsForProvider({
      provider: "ollama",
      baseUrl: "http://localhost:11434/v1",
    })

    expect(result.source).toBe("live")
    expect(result.defaultModel).toBe("llama3.2:latest")
    expect(result.models[0].hint).toBe("3B · 2.0 GB")
    expect(result.models).toHaveLength(2)
  })

  it("discovers models from a custom OpenAI-compatible endpoint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          data: [
            { id: "meta-llama/Llama-3.3-70B-Instruct-Turbo" },
            { id: "mistralai/Mixtral-8x7B-Instruct-v0.1" },
          ],
        })
      )
    )

    const result = await discoverModelsForProvider({
      provider: "custom-openai",
      baseUrl: "https://api.together.xyz/v1",
      apiKey: "tok-1234",
    })

    expect(result.source).toBe("live")
    expect(result.models).toHaveLength(2)
    expect(result.defaultModel).toBe("meta-llama/Llama-3.3-70B-Instruct-Turbo")
  })

  it("falls back to curated Anthropic models with a friendly auth error on 401", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 401)))

    const result = await discoverModelsForProvider({
      provider: "anthropic",
      apiKey: "sk-ant-bad",
    })

    expect(result.source).toBe("curated")
    expect(result.error).toContain("rejected")
    expect(result.models.length).toBeGreaterThan(0)
  })

  it("returns live OpenRouter catalog models even without an API key", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          data: [
            { id: "anthropic/claude-sonnet-4.5", name: "Anthropic: Claude Sonnet 4.5" },
            {
              id: "meta-llama/llama-3.3-70b-instruct:free",
              name: "Llama 3.3 70B (free)",
              pricing: { prompt: "0", completion: "0" },
            },
          ],
        })
      )
    )

    const result = await discoverModelsForProvider({ provider: "openrouter" })

    expect(result.source).toBe("live")
    expect(result.models[0].id).toBe("anthropic/claude-sonnet-4.5")
    expect(result.models[1].hint).toBe("Free tier")
  })
})
