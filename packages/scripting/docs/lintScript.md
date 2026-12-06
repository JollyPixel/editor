# lintScript

Lints the text of a script or shader with
[oxlint](https://oxc.rs/docs/guide/usage/linter), for the problems the editor
underlines.

```ts
import { lintScript } from "@jolly-pixel/scripting";

const diagnostics = await lintScript("debugger;\n");
// [{ start: 0, length: 9, severity: "warning", message: "`debugger` statement is not allowed", code: "eslint(no-debugger)" }]
```

## lintScript(text: string, options?: LintScriptOptions): Promise\<ScriptDiagnostic[] | null\>

Writes the text to a temporary file at `options.path` and runs the `oxlint`
CLI on it, so each call costs about 100 ms. Without a config, only the
`correctness` rules run, as warnings.

oxlint always gets the config file `lintScript` writes, so a script named
`oxlint.config.ts` is linted, never loaded as a config. The CLI only inherits
`PATH`, `SYSTEMROOT`, `WINDIR`, the temporary folder variables and
`ELECTRON_RUN_AS_NODE`, and it is
stopped after 30 seconds, which rejects the call.

- A syntax error comes back as an `error`, and oxlint then reports nothing
  else for that text.
- `start` and `length` count UTF-16 code units, like a JavaScript string.
- `code` is the rule, such as `eslint(no-debugger)`, or `null` for a syntax
  error.

The browser build always answers `null`.

```ts
interface LintScriptOptions {
  /** @default "script.ts" */
  path?: string;
  /** @default null */
  config?: string | null;
}
```

- `path`: the asset path, such as `scripts/Player.ts`. The config's
  `overrides[].files` and `ignorePatterns` match it. Throws a `TypeError` for
  an absolute path, one that leaves the project, or `jolly-pixel.oxlint.json`,
  the config file it writes next to the script.
- `config`: the text of the project's `.oxlintrc.json`
  (`OXLINT_CONFIG_FILE`), JSON with comments and trailing commas.

### Project config

The config takes oxlint's `plugins` (built-in ones), `categories`, `rules`,
`settings`, `env`, `globals`, `ignorePatterns` and `overrides` (`files`,
`excludeFiles`, `plugins`, `rules`, `env`, `globals`). `jsPlugins` and
`extends` are refused: they would load files on the server.

When the config does not parse, has another key, or oxlint rejects it, the
script is linted with the defaults and the first diagnostic is a warning at
offset 0 whose `code` is `".oxlintrc.json"` and whose message gives the reason.

## Schema

`scriptDiagnosticSchema` is the `zod/mini` schema of a diagnostic, used to
validate the diagnostics received over the network. The
[language service](./ScriptLanguageService.md) answers with the same shape.

```ts
type ScriptDiagnosticSeverity = "error" | "warning";

interface ScriptDiagnostic {
  start: number;
  length: number;
  severity: ScriptDiagnosticSeverity;
  message: string;
  code: string | null;
}
```
