---
name: Commit message
description: Write a commit message for the staged changes
preview: false
fields:
  - id: style
    type: radio
    label: Style
    default: conventional
    options:
      - { title: Conventional commits, value: conventional }
      - { title: Plain sentence, value: plain }
  - id: scope
    type: text
    label: Scope (optional, conventional only)
    placeholder: e.g. auth
---

Write a commit message for the staged changes.

Style: {{ style }}{{ scope | default:"" }}.
Rules:
- Start with a short imperative summary line.
- Explain the why, not the what, in the body.
- Never mention AI or this session.

Show the final message as a fenced code block ready to copy.
