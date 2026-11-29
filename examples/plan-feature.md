---
name: Plan feature
description: Draft an implementation plan for a feature
agent: plan
fields:
  - id: feature
    type: text
    label: Feature name
    placeholder: e.g. session search
  - id: requirements
    type: textarea
    label: Requirements / notes
    placeholder: What must it do?
  - id: include
    type: checkboxes
    label: Sections to include
    options:
      - { title: Risks, value: risks, default: true }
      - { title: Milestones, value: milestones, default: true }
      - { title: Test strategy, value: tests }
      - { title: Rollout plan, value: rollout }
---

Draft an implementation plan for: {{ feature }}

Requirements and notes:
> {{ requirements }}

Include these sections: {{ include | join:", " }}.
Explore the codebase first; ground the plan in real file paths.
