// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  CLI_INSTALL_SPECS,
  isCliManagedProvider,
  sanitizeInstallLine,
} from "../cli-installer"

describe("cli-installer allowlist and sanitization", () => {
  it("only allows known CLI providers", () => {
    expect(isCliManagedProvider("codex-cli")).toBe(true)
    expect(isCliManagedProvider("claude-code")).toBe(true)
    expect(isCliManagedProvider("gemini-cli")).toBe(true)
    expect(isCliManagedProvider("opencode-cli")).toBe(true)
    expect(isCliManagedProvider("antigravity-cli")).toBe(true)
    expect(isCliManagedProvider("openai")).toBe(false)
    expect(isCliManagedProvider("evil && whoami")).toBe(false)
  })

  it("maps installable CLIs to official npm packages", () => {
    expect(CLI_INSTALL_SPECS["codex-cli"].npmPackage).toBe("@openai/codex")
    expect(CLI_INSTALL_SPECS["claude-code"].npmPackage).toBe(
      "@anthropic-ai/claude-code"
    )
    expect(CLI_INSTALL_SPECS["gemini-cli"].npmPackage).toBe("@google/gemini-cli")
    expect(CLI_INSTALL_SPECS["opencode-cli"].npmPackage).toBe("opencode-ai")
    expect(CLI_INSTALL_SPECS["antigravity-cli"].npmPackage).toBeNull()
  })

  it("strips ANSI escape codes from streamed install output", () => {
    expect(sanitizeInstallLine("\x1B[32madded 42 packages\x1B[0m\r")).toBe(
      "added 42 packages"
    )
  })
})
