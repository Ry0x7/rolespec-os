import React, { useRef } from "react"
import { useWebGLScene } from "./use-webgl-scene"

/** Decorative WebGL backdrop for the hero. Hidden from assistive tech; the page reads fine without it. */
export function HeroField({ still }: { still: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const state = useWebGLScene(hostRef, canvasRef, (canvas) => import("../webgl/hero-field").then((m) => m.mountHeroField(canvas, { still })), still)

  return (
    <div ref={hostRef} className="hero-field" data-webgl={state} aria-hidden="true">
      <canvas key={still ? "still" : "live"} ref={canvasRef} />
    </div>
  )
}
