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
- A History button with the tag count, opened by resting on it or by a
  click, which keeps it open. It lists the current version, the tags and the
  restore points, newest first, and opens the picked one. Save version sits
  at the bottom of the list. Hidden on a share link and in offline mode.
- On a `?tag=` page, a read-only banner in place of the two above: the tag
  and its date and message, Back to current, Restore this version and Delete
  this version. The bar gets the `viewing` attribute.
- The editor's own controls, from the `view` slot (see below).
- A View only chip while the member's role cannot write the target, once the
  editor called
  [`context.access.target`](../contract/EditorDefinition.md#access).
- An Offline chip while the server is unreachable.
- A Profiler toggle once the editor attached its
  [profiler dock](../runtime/EditorRuntime.md#profiler), pressed while the
  dock shows, with a dot while a capture records. It is disabled, with the
  reason as its title, while the editor blocks the dock.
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

## The `view` slot

An editor puts its view controls (grid, lighting, overlays) in the bar
through the `view` slot. They sit at the start of the bar, after History or
after the read-only banner of a `?tag=` page, behind a short horizontal
dash. The bar draws the dash only while the slot holds an element and
something comes before it.

```html
<jolly-editor-toolbar>
  <my-editor-view-bar slot="view"></my-editor-view-bar>
</jolly-editor-toolbar>
```

- The bar stays shown while the slot holds an element, even when `sources`
  offers nothing else.
- Inside the slot, `--jolly-control-height` and `--jolly-icon-button-size`
  are the bar's control height, so a `jolly-button` lines up with the bar's
  own buttons at every density.
- Give each button a `title`: the bar clips what overflows it, so a tooltip
  drawn under a button would be cut off. Menus opened with `openBelow` are
  not clipped.
- The slot is as wide as its content. Fold its controls with the slotted
  element's own `@container` rules when the bar gets narrow.

### Grouping controls

`EDITOR_TOOLBAR_VIEW_STYLES` styles the controls the way the bar expects;
add it to the slotted element's styles.

- The buttons of a `.group` join into one segmented tile.
- A `jolly-button` in a `.group` fills brighter while its `pressed` is
  `true`.
- A `.separator` between groups is the same short horizontal dash the bar
  draws before the slot: 8px of `--jolly-border`, with `--jolly-space-1`
  on each side.
- Set `EDITOR_TOOLBAR_POPOVER_GAP` as the `gap` of a `jolly-context-menu` a
  button opens, so the menu sits as far from the bar as the snapping
  popover.

```ts
import { EDITOR_TOOLBAR_VIEW_STYLES } from "@jolly-pixel/editor.host/ui";

static override styles = [EDITOR_TOOLBAR_VIEW_STYLES];

html`
  <div class="group" role="group" aria-label="Grid">
    <jolly-button
      icon="view-grid"
      icon-only
      label="Grid"
      title="Grid"
      .pressed=${grid}
    ></jolly-button>
  </div>
  <span class="separator" role="separator" aria-orientation="vertical"></span>
  <jolly-editor-snap-control></jolly-editor-snap-control>
`;
```

### Popovers

`ToolbarPopover` gives an element of the bar a button that opens a popover.
Create it in the element, add `toolbarPopoverStyles` to its styles and render
both parts:

```ts
#popover = new ToolbarPopover(this, { openOnHover: {} });

html`
  ${this.#popover.renderTrigger({
    title: "Reference image",
    content: html`<jolly-icon name="image"></jolly-icon>`,
    iconOnly: true
  })}
  ${this.#popover.renderPopover("Reference image", html`…`)}
`;
```

- An element holds one `ToolbarPopover`.
- `title` is the tooltip. It also names the button when `iconOnly` is set.
- `tool` sets `data-tool`, and `active` sets `data-active` for the element to
  style. Both are off by default, like `disabled`.
- `openOnHover`, `closeOnHoverLeave`, `placeAgainst`, `onOpen` and `onPin` are
  the options of `PopoverController`. Without them the popover opens on click.
- `close()` closes the popover, and does nothing when it is closed.

### Snapping

`<jolly-editor-snap-control>` is the snapping control of the bar: a magnet
button that turns snapping on and off, and an arrow that opens the snapping
settings under it, by resting on the arrow or by a click. It edits the fields
of a preference scope, so the same settings also show on the Settings page.

```ts
html`
  <jolly-editor-snap-control
    label="Snap (G)"
    toggle="snap"
    .preferences=${preferences}
    .scope=${SCENE_PREFERENCES}
    .settings=${["snapTo", "snapMove", "snapRotate"]}
  ></jolly-editor-snap-control>
`;
```

- `label` names the magnet button. Include the shortcut in it.
- `toggle` is the key of the boolean field the magnet flips. It defaults to
  `"snap"`.
- `settings` lists the keys shown in the popover, in order: boolean, enum and
  range fields. Other keys are skipped.
- The control follows the preferences, and draws nothing until `preferences`
  and `scope` are both set.
- The popover stays open after a field was clicked, until a click outside or
  <kbd>Escape</kbd>.
