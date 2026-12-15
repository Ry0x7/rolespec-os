import React, { useRef, useState } from "react"
import { SCENARIOS, type ScenarioId } from "../webgl/pipeline-data"
import type { PipelineHandle } from "../webgl/support"
import { useWebGLScene } from "./use-webgl-scene"

/**
 * Live 3D model of the background process. The stage list under the canvas is
 * real HTML that follows the animation, so the section still explains itself
 * with reduced motion, no WebGL, or a screen reader. The numbers are an
 * illustrative run, and the canvas says so.
 */
export function PipelineDemo({ isReducedMotion }: { isReducedMotion: boolean }) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("roles")
  const [activeStage, setActiveStage] = useState(0)
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const handleRef = useRef<PipelineHandle | null>(null)
  const scenarioRef = useRef(scenarioId)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0]

  const state = useWebGLScene(
    hostRef,
    canvasRef,
    (canvas) =>
      import("../webgl/pipeline-scene").then((m) =>
        m.mountPipeline(canvas, { still: isReducedMotion, scenario: scenarioRef.current, onStage: setActiveStage }),
      ),
    isReducedMotion,
    (handle) => {
      handleRef.current = handle
    },
  )

  function choose(id: ScenarioId) {
    scenarioRef.current = id
    setScenarioId(id)
    handleRef.current?.setScenario(id)
  }

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    let next: number | null = null
    if (event.key === "ArrowRight") next = (index + 1) % SCENARIOS.length
    else if (event.key === "ArrowLeft") next = (index - 1 + SCENARIOS.length) % SCENARIOS.length
    else if (event.key === "Home") next = 0
    else if (event.key === "End") next = SCENARIOS.length - 1
    if (next === null) return
    event.preventDefault()
    choose(SCENARIOS[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <section id="pipeline" aria-labelledby="pipeline-heading" data-webgl={state} className="mx-auto w-full max-w-5xl scroll-mt-20 px-4 py-16 sm:px-6">
      <div className="mb-8 text-center">
        <h2 id="pipeline-heading" className="text-balance text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
          Watch it work in the background.
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-pretty text-base" style={{ color: "var(--text-2)" }}>
          RoleSpec discovers, ranks and prepares while you do something else. Pick a scenario and follow a lead from the first search to your pipeline.
        </p>
      </div>

      <div className="mb-4 flex justify-center">
        <div className="tab-strip tab-strip--wrap justify-center" role="tablist" aria-label="Pipeline scenarios">
          {SCENARIOS.map((item, i) => (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`pipeline-tab-${item.id}`}
              aria-selected={item.id === scenarioId}
              aria-controls="pipeline-panel"
              tabIndex={item.id === scenarioId ? 0 : -1}
              onClick={() => choose(item.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className="tab-btn"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div id="pipeline-panel" role="tabpanel" aria-labelledby={`pipeline-tab-${scenarioId}`} className="stage3d">
        <div ref={hostRef} className="stage3d-view">
          <canvas key={isReducedMotion ? "still" : "live"} ref={canvasRef} aria-hidden="true" />
          <span className="stage3d-chip">Illustrative run</span>
          {state === "off" && <p className="stage3d-fallback">The 3D view needs WebGL. The five stages are listed below.</p>}
        </div>

        <p className="stage3d-blurb" aria-live="polite">
          {scenario.blurb}
        </p>

        <ol className="stage3d-stages">
          {scenario.stages.map((stage, i) => (
            <li key={stage.name} className={i === activeStage ? "is-active" : undefined} aria-current={i === activeStage ? "step" : undefined}>
              <span className="stage3d-index">{i + 1}</span>
              <strong>{stage.name}</strong>
              <span className="stage3d-caption">{stage.caption}</span>
              <em>{stage.stat}</em>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
