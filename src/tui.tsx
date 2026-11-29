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

export default Plugin.define({
  id: "egel.action-template.tui",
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
          id: "egel.action-template.pick",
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

            // Esc (undefined) at any step resolves the flow silently.
            const previous = last.templateId ? last : undefined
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

            const route = context.ui.router.current()
            if (route.type !== "session") {
              await ui.error(
                "Open a session first, then run /template to send the prompt into it.",
              )
              return
            }
            const { sessionID } = route

            // Optional frontmatter switches, best-effort; failures warn but
            // never block the prompt.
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

            try {
              await context.client.session.prompt({
                sessionID,
                text: result.prompt,
              })
              await ui.done(`Prompt sent: ${result.template.name}`)

              // Track recents and last answers only after a successful send.
              const templateId = result.template.id
              await updateLast((draft) => {
                draft.templateId = templateId
                draft.values = result.values
              })
              await updateRecents((draft) => {
                draft.ids = [
                  templateId,
                  ...draft.ids.filter((id) => id !== templateId),
                ].slice(0, 5)
              })
            } catch (error) {
              await ui.error(`Failed to send prompt: ${(error as Error).message}`)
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
