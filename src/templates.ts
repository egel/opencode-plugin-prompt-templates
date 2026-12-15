import { readFile, readdir } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"
import { parse as parseYaml } from "yaml"

/** Field types supported in template frontmatter. */
export type FieldType =
  | "select"
  | "text"
  | "textarea"
  | "radio"
  | "checkbox"
  | "checkboxes"

export interface FieldOption {
  /** Display label, e.g. "Security". */
  title: string
  /** Value substituted into the prompt, e.g. "security". */
  value: string
  /** Pre-selected when the form opens. */
  default?: boolean
}

export interface TemplateField {
  id: string
  type: FieldType
  label?: string
  placeholder?: string
  /** Default text value (text/textarea) or option value (select/radio). */
  default?: string
  /** Initial checked state for `checkbox`. */
  checked?: boolean
  options?: FieldOption[]
}

export interface Template {
  /** File name without extension, also used as fallback display name. */
  id: string
  name: string
  description?: string
  /** Optional agent switch when the prompt is submitted. */
  agent?: string
  /** Optional model override ("provider/model" or "provider/model#variant"). */
  model?: string
  /** Show the rendered prompt for review before submitting (default: true). */
  preview?: boolean
  fields: TemplateField[]
  /** Prompt template body with {{ fieldId }} placeholders. */
  body: string
  /** Absolute path of the source file. */
  path: string
}

export type ParseResult =
  | { ok: true; template: Template }
  | { ok: false; path: string; errors: string[] }

const FIELD_TYPES: ReadonlySet<string> = new Set([
  "select",
  "text",
  "textarea",
  "radio",
  "checkbox",
  "checkboxes",
])
const FIELDS_WITH_OPTIONS: ReadonlySet<FieldType> = new Set([
  "select",
  "radio",
  "checkboxes",
])

/** Split a template file into raw frontmatter and body. */
export function splitFrontmatter(source: string): {
  frontmatter?: string
  body: string
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source)
  if (!match) return { body: source.trim() }
  return { frontmatter: match[1], body: source.slice(match[0].length).trim() }
}

function validateField(field: TemplateField, index: number, errors: string[]) {
  const at = `fields[${index}]`
  if (!field.id || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(field.id)) {
    errors.push(`${at}: "id" must match [A-Za-z][A-Za-z0-9_-]*`)
  }
  if (!FIELD_TYPES.has(field.type)) {
    errors.push(
      `${at}: unknown type "${String((field as { type?: string }).type)}"` +
        ` (expected one of ${[...FIELD_TYPES].join(", ")})`,
    )
  }
  if (FIELDS_WITH_OPTIONS.has(field.type)) {
    if (!field.options?.length) {
      errors.push(`${at} (${field.type}): "options" must not be empty`)
    } else {
      field.options.forEach((option, optionIndex) => {
        if (!option.title || !option.value) {
          errors.push(
            `${at}.options[${optionIndex}]: "title" and "value" are required`,
          )
        }
      })
    }
  }
  if (field.default !== undefined && FIELDS_WITH_OPTIONS.has(field.type as FieldType)) {
    if (
      field.options?.length &&
      !field.options.some((option) => option.value === field.default)
    ) {
      errors.push(`${at}: default "${field.default}" is not a listed option`)
    }
  }
}

/** Matches complete `{{ ... }}` constructs anywhere in a template body. */
const BODY_CONSTRUCT = /\{\{\s*([^{}\n]*?)\s*\}\}/g

/**
 * A body construct is substitutable only if it is `{{ id }}` or `{{ id |
 * filter }}`; anything else (e.g. ternaries) would survive rendering as raw
 * code, so it is rejected at parse time.
 */
function isSubstitutableConstruct(inner: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*(?:\s*\|.*)?$/.test(inner)
}

