import { Plugin } from "@opencode/plugin/tui"
import { runFlow, type FlowUi } from "./flow"
import type { FieldValues } from "./render"

/** "provider/model" or "provider/model#variant" → Model.Ref-ish parts. */
function parseModelRef(model: string) {
  const [base, variant] = model.split("#", 2)
  const [providerID, modelID] = base.split("/", 2)
  if (!providerID || !modelID) return
  return { providerID, id: modelID, variant: variant || undefined }
}

/**
 * Types `text` into the currently focused prompt editor without submitting it,
 * so the user can review and send it themselves. Appends after any draft text
 * already in the editor. Returns false when no prompt editor has focus.
 */
function insertIntoPromptEditor(
  context: Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0],
  text: string,
): boolean {
  const editor = context.renderer.currentFocusedEditor
  if (!editor) return false
  const existing = editor.plainText ?? ""
  const separator = existing.length === 0 ? "" : existing.endsWith("\n") ? "\n" : "\n\n"
  editor.setText(existing + separator + text)
  editor.gotoBufferEnd()
  context.renderer.requestRender()
  return true
}

/** One full pick → fill → preview → insert run. Throws on unexpected errors. */
async function sendTemplatePrompt(
  context: Parameters<Parameters<typeof Plugin.define>[0]["setup"]>[0],
  ui: FlowUi,
  recents: { ids: string[] },
  previous: { templateId: string; values: FieldValues } | undefined,
  setLast: (value: { templateId: string; values: FieldValues }) => Promise<void>,
  addRecent: (id: string) => Promise<void>,
) {
  // Esc (undefined) at any step resolves the flow silently.
  const result = await runFlow(
    ui,
    context.location?.directory,
    previous
      ? {
          templateId: previous.templateId,
          values: previous.values,
          recentIds: recents.ids,
        }
      : recents.ids.length > 0
        ? { templateId: "", values: {}, recentIds: recents.ids }
        : undefined,
  )
  if (!result) return

  // Optional frontmatter switches, best-effort; failures warn but never
  // block the prompt. Only meaningful inside a session.
  const route = context.ui.router.current()
  if (route.type === "session") {
    const { sessionID } = route
    if (result.template.agent) {
      try {
        await context.client.session.switchAgent({
          sessionID,
          agent: result.template.agent,
        })
      } catch (error) {
        await ui.done(
          `Agent "${result.template.agent}" unavailable: ${(error as Error).message}`,
        )
      }
    }
    if (result.template.model) {
      const model = parseModelRef(result.template.model)
      if (model) {
        try {
          await context.client.session.switchModel({ sessionID, model })
        } catch (error) {
          await ui.done(
            `Model "${result.template.model}" unavailable: ${(error as Error).message}`,
          )
        }
      } else {
        await ui.done(`Invalid model ref "${result.template.model}"`)
      }
    }
  }

  // Paste into the prompt editor for review instead of sending right away.
  const inserted = insertIntoPromptEditor(context, result.prompt)
  if (!inserted) {
    await ui.error(
      "Could not reach the prompt editor. Open a session, then run /template again.",
    )
    return
  }
  await ui.done(
    `Inserted: ${result.template.name} — review it in the prompt and press Enter to send.`,
  )

  // Track recents and last answers once the text is in the editor.
  const templateId = result.template.id
  await setLast({ templateId, values: result.values })
  await addRecent(templateId)
}

export default Plugin.define({
  id: "egel.prompt-templates.tui",
  setup(context) {
    // Durable recents: template ids, most-recent-first, capped.
    const [recents, updateRecents] = context.storage.store<{ ids: string[] }>("recents", {
      initial: { ids: [] },
    })
    // Last answers survive plugin reloads within a TUI run; only used
    // for the "Repeat last" picker entry. Empty templateId = none yet.
    const [last, updateLast] = context.storage.memory<{
      templateId: string
      values: FieldValues
    }>("last", { initial: { templateId: "", values: {} } })

    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "egel.prompt-templates.pick",
          title: "Pick template",
          group: "Templates",
          palette: true,
          slash: { name: "template", arguments: true },
          suggested: true,
          run: async () => {
            const ui: FlowUi = {
              select: ({ title, current, options }) =>
                context.ui.dialog.select({
                  title,
                  current,
                  options: options.map((option) => ({
                    title: option.title,
                    value: option.value,
                    description: option.description,
                    category: option.category,
                  })),
                }),
              prompt: ({ title, placeholder, value }) =>
                context.ui.dialog.prompt({
                  title,
                  placeholder,
                  value,
                }),
              error: async (message) => {
                await context.ui.dialog.alert({
                  title: "Templates",
                  message,
                })
              },
              done: async (message) => {
                context.ui.toast.show({
                  title: "Templates",
                  message,
                  variant: "success",
                })
              },
            }

            try {
              await sendTemplatePrompt(
                context,
                ui,
                recents,
                last.templateId ? last : undefined,
                async (value) => {
                  await updateLast((draft) => {
                    draft.templateId = value.templateId
                    draft.values = value.values
                  })
                },
                async (id) => {
                  await updateRecents((draft) => {
                    draft.ids = [id, ...draft.ids.filter((x) => x !== id)].slice(0, 5)
                  })
                },
              )
            } catch (error) {
              // Never fail silently: show and log everything.
              const message =
                error instanceof Error ? error.stack ?? error.message : String(error)
              console.error("[prompt-templates] command failed:", message)
              await ui.error(`Template flow failed:\n${message}`)
            }
          },
        },
      ],
    }))

    context.ui.toast.show({
      title: "Templates",
      message: "Plugin loaded — try /template",
      variant: "success",
    })

    return () => {}
  },
})
