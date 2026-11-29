# opencode-action-template-plugin

An OpenCode plugin that lets you pick a prompt **template**, fill in a small **form**
(selects, radio buttons, checkboxes, text fields), preview the result, and send a
well-prepared prompt into your current session.

```
/template   →  pick template  →  fill form  →  preview  →  send
```

## Install (local development)

In the project where you want to use it, add to `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [{ "package": "../opencode-action-template-plugin" }]
}
```

Then restart OpenCode (or run `/reload`). You should see a "Plugin loaded" toast.

## Writing templates

Templates are Markdown files with YAML frontmatter, discovered in:

- `.opencode/templates/*.md` — project (takes precedence)
- `~/.config/opencode/templates/*.md` — global

The frontmatter defines the **form**; the body is the **prompt template** with
`{{ fieldId }}` placeholders. Copy `examples/*.md` to get started.

```md
---
name: Code review
description: Review code for bugs and quality issues
preview: true          # show a send/edit/cancel preview (default true)
# agent: plan          # optional agent switch before sending
# model: anthropic/claude-sonnet-5-5   # optional model override
fields:
  - id: focus
    type: select       # select | text | textarea | radio | checkbox | checkboxes
    label: Review focus
    default: bugs
    options:
      - { title: Bugs, value: bugs }
      - { title: Security, value: security }
  - id: also
    type: checkboxes
    options:
      - { title: Tests, value: tests, default: true }
  - id: notes
    type: textarea
    label: Extra notes
---

Review {{ path | default:"the current changes" }} with focus on {{ focus }}.
Also verify: {{ also | join:", " }}.
> {{ notes }}
```

### Field types

| Type | UI | Prompt value |
| --- | --- | --- |
| `select` | single-choice list | chosen option `value` |
| `radio` | single-choice list | chosen option `value` |
| `checkboxes` | toggle list with a `✔ Done` entry | array, joined by the `join` filter |
| `checkbox` | Yes/No list | `yes` or empty |
| `text` | single-line input | typed text |
| `textarea` | single-line input (multiline dialog planned) | typed text |

### Placeholder filters

- `{{ path | default:"the current changes" }}` — fallback when empty
- `{{ also | join:", " }}` — join checkbox groups
- Lines whose placeholders all resolve empty (e.g. `> {{ notes }}`) are dropped

## Features

- **Project/global precedence**: same file id → project wins
- **Recents**: the last 5 used templates get a "Recent" category; the most recent
  offers a **Repeat** entry that reuses your previous answers
- **Preview loop**: send, edit answers again, or cancel — nothing is sent on Esc
- **Readable errors**: invalid template files are reported with their validation
  errors instead of breaking the picker

## Development

```sh
npm test        # vitest
npm run typecheck
```

## QA checklist (manual)

- [ ] `/template` appears in slash and palette lists
- [ ] Picker shows Project/Global categories and filters while typing
- [ ] Form pre-fills defaults; Esc at any step cancels without sending
- [ ] Checkbox toggles round-trip into the rendered prompt
- [ ] Preview "Edit answers again" reopens the form; "Send" submits into the session
- [ ] Repeat entry reuses last answers; recents category updates after send
- [ ] A broken template shows its validation errors; the picker still works
- [ ] `agent:`/`model:` frontmatter switches are applied (or warned about)

## Known limitations

- `textarea` fields use the single-line prompt dialog (multiline editor planned)
- Checkbox groups toggle through a list with a `✔ Done` entry (inline multi-select planned)
- Submitting requires an open session; run `/template` from inside one
