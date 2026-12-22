# `jolly-dock-layout`

Lets users move panes between docks, tab groups and floating windows, and
stores the arrangement.

```html
<jolly-dock-layout storage-key="editor-layout">
  <jolly-dock key="left" side="left">
    <jolly-pane key="tools" heading="Tools"></jolly-pane>
  </jolly-dock>
  <main class="viewport"></main>
</jolly-dock-layout>
```

- The element has `display: contents`: your CSS arranges its children.
- Give every dock and pane a `key`. It identifies them in the stored layout.

## Properties

```ts
interface DockLayout {
  storageKey: string; // attribute storage-key
  storage: StorageAdapter; // property only, default LocalStorageAdapter
}
```

## Events

```ts
interface DockLayoutEvents {
  // After each saved change.
  "jolly-layout-change": { snapshot: LayoutSnapshot; };
  "jolly-pane-visibility": { pane: string; visible: boolean; };
}
```

`jolly-pane-visibility` fires once per pane at start, then on change. A pane is
visible when its content is on screen: not folded, not behind another tab and
not in a collapsed dock.

## Methods

```ts
docks(): Dock[];
panes(): PaneElement[];
sync(): void; // call it after adding panes from code
resetLayout(): void; // back to the authored arrangement
snapshot(): LayoutSnapshot;
placement(pane: string): PanePlacement | null; // null when not docked
paneVisible(pane: string): boolean;
showPane(pane: string): void; // selects its tab and saves
activePanes(): string[]; // the active pane of each group
// Selects tabs without saving.
previewPanes(panes: Iterable<string>): void;

interface PanePlacement {
  dock: string;
  column: "primary" | "secondary";
  index: number; // position of the group in its column
  count: number; // groups in that column
  group: string[];
  active: boolean;
}
```

End a preview by calling `showPane()` with the earlier tabs: the next saved
change stores the previewed ones otherwise.

## Moving panes

- Dropped on a pane header or a tab strip, a pane joins that group. Elsewhere
  in a dock, it takes its own slot. Outside every dock, it floats.
- Keyboard: Space on a pane grip or a group tab grabs the pane, the arrow keys
  move it, Shift+Up or Shift+Down joins a group, Space drops it, Escape
  cancels.
- [`drop`](./dock.md#properties) limits what a dock accepts, and
  [`locked`](./pane.md#properties) keeps a pane in place.

## Edge insets

Children that are not docks, such as the viewport, get `--jolly-edge-start: 0px`
or `--jolly-edge-end: 0px` while an expanded dock, not an overlay, sits on that side. Use them
to pad content only where it meets the window edge:

```css
.viewport-toolbar {
  padding-inline:
    var(--jolly-edge-start, var(--jolly-space-2))
    var(--jolly-edge-end, var(--jolly-space-2));
}
```

## Layout data

Pure functions over the stored snapshot, from the root entry point.

```ts
interface LayoutSnapshot {
  v: number;
  docks: Record<string, DockState>; // by dock key
  floating: Record<string, FloatingState>; // by pane key
  geometry: Record<string, FloatingState>;
  panes: Record<string, { collapsed?: boolean; }>;
  folders: Record<string, Record<string, { open: boolean; }>>;
}

interface DockState {
  size?: number;
  collapsed?: boolean;
  groups: PaneGroupState[];
  secondary?: PaneGroupState[];
}

interface PaneGroupState {
  panes: string[]; // one for a pane on its own
  active: string;
}

interface FloatingState {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}
```

- `emptyLayout()`: a snapshot with nothing in it.
- `parseLayout(raw)`: `null` for absent, malformed or unsupported data.
- `serializeLayout(snapshot)`: the string the layout stores.
- `reconcileLayout(stored, declared)`: merges a stored snapshot with the
  declared docks and panes. Stored groups win.
- `dockPanes(state)`: every pane of a dock.
- `panePlacement(snapshot, pane)`, `paneVisible(snapshot, pane)`,
  `activePanes(snapshot)`: same as the methods above.
- `columnGroups(state, column)`: the groups of one column.
- `dockAddress(to)`: a dock key as `{ dock, column }`, primary by default.
