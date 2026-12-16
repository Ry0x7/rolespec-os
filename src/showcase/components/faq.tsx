import React, { useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ChevronDown } from "lucide-react"
import { FAQ } from "../seo-content"
import { EASE_OUT, ScrollReveal, StaggerGroup, StaggerItem } from "./motion-primitives"

/**
 * Accessible animated FAQ disclosures. Questions and answers match the
 * FAQPage JSON-LD in `index.html`.
 */
export function Faq({ isReducedMotion = false }: { isReducedMotion?: boolean }) {
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({})

  const toggle = (question: string) => {
    setOpenItems((prev) => ({
      ...prev,
      [question]: !prev[question],
    }))
  }

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-16 border-t border-border/70 py-20"
      style={{ background: "var(--surface)" }}
    >
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <ScrollReveal>
          <h2
            id="faq-heading"
            className="text-balance text-center text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
          >
            Questions, answered.
          </h2>
        </ScrollReveal>

        <StaggerGroup stagger={0.045} className="mt-10 border-t border-border">
          {FAQ.map((item, idx) => {
            const open = Boolean(openItems[item.q])
            const triggerId = `faq-trigger-${idx}`
            const panelId = `faq-panel-${idx}`

            return (
              <StaggerItem key={item.q}>
                <div className="faq-item" data-open={open ? "true" : "false"}>
                  <button
                    type="button"
                    id={triggerId}
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => toggle(item.q)}
                    className="faq-item-trigger rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className="faq-chevron h-4 w-4" aria-hidden="true" />
                  </button>
                  {isReducedMotion ? (
                    open ? (
                      <div id={panelId} role="region" aria-labelledby={triggerId}>
                        <p className="faq-item-answer">{item.a}</p>
                      </div>
                    ) : null
                  ) : (
                    <AnimatePresence initial={false}>
                      {open ? (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={triggerId}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.24, ease: EASE_OUT }}
                          className="overflow-hidden"
                        >
                          <p className="faq-item-answer">{item.a}</p>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  )}
                </div>
              </StaggerItem>
            )
          })}
        </StaggerGroup>
      </div>
    </section>
  )
}
