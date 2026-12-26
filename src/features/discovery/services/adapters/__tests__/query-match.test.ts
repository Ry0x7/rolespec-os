// @vitest-environment node
import { describe, expect, it } from "vitest"

import { buildQueryMatcher, matchesQuery, queryTokens } from "../query-match"

describe("query-match whole-token boundary matching", () => {
  it("never matches short technical tokens as substrings inside unrelated words", () => {
    expect(matchesQuery({ role: "Go Developer" }, ["Good Engineer"])).toBe(false)
    expect(matchesQuery({ role: "Go Developer" }, ["Google Cloud Manager"])).toBe(false)
    expect(matchesQuery({ role: "Go Developer" }, ["Senior Go Backend Developer"])).toBe(true)

    expect(matchesQuery({ role: "AI Engineer" }, ["Email Marketing Specialist"])).toBe(false)
    expect(matchesQuery({ role: "AI Engineer" }, ["Retail Operations Lead"])).toBe(false)
    expect(matchesQuery({ role: "AI Engineer" }, ["AI/ML Research Engineer"])).toBe(true)

    expect(matchesQuery({ role: "UI Designer" }, ["Build Systems Engineer"])).toBe(false)
    expect(matchesQuery({ role: "UI Designer" }, ["Senior UI/UX Designer"])).toBe(true)

    expect(matchesQuery({ role: "QA Engineer" }, ["Square Payments Analyst"])).toBe(false)
    expect(matchesQuery({ role: "QA Engineer" }, ["QA Automation Engineer"])).toBe(true)
  })

  it("preserves technical tokens like c++, c#, node.js, next.js, .net, and full-stack/fullstack", () => {
    expect(matchesQuery({ role: "C++ Engineer" }, ["Senior C++ Graphics Engineer"])).toBe(true)
    expect(matchesQuery({ role: "C++ Engineer" }, ["C# Backend Engineer"])).toBe(false)

    expect(matchesQuery({ role: "C# Developer" }, ["C# / .NET Developer"])).toBe(true)
    expect(matchesQuery({ role: ".NET Developer" }, ["Senior ASP.NET Developer"])).toBe(true)

    expect(matchesQuery({ role: "Node.js Developer" }, ["Senior NodeJS Backend Engineer"])).toBe(true)
    expect(matchesQuery({ role: "Next.js Developer" }, ["NextJS Full-Stack Developer"])).toBe(true)
    expect(matchesQuery({ role: "Next.js Developer" }, ["Join our next great adventure"])).toBe(false)

    expect(matchesQuery({ role: "Full-Stack Developer" }, ["Fullstack Software Engineer"])).toBe(true)
    expect(matchesQuery({ role: "Fullstack Engineer" }, ["Full Stack Web Developer"])).toBe(true)
    expect(matchesQuery({ role: "Front-End Engineer" }, ["Frontend Developer"])).toBe(true)
  })
})

describe("query-match stopword, seniority, and role-primary rules", () => {
  it("strips stopwords and standalone seniority words so Senior Frontend Engineer never matches Senior Accountant", () => {
    const query = { role: "Senior Frontend Engineer", keywords: ["React", "TypeScript"] }

    expect(queryTokens(query)).not.toContain("senior")
    expect(matchesQuery(query, ["Senior Accountant"])).toBe(false)
    expect(matchesQuery(query, ["Lead Recruiter"])).toBe(false)
    expect(matchesQuery({ role: "Head of Design" }, ["Office Manager"])).toBe(false)
    expect(matchesQuery({ role: "Head of Design" }, ["VP of Sales"])).toBe(false)
    expect(matchesQuery({ role: "Head of Design" }, ["Product Design Lead"])).toBe(true)
  })

  it("rejects unrelated disciplines that only share a generic role noun", () => {
    const query = { role: "Frontend Engineer", keywords: ["React", "TypeScript"] }

    expect(matchesQuery(query, ["Mechanical Engineer"])).toBe(false)
    expect(matchesQuery(query, ["Sales Engineer"])).toBe(false)
    expect(matchesQuery(query, ["Staff Engineer"])).toBe(false)
    expect(matchesQuery(query, ["Data Engineer"])).toBe(false)
    expect(matchesQuery(query, ["Frontend Developer"])).toBe(true)
    expect(matchesQuery(query, ["Frontend Engineer - Italy"])).toBe(true)
  })

  it("allows keyword + compatible role-family noun in title, but rejects unrelated titles carrying an optional keyword", () => {
    const query = { role: "Frontend Engineer", keywords: ["React", "SQL", "English"] }

    // Title has keyword "react" AND compatible engineering noun "developer".
    expect(matchesQuery(query, ["React Developer"])).toBe(true)
    expect(matchesQuery(query, ["Senior React Full-stack Developer"])).toBe(true)

    // Unrelated title carrying an optional keyword in tags is rejected.
    expect(matchesQuery(query, ["Account Executive", "React", "SQL"])).toBe(false)
    expect(matchesQuery(query, ["Customer Support Representative", "English"])).toBe(false)
    // Optional keyword only in tags (not title) does not pull in an unrelated engineering role.
    expect(matchesQuery(query, ["Backend Engineer", "English"])).toBe(false)
  })

  it("still matches broad single-word generic or level queries cleanly", () => {
    expect(matchesQuery({ role: "Engineer" }, ["PH - Cloud Engineer"])).toBe(true)
    expect(matchesQuery({ role: "Engineer" }, ["PH - Data Strategy Consultant"])).toBe(false)
    expect(matchesQuery({ role: "Associate" }, ["Business Development Associate"])).toBe(true)
    expect(matchesQuery({ role: "Bookkeeper" }, ["Part-Time Bookkeeper & Job Costing Assistant"])).toBe(true)
    expect(matchesQuery({ role: "Video Editor" }, ["Video Editor (Freelance)"])).toBe(true)
  })

  it("returns false for empty queries or blank fields", () => {
    expect(buildQueryMatcher({ role: "   " }).allTokens).toEqual([])
    expect(matchesQuery({ role: "   " }, ["Frontend Engineer"])).toBe(false)
    expect(matchesQuery({ role: "Frontend Engineer" }, [undefined, ""])).toBe(false)
  })
})
