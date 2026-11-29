# opencode-action-template-plugin

An OpenCode plugin that lets you pick a prompt **template**, fill in a small **form**
(selects, inputs, textareas, radios, checkboxes) and submit a well-prepared prompt.

- Plan: [`PLAN.md`](./PLAN.md)
- Templates live in `.opencode/templates/*.md` (project) or `~/.config/opencode/templates/` (global).

## Status — M1 skeleton

The plugin loads and registers a `/template` slash/palette command that currently shows a
toast. See PLAN.md milestones for what's next.

## Loading locally (test project)

In the test project's `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [{ "package": "../opencode-action-template-plugin" }]
}
```
