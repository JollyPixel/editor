# EditorToolbar

`<jolly-editor-toolbar>` is the bar above an editor's viewport. Importing
`@jolly-pixel/editor.host/ui` defines it.

```html
<div class="viewport-column">
  <jolly-editor-toolbar></jolly-editor-toolbar>
  <div id="viewport">
    <canvas></canvas>
  </div>
</div>
```

```ts
import "@jolly-pixel/editor.host/ui";

const toolbar = document.querySelector("jolly-editor-toolbar")!;
toolbar.sources = context.toolbar;
```

The bar takes its own row and never overlaps the canvas, so put it in a
column above the element that holds the canvas.

## sources: EditorToolbarSources | null

`context.toolbar`, built by the host for the current launch. From it the bar
shows:

- An Asset select and an Asset actions menu: rename, export, export a
  dependency, import, delete. Hidden inside a shell, which picks the asset
  itself, and on a share link.
- A Version select with Save, Restore and Delete version. Hidden on a share
  link and in offline mode. A `?tag=` page shows the tag read-only.
- A View only badge while the member's role cannot write the target, once the
  editor called
  [`context.access.target`](../contract/EditorDefinition.md#access).
- An Offline badge while the server is unreachable.
- A Tours button while at least one tour is registered.
- A window button inside a shell, at the end of the bar: Open in new window
  in a frame, Move back to the studio in a window of its own. It calls
  [`shell.toggleWindow()`](../shell/Shell.md#moving-between-frame-and-window).

The bar hides itself (`empty` attribute) when there is nothing to show.
