`script` (`.ts`), `shader` (`.tsl.ts`) and `text` (`.md`) assets are plain text that people edit together, each with a caret.

- Read with the `lines` intent; pass `from` and `to` (lines from 1) for a long file.
- Change a part with `replace`. `search` is matched exactly, whitespace and line breaks included, and must appear once: when it is not unique, add the lines around it rather than setting `all`, unless you mean every occurrence.
- Use `write` to write a new file or rewrite most of one. It sends only what changed.
- A person may be typing in the same file. When a replace fails to find its text, read the file again before retrying.
- In a script, `golem.open(assetId, "script")` returns a `CodeAsset` with `text` and the intents as methods taking the same input: `lines({ from, to })`, `replace({ search, replace, all })`, `write({ text })` and `check()`. A `text` asset is a `TextAsset` without `check`.

## Scripts and shaders must stay clean

- `replace` and `write` on a script or shader answer the file's diagnostics after the edit: the project's lint rules and TypeScript errors, each with `line`, `column`, `severity`, `message` and `code`, plus `errors` and `warnings` counts. `check` answers the same without editing.
- Do not report a change as done while `errors` is above 0, or while a warning comes from code you wrote. Fix them and look at the next answer.
- `linted: false` means the studio did not lint in time: run `check` again before you finish.
- The lint rules come from the project's `.oxlintrc.json`. Do not change it, or add `oxlint-disable` comments, to silence a rule unless a person asks you to.
- In a Node script, call `await script.check()` after your last edit.
