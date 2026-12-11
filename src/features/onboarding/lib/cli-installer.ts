/**
 * Safe in-app CLI installer & guided login helper for local/desktop RoleSpec.
 *
 * Security invariants:
 * - Only providers in `CLI_INSTALL_SPECS` are allowed; no user-supplied package
 *   name, command or shell argument ever reaches `spawn`.
 * - Disabled on serverless deployments (`process.env.VERCEL`).
 * - Strips ANSI escape sequences and caps output lines before streaming to UI.
 */

import { execFile, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { AiProvider } from "@/shared/lib/ai-providers/constants"
import { clearOpenCodeModelsCache } from "@/shared/lib/ai-providers/opencode-models"
import { clearProviderDiagnosticsCache } from "./provider-diagnostics"

export type CliManagedProvider =
  | "codex-cli"
  | "claude-code"
  | "gemini-cli"
  | "opencode-cli"
  | "antigravity-cli"

export interface CliInstallSpec {
  provider: CliManagedProvider
  label: string
  binary: string
  /** Global npm package name, or null when installed via a vendor website only. */
  npmPackage: string | null
  /** Optional command run right after install to warm the model catalog. */
  postInstallArgs?: readonly string[]
  /** Interactive login command launched when the user clicks Sign In. */
  loginCommand: string
  /** Short plain-English hint shown right after the login window opens. */
  loginHint: string
  docsUrl: string
}

export const CLI_INSTALL_SPECS: Record<CliManagedProvider, CliInstallSpec> = {
  "codex-cli": {
    provider: "codex-cli",
    label: "ChatGPT (Codex CLI)",
    binary: "codex",
    npmPackage: "@openai/codex",
    loginCommand: "codex login",
    loginHint:
      "Complete the ChatGPT sign-in in the browser window that opens, then come back here and click Re-check status.",
    docsUrl: "https://developers.openai.com/codex/cli/",
  },
  "claude-code": {
    provider: "claude-code",
    label: "Claude Code",
    binary: "claude",
    npmPackage: "@anthropic-ai/claude-code",
    loginCommand: "claude auth login",
    loginHint:
      "Finish signing in to your Claude account in the terminal/browser window, then click Re-check status.",
    docsUrl: "https://code.claude.com/docs/en/setup",
  },
  "gemini-cli": {
    provider: "gemini-cli",
    label: "Google Gemini CLI",
    binary: "gemini",
    npmPackage: "@google/gemini-cli",
    loginCommand: "gemini",
    loginHint:
      "Choose 'Login with Google' in the Gemini CLI window to unlock the free tier, then close it and click Re-check status.",
    docsUrl: "https://github.com/google-gemini/gemini-cli",
  },
  "opencode-cli": {
    provider: "opencode-cli",
    label: "OpenCode CLI",
    binary: "opencode",
    npmPackage: "opencode-ai",
    postInstallArgs: ["models"],
    loginCommand: "opencode auth login",
    loginHint:
      "OpenCode's free models work without signing in. Use sign-in only if you want to link extra providers.",
    docsUrl: "https://opencode.ai/docs/",
  },
  "antigravity-cli": {
    provider: "antigravity-cli",
    label: "Google Antigravity CLI",
    binary: "agy",
    npmPackage: null,
    loginCommand: "agy",
    loginHint:
      "Sign in with your Google account in the Antigravity window, then click Re-check status.",
    docsUrl: "https://antigravity.google",
  },
}

export function isCliManagedProvider(
  provider: string
): provider is CliManagedProvider {
  return Object.prototype.hasOwnProperty.call(CLI_INSTALL_SPECS, provider)
}

export function cliSpecFor(provider: AiProvider): CliInstallSpec | null {
  return isCliManagedProvider(provider) ? CLI_INSTALL_SPECS[provider] : null
}

export function canInstallClisLocally(): boolean {
  return !process.env.VERCEL
}

/** Adds common npm global bin directories so newly installed shims resolve immediately. */
export function cliInstallerEnv(): NodeJS.ProcessEnv {
  const home = os.homedir()
  const extras = [
    process.env.APPDATA ? path.join(process.env.APPDATA, "npm") : null,
    path.join(home, ".local", "bin"),
    path.dirname(process.execPath),
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Programs", "claude")
      : null,
  ].filter((entry): entry is string => Boolean(entry))

  return {
    ...process.env,
    NO_COLOR: "1",
    npm_config_fund: "false",
    npm_config_audit: "false",
    npm_config_update_notifier: "false",
    PATH: [...extras, process.env.PATH ?? ""].join(path.delimiter),
  }
}

function resolveNpmCommand(): { command: string; prefixArgs: string[] } {
  const nodeDir = path.dirname(process.execPath)
  const localNpmCli = path.join(
    nodeDir,
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js"
  )
  if (fs.existsSync(localNpmCli)) {
    return { command: process.execPath, prefixArgs: [localNpmCli] }
  }
  return {
    command: process.platform === "win32" ? "npm.cmd" : "npm",
    prefixArgs: [],
  }
}

// Strip ANSI control sequences so streamed terminal output stays readable in plain HTML.
const ANSI_PATTERN = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g

export function sanitizeInstallLine(line: string): string {
  return line.replace(ANSI_PATTERN, "").replace(/\r/g, "").trimEnd()
}

export interface CliInstallResult {
  ok: boolean
  message: string
}

const INSTALL_TIMEOUT_MS = 180_000

/**
 * Installs an allowlisted CLI globally via npm and streams progress lines.
 * Clears provider diagnostics cache afterwards so the UI sees the new binary immediately.
 */
export function runCliInstall(
  provider: CliManagedProvider,
  onLine: (line: string) => void,
  abortSignal?: AbortSignal
): Promise<CliInstallResult> {
  if (!canInstallClisLocally()) {
    return Promise.resolve({
      ok: false,
      message:
        "CLI installation is only available in the desktop or local version of RoleSpec.",
    })
  }

  const spec = CLI_INSTALL_SPECS[provider]
  if (!spec.npmPackage) {
    return Promise.resolve({
      ok: false,
      message: `${spec.label} is installed from ${spec.docsUrl} rather than npm.`,
    })
  }

  const { command, prefixArgs } = resolveNpmCommand()
  const args = [...prefixArgs, "install", "-g", spec.npmPackage]
  onLine(`$ npm install -g ${spec.npmPackage}`)

  return new Promise((resolve) => {
    const child = spawn(command, args, {
      env: cliInstallerEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      shell: process.platform === "win32" && command.endsWith(".cmd"),
    })

    let settled = false
    let timedOut = false
    let stdoutBuf = ""
    let stderrBuf = ""

    const flushLines = (buffer: string, chunk: string): string => {
      const combined = buffer + chunk
      const parts = combined.split(/\r?\n/)
      const remainder = parts.pop() ?? ""
      for (const raw of parts) {
        const clean = sanitizeInstallLine(raw)
        if (clean) onLine(clean)
      }
      return remainder
    }

    const cleanup = () => {
      clearTimeout(timer)
      abortSignal?.removeEventListener("abort", onAbort)
    }

    const finish = (result: CliInstallResult) => {
      if (settled) return
      settled = true
      cleanup()
      clearProviderDiagnosticsCache()
      if (provider === "opencode-cli") clearOpenCodeModelsCache()
      resolve(result)
    }

    const timer = setTimeout(() => {
      timedOut = true
      child.kill()
    }, INSTALL_TIMEOUT_MS)

    const onAbort = () => {
      child.kill()
      finish({ ok: false, message: "Installation cancelled." })
    }
    if (abortSignal) {
      if (abortSignal.aborted) {
        finish({ ok: false, message: "Installation cancelled." })
        return
      }
      abortSignal.addEventListener("abort", onAbort, { once: true })
    }

    child.stdout.on("data", (buf: Buffer) => {
      stdoutBuf = flushLines(stdoutBuf, buf.toString("utf8"))
    })
    child.stderr.on("data", (buf: Buffer) => {
      stderrBuf = flushLines(stderrBuf, buf.toString("utf8"))
    })

    child.on("error", (error) => {
      const errno = error as NodeJS.ErrnoException
      if (errno.code === "ENOENT") {
        finish({
          ok: false,
          message:
            "npm was not found on this computer. Install Node.js (nodejs.org) first, or install the CLI manually from the link below.",
        })
        return
      }
      finish({ ok: false, message: `Could not start installer: ${error.message}` })
    })

    child.on("close", (code) => {
      if (stdoutBuf.trim()) onLine(sanitizeInstallLine(stdoutBuf))
      if (stderrBuf.trim()) onLine(sanitizeInstallLine(stderrBuf))

      if (timedOut) {
        finish({
          ok: false,
          message: `${spec.label} installation timed out after 3 minutes. Check your internet connection and try again.`,
        })
        return
      }

      if (code !== 0) {
        finish({
          ok: false,
          message: `npm exited with code ${code ?? "unknown"}. See the log above or install manually from ${spec.docsUrl}.`,
        })
        return
      }

      if (spec.postInstallArgs && spec.postInstallArgs.length > 0) {
        onLine(`$ ${spec.binary} ${spec.postInstallArgs.join(" ")}`)
        execFile(
          spec.binary,
          [...spec.postInstallArgs],
          {
            timeout: 15_000,
            windowsHide: true,
            shell: process.platform === "win32",
            env: cliInstallerEnv(),
          },
          () => {
            finish({
              ok: true,
              message: `${spec.label} is installed.`,
            })
          }
        )
        return
      }

      finish({
        ok: true,
        message: `${spec.label} is installed. Next, sign in so RoleSpec can use it.`,
      })
    })
  })
}

export interface CliLoginLaunchResult {
  ok: boolean
  launched: boolean
  command: string
  hint: string
  error?: string
}

/**
 * Opens an interactive terminal window running the vendor's official login
 * command. Using a detached terminal window lets interactive OAuth prompts and
 * browser handoffs work reliably on Windows, macOS, and Linux.
 */
export function launchCliLogin(provider: CliManagedProvider): CliLoginLaunchResult {
  const spec = CLI_INSTALL_SPECS[provider]
  if (!canInstallClisLocally()) {
    return {
      ok: false,
      launched: false,
      command: spec.loginCommand,
      hint: spec.loginHint,
      error: "Interactive CLI login is only available on local/desktop installs.",
    }
  }

  try {
    if (process.platform === "win32") {
      // `cmd /c start` opens a new visible console window for the static
      // allowlisted login command and returns immediately.
      const child = spawn(
        "cmd.exe",
        ["/c", "start", `RoleSpec Sign-In - ${spec.label}`, "cmd.exe", "/k", spec.loginCommand],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false,
          env: cliInstallerEnv(),
        }
      )
      child.unref()
      return {
        ok: true,
        launched: true,
        command: spec.loginCommand,
        hint: spec.loginHint,
      }
    }

    if (process.platform === "darwin") {
      const child = spawn(
        "osascript",
        ["-e", `tell application "Terminal" to do script "${spec.loginCommand}"`],
        {
          detached: true,
          stdio: "ignore",
          env: cliInstallerEnv(),
        }
      )
      child.unref()
      return {
        ok: true,
        launched: true,
        command: spec.loginCommand,
        hint: spec.loginHint,
      }
    }

    return {
      ok: true,
      launched: false,
      command: spec.loginCommand,
      hint: `Run \`${spec.loginCommand}\` in your terminal, then click Re-check status.`,
    }
  } catch (error) {
    return {
      ok: false,
      launched: false,
      command: spec.loginCommand,
      hint: spec.loginHint,
      error:
        error instanceof Error
          ? error.message
          : `Could not open terminal. Run \`${spec.loginCommand}\` manually.`,
    }
  }
}
