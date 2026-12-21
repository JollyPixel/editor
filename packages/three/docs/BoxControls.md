# BoxControls

Moves, resizes, turns and mirrors one [`AreaBox`](./AreaBox.md) or [`MarqueeBox`](./MarqueeBox.md) with the pointer. It extends `THREE.Controls`.

```ts
import { AreaBox, BoxControls } from "@jolly-pixel/three";

const controls = new BoxControls<AreaBox>(camera, renderer.domElement, {
  snap: 1,
  moveAxes: "xz",
  resizeAxes: "xz"
});

controls.attach(area);
controls.addEventListener("change", ({ min, size }) => {
  persist(min, size);
});
```

Pass `null` as the element to connect later with `connect()`.

## Gestures

- **Drag the box**: move it on the ground plane.
- **<kbd>Ctrl</kbd> or <kbd>⌘</kbd> + drag the box**: move it vertically. Needs `moveAxes: "xyz"`.
- **Drag a face arrow**: move that face, the opposite one stays fixed.
- **Click or drag the corner arc**: request quarter turns. Needs `rotateAxes: "y"`.
- **Click a mirror chip**: request a mirror along its axis. Needs `flipAxes`.
- **Hold <kbd>Alt</kbd>**: suspend snapping.
- **<kbd>Escape</kbd>**: cancel the gesture.

## Options

```ts
interface BoxControlsOptions {
  snap?: number | THREE.Vector3Like | null; // 1, null for free movement
  snapBypass?: boolean; // true, lets Alt suspend snapping
  minSize?: THREE.Vector3Like | null; // one snap step per axis
  bounds?: THREE.Box3 | null; // null, limits in parent space
  moveAxes?: "xz" | "xyz"; // "xz"
  resizeAxes?: "xz" | "xyz" | "none"; // "xz"
  rotateAxes?: "y" | "none"; // "none"
  flipAxes?: "xz" | "xyz" | "none"; // "none"
  pivot?: THREE.Vector3 | null; // center of quarter turns in parent space, null for the box center
  handleSize?: number; // 0.035, fraction of the viewport height
  handlePixelSize?: number | null; // null, in CSS pixels, replaces handleSize
}
```

Every option is also a live property.

Snapping is absolute: a box at `x = 0.3` lands on a multiple of the step at the first move.

## Properties

```ts
readonly box: TBox | null; // the attached box
readonly dragging: boolean; // true between start and end
readonly camera: THREE.Camera;
```

## Methods

### attach(box, options?): boolean

Shows the handles on `box`. Pass the `pointerdown` that selected it as `options.from` to start dragging with the same press; returns whether that press was claimed.

```ts
canvas.addEventListener("pointerdown", (event) => {
  if (controls.isOverHandle(event)) {
    return;
  }

  const area = pick(event);
  if (area === null) {
    controls.detach();
  }
  else {
    controls.attach(area, { from: event });
  }
}, true);
```

Listen in the capture phase, as above, so the box wins over the camera controls.

### detach(): void

Hides the handles and ends the active gesture.

### isOverHandle(event): boolean

Tells whether a pointer event hits a handle. Check it before your own picking, since handles sit outside the box.

### cancel(): void

Ends the active gesture and restores the box. Turns and mirrors already requested are not undone.

### connect(element): void

### disconnect(): void

Ends the active gesture and removes the listeners.

### dispose(): void

Disconnects, detaches and releases the handles.

## Events

```ts
interface BoxControlsEventMap {
  start: { mode; axis };
  change: { mode; axis; min; size }; // the box moved or resized
  rotate: { axis: "y"; turns: 1 | -1 };
  flip: { axis };
  end: { mode; axis; min; size; changed; cancelled };
}
```

- `mode` is `"move"`, `"resize"`, `"rotate"` or `"flip"`.
- `axis` is `"x"`, `"y"` or `"z"`, and `null` for a move.
- `min` and `size` are copies.
- `changed` is `false` when nothing moved or a cancel undid it.

Disable the camera controls on `start` and enable them on `end`.

## Turning and mirroring

The controls never turn or mirror the box themselves. `rotate` and `flip` are requests: apply them to your model, then write the new `position` and `size` to the box.

```ts
controls.addEventListener("rotate", ({ turns }) => {
  placement.turn(turns);
  syncBox(placement);
});
```

`turns: 1` is counter-clockwise seen from above. A drag fires `rotate` once per quarter turn. Mirrors always go through the box center.
