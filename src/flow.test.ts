import { describe, expect, test } from "vitest"
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runFlow, DONE, type FlowUi } from "./flow"

const REVIEW_MD = `---
name: Code review
description: Review code for bugs
fields:
  - id: focus
    type: select
    default: bugs
    options:
      - { title: Bugs, value: bugs }
      - { title: Security, value: security }
  - id: path
    type: text
    placeholder: src/…
---

Review {{ path | default:"the current changes" }} with focus on {{ focus }}.
`

const BROKEN_MD = `---
name: Broken
fields:
  - id: focus
    type: slider
---
body
`

async function withProject(
  files: Record<string, string>,
  fn: (dir: string) => Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "tpl-test-"))
  const templates = join(root, ".opencode", "templates")
  await mkdir(templates, { recursive: true })
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(templates, name), content)
  }
  try {
    await fn(root)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

function fakeUi(answers: {
  select?: (title: string) => string | undefined
  prompt?: (title: string) => string | undefined
}): { ui: FlowUi; events: string[] } {
  const events: string[] = []
  return {
    events,
    ui: {
      select: ({ title, options }) => {
        events.push(`select:${title}`)
        const answer = answers.select?.(title)
        return Promise.resolve(answer)
      },
      prompt: ({ title }) => {
        events.push(`prompt:${title}`)
        return Promise.resolve(answers.prompt?.(title))
      },
      error: (message) => {
        events.push(`error:${message.split("\n")[0]}`)
        return Promise.resolve()
      },
      done: (message) => {
        events.push(`done:${message}`)
        return Promise.resolve()
      },
    },
  }
}

describe("runFlow", () => {
  test("picks a template, fills defaults, renders the prompt", async () => {
    await withProject({ "review.md": REVIEW_MD }, async (dir) => {
      const { ui } = fakeUi({
        select: (title) =>
          title === "Pick a template"
            ? "review"
            : title === "Preview — what next?"
              ? "submit"
              : "bugs", // form select: focus
        prompt: () => "src/auth.ts",
      })
      const result = await runFlow(ui, dir)
      expect(result?.template.name).toBe("Code review")
      expect(result?.prompt).toBe("Review src/auth.ts with focus on bugs.\n")
    })
  })

  test("preview: edit answers re-runs the form, then submit", async () => {
    await withProject({ "review.md": REVIEW_MD }, async (dir) => {
      let promptCalls = 0
      let previewCalls = 0
      const { ui } = fakeUi({
        select: (title) => {
          if (title === "Pick a template") return "review"
          if (title === "Preview — what next?") {
            return previewCalls++ === 0 ? "edit" : "submit"
          }
          return "security" // focus select
        },
        prompt: () => (promptCalls++ === 0 ? "first.ts" : "second.ts"),
      })
      const result = await runFlow(ui, dir)
      expect(result?.prompt).toBe("Review second.ts with focus on security.\n")
    })
  })

  test("preview: cancel aborts", async () => {
    await withProject({ "review.md": REVIEW_MD }, async (dir) => {
      const { ui } = fakeUi({
        select: (title) =>
          title === "Pick a template"
            ? "review"
            : title === "Preview — what next?"
              ? "cancel"
              : "bugs",
        prompt: () => "src/auth.ts",
      })
      expect(await runFlow(ui, dir)).toBeUndefined()
    })
  })

  test("preview: false sends without asking", async () => {
    const noPreview = REVIEW_MD.replace(
      "description: Review code for bugs\n",
      "description: Review code for bugs\npreview: false\n",
    )
    await withProject({ "review.md": noPreview }, async (dir) => {
      const { ui, events } = fakeUi({
        select: (title) => (title === "Pick a template" ? "review" : "bugs"),
        prompt: () => "src/auth.ts",
      })
      const result = await runFlow(ui, dir)
      expect(result?.prompt).toContain("Review src/auth.ts")
      expect(events.some((e) => e.startsWith("select:Preview"))).toBe(false)
    })
  })

  test("shows an error for invalid template files", async () => {
    await withProject({ "broken.md": BROKEN_MD }, async (dir) => {
      const { ui, events } = fakeUi({})
      const result = await runFlow(ui, dir)
      expect(result).toBeUndefined()
      expect(events.some((e) => e.startsWith("error:"))).toBe(true)
    })
  })

const AUDIT_MD = `---
name: Audit
preview: false
fields:
  - id: scope
    type: checkboxes
    options:
      - { title: Tests, value: tests, default: true }
      - { title: Docs, value: docs }
  - id: strict
    type: checkbox
    label: Strict mode
    checked: true
---

Audit {{ scope | join:", " }} (strict: {{ strict }}).
`

describe("checkbox fields", () => {
  test("checkboxes toggle via the Done entry; checkbox maps to boolean", async () => {
    await withProject({ "audit.md": AUDIT_MD }, async (dir) => {
      let scopeCalls = 0
      const { ui } = fakeUi({
        select: (title) => {
          if (title === "Pick a template") return "audit"
          if (title.startsWith("scope")) {
            // First pick adds "docs" (tests already default-selected), then finish.
            return scopeCalls++ === 0 ? "docs" : DONE
          }
          return "yes" // strict checkbox → true
        },
        prompt: () => undefined,
      })
      const result = await runFlow(ui, dir)
      expect(result?.prompt).toBe("Audit tests, docs (strict: yes).\n")
    })
  })
})

describe("repeat last", () => {
  const PLAN_MD = `---
name: Plan feature
fields:
  - id: name
    type: text
---

Plan the feature {{ name }}.
`

  test("repeat option reuses previous answers and skips the form", async () => {
    await withProject({ "plan.md": PLAN_MD }, async (dir) => {
      let promptCalls = 0
      const { ui } = fakeUi({
        select: (title) =>
          title === "Pick a template"
            ? "__prompt-templates.repeat__"
            : title === "Preview — what next?"
              ? "submit"
              : undefined,
        prompt: () => (promptCalls++, "auth"),
      })
      const result = await runFlow(
        ui,
        dir,
        { templateId: "plan", values: { name: "auth" }, recentIds: ["plan"] },
      )
      expect(promptCalls).toBe(0)
      expect(result?.prompt).toBe("Plan the feature auth.\n")
    })
  })

  test("repeat option only appears for a matching template", async () => {
    await withProject({ "plan.md": PLAN_MD }, async (dir) => {
      const { ui, events } = fakeUi({
        select: (title) => (title === "Pick a template" ? "plan" : "submit"),
        prompt: () => "x",
      })
      // No repeat data at all: normal picker, no repeat entry, form still runs.
      const result = await runFlow(ui, dir)
      expect(result?.prompt).toBe("Plan the feature x.\n")
      expect(events.some((e) => e.includes("Repeat"))).toBe(false)
    })
  })
})

  test("esc at the picker cancels", async () => {    await withProject({ "review.md": REVIEW_MD }, async (dir) => {
      const { ui, events } = fakeUi({ select: () => undefined })
      const result = await runFlow(ui, dir)
      expect(result).toBeUndefined()
      expect(events).toEqual(["select:Pick a template"])
    })
  })

  test("esc mid-form cancels the whole flow", async () => {
    await withProject({ "review.md": REVIEW_MD }, async (dir) => {
      const { ui, events } = fakeUi({
        select: (title) => (title === "Pick a template" ? "review" : undefined),
        prompt: () => undefined,
      })
      const result = await runFlow(ui, dir)
      expect(result).toBeUndefined()
      // picker → focus select (esc) → flow stops
      expect(events).toEqual(["select:Pick a template", "select:focus"])
    })
  })
})
