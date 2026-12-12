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
export const supportedFieldTypes = new Set([
  "text",
  "textarea",
  "select",
  "radio",
  "checkbox",
  "checkboxes",
])

const DONE = "__prompt-templates.done__"
export { DONE }

function isGlobalTemplate(template: Template, globalDirs: string[]): boolean {
  return globalDirs.some((dir) => template.path.startsWith(dir))
}

export async function pickTemplate(
  ui: FlowUi,
  projectDirectory?: string,
  repeat?: { templateId: string; values: FieldValues; recentIds?: string[] },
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

  const repeatTemplate = repeat
    ? templates.find((template) => template.id === repeat.templateId)
    : undefined

  const selected = await ui.select({
    title: "Pick a template",
    options: [
      ...(repeatTemplate
        ? [
            {
              title: `Repeat: ${repeatTemplate.name}`,
              value: "__prompt-templates.repeat__",
              description: "Reuse your answers from last time",
              category: "Recent",
            },
          ]
        : []),
      ...templates.map((template) => ({
        title: template.name,
        value: template.id,
        description: template.description,
        category: repeat?.recentIds?.includes(template.id)
          ? "Recent"
          : isGlobalTemplate(template, dirs)
            ? "Global"
            : "Project",
      })),
    ],
  })
  if (selected === undefined) return
  if (selected === "__prompt-templates.repeat__" && repeatTemplate) return repeatTemplate
  return templates.find((template) => template.id === selected)
}

export async function fillForm(
  ui: FlowUi,
  template: Template,
): Promise<FieldValues | undefined> {
  const values: FieldValues = {}

  for (const field of template.fields) {
    if (!supportedFieldTypes.has(field.type)) continue // not supported in this flow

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

    if (field.type === "checkbox") {
      const checked = field.checked ?? false
      const selected = await ui.select({
        title: field.label ?? field.id,
        current: checked ? "yes" : "no",
        options: [
          { title: "Yes", value: "yes" },
          { title: "No", value: "no" },
        ],
      })
      if (selected === undefined) return undefined
      values[field.id] = selected === "yes"
      continue
    }

    if (field.type === "checkboxes") {
      // Multi-select via toggle: selecting an option toggles it, selecting
      // the "Done" entry finishes the field. A custom JSX multi-select may
      // replace this UX later; native dialogs keep it simple today.
      const selectedOptions = new Set(
        (field.options ?? []).filter((option) => option.default).map((option) => option.value),
      )
      for (;;) {
        const picked = await ui.select({
          title: `${field.label ?? field.id} (toggle, then pick Done)`,
          options: [
            ...(field.options ?? []).map((option) => ({
              title: `${selectedOptions.has(option.value) ? "[x] " : "[ ] "}${option.title}`,
              value: option.value,
            })),
            { title: "✔ Done", value: DONE },
          ],
        })
        if (picked === undefined) return undefined // Esc = cancel whole flow
        if (picked === DONE) break
        if (selectedOptions.has(picked)) {
          selectedOptions.delete(picked)
          await ui.done(`Deselected: ${picked}`)
        } else {
          selectedOptions.add(picked)
          await ui.done(`Selected: ${picked}`)
        }
      }
      values[field.id] = [...selectedOptions]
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
 * Run the whole flow: pick template → fill form → preview loop.
 * `repeat` offers a "Repeat last" shortcut that reuses previous answers.
 * Returns the final prompt text, or undefined when the user cancelled.
 * The caller is responsible for submitting.
 */
export async function runFlow(
  ui: FlowUi,
  projectDirectory?: string,
  repeat?: { templateId: string; values: FieldValues; recentIds?: string[] },
): Promise<{ template: Template; prompt: string; values: FieldValues } | undefined> {
  const template = await pickTemplate(ui, projectDirectory, repeat)
  if (!template) return
  let reuse = repeat && repeat.templateId === template.id ? repeat.values : undefined

  let values: FieldValues = {}
  for (;;) {
    const next = reuse ?? (await fillForm(ui, template))
    if (!next) return undefined // Esc during form = cancel
    values = next
    reuse &&= undefined // only reuse on the first pass; edits refill the form

    const prompt = render(template, values)

    if (template.preview === false) return { template, prompt, values }

    const action = await ui.select({
      title: "Preview — what next?",
      options: [
        { title: "Insert into prompt", value: "submit", description: prompt },
        { title: "Edit answers again", value: "edit" },
        { title: "Cancel", value: "cancel" },
      ],
    })
    if (action === undefined || action === "cancel") return undefined
    if (action === "submit") return { template, prompt, values }
    // "edit" → loop back into the form
  }
}
