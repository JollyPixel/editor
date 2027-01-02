Code editor for scripts, shaders and text files

## 📌 About

Private editor for `@jolly-pixel/asset.script` scripts, shaders and text files, booted through `@jolly-pixel/editor.host`.

- **Code**: highlighting, completions, bracket pairing and `.editorconfig` indentation.
- **Search**: find, replace and go to line.
- **Preferences**: color theme, font, display, typing and hints, with rebindable shortcuts, in the studio's Settings.
- **Diagnostics**: oxlint on the server and TypeScript in a Web Worker, shown as underlines and on hover. Without a server, only type errors show.
- **Collaboration**: peers' carets and selections, and an undo history that covers local edits only.
- **Markdown**: a Visual | Source switch, to edit the rendered page or the code beside a preview.
- **Shaders** (`.tsl.ts`): a live WebGPU preview on a chosen shape, with the generated WGSL or the error.

### Shader modules

Shaders compile with `loadShader` from `@jolly-pixel/scripting/three`, as in the game build; that package documents the module format.

Shader code runs in the viewer's page, as in a game: a member who can edit a shader runs code in the tab of everyone who opens it.

### Scene component

The root export (`jollypixel.scene`) adds the inspector of the `Script` component, previews behaviors marked `@EditorPreview()`, and fills the `shader` slot of `Mesh` and `Model`. A previewed script cannot import another script yet.

The standalone scene editor loads no component package: try it through the studio.

### Markdown element

The `./markdown` export registers `<jolly-markdown>`, also used by the studio's Docs tab and Home README.

- `markdown`: the text to render, as sanitized HTML.
- `editable`: edits the rendered page as one text. Only changed blocks are written back; tables and raw HTML open as Markdown source.
- `markdown-edit` and `markdown-history`: the events it fires for an edit, and for undo or redo. The element never changes the document itself.
- `--jolly-markdown-width` (80ch by default) and `--jolly-markdown-background`, to match the color behind the element.

`LiveMarkdown.open({ rooms, asset, view })` connects an element to a shared asset; `close()` disconnects it once pending edits are sent, or after 3 s.

## 🚀 Running the editor

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/editor.script dev
```

The dev server seeds `scripts/PlayerBehavior.ts` and `shaders/Wave.tsl.ts` under `assets/`; delete that directory to seed it again.

`window.scriptEditor.document` exposes the script document from the console.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/editor.script test
$ pnpm --filter @jolly-pixel/editor.script test:e2e
$ pnpm --filter @jolly-pixel/editor.script lint
```

The Playwright suite covers what no DOM mock can reproduce.

## License

MIT
