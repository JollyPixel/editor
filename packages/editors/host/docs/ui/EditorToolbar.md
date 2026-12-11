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

## Edges

The bar is as tall as a `jolly-pane-group` tab strip,
`--jolly-row-height` plus twice `--jolly-space-1`, so it lines up with a
docked pane header at every density.

It is padded with `--jolly-edge-top` above and `--jolly-edge-start` and
`--jolly-edge-end` at its ends, each falling back to `--jolly-space-1`, and
with `--jolly-space-1` below. Its controls grow by what the top inset leaves,
so they reach the top of the bar. Inside a `jolly-dock-layout` the column
next to an expanded dock gets `0px` on that side, so the bar meets the dock
flush; see the edge insets of `jolly-dock-layout` in `@jolly-pixel/ui`. A
page in a studio frame sets all three to `0px` on its root, since the
studio's 4px gutter around the frame already provides them.

## sources: EditorToolbarSources | null

`context.toolbar`, built by the host for the current launch. From it the bar
shows, from start to end:

- The asset as its folder and name. A click opens a search over the assets
  of the same kind and opens the picked one. Hidden inside a shell, which
  picks the asset itself, and on a share link.
- A History button with the tag count. It lists the current version, the
  tags and the restore points, newest first, and opens the picked one. Save
  version sits at the bottom of the list. Hidden on a share link and in
  offline mode.
- On a `?tag=` page, a read-only banner in place of the two above: the tag
  and its date and message, Back to current, Restore this version and Delete
  this version. The bar gets the `viewing` attribute.
- A View only chip while the member's role cannot write the target, once the
  editor called
  [`context.access.target`](../contract/EditorDefinition.md#access).
- An Offline chip while the server is unreachable.
- A More actions menu, opened under its button by resting on it or by a
  click, which also focuses its first item. It holds:
  - Inside a shell, Open in new window in a frame, or Move back to the studio
    in a window of its own, with its shortcut. It calls
    [`shell.toggleWindow()`](../shell/Shell.md#moving-between-frame-and-window).
  - A Tours submenu while at least one tour is registered, with Welcome…
    first when the editor greets. Its button is the tour replay target.
  - The asset actions, when the asset is shown: rename, export, export a
    dependency, import, then delete and reset offline data.

The bar hides itself (`empty` attribute) when there is nothing to show.
