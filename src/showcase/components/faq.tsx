import React from "react"
import { FAQ } from "../seo-content"

/**
 * Plain <details> disclosures: keyboard and screen-reader friendly with no JS.
 * The answers match the FAQPage structured data in the page head, which search
 * engines require to be visible on the page.
 */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 py-16 sm:px-6">
      <h2 id="faq-heading" className="text-balance text-center text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
        Questions, answered.
      </h2>
      <div className="mt-10">
        {FAQ.map((item) => (
          <details key={item.q} className="faq-item">
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
