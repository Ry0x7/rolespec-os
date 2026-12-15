import { WebGLRenderer, type PerspectiveCamera } from "three"

/** Pixel-ratio ceiling. Past 1.5 the extra pixels cost battery and add no visible detail here. */
export const MAX_DPR = 1.5

export function createRenderer(canvas: HTMLCanvasElement, antialias: boolean) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias, powerPreference: "low-power" })
  renderer.setClearColor(0x000000, 0)
  return renderer
}

/** Size the drawing buffer to the host element and keep the camera aspect in step. */
export function fit(renderer: WebGLRenderer, camera: PerspectiveCamera, host: HTMLElement) {
  const width = Math.max(1, host.clientWidth)
  const height = Math.max(1, host.clientHeight)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR))
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  return { width, height }
}

/**
 * Frame loop that only spends GPU time when someone can see it: it stops while
 * the tab is hidden or the host is scrolled out of view, and can be capped to a
 * lower frame rate. Returns a stop function that releases every listener.
 */
export function runLoop(host: HTMLElement, frame: (time: number, dt: number) => void, fps = 60) {
  const minStep = 1000 / fps - 2
  let raf = 0
  let last = 0
  let elapsed = 0
  let visible = true

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    if (last && now - last < minStep) return
    // Clamp dt so a long pause (tab switch) never makes the scene jump.
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0
    last = now
    elapsed += dt
    frame(elapsed, dt)
  }
  const start = () => {
    if (raf || document.hidden || !visible) return
    last = 0
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    cancelAnimationFrame(raf)
    raf = 0
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) start()
    else stop()
  })
  observer.observe(host)
  const onVisibility = () => (document.hidden ? stop() : start())
  document.addEventListener("visibilitychange", onVisibility)
  start()

  return () => {
    stop()
    observer.disconnect()
    document.removeEventListener("visibilitychange", onVisibility)
  }
}

export function currentTheme(): "light" | "dark" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"
}

/** Calls back whenever the page theme attribute changes. */
export function watchTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] })
  return () => observer.disconnect()
}
