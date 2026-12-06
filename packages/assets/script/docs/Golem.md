# Golem

`@jolly-pixel/asset.script/golem` lets a golem open `script`, `shader` and `text` assets. Its `GOLEM_KINDS` export is what `@jolly-pixel/golem` imports for these kinds when the studio lists this package; `golem.open(assetId, "script")` then returns one of the classes below. Importing the entry adds the kinds to the `GolemAssets` interface of `@jolly-pixel/golem.kit`, which types that call.

An agent reaches the same edits through the MCP server: `asset_open` answers the guide in `src/golem/guide.md` and the intents below with their input schema, and `asset_intent` runs one.

## Intents

- `lines`, `replace` and `write`: each runs the method of the same name with its input and answers what the method returns, for the three kinds.
- On `script` and `shader`, `replace` answers `{ replaced, ...CodeCheck }` and `write` answers a `CodeCheck`: what `check()` answers after the edit.
- `check`, on `script` and `shader`: runs `check()`.

## `TextAsset`

The asset for `text`, and the base of `CodeAsset`. Its one command is `{ action: "edited", changes }`, where each change is `{ at, insert }` or `{ at, delete }` with `at` an offset in UTF-16 code units, applied in order. `replace` and `write` build it for you.

```ts
const notes = await golem.open(assetId, "text");
await notes.replace({ search: "- bread", replace: "- milk" });
await notes.settled();
```

### `text: string` and `lineCount: number`

The current text and its number of lines. A text ending with a line break counts the empty line after it.

### `read(): string`

The whole text, as `text`.

### `lines({ from?, to? }): TextLines`

The lines `from` (default 1) to `to` (default: the last line), counted from 1, as `{ from, to, lineCount, text }`. `text` joins them with `\n` and `to` is capped at `lineCount`. Throws `RangeError` when `from` is below 1 or `to` is below `from`. A range past the end reads `""`.

### `replace({ search, replace, all? }): Promise<number>`

Replaces `search`, matched exactly, with `replace` and returns how many occurrences it replaced.

- Throws `TextMatchError` when `search` is missing, or appears more than once and `all` is not `true`. `error.matches` holds the count.
- Throws `TypeError` for an empty `search`.

### `write({ text }): Promise<void>`

Replaces the whole text. Only the part that differs is sent, so people's carets outside it stay put. Sends nothing when the text is unchanged.

### Focus

After each batch, the golem's caret presence (`caret`) moves to the end of the batch's last change, so the script editor shows it like a person's caret.

## `CodeAsset`

The asset for `script` and `shader`: a `TextAsset` with `check`.

```ts
const player = await golem.open(assetId, "script");
await player.replace({ search: "speed = 1", replace: "speed = 2" });
const { errors, diagnostics } = await player.check();
```

### `check(): Promise<CodeCheck>`

Waits for `settled()`, then answers the diagnostics of the text the studio holds:

- the studio's lint, as the script editor shows it: oxlint with the project's root `.oxlintrc.json`;
- the TypeScript errors of the script or shader, from the same type definitions as the editor's. An import of another script by relative path reports nothing.

```ts
interface CodeCheck {
  errors: number;
  warnings: number;
  diagnostics: CodeDiagnostic[];
  linted: boolean;
}

interface CodeDiagnostic {
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  code: string | null;
}
```

- `diagnostics` are sorted by position. `line` and `column` count from 1, `column` in UTF-16 code units. `code` is the rule, such as `eslint(no-debugger)` or `ts(2322)`.
- The lint request is sent again every second until the answer matches the text the golem holds, so a person's edit in between does not leave a stale answer. After 15 seconds without one, `linted` is `false` and `diagnostics` holds the type errors only.
- The first check loads the TypeScript language service and the type definitions, about a second. The service is kept until `close()`, and opened again when the asset is moved.

## How it works

- `SyncedScript`'s sync client merges pending edits into one network command and answers each merged step from that command's receipt.
- `TextAsset` serves `text` through `textGolemKind(kind)`; `CodeAsset` serves `script` and `shader` through `codeGolemKind(kind)`, whose `lines` intent is the text kind's.
- `check` asks the room's lint relay with `ScriptLintFeed` and runs `ScriptLanguageService` from `@jolly-pixel/scripting/language` in the golem's process.
