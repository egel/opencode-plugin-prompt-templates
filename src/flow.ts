import { templateDirectories, listTemplates, type Template, type TemplateField } from "./templates"
import { render, type FieldValues } from "./render"

/** Minimal UI surface used by the flow; the TUI part binds it to OpenCode dialogs. */
export interface FlowUi {
  select(options: {
    title: string
    current?: string
    placeholder?: string
    options: { title: string; value: string; description?: string; category?: string }[]
  }): Promise<string | undefined>
  prompt(options: {
    title: string
    placeholder?: string
    value?: string
  }): Promise<string | undefined>
  error(message: string): Promise<void>
  done(message: string): Promise<void>
}

/** Which field types the native-dialog flow can already handle. */
export const supportedFieldTypes = new Set(["text", "textarea", "select", "radio"])

function isGlobalTemplate(template: Template, globalDirs: string[]): boolean {
  return globalDirs.some((dir) => template.path.startsWith(dir))
}

export async function pickTemplate(
  ui: FlowUi,
  projectDirectory?: string,
): Promise<Template | undefined> {
  const dirs = templateDirectories(projectDirectory)
  const { templates, invalid } = await listTemplates(dirs)

  for (const bad of invalid) {
    if (!bad.ok) {
      await ui.error(`Template ${bad.path.split("/").pop()} is invalid:\n${bad.errors.join("\n")}`)
    }
  }
  if (templates.length === 0) {
    await ui.error(
      "No templates found.\n\n" +
        "Put .md templates in .opencode/templates/ (project) or ~/.config/opencode/templates/ (global).",
    )
    return
  }

  const selected = await ui.select({
    title: "Pick a template",
    options: templates.map((template) => ({
      title: template.name,
      value: template.id,
      description: template.description,
      category: isGlobalTemplate(template, dirs) ? "Global" : "Project",
    })),
  })
  if (selected === undefined) return
  return templates.find((template) => template.id === selected)
}

export async function fillForm(
  ui: FlowUi,
  template: Template,
): Promise<FieldValues | undefined> {
  const values: FieldValues = {}

  for (const field of template.fields) {
    if (!supportedFieldTypes.has(field.type)) continue // checkbox groups: M4

    if (field.type === "select" || field.type === "radio") {
      const selected = await ui.select({
        title: field.label ?? field.id,
        current: field.default,
        options: (field.options ?? []).map((option) => ({
          title: option.title,
          value: option.value,
        })),
      })
      if (selected === undefined) return undefined // Esc = cancel whole flow
      values[field.id] = selected
      continue
    }

    const answer = await ui.prompt({
      title: field.label ?? field.id,
      placeholder: field.placeholder,
      value: field.default,
    })
    if (answer === undefined) return undefined // Esc = cancel whole flow
    values[field.id] = answer
  }

  return values
}

/**
 * Run the whole flow up to rendering. Returns the final prompt text,
 * or undefined when the user cancelled at any step.
 */
export async function runFlow(
  ui: FlowUi,
  projectDirectory?: string,
): Promise<{ template: Template; prompt: string } | undefined> {
  const template = await pickTemplate(ui, projectDirectory)
  if (!template) return

  const values = await fillForm(ui, template)
  if (!values) return

  return { template, prompt: render(template, values) }
}
