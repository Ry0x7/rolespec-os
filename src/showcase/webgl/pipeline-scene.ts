import {
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  BufferGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three"
import { SCENARIOS, STAGE_COUNT, gateSpeedFactor, type Scenario, type ScenarioId } from "./pipeline-data"
import { createRenderer, fit, runLoop } from "./runtime"
import type { MountOptions, PipelineHandle } from "./support"

/**
 * The background process as a 3D scene. Leads (instanced boxes) flow along a
 * path through five stations: Discover, Rank, Tailor, Review, Track. The whole
 * scene is driven by one CPU update per frame over ~150 instances, with basic
 * unlit materials, so it stays cheap on integrated GPUs.
 */

export interface PipelineMountOptions extends MountOptions {
  scenario: ScenarioId
  onStage: (index: number) => void
}

const TAU = Math.PI * 2
const LEADS = 150
const BASE_SPEED = 0.05 // fraction of the path per second
const PATH_HALF_WIDTH = 7.6
const FOV = 36
const STATION_U = [0.1, 0.3, 0.5, 0.7, 0.9]
const RANK_U = STATION_U[1]
const RANK_DROP_END = RANK_U + 0.12
const GATE_START = 0.6
const GATE_END = STATION_U[3]
const STALL_DWELL = 2.2 // seconds a stalled lead waits at the gate before the run drops it
const REVIEW_PERIOD = 6.5
const REVIEW_OPEN = 1.5

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const GREY = new Color("#8e8e93")
const AMBER = new Color("#ff9f0a")
const GREEN = new Color("#30d158")
const CYAN = new Color("#64d2ff")
const WHITE = new Color("#ffffff")
const BLUE = new Color("#2997ff")
const TEAL = new Color("#5ac8fa")
const RING_IDLE = new Color("#4a4a50")

export function mountPipeline(canvas: HTMLCanvasElement, options: PipelineMountOptions): PipelineHandle {
  const host = canvas.parentElement as HTMLElement
  const renderer = createRenderer(canvas, true)
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100)
  const disposables: Array<{ dispose: () => void }> = []
  const track = <T extends { dispose: () => void }>(item: T) => {
    disposables.push(item)
    return item
  }

  let scenario: Scenario = SCENARIOS.find((s) => s.id === options.scenario) ?? SCENARIOS[0]
  const accentOf = (s: Scenario) => (s.id === "clients" ? TEAL : BLUE)

  // ---- Path -----------------------------------------------------------------
  const curve = new CatmullRomCurve3([
    new Vector3(-PATH_HALF_WIDTH, 0, 0.3),
    new Vector3(-4.4, 0.35, -0.6),
    new Vector3(-1.5, -0.25, 0.4),
    new Vector3(1.5, 0.3, -0.45),
    new Vector3(4.4, -0.15, 0.35),
    new Vector3(PATH_HALF_WIDTH, 0, 0),
  ])
  const LUT_STEPS = 400
  const lut = curve.getSpacedPoints(LUT_STEPS)
  const sample = (u: number, out: Vector3) => {
    const f = Math.min(Math.max(u, 0), 0.9999) * LUT_STEPS
    const i = Math.floor(f)
    return out.lerpVectors(lut[i], lut[i + 1], f - i)
  }

  const trackMaterial = track(new MeshBasicMaterial({ color: 0x3a3a3f }))
  const trackGeometry = track(new TubeGeometry(curve, 240, 0.014, 6, false))
  scene.add(new Mesh(trackGeometry, trackMaterial))
  const haloMaterial = track(new MeshBasicMaterial({ color: 0x2997ff, transparent: true, opacity: 0.07 }))
  const haloGeometry = track(new TubeGeometry(curve, 120, 0.12, 8, false))
  scene.add(new Mesh(haloGeometry, haloMaterial))

  // ---- Stations ---------------------------------------------------------------
  const ringGeometry = track(new TorusGeometry(1.05, 0.028, 10, 72))
  const outerGeometry = track(new TorusGeometry(1.4, 0.01, 6, 72))
  const outerMaterial = track(new MeshBasicMaterial({ color: 0x6e6e73, transparent: true, opacity: 0.2 }))
  const barGeometry = track(new BoxGeometry(0.16, 1, 0.16).translate(0, 0.5, 0))
  const sphereGeometry = track(new SphereGeometry(1, 14, 14))
  const pageGeometry = track(new PlaneGeometry(0.62, 0.8))
  const scanGeometry = track(new BoxGeometry(0.7, 0.025, 0.02))
  const postGeometry = track(new CylinderGeometry(0.03, 0.03, 1.5, 8))
  const colourMaterial = (color: Color | number, opacity = 1) => track(new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: DoubleSide }))

  const ringMaterials: MeshBasicMaterial[] = []
  const stations: Group[] = []
  const zAxis = new Vector3(0, 0, 1)
  const tangent = new Vector3()
  const origin = new Vector3()

  for (let k = 0; k < STAGE_COUNT; k++) {
    const group = new Group()
    sample(STATION_U[k], origin)
    group.position.copy(origin)
    curve.getTangentAt(STATION_U[k], tangent)
    group.quaternion.copy(new Quaternion().setFromUnitVectors(zAxis, tangent.normalize()))
    const ringMaterial = track(new MeshBasicMaterial({ color: RING_IDLE, transparent: true, opacity: 0.4 }))
    ringMaterials.push(ringMaterial)
    group.add(new Mesh(ringGeometry, ringMaterial))
    group.add(new Mesh(outerGeometry, outerMaterial))
    scene.add(group)
    stations.push(group)
  }

  // Discover: one dot per source, orbiting the gate.
  const orbit = new Group()
  const orbitMaterial = colourMaterial(BLUE)
  for (let i = 0; i < 5; i++) {
    const dot = new Mesh(sphereGeometry, orbitMaterial)
    const a = (i / 5) * TAU
    dot.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0)
    dot.scale.setScalar(0.075)
    orbit.add(dot)
  }
  stations[0].add(orbit)

  // Rank: three live score bars (Skills, Evidence, Logistics).
  const bars: Mesh[] = []
  const barColors = [BLUE, CYAN, GREY]
  for (let i = 0; i < 3; i++) {
    const bar = new Mesh(barGeometry, colourMaterial(barColors[i]))
    bar.position.set((i - 1) * 0.36, -0.45, 0)
    bars.push(bar)
    stations[1].add(bar)
  }

  // Tailor: a stack of pages with an ATS scan line sweeping across them.
  const pages = new Group()
  const pageOpacity = [0.16, 0.3, 0.55]
  pageOpacity.forEach((opacity, i) => {
    const page = new Mesh(pageGeometry, colourMaterial(WHITE, opacity))
    page.position.z = (i - 1) * 0.2
    pages.add(page)
  })
  const scan = new Mesh(scanGeometry, colourMaterial(CYAN))
  scan.position.z = 0.3
  stations[2].add(pages, scan)

  // Review: the gate. Two posts and an indicator that is amber while it waits.
  const indicatorMaterial = track(new MeshBasicMaterial({ color: AMBER }))
  const indicator = new Mesh(sphereGeometry, indicatorMaterial)
  indicator.scale.setScalar(0.17)
  const postMaterial = colourMaterial(0x6e6e73)
  const postLeft = new Mesh(postGeometry, postMaterial)
  postLeft.position.set(-0.62, 0, 0)
  const postRight = new Mesh(postGeometry, postMaterial)
  postRight.position.set(0.62, 0, 0)
  stations[3].add(indicator, postLeft, postRight)

  // Track: three columns that fill as leads land on the pipeline.
  const columns: Mesh[] = []
  const columnColors = [GREY, BLUE, GREEN]
  for (let i = 0; i < 3; i++) {
    const column = new Mesh(barGeometry, colourMaterial(columnColors[i]))
    column.position.set((i - 1) * 0.36, -0.45, 0)
    columns.push(column)
    stations[4].add(column)
  }

  // ---- Leads ------------------------------------------------------------------
  const leadGeometry = track(new BoxGeometry(1, 1, 1))
  const leadMaterial = track(new MeshBasicMaterial({ color: 0xffffff }))
  const leads = new InstancedMesh(leadGeometry, leadMaterial, LEADS)
  leads.instanceMatrix.setUsage(DynamicDrawUsage)
  leads.frustumCulled = false
  scene.add(leads)
  disposables.push({ dispose: () => leads.dispose() })

  const u = new Float32Array(LEADS)
  const seed = new Float32Array(LEADS)
  const survives = new Uint8Array(LEADS)
  const stalled = new Uint8Array(LEADS)
  const dwell = new Float32Array(LEADS)
  const stallFall = new Float32Array(LEADS)

  const roll = (i: number) => {
    seed[i] = Math.random()
    survives[i] = i === 0 || Math.random() < scenario.survival ? 1 : 0
    stalled[i] = i !== 0 && survives[i] && Math.random() < scenario.stallRate ? 1 : 0
    dwell[i] = 0
    stallFall[i] = 0
  }
  const populate = () => {
    for (let i = 0; i < LEADS; i++) {
      roll(i)
      u[i] = i === 0 ? 0.04 : (i / LEADS) * 0.98
    }
  }

  // Ambient dust gives the empty space around the path some depth.
  const dustCount = 220
  const dustPositions = new Float32Array(dustCount * 3)
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 20
    dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 6
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2
  }
  const dustGeometry = track(new BufferGeometry())
  dustGeometry.setAttribute("position", new Float32BufferAttribute(dustPositions, 3))
  const dustMaterial = track(new PointsMaterial({ color: 0x6e6e73, size: 0.04, transparent: true, opacity: 0.5, depthWrite: false }))
  const dust = new Points(dustGeometry, dustMaterial)
  scene.add(dust)

  // ---- Per-frame state --------------------------------------------------------
  const dummy = new Object3D()
  const point = new Vector3()
  const tint = new Color()
  const dropTint = new Color()
  let mix = 1 // scene-wide fade used while switching scenarios
  let pending: Scenario | null = null
  let gateOpen = options.still
  let lastStage = -1
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }

  const applyScenario = () => {
    const accent = accentOf(scenario)
    orbitMaterial.color.copy(accent)
    ;(bars[0].material as MeshBasicMaterial).color.copy(accent)
    ;(columns[1].material as MeshBasicMaterial).color.copy(accent)
    haloMaterial.color.copy(accent)
    dropTint.copy(scenario.dropTone === "risky" ? AMBER : GREY)
    populate()
  }

  const place = (time: number) => {
    const accent = accentOf(scenario)
    for (let i = 0; i < LEADS; i++) {
      const p = u[i]
      const tracer = i === 0
      sample(p, point)

      // The crowd narrows as leads are ranked, tailored and approved.
      const spread = lerp(1, 0.14, smooth(0.22, 0.5, p))
      const angle = seed[i] * TAU + time * (0.25 + seed[i] * 0.4)
      point.y += Math.sin(angle) * spread * 0.55
      point.z += Math.cos(angle) * spread * 0.9

      const rankFall = survives[i] ? 0 : smooth(RANK_U, RANK_DROP_END, p)
      const fall = Math.max(rankFall, stallFall[i])
      point.y -= fall * 1.5

      const toDoc = smooth(0.42, 0.5, p)
      const toPacket = smooth(0.7, 0.76, p)
      const dot = tracer ? 0.15 : 0.085
      let sx = lerp(dot, 0.2, toDoc)
      let sy = lerp(dot, 0.27, toDoc)
      let sz = lerp(dot, 0.025, toDoc)
      sx = lerp(sx, 0.13, toPacket)
      sy = lerp(sy, 0.13, toPacket)
      sz = lerp(sz, 0.13, toPacket)
      const life = smooth(0, 0.04, p) * (1 - smooth(0.93, 1, p)) * (1 - fall) * mix
      dummy.position.copy(point)
      dummy.scale.set(sx * life, sy * life, sz * life)
      dummy.rotation.set(0, seed[i] * TAU + time * 0.5, 0)
      dummy.updateMatrix()
      leads.setMatrixAt(i, dummy.matrix)

      if (tracer) {
        tint.copy(WHITE)
      } else {
        tint.copy(GREY)
        const passedRank = smooth(RANK_U - 0.04, RANK_U + 0.04, p)
        tint.lerp(survives[i] ? accent : dropTint, passedRank)
        if (survives[i]) {
          tint.lerp(CYAN, smooth(0.44, 0.52, p) * 0.7)
          tint.lerp(GREEN, toPacket)
          if (stalled[i] && p >= GATE_START) tint.lerp(AMBER, smooth(GATE_START, GATE_START + 0.04, p) * (1 - toPacket))
        }
      }
      leads.setColorAt(i, tint)
    }
    leads.instanceMatrix.needsUpdate = true
    if (leads.instanceColor) leads.instanceColor.needsUpdate = true

    // Station activity follows the tracer lead.
    const tracerU = u[0]
    for (let k = 0; k < STAGE_COUNT; k++) {
      const active = 1 - smooth(0, 0.13, Math.abs(tracerU - STATION_U[k]))
      const material = ringMaterials[k]
      material.opacity = 0.3 + active * 0.7
      if (k === 3) {
        const open = scenario.gate === "policy" || gateOpen
        material.color.copy(RING_IDLE).lerp(open ? GREEN : AMBER, 0.35 + active * 0.65)
        indicatorMaterial.color.copy(open ? GREEN : AMBER)
        indicator.scale.setScalar(0.15 + (open ? 0.02 : 0.03 * (0.5 + 0.5 * Math.sin(time * 4))))
      } else {
        material.color.copy(RING_IDLE).lerp(accent, active)
      }
    }
    orbit.rotation.z = time * 0.6
    bars.forEach((bar, i) => {
      bar.scale.y = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(time * 1.7 + i * 2.1))
    })
    pages.rotation.y = Math.sin(time * 0.5) * 0.5
    scan.position.y = Math.sin(time * 1.4) * 0.38
    columns.forEach((column, i) => {
      column.scale.y = [0.4, 0.7, 0.5][i] * (1 + 0.06 * Math.sin(time * 1.1 + i))
    })

    const stage = Math.min(STAGE_COUNT - 1, Math.max(0, Math.round((tracerU - STATION_U[0]) / 0.2)))
    if (stage !== lastStage) {
      lastStage = stage
      options.onStage(stage)
    }
  }

  const advance = (time: number, dt: number) => {
    // Approval window: you click Approve now and then in Agent-assisted mode.
    gateOpen = scenario.gate === "policy" || time % REVIEW_PERIOD > REVIEW_PERIOD - REVIEW_OPEN

    // Fade out, swap scenario, fade back in.
    if (pending) {
      mix = Math.max(0, mix - dt / 0.25)
      if (mix === 0) {
        scenario = pending
        pending = null
        applyScenario()
      }
    } else if (mix < 1) {
      mix = Math.min(1, mix + dt / 0.35)
    }

    for (let i = 0; i < LEADS; i++) {
      let factor = 1
      if (survives[i] && u[i] >= GATE_START && u[i] < GATE_END) {
        factor = gateSpeedFactor(scenario.gate, gateOpen, !!stalled[i])
        if (stalled[i] && factor <= 0.001) {
          dwell[i] += dt
          if (dwell[i] > STALL_DWELL) stallFall[i] = Math.min(1, stallFall[i] + dt / 0.7)
        }
      }
      // Each lead drifts at a slightly different speed so the stream never moves in lockstep.
      u[i] += BASE_SPEED * (0.85 + seed[i] * 0.3) * factor * dt
      const dropped = (!survives[i] && u[i] >= RANK_DROP_END) || stallFall[i] >= 1
      if (u[i] >= 1 || dropped) {
        roll(i)
        u[i] = i === 0 ? 0 : 0.002
      }
    }
  }

  // ---- Camera, sizing, pointer --------------------------------------------------
  const resize = () => {
    const { width, height } = fit(renderer, camera, host)
    const halfFov = (FOV * Math.PI) / 360
    // Pull back on narrow screens so both ends of the path stay in frame.
    camera.userData.distance = Math.max(13, (PATH_HALF_WIDTH + 1.7) / (Math.tan(halfFov) * (width / height)))
    placeCamera()
    if (options.still) renderOnce()
  }
  const placeCamera = () => {
    const distance = (camera.userData.distance as number) ?? 14
    const yaw = pointer.x * 0.22
    camera.position.set(Math.sin(yaw) * distance, 2.3 + pointer.y * 0.5, Math.cos(yaw) * distance)
    camera.lookAt(0, 0, 0)
  }
  const renderOnce = () => {
    place(6.2)
    renderer.render(scene, camera)
  }
  const onPointer = (event: PointerEvent) => {
    const rect = host.getBoundingClientRect()
    pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * -2
  }

  applyScenario()
  if (options.still) u[0] = 0.5
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(host)

  let stopLoop = () => {}
  if (options.still) {
    // Reduced motion: one representative frame, mid-run, with the gate approved.
    renderOnce()
  } else {
    host.addEventListener("pointermove", onPointer, { passive: true })
    stopLoop = runLoop(host, (time, dt) => {
      pointer.x += (pointer.tx - pointer.x) * 0.05
      pointer.y += (pointer.ty - pointer.y) * 0.05
      placeCamera()
      advance(time, dt)
      dust.rotation.y = time * 0.02
      place(time)
      renderer.render(scene, camera)
    })
  }

  return {
    setScenario(id) {
      const next = SCENARIOS.find((s) => s.id === id)
      if (!next || next === scenario) return
      if (options.still) {
        scenario = next
        applyScenario()
        u[0] = 0.5
        renderOnce()
      } else {
        pending = next
      }
    },
    dispose() {
      stopLoop()
      observer.disconnect()
      host.removeEventListener("pointermove", onPointer)
      disposables.forEach((item) => item.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
