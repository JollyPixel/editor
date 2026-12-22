# `jolly-floating`

A movable, resizable window holding one pane.

```html
<jolly-floating x="8" y="8" width="320" height="360">
  <jolly-pane heading="Inspector"></jolly-pane>
</jolly-floating>
```

## Properties

```ts
interface Floating {
  x: number; // default 8
  y: number; // default 8
  width: number; // default 320
  height: number; // default 360
  minWidth: number; // attribute min-width, default 160
  minHeight: number; // attribute min-height, default 80
  hidden: boolean;
  // Attribute storage-key, default: page path and pane key.
  storageKey: string;
  storage: StorageAdapter; // property only, default LocalStorageAdapter

  dragging: boolean; // set by a dock layout
}
```

Position, size and `hidden` are stored. Inside a `jolly-dock-layout`, the
layout stores them instead.

## Events

```ts
interface FloatingEvents {
  "jolly-move": { x: number; y: number; };
  "jolly-move-end": { x: number; y: number; };
  "jolly-resize": JollyResizeDetail;
  "jolly-resize-end": JollyResizeDetail;
}
```

## Methods

```ts
moveTo(x: number, y: number): void; // kept in the viewport
raise(): void; // above the other floating windows
clampToView(): void;
pane(): PaneElement | null;
```

## Parts

`resize-handle-right`, `resize-handle-bottom`, `resize-handle-corner`.
