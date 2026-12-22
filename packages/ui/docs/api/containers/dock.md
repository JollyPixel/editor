# `jolly-dock`

Places panes along one edge, with a resize handle.

```html
<jolly-dock key="left" side="left" collapsible>
  <jolly-pane key="hierarchy" heading="Hierarchy"></jolly-pane>
</jolly-dock>
```

## Properties

```ts
interface Dock {
  side: "left" | "right" | "top" | "bottom"; // default "left"
  align: "start" | "end" | null; // default null
  overlay: boolean; // covers the content instead of shrinking it
  key: string;
  size: number; // px, default 240
  collapsible: boolean; // double-click or Enter on the handle
  collapsed: boolean;
  double: boolean; // accepts a second column
  // Attribute share-tone: every pane takes the tone of the first one.
  shareTone: boolean;
  drop: "any" | "tabs" | "none"; // default "any"
  minSize: number; // attribute min-size, default 120
  maxSize: number; // attribute max-size, default Infinity
  storageKey: string; // attribute storage-key
  storage: StorageAdapter; // property only, default LocalStorageAdapter

  readonly empty: boolean;
  readonly split: boolean; // the second column holds a pane
  readonly sharedTone: IconTone | null;
}
```

- `drop="tabs"`: a dropped pane joins a tab group instead of stacking.
- `drop="none"`: no pane can be dropped in the dock.
- `double` only applies to a left or right dock that is not an overlay. `size`,
  `minSize` and `maxSize` are per column.
- An empty dock takes no space, unless it is an overlay.

## Events

```ts
interface DockEvents {
  "jolly-resize": JollyResizeDetail; // while the handle moves
  "jolly-resize-end": JollyResizeDetail;
}

interface JollyResizeDetail {
  width: number;
  height: number;
  collapsed: boolean;
}
```

## Methods

```ts
// Panes and groups, of both columns by default.
slots(column?: "primary" | "secondary"): DockSlot[];
panes(): PaneElement[]; // grouped panes included
```

## Slots and styling

- Slots: default, `secondary` (the second column).
- `--jolly-dock-handle-size`: default `4px`.
- An overlay dock lets pointer events through around its panes.
