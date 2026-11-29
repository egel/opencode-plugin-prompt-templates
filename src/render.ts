import type { Template } from "./templates"

/**
 * Placeholder syntax: `{{ id }}` with optional filters:
 *   {{ notes | default:"n/a" }}   — fallback when empty
 *   {{ scope | join:", " }}       — join checkbox groups
 *   {{ confirmed }}               — checkbox: "yes" when checked, "" when not
 */

export type FieldValues = Record<string, string | string[] | boolean>

const PLACEHOLDER = /\{\{\s*([A-Za-z][A-Za-z0-9_-]*)\s*(?:\|\s*(.+?)\s*)?\}\}/g

function parseFilter(filter?: string): { name: "default" | "join"; arg?: string } | undefined {
  if (!filter) return undefined
  const match = /^(default|join)(?::\s*(.+))?$/.exec(filter)
  if (!match) return undefined
  let arg = match[2]?.trim()
  if (arg) {
    const quoted = /^"(.*)"$/s.exec(arg) ?? /^'(.*)'$/s.exec(arg)
    if (quoted) arg = quoted[1]
  }
  return { name: match[1] as "default" | "join", arg }
}

function resolve(id: string, values: FieldValues): string | string[] | undefined {
  const value = values[id]
  if (value === true) return "yes"
  if (value === false || value === undefined) return undefined
  return value
}

function substitute(
  id: string,
  filter: { name: "default" | "join"; arg?: string } | undefined,
  values: FieldValues,
): string | undefined {
  const raw = resolve(id, values)
  if (filter?.name === "join" || Array.isArray(raw)) {
    if (Array.isArray(raw)) {
      const joined = raw.filter(Boolean).join(filter?.name === "join" ? (filter.arg ?? ", ") : ", ")
      if (joined) return joined
    } else if (raw !== undefined) {
      return raw
    }
  }
  if (typeof raw === "string" && raw !== "") return raw
  if (filter?.name === "default" && filter.arg) return filter.arg
  return undefined
}

/**
 * Render the prompt. Line-level collapse: a line whose placeholders all
 * resolve to empty and that contains nothing else besides whitespace and
 * decorative block quotes is dropped entirely.
 */
export function renderTemplate(body: string, values: FieldValues): string {
  const lines = body.split(/\r?\n/).map((line) => {
    const hasPlaceholder = /\{\{\s*[A-Za-z]/.test(line)
    if (!hasPlaceholder) return { text: line, empty: false }

    let text = ""
    let lastIndex = 0
    for (const match of line.matchAll(PLACEHOLDER)) {
      text += line.slice(lastIndex, match.index)
      const filter = parseFilter(match[2])
      const value = substitute(match[1], filter, values)
      if (value !== undefined) text += value
      lastIndex = (match.index ?? 0) + match[0].length
    }
    text += line.slice(lastIndex)

    // A line whose placeholders all resolved empty and that only contains
    // block-quote marks / whitespace is dropped.
    const empty = /^[>\s]*$/.test(text)
    return { text, empty }
  })

  return lines
    .filter((line) => !line.empty)
    .map((line) => line.text)
    .join("\n")
    .trim() + "\n"
}

/** Render a template with a field-id → value map. */
export function render(template: Template, values: FieldValues): string {
  return renderTemplate(template.body, values)
}
