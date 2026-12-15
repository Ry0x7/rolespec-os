import { BufferGeometry, Color, Float32BufferAttribute, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2 } from "three"
import { createRenderer, currentTheme, fit, runLoop, watchTheme } from "./runtime"
import type { MountOptions, SceneHandle } from "./support"

/**
 * Hero backdrop: a field of points rolling in slow waves, rippled by the
 * pointer. Everything moves in the vertex shader, so the CPU does no per-frame
 * work. The page masks the centre so the headline stays fully legible.
 */

const COLS = 110
const ROWS = 46

const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uPx;
  attribute float aSeed;
  varying float vFade;
  void main() {
    vec3 p = position;
    float wave = sin(p.x * 0.32 + uTime * 0.55) * 0.55
               + sin(p.z * 0.42 - uTime * 0.45) * 0.55
               + sin((p.x + p.z) * 0.18 + uTime * 0.3) * 0.7;
    float d = distance(p.xz, uPointer);
    wave += exp(-d * d * 0.07) * 1.3 * sin(uTime * 2.2 - d * 1.6);
    p.y = wave;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.4 + aSeed * 1.6) * uPx * (9.0 / -mv.z);
    vFade = smoothstep(26.0, 7.0, -mv.z);
  }
`

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vFade;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float disc = smoothstep(0.5, 0.15, d);
    gl_FragColor = vec4(uColor, disc * vFade * uOpacity);
  }
`

const PALETTE = {
  light: { color: new Color("#0071e3"), opacity: 0.55 },
  dark: { color: new Color("#2997ff"), opacity: 0.85 },
}

export function mountHeroField(canvas: HTMLCanvasElement, { still }: MountOptions): SceneHandle {
  const host = canvas.parentElement as HTMLElement
  const renderer = createRenderer(canvas, false)
  const scene = new Scene()
  const camera = new PerspectiveCamera(52, 1, 0.1, 60)
  camera.position.set(0, 3.4, 9)
  camera.lookAt(0, 0, -3)

  const positions = new Float32Array(COLS * ROWS * 3)
  const seeds = new Float32Array(COLS * ROWS)
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c
      // A touch of jitter breaks up the grid so it reads as dust, not a lattice.
      positions[i * 3] = (c / (COLS - 1) - 0.5) * 34 + (Math.random() - 0.5) * 0.25
      positions[i * 3 + 1] = 0
      positions[i * 3 + 2] = 4 - (r / (ROWS - 1)) * 26 + (Math.random() - 0.5) * 0.25
      seeds[i] = Math.random()
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.setAttribute("aSeed", new Float32BufferAttribute(seeds, 1))

  const uniforms = {
    uTime: { value: 0 },
    uPointer: { value: new Vector2(0, -4) },
    uPx: { value: 1 },
    uColor: { value: new Color() },
    uOpacity: { value: 1 },
  }
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  scene.add(points)

  const render = () => renderer.render(scene, camera)
  const applyTheme = () => {
    const palette = PALETTE[currentTheme()]
    uniforms.uColor.value.copy(palette.color)
    uniforms.uOpacity.value = palette.opacity
    if (still) render()
  }
  const resize = () => {
    fit(renderer, camera, host)
    uniforms.uPx.value = renderer.getPixelRatio() * 2.2
    if (still) render()
  }

  const target = new Vector2(0, -4)
  const onPointer = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5
    target.set(nx * 22, -4 + ny * 10)
  }

  applyTheme()
  resize()
  const stopTheme = watchTheme(applyTheme)
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  let stopLoop = () => {}
  if (still) {
    uniforms.uTime.value = 7
    render()
  } else {
    window.addEventListener("pointermove", onPointer, { passive: true })
    // The field is background: 30 fps is indistinguishable here and halves the GPU cost.
    stopLoop = runLoop(
      host,
      (time) => {
        uniforms.uTime.value = time
        uniforms.uPointer.value.lerp(target, 0.08)
        render()
      },
      30,
    )
  }

  return {
    dispose() {
      stopLoop()
      stopTheme()
      observer.disconnect()
      window.removeEventListener("pointermove", onPointer)
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
