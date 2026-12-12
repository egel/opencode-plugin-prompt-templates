---
name: template-authoring
description: Guide for authoring prompt templates (Markdown + YAML frontmatter) for the opencode-plugin-prompt-templates `/template` command. Use when creating, editing, or debugging files in `.opencode/templates/` or `~/.config/opencode/templates/`, or when a user asks for help writing a template for this plugin.
---

# Authoring templates for opencode-plugin-prompt-templates

Templates are Markdown files with YAML frontmatter. The frontmatter defines a
**form** the user fills in; the body is the **prompt** with `{{ fieldId }}`
placeholders that get substituted with the answers.

When asked to create or fix a template, follow the rules below exactly — the
plugin validates files at load time and shows validation errors in the picker.

## Installing this skill into OpenCode (optional)

This file is written in the OpenCode skill format, so you can install it as a
live skill — then agents in your sessions automatically pick it up whenever
you ask them to write or fix a template for the plugin.

Copy this file into one of the skill directories (create it if missing):

- **Project only:** `.opencode/skill/template-authoring/SKILL.md`
- **Global (all projects):** `~/.config/opencode/skill/template-authoring/SKILL.md`

For example, to install it globally:

```sh
mkdir -p ~/.config/opencode/skill/template-authoring
curl -o ~/.config/opencode/skill/template-authoring/SKILL.md \
  https://raw.githubusercontent.com/egel/opencode-plugin-prompt-templates/main/docs/SKILL.md
```

Then restart OpenCode (or run `/reload`). To verify, ask your agent to
"write a template for prompt-templates" — it should follow the rules in this
file, or you can check that the skill is listed in `/skills` if your OpenCode
version supports it.

To uninstall, simply delete the `SKILL.md` file (and the
`template-authoring` folder if you have no other skills in it).

### Installing for development (symlink)

If you have a local clone of this repository, symlink the docs folder so the
skill always reflects your working copy — edits are picked up on the next
`/reload`, no re-copying needed:

```sh
mkdir -p ~/.config/opencode/skill
ln -s /path/to/opencode-plugin-prompt-templates/docs \
  ~/.config/opencode/skill/template-authoring
```

(For a project-local install, create the symlink inside `.opencode/skill/`
instead.) Replace `/path/to/opencode-plugin-prompt-templates` with your
checkout path.

To uninstall, remove the symlink: `rm ~/.config/opencode/skill/template-authoring`.

## File location & discovery

- Project templates: `.opencode/templates/*.md` (win on id conflict)
- Global templates: `~/.config/opencode/templates/*.md`
- Non-recursive: files must sit directly in the directory
- The file name (without `.md`) is the template `id`; a project file with the
  same name overrides a global one
- Only `.md` files are picked up

## Frontmatter (required keys)

```yaml
---
name: Code review # REQUIRED — display name in the picker
description: Review code # optional — shown in the picker
preview: true # optional, default true — send/edit/cancel preview
agent: plan # optional — agent switched to before sending
model: anthropic/claude-sonnet-5-5 # optional — "provider/model" or "provider/model#variant"
fields: # REQUIRED — must be a YAML list
  - id: path
    type: text
    label: Files or directory
---
```

Rules:

- `name` is required. `fields` must be a list; every entry an object.
- Field `id`s must be unique and match `[A-Za-z][A-Za-z0-9_-]*` (must start
  with a letter).
- `agent:` / `model:` are optional switches; leave `agent` unset for templates
  that edit code, use e.g. `agent: plan` for research-only templates.

## Field types

| Type         | UI                                    | Prompt value                        | Requires  |
| ------------ | ------------------------------------- | ----------------------------------- | --------- |
| `select`     | single-choice list                    | chosen option `value`               | `options` |
| `radio`      | single-choice list (exclusive)        | chosen option `value`               | `options` |
| `checkboxes` | toggle list with a `✔ Done` entry     | array of chosen values              | `options` |
| `checkbox`   | yes/no list                           | `yes` when checked, otherwise empty | —         |
| `text`       | single-line input                     | typed text                          | —         |
| `textarea`   | single-line input (multiline planned) | typed text                          | —         |

Per-field properties:

- `id` (required, unique)
- `type` (required, one of the six above)
- `label` — prompt shown to the user
- `placeholder` — hint in the empty input (`text`/`textarea`)
- `default` — for `text`/`textarea`: default text; for `select`/`radio`:
  pre-selected option **value** (must match a listed option, or validation fails)
- `checked` — initial state for `checkbox`
- `options` — required (non-empty) for `select`/`radio`/`checkboxes`; each
  option needs `title` (display) and `value` (substituted into the prompt);
  `default: true` pre-selects an option in `checkboxes`

Inline-option YAML shorthand keeps files compact:

```yaml
options:
  - { title: Bugs, value: bugs }
  - { title: Security, value: security }
```

## Body & placeholders

- Reference answers with `{{ fieldId }}` — the id only, no other constructs.
  Ternaries, function calls, etc. are rejected at parse time.
- Two filters exist:
  - `{{ notes | default:"n/a" }}` — fallback when the answer is empty
  - `{{ also | join:", " }}` — join a `checkboxes` array (defaults to `", "`)
- `{{ confirmed }}` on a `checkbox` renders `yes` or empty.
- **Empty-line collapse:** if every placeholder on a line resolves empty and
  nothing else remains but whitespace and `>` block-quote marks, the whole
  line is dropped. Put optional sections on their own lines so they vanish
  cleanly when left blank.
- Placeholders must close on the same line (no `{{` spanning newlines) and may
  not contain `{`/`}`/newlines inside the braces.

## Authoring tips

- Keep option `value`s lowercase and space-free — they end up verbatim in the
  prompt; use `title` for the human-readable label.
- Give every optional field a `default:"…"` filter or its own line so empty
  answers don't leave awkward gaps.
- Start the body with a clear instruction sentence; the rendered output is
  submitted as a normal user prompt.
- Copy an existing template from `examples/` (`code-review.md`,
  `plan-feature.md`, `commit-message.md`) as a starting point.

## Validating before shipping

Run the parser against a template file (from the plugin repo):

```sh
npx tsx --input-type=module -e '
import { readFile } from "node:fs/promises";
import { parseTemplate } from "./src/templates.ts";
const src = await readFile(process.argv[1], "utf8");
const r = parseTemplate(process.argv[1], src, "check");
if (r.ok) console.log("OK:", r.template.name, r.template.fields.length, "fields");
else console.log("ERRORS:\n" + r.errors.join("\n"));
' path/to/template.md
```

Common validation errors and their causes:

- `missing frontmatter block` — file doesn't start with `---\n...\n---`
- `"name" is required` — add `name:` to the frontmatter
- `"fields" must be a list` — `fields:` must be a YAML list of objects
- `unknown type "…"` — typo in `type`; must be one of the six field types
- `"options" must not be empty` / `title and value are required` — incomplete
  options for `select`/`radio`/`checkboxes`
- `default "…" is not a listed option` — `default` must equal an option's
  `value`
- `duplicate id "…"` — field ids must be unique
- `unsupported placeholder construct` — body uses something other than
  `{{ id }}` or `{{ id | filter }}`

At runtime the picker still works even if a file is invalid; the file's errors
are reported to the user. Always validate after writing or editing a template.
