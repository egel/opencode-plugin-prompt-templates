import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "egel.action-template.tui",
  setup(context) {
    const layerResult = context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "egel.action-template.pick",
          title: "Pick template",
          group: "Templates",
          palette: true,
          slash: { name: "template", arguments: true },
          suggested: true,
          run: async (input) => {
            // M1: just prove the flow fires. Picker/form lands in M3.
            await context.ui.toast.show({
              title: "Templates",
              message: input ? `Selected: ${input}` : "No template selected yet",
              variant: "info",
            })
            void context // used fully in M3
          },
        },
      ],
    }))

    context.ui.toast.show({
      title: "Templates",
      message: "Plugin loaded — try /template",
      variant: "success",
    })

    // Layers are auto-removed when the plugin is disabled/reloaded, but an
    // explicit cleanup keeps behavior predictable.
    void layerResult
    return () => {}
  },
})
