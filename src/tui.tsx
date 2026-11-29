import { Plugin } from "@opencode/plugin/tui"
import { runFlow, type FlowUi } from "./flow"

export default Plugin.define({
  id: "egel.action-template.tui",
  setup(context) {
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
            const result = await runFlow(ui, context.location?.directory)
            if (!result) return

            // Submit into the currently open session; requires being in one.
            const route = context.ui.router.current()
            if (route.type !== "session") {
              await ui.error(
                "Open a session first, then run /template to send the prompt into it.",
              )
              return
            }
            try {
              await context.client.session.prompt({
                sessionID: route.sessionID,
                text: result.prompt,
              })
              await ui.done(`Prompt sent: ${result.template.name}`)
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
