import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "egel.action-template",
  setup(ctx) {
    console.log(
      `[action-template] server part loaded for ${ctx.location.directory}`,
    )
    // v1: template scanning lives in the TUI part. Server-side logic
    // (shared template registry, command transforms) lands in M5.
    return () => console.log("[action-template] server part unloaded")
  },
})
