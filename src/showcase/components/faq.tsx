import React from "react"
import { ChevronDown } from "lucide-react"
import { FAQ } from "../seo-content"

/**
 * Plain `<details>` disclosures: keyboard and screen-reader accessible with zero
 * JS overhead. Questions and answers match the FAQPage JSON-LD in `index.html`.
 */
export function Faq() {
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-16 border-t border-border/70 py-20"
      style={{ background: "var(--surface)" }}
    >
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <h2
          id="faq-heading"
          className="text-balance text-center text-3xl font-semibold tracking-[-0.025em] text-foreground sm:text-4xl"
        >
          Questions, answered.
        </h2>

        <div className="mt-10 border-t border-border">
          {FAQ.map((item) => (
            <details key={item.q} className="faq-item">
              <summary className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
                <span>{item.q}</span>
                <ChevronDown className="faq-chevron h-4 w-4" aria-hidden="true" />
              </summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
