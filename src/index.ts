import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "egel.prompt-templates",
  setup(ctx) {
    console.log(
      `[prompt-templates] server part loaded for ${ctx.location.directory}`,
    )
    // v1: template scanning lives in the TUI part. The server part stays a
    // lightweight stub until shared logic (e.g. a template registry for the
    // GUI/remote-server parts) is needed.
    return () => console.log("[prompt-templates] server part unloaded")
  },
})