function validateBody(body: string, errors: string[]) {
  for (const match of body.matchAll(BODY_CONSTRUCT)) {
    const inner = match[1]
    if (!isSubstitutableConstruct(inner)) {
      errors.push(
        `body: unsupported placeholder construct "{{ ${inner} }}"` +
          ` (only {{ id }} with optional | default:"..." or | join:", " filters is supported)`,
      )
    }
  }
  // Constructs the scanner above cannot match (braces inside a filter
  // argument, or a construct spanning lines) would survive rendering as raw
  // code, so flag any leftover `{{` / `}}` as unbalanced/unsupported.
  const leftover = body.replace(BODY_CONSTRUCT, "").match(/\{\{|\}\}/)
  if (leftover) {
    errors.push(
      "body: unbalanced or unsupported \"{{\"/\"}}\" braces" +
        ' (placeholders must be {{ id }} with optional | default:"..." or | join:", " filters on a single line)',
    )
  }
}

/** Parse and validate a template source string. Never throws. */
export function parseTemplate(
  path: string,
  source: string,
  id: string,
): ParseResult {
  const errors: string[] = []
  const { frontmatter, body } = splitFrontmatter(source)

  if (!frontmatter) {
    errors.push("missing frontmatter block (--- name/description/fields ---)")
  }

  let meta: {
    name?: string
    description?: string
    agent?: string
    model?: string
    preview?: boolean
    fields?: TemplateField[]
  } = {}
  if (frontmatter) {
    let parsed: unknown
    try {
      parsed = parseYaml(frontmatter)
    } catch (error) {
      errors.push(`invalid YAML frontmatter: ${(error as Error).message}`)
    }
    if (typeof parsed === "object" && parsed !== null) {
      meta = parsed as typeof meta
    }
  }

  if (!meta.name) errors.push(`"name" is required in frontmatter`)
  validateBody(body, errors)
  if (!Array.isArray(meta.fields)) {
    errors.push(`"fields" must be a list in frontmatter`)
  } else {
    meta.fields.forEach((field, index) => {
      if (typeof field === "object" && field !== null) {
        validateField(field as TemplateField, index, errors)
      } else {
        errors.push(`fields[${index}]: must be an object`)
      }
    })
    const seen = new Set<string>()
    for (const field of meta.fields) {
      if (typeof field === "object" && field !== null && "id" in field) {
        if (seen.has(field.id)) errors.push(`fields: duplicate id "${field.id}"`)
        seen.add(field.id)
      }
    }
  }

  if (errors.length > 0) return { ok: false, path, errors }

  return {
    ok: true,
    template: {
      id,
      name: meta.name!,
      description: meta.description,
      agent: meta.agent,
      model: meta.model,
      preview: meta.preview ?? true,
      fields: meta.fields!,
      body,
      path,
    },
  }
}

/** Read every .md template under one directory (non-recursive). */async function readTemplateDir(directory: string): Promise<ParseResult[]> {
  let entries: string[]
  try {
    entries = await readdir(directory)
  } catch {
    return [] // directory missing is fine (e.g. no global templates yet)
  }
  const results: ParseResult[] = []
  for (const entry of entries.filter((name) => name.endsWith(".md"))) {
    const path = join(directory, entry)
    const id = entry.slice(0, -3)
    try {
      const source = await readFile(path, "utf8")
      results.push(parseTemplate(path, source, id))
    } catch (error) {
      results.push({ ok: false, path, errors: [(error as Error).message] })
    }
  }
  return results.sort((a, b) =>
    a.ok && b.ok
      ? a.template.name.localeCompare(b.template.name)
      : (a.ok ? a.template.path : a.path).localeCompare(b.ok ? b.template.path : b.path),
  )
}

/**
 * Scan template directories in priority order; later entries (project-local)
 * override earlier ones (global) with the same file id.
 */
export async function listTemplates(
  directories: string[],
): Promise<{ templates: Template[]; invalid: ParseResult[] }> {
  const byId = new Map<string, Template>()
  const invalid: ParseResult[] = []
  for (const directory of directories) {
    for (const result of await readTemplateDir(directory)) {
      if (result.ok) byId.set(result.template.id, result.template)
      else invalid.push(result)
    }
  }
  return { templates: [...byId.values()], invalid }
}

/** Standard template directories: global first, project overrides. */
export function templateDirectories(projectDirectory?: string): string[] {
  const dirs: string[] = []
  try {
    dirs.push(join(homedir(), ".config", "opencode", "templates"))
  } catch {
    // homedir() should not throw; stay safe in odd environments.
  }
  if (projectDirectory) {
    dirs.push(join(projectDirectory, ".opencode", "templates"))
  }
  return dirs
}
