import { describe, expect, test } from "vitest"
import { parseTemplate, splitFrontmatter } from "./templates"

const valid = `---
name: Code review
description: Review code for bugs
preview: false
fields:
  - id: focus
    type: select
    default: bugs
    options:
      - { title: Bugs, value: bugs }
      - { title: Security, value: security }
  - id: scope
    type: checkboxes
    options:
      - { title: Tests, value: tests, default: true }
  - id: notes
    type: textarea
  - id: path
    type: text
---

Review {{ path | default:"the current changes" }} with focus on {{ focus }}.
Also verify: {{ scope | join:", " }}.
Notes:
> {{ notes }}
`

describe("splitFrontmatter", () => {
  test("splits frontmatter and body", () => {
    const { frontmatter, body } = splitFrontmatter(valid)
    expect(frontmatter).toContain("name: Code review")
    expect(body).toContain("Review {{ path")
  })

  test("returns body unchanged without frontmatter", () => {
    const { frontmatter, body } = splitFrontmatter("just a body")
    expect(frontmatter).toBeUndefined()
    expect(body).toBe("just a body")
  })
})

describe("parseTemplate", () => {
  test("parses a valid template", () => {
    const result = parseTemplate("/t/review.md", valid, "review")
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.template.name).toBe("Code review")
    expect(result.template.preview).toBe(false)
    expect(result.template.fields).toHaveLength(4)
    expect(result.template.fields[0].default).toBe("bugs")
    expect(result.template.fields[1].options?.[0].default).toBe(true)
  })

  test("rejects missing name", () => {
    const result = parseTemplate("/t/x.md", "---\nfields: []\n---\nbody", "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('"name" is required')
  })

  test("rejects invalid YAML", () => {
    const result = parseTemplate("/t/x.md", "---\n: [[broken\n---\nbody", "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain("invalid YAML frontmatter")
  })

  test("rejects unknown field type", () => {
    const source = `---
name: X
fields:
  - id: a
    type: slider
---
body`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('unknown type "slider"')
  })

  test("rejects select without options", () => {
    const source = `---
name: X
fields:
  - id: a
    type: select
---
body`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('"options" must not be empty')
  })

  test("rejects default that is not a listed option", () => {
    const source = `---
name: X
fields:
  - id: a
    type: radio
    default: nope
    options:
      - { title: A, value: a }
---
body`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('default "nope" is not a listed option')
  })

  test("rejects duplicate field ids", () => {
    const source = `---
name: X
fields:
  - id: a
    type: text
  - id: a
    type: text
---
body`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('duplicate id "a"')
  })

  test("rejects unsupported body constructs (would render as raw code)", () => {
    const source = `---
name: X
fields:
  - id: strict
    type: checkbox
---
{{ strict == "yes" ? "" : "" }}Be direct.`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('unsupported placeholder construct')
  })

  test("rejects constructs the scanner cannot match (braces inside filter arg)", () => {
    const source = `---
name: X
fields:
  - id: a
    type: text
---
{{ a | default:"{x}" }}`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('unbalanced or unsupported')
  })

  test("rejects unbalanced braces (unterminated placeholder)", () => {
    const source = `---
name: X
fields:
  - id: a
    type: text
---
Hello {{ a`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.join(" ")).toContain('unbalanced or unsupported')
  })

  test("accepts bodies with valid placeholders and filters", () => {
    const source = `---
name: X
fields:
  - id: a
    type: text
---
{{ a }} {{ a | default:"x" }} {{ a | join:", " }}`
    const result = parseTemplate("/t/x.md", source, "x")
    expect(result.ok).toBe(true)
  })
})
