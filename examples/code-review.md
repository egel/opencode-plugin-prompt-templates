---
name: Code review
description: Review code for bugs and quality issues
fields:
  - id: focus
    type: select
    label: Review focus
    default: bugs
    options:
      - { title: Bugs, value: bugs }
      - { title: Security, value: security }
      - { title: Performance, value: performance }
  - id: path
    type: text
    label: Target path (optional)
    placeholder: src/…
---

Review {{ path | default:"the current changes" }} with focus on {{ focus }}.
Report findings with file paths and concrete fixes.
