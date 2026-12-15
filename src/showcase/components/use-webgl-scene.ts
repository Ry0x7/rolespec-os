import { useEffect, useState, type RefObject } from "react"
import { webglAvailable, type SceneHandle } from "../webgl/support"

export type WebGLState = "pending" | "on" | "off"

/**
 * Mounts a lazy WebGL scene into a canvas once its host nears the viewport.
 * Nothing three.js is downloaded until then, and not at all when WebGL is
 * unavailable. The scene is disposed on unmount or when `still` flips; give the
 * canvas a `key` that changes with `still`, because a canvas whose context was
 * released cannot be reused.
 */
export function useWebGLScene<H extends SceneHandle>(
  hostRef: RefObject<HTMLElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  start: (canvas: HTMLCanvasElement) => Promise<H>,
  still: boolean,
  onHandle?: (handle: H | null) => void,
): WebGLState {
  // The probe is cached and the page is client-rendered, so it is safe to ask up front.
  const [state, setState] = useState<WebGLState>(() => (webglAvailable() ? "pending" : "off"))

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas || !webglAvailable()) return

    let cancelled = false
    let handle: H | null = null
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        // Wait for an idle moment so the three.js chunk never competes with first paint.
        const run = () =>
          start(canvas)
            .then((next) => {
              if (cancelled) return next.dispose()
              handle = next
              onHandle?.(next)
              setState("on")
            })
            .catch(() => {
              if (!cancelled) setState("off")
            })
        if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 1500 })
        else window.setTimeout(run, 200)
      },
      { rootMargin: "300px" },
    )
    observer.observe(host)

    return () => {
      cancelled = true
      observer.disconnect()
      onHandle?.(null)
      handle?.dispose()
    }
    // `start` and `onHandle` are recreated every render; only `still` should restart the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still])

  return state
}
