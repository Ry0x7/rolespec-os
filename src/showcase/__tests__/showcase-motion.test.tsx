import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { ShowcaseApp } from "../index"
import { Faq } from "../components/faq"
import { FAQ } from "../seo-content"

function mockMatchMedia(reduced: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches:
        query === "(prefers-reduced-motion: reduce)"
          ? reduced
          : query === "(prefers-color-scheme: dark)"
            ? true
            : query === "(min-width: 640px)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

beforeEach(() => {
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("data-theme")
})

afterEach(() => {
  cleanup()
  document.body.innerHTML = ""
})

describe("ShowcaseApp motion preferences and SEO shell regression", () => {
  it("keeps hero entrance and scroll progress active even when #seo-shell exists in the DOM", () => {
    mockMatchMedia(false)
    localStorage.setItem("rolespec-motion", "full")
    const shell = document.createElement("div")
    shell.id = "seo-shell"
    document.body.appendChild(shell)

    render(<ShowcaseApp />)

    expect(document.documentElement.classList.contains("motion-full")).toBe(true)
    expect(document.documentElement.classList.contains("reduce-motion")).toBe(false)
    expect(screen.getByTestId("scroll-progress-bar")).toBeTruthy()

    const heroHeading = document.getElementById("hero-heading")
    expect(heroHeading).toBeTruthy()
    // Hero entrance must not be skipped via `initial={false}` when #seo-shell is present.
    // framer-motion 15 renders a starting opacity of 0 as 0.001 so browsers count it as painted.
    expect(heroHeading?.style.opacity).toBe("0.001")
  })

  it("omits scroll progress bar and sets html.reduce-motion when reduced motion is enabled", () => {
    mockMatchMedia(true)
    localStorage.setItem("rolespec-motion", "reduced")

    render(<ShowcaseApp />)

    expect(document.documentElement.classList.contains("reduce-motion")).toBe(true)
    expect(screen.queryByTestId("scroll-progress-bar")).toBeNull()

    for (const id of ["pipeline", "features", "beyond", "models", "quickstart", "faq"]) {
      const section = document.getElementById(id)
      expect(section).toBeTruthy()
      expect(section?.style.opacity).not.toBe("0")
    }
  })
})

describe("Faq accordion", () => {
  it("toggles aria-expanded and reveals answer content on click", () => {
    render(<Faq isReducedMotion={true} />)

    const first = FAQ[0]
    const trigger = screen.getByRole("button", { name: first.q })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByText(first.a)).toBeNull()

    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByText(first.a)).toBeTruthy()

    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByText(first.a)).toBeNull()
  })

  it("toggles aria-expanded cleanly when animations are enabled", () => {
    render(<Faq isReducedMotion={false} />)

    const first = FAQ[0]
    const trigger = screen.getByRole("button", { name: first.q })
    expect(trigger.getAttribute("aria-expanded")).toBe("false")

    fireEvent.click(trigger)
    expect(trigger.getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByText(first.a)).toBeTruthy()
  })
})
