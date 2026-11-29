import { describe, expect, test } from "vitest"
import { renderTemplate } from "./render"

describe("renderTemplate", () => {
  test("substitutes values", () => {
    expect(renderTemplate("Review {{ path }} now.", { path: "src/auth.ts" })).toBe(
      "Review src/auth.ts now.\n",
    )
  })

  test("default filter fills empty values", () => {
    expect(renderTemplate('Review {{ path | default:"the changes" }}.', {})).toBe(
      "Review the changes.\n",
    )
  })

  test("default filter accepts single quotes and bare words", () => {
    expect(renderTemplate("{{ a | default:'x' }} {{ b | default:y }}", {})).toBe(
      "x y\n",
    )
  })

  test("checkbox renders yes/empty", () => {
    expect(renderTemplate("Include {{ tests }}.", { tests: true })).toBe(
      "Include yes.\n",
    )
    expect(renderTemplate("Include {{ tests }}.", { tests: false })).toBe(
      "Include .\n",
    )
  })

  test("join filter joins checkbox groups", () => {
    expect(renderTemplate("Verify {{ scope | join:', ' }}.", { scope: ["tests", "docs"] })).toBe(
      "Verify tests, docs.\n",
    )
    expect(renderTemplate("Verify {{ scope | join:', ' }}.", { scope: [] })).toBe(
      "Verify .\n",
    )
  })

  test("drops lines where every placeholder is empty (incl. block quotes)", () => {
    const body = "Header.\n> {{ notes }}\nFooter {{ a | default:\"x\" }}."
    expect(renderTemplate(body, {})).toBe("Header.\nFooter x.\n")
    expect(renderTemplate(body, { notes: "check errors" })).toBe(
      "Header.\n> check errors\nFooter x.\n",
    )
  })

  test("keeps lines mixing static text with empty placeholders", () => {
    expect(renderTemplate("Target: {{ path }} (see docs)", {})).toBe(
      "Target:  (see docs)\n",
    )
  })

  test("unknown fields render empty", () => {
    expect(renderTemplate("{{ nope | default:\"d\" }}", {})).toBe("d\n")
  })
})
