import React, { useEffect, useRef, useState } from "react"
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion"
import { Progress, type ProgressProps } from "@/shared/ui/progress"
import { cn } from "@/shared/lib/utils"

export const EASE_OUT = [0.22, 1, 0.36, 1] as const

export const SPRING_PILL = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
} as const

export const SPRING_GENTLE = {
  type: "spring",
  stiffness: 260,
  damping: 28,
  mass: 0.9,
} as const

function supportsIntersectionObserver(): boolean {
  return typeof window !== "undefined" && typeof window.IntersectionObserver === "function"
}

function useRevealOnce(ref: React.RefObject<Element | null>, offsetPx = 24): boolean {
  const canObserve = supportsIntersectionObserver()
  const [revealed, setRevealed] = useState(!canObserve)

  useEffect(() => {
    if (!canObserve || revealed) return
    const el = ref.current
    if (!el) return

    const checkPosition = () => {
      const rect = el.getBoundingClientRect()
      if (rect.top < window.innerHeight - offsetPx) {
        setRevealed(true)
        return true
      }
      return false
    }

    if (checkPosition()) return

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight - offsetPx) {
            setRevealed(true)
            observer.disconnect()
            return
          }
        }
      },
      { rootMargin: `0px 0px -${offsetPx}px 0px`, threshold: 0 },
    )
    observer.observe(el)

    const onScroll = () => {
      if (checkPosition()) {
        observer.disconnect()
        window.removeEventListener("scroll", onScroll)
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", onScroll)
    }
  }, [canObserve, revealed, ref, offsetPx])

  return revealed
}

function useSafeInView(ref: React.RefObject<Element | null>, threshold = 0.05): boolean {
  const canObserve = supportsIntersectionObserver()
  const [inView, setInView] = useState(!canObserve)

  useEffect(() => {
    if (!canObserve || inView) return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.top < window.innerHeight) {
      setInView(true)
      return
    }
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { threshold },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [canObserve, inView, ref, threshold])

  return inView
}

/**
 * Hairline scroll progress indicator pinned along the bottom edge of the
 * sticky navigation bar. Hidden cleanly when reduced motion is enabled.
 */
export function ScrollProgressBar({ isReducedMotion }: { isReducedMotion: boolean }) {
  const prefersReduced = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  })

  if (isReducedMotion || prefersReduced) {
    return null
  }

  return (
    <motion.div
      data-testid="scroll-progress-bar"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] origin-left bg-brand-500"
      style={{ scaleX }}
    />
  )
}

interface ScrollRevealProps {
  children: React.ReactNode
  className?: string
  delay?: number
  y?: number
  scale?: number
}

/**
 * Reveals content once when scrolled into view (or jumped past) with a crisp
 * upward settle. Falls back to static rendering under reduced motion or jsdom.
 */
export function ScrollReveal({
  children,
  className,
  delay = 0,
  y = 18,
  scale = 1,
}: ScrollRevealProps) {
  const prefersReduced = useReducedMotion()
  const canObserve = supportsIntersectionObserver()
  const ref = useRef<HTMLDivElement>(null)
  const revealed = useRevealOnce(ref, 24)

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y, scale }}
      animate={revealed ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y, scale }}
      transition={{ duration: 0.48, delay, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

interface StaggerGroupProps {
  children: React.ReactNode
  className?: string
  stagger?: number
  delayChildren?: number
}

const STAGGER_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 20, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.46, ease: EASE_OUT },
  },
}

/**
 * Parent container that reveals `StaggerItem` children sequentially as the
 * group enters the viewport or is scrolled past.
 */
export function StaggerGroup({
  children,
  className,
  stagger = 0.075,
  delayChildren = 0.04,
}: StaggerGroupProps) {
  const prefersReduced = useReducedMotion()
  const canObserve = supportsIntersectionObserver()
  const ref = useRef<HTMLDivElement>(null)
  const revealed = useRevealOnce(ref, 24)

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      ref={ref}
      initial="hidden"
      animate={revealed ? "visible" : "hidden"}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: stagger,
            delayChildren,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const prefersReduced = useReducedMotion()
  const canObserve = supportsIntersectionObserver()

  if (prefersReduced || !canObserve) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div variants={STAGGER_ITEM_VARIANTS} className={className}>
      {children}
    </motion.div>
  )
}

