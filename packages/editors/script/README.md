Code editor for scripts, shaders and text files

## 📌 About

Private editor for `@jolly-pixel/asset.script` scripts, shaders and text files, booted through `@jolly-pixel/editor.host`.

- **Code**: a transparent `<textarea>` over lines highlighted by [sugar-high](https://github.com/huozhi/sugar-high) for the file extension (TypeScript, JavaScript, JSON, YAML, TOML, XML, HTML, CSS, Markdown). `.txt` stays plain. An edit retokenizes the whole file, and only visible lines render. The generated shader code uses the editor's own WGSL syntax.
- **Diagnostics**: scripts and shaders get wavy underlines and a colored line number for problems, refreshed 400 ms after the last edit. The server lints the text with oxlint (`lintScript` from `@jolly-pixel/scripting`), using the rules of the project's root `.oxlintrc.json` when it has one, and a Web Worker type-checks it with the TypeScript language service, which loads about 8 MB of JavaScript the first time a script opens. A studio without a server shows the type errors only. Hovering a problem or a symbol shows the message, the signature and the documentation.
- **Completions**: typing a word or a `.` lists what fits there, as does Ctrl+Space. Arrow keys and Page Up / Page Down move through the list, Enter or Tab insert the selection, Escape closes the list.
- **Brackets and quotes**: typing `(`, `[`, `{` or a quote also adds the closer when the caret sits before a space, a closer, punctuation or the line end. A quote right after a letter, a digit or a backslash stays single. Typing a closer in front of the same character steps over it, and Backspace inside an empty pair deletes both. Enter between brackets puts the closer on its own line.
- **Collaboration**: peers see each other's carets and selections. Tab / Shift+Tab indent with the file's `.editorconfig` style and size (two spaces without one), Enter keeps the indentation, Ctrl+Z / Ctrl+Y undo and redo local edits only. Tabs are drawn `tab_width` columns wide.
- **Reveal**: opened with a `line:column` reveal (one-based, such as `12:5`), the editor puts the caret there and scrolls to it. Other reveals are ignored.
- **Markdown**: a Visual | Source switch in the toolbar, remembered in the user's `markdown` preferences (Visual by default). Visual edits the rendered page (see below); Source shows the code beside a preview refreshed 150 ms after the last edit. A member who cannot edit sees the rendered page only.
- **Shader** (`.tsl.ts`): a WebGPU preview beside the code on a sphere, box, plane, torus, cylinder or capsule, rebuilt 300 ms after the last edit. Fragment and Vertex tabs show the generated WGSL, or the error with its line and column. A broken edit keeps the last working material. The geometry and size picked for each shader are saved in the user's `shader-preview` preferences, keyed by asset id, for the 128 shaders changed last; a shader left on a sphere at ×1 takes no entry.

### Shader modules

Shaders compile with `loadShader` from `@jolly-pixel/scripting/three`, as in the game build; that package documents the module format. The preview uses the declared uniform defaults, and an empty `Texture` samples black.

Shader code runs in the viewer's page, as in a game: a member who can edit a shader runs code in the tab of everyone who opens it.

### Scene component

The `./scene` export (`jollypixel.scene`) adds the inspector of the `Script` component, which `@jolly-pixel/asset.script/runtime` defines. Its slot takes a script asset, and the inspector lists that script's behaviors, then the chosen behavior's properties with their types and defaults.

While the scene previews scripts, the component builds its behavior when the class is marked `@EditorPreview()`. The scene compiles the script in the page with its first preview, recompiles 300 ms after the last edit and restarts the behavior, and keeps the last working version when one breaks. A previewed script cannot import another script yet.

It also fills the optional `shader` slot of the built-in `Mesh` and of the `Model` component. The inspector lists the shader's uniforms, and a texture uniform picks a `texture` asset. A uniform edit updates a `Mesh` material in place and rebuilds a `Model`. The scene loads the compiler with its first shader, recompiles 300 ms after the last edit, and keeps the last working material when a version breaks.

The standalone scene editor loads no component package: try it through the studio.

### Markdown element

The `./markdown` export registers `<jolly-markdown>`, used by the Markdown preview, the studio's Docs tab and its project README. Set its `markdown` property to render that text as HTML with [marked](https://github.com/markedjs/marked), sanitized by [DOMPurify](https://github.com/cure53/DOMPurify). A code fence that names a language the code editor knows, or `wgsl`, gets the code editor's colors. Links open in a new tab. Setting it again renders only the top-level blocks whose source changed, and keeps the elements of the others, unless raw HTML leaves an element open across blocks. The text renders in `::part(article)`, at most 80ch wide and aligned to the start; style that part to change its width or center it.

Set `editable` to edit the rendered page one block at a time. Clicking a paragraph, heading, list or quote makes it editable in place, with a format bar for bold, italic, strikethrough, inline code, links (Ctrl+K) and the block type; any other block (code, table, raw HTML) opens as a Markdown textarea, and so does a list or quote that holds code, a table or a rule, or a list that holds a quote or a heading. Enter splits a paragraph or heading, Backspace at its start joins it to the paragraph above, arrows at its edges move to the next block, Escape or a click elsewhere leaves it, and a click below the last block starts a new paragraph. Only the edited block is written back as Markdown: the rest of the file keeps its exact text. That block's text is escaped where it would read as Markdown, its reference links become inline links, and its hard breaks become `\`. Edits elsewhere in the text, from another peer, leave the caret where it is. A text whose raw HTML leaves an element open across blocks cannot be edited.

The element changes nothing itself: it fires `markdown-edit`, a `MarkdownEditEvent` whose `edit` replaces `deleted` with `inserted` at offset `at` of `markdown`, and `markdown-history` (`step` is `"undo"` or `"redo"`) for Ctrl+Z / Ctrl+Y. `LiveMarkdown.open({ rooms, asset, view })` joins the asset's room through `rooms`, edits it through `view` once `ready` resolves, as far as the member's rights allow, and `close()` leaves the room after waiting up to 3 s for unconfirmed edits. The studio home edits its README with it.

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

The Playwright suite types into two pages at once, which no DOM mock can reproduce.

## License

MIT
