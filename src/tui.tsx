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

            // M4 will offer preview + submit into the session. Until then,
            // show the composed prompt so the flow can be verified end-to-end.
            await ui.done("Prompt ready:")
            await context.ui.dialog.alert({
              title: `Rendered: ${result.template.name}`,
              message: result.prompt,
            })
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
