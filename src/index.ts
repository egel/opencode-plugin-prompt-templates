import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "egel.action-template",
  setup(ctx) {
    console.log(
      `[action-template] server part loaded for ${ctx.location.directory}`,
    )
    // v1: template scanning lives in the TUI part. The server part stays a
    // lightweight stub until shared logic (e.g. a template registry for the
    // GUI/remote-server parts) is needed.
    return () => console.log("[action-template] server part unloaded")
  },
})