interface ScrollDepthFrameProps {
  children: React.ReactNode
  className?: string
  isReducedMotion: boolean
  variant?: "hero" | "section"
}

/**
 * Scroll-linked perspective/scale settle wrapper for major app window frames.
 * Flattens cleanly under reduced motion, jsdom, or narrow mobile viewports.
 */
export function ScrollDepthFrame({
  children,
  className,
  isReducedMotion,
  variant = "hero",
}: ScrollDepthFrameProps) {
  const prefersReduced = useReducedMotion()
  const containerRef = useRef<HTMLDivElement>(null)
  const [isWide, setIsWide] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
    return window.matchMedia("(min-width: 640px)").matches
  })

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mq = window.matchMedia("(min-width: 640px)")
    const sync = () => setIsWide(mq.matches)
    sync()
    mq.addEventListener?.("change", sync)
    return () => mq.removeEventListener?.("change", sync)
  }, [])

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: variant === "hero" ? ["start 92%", "center 52%"] : ["start 92%", "start 42%"],
  })
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.5,
  })

  const heroRotateX = useTransform(smoothProgress, [0, 1], ["5deg", "0deg"])
  const heroScale = useTransform(smoothProgress, [0, 1], [0.975, 1])
  const heroY = useTransform(smoothProgress, [0, 1], [16, 0])

  const sectionScale = useTransform(smoothProgress, [0, 1], [0.98, 1])
  const sectionY = useTransform(smoothProgress, [0, 1], [22, 0])
  const sectionOpacity = useTransform(smoothProgress, [0, 0.35, 1], [0.85, 1, 1])

  const disabled = isReducedMotion || prefersReduced || !supportsIntersectionObserver() || !isWide

  if (disabled) {
    return (
      <div ref={containerRef} className={className}>
        {children}
      </div>
    )
  }

  return (
    <div ref={containerRef} className={cn("[perspective:1200px]", className)}>
      <motion.div
        style={
          variant === "hero"
            ? {
                rotateX: heroRotateX,
                scale: heroScale,
                y: heroY,
                transformOrigin: "center bottom",
              }
            : {
                scale: sectionScale,
                y: sectionY,
                opacity: sectionOpacity,
                transformOrigin: "center top",
              }
        }
      >
        {children}
      </motion.div>
    </div>
  )
}

interface AnimatedNumberProps {
  value: number
  suffix?: string
  isReducedMotion?: boolean
  className?: string
}

/**
 * Counts up when scrolled into view and smoothly interpolates whenever `value`
 * updates interactively.
 */
export function AnimatedNumber({
  value,
  suffix = "",
  isReducedMotion = false,
  className,
}: AnimatedNumberProps) {
  const prefersReduced = useReducedMotion()
  const ref = useRef<HTMLSpanElement>(null)
  const canObserve = supportsIntersectionObserver()
  const inView = useSafeInView(ref, 0.25)
  const disabled = isReducedMotion || prefersReduced || !canObserve

  const motionVal = useMotionValue(disabled ? value : 0)
  const [display, setDisplay] = useState<number>(disabled ? value : 0)

  useEffect(() => {
    if (disabled) {
      motionVal.set(value)
      return
    }
    if (!inView) return
    const controls = animate(motionVal, value, {
      duration: 0.32,
      ease: EASE_OUT,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    })
    return () => controls.stop()
  }, [disabled, inView, motionVal, value])

  return (
    <span ref={ref} className={className}>
      {disabled ? value : display}
      {suffix}
    </span>
  )
}

/**
 * Wraps the shared `Progress` bar so it fills smoothly when scrolled into view
 * and transitions smoothly on interactive state changes.
 */
export function AnimatedProgress({
  value,
  isReducedMotion = false,
  barClassName,
  ...props
}: ProgressProps & { isReducedMotion?: boolean }) {
  const prefersReduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const canObserve = supportsIntersectionObserver()
  const inView = useSafeInView(ref, 0.05)
  const disabled = isReducedMotion || prefersReduced || !canObserve
  const visible = disabled || inView

  return (
    <Progress
      ref={ref}
      value={visible ? value : 0}
      barClassName={cn(!disabled && "duration-700 ease-out", barClassName)}
      {...props}
    />
  )
}
