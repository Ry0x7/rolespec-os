/**
 * Cheap WebGL probe that never touches three.js, so a browser without WebGL
 * (or a locked-down one) skips downloading the 3D chunk entirely.
 */
let cached: boolean | undefined

export function webglAvailable(): boolean {
  if (cached !== undefined) return cached
  try {
    const canvas = document.createElement("canvas")
    const gl = (canvas.getContext("webgl2") ?? canvas.getContext("webgl")) as WebGLRenderingContext | null
    cached = !!gl
    // Hand the probe context straight back so it never counts against the page's context limit.
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
  } catch {
    cached = false
  }
  return cached
}

/** What a scene module returns to the page. */
export interface SceneHandle {
  dispose: () => void
}

export interface PipelineHandle extends SceneHandle {
  setScenario: (id: string) => void
}

export interface MountOptions {
  /** Render one still frame and never animate. */
  still: boolean
}
