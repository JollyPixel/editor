# TransformControls

A gizmo to translate, rotate and scale one `THREE.Object3D`. It keeps the same size on screen, and extends `THREE.Controls`.

```ts
import { TransformControls } from "@jolly-pixel/three";

const controls = new TransformControls(camera, renderer.domElement, {
  mode: "rotate",
  orientation: "local",
  snap: {
    rotate: Math.PI / 12
  }
});

scene.add(controls.helper);
controls.attach(object);
controls.addEventListener("change", ({ quaternion }) => {
  saveRotation(quaternion);
});
```

Add `helper` to the scene: it holds the visible gizmo. Pass `null` as the element to connect later with `connect()`.

## Options

```ts
interface TransformControlsOptions {
  mode?: "translate" | "rotate" | "scale"; // "translate"
  orientation?: TransformOrientation; // "world"
  pivot?: TransformPivot; // "origin"
  snap?: TransformSnapOptions; // free movement
  axes?: { x?: boolean; y?: boolean; z?: boolean; }; // false hides every handle of the axis
  limits?: THREE.Box3 | null; // null, clamps translation, in the parent's space
  extent?: THREE.Vector3Like | null; // null, size of the target at scale 1
  pixelSize?: number | null; // null, gizmo size in CSS pixels, replaces appearance.size
  appearance?: TransformGizmoAppearanceOptions;
}
```

Every option is also a live property.

Set `extent` so that a dragged side follows the pointer while scaling. Without it, the scale is a ratio of the pointer's distances to the pivot.

### Orientation

```ts
type TransformOrientation =
  | "world"
  | "local" // the target's axes
  | "parent" // the target parent's axes
  | "view" // the camera's axes
  | THREE.QuaternionLike; // fixed axes, in world space
```

Scaling always uses `"local"`.

### Pivot

Where the gizmo sits, and the fixed point of rotation and scaling.

```ts
type TransformPivot =
  | "origin" // the target's position
  | THREE.Vector3Like // a point in the target's local space
  | THREE.Object3D; // follows another object
```

With a pivot other than `"origin"`, rotating and scaling also move the target.

### Snapping

```ts
interface TransformSnapOptions {
  translate?: number | THREE.Vector3Like | null; // step, in world units
  grid?: number | THREE.Vector3Like | null; // offset of the grid lines
  rotate?: number | null; // step, in radians
  scale?: number | THREE.Vector3Like | null; // step
  scaleGrid?: number | THREE.Vector3Like | null; // offset of the scale steps
}
```

- `translate` alone rounds the distance travelled: with a step of `1`, `x = 0.25` moves to `1.25`.
- `translate` with `grid` rounds the position instead: `grid: 0` moves `x = 0.25` to `1`, and `grid: 0.5` to `1.5`.
- `rotate` and `scale` round the resulting value, not the change.
- Assigning `snap` replaces every field.
- Hold <kbd>Alt</kbd> to suspend snapping.

## Appearance

Assigning `appearance` replaces every field, ends the active gesture and rebuilds the handles. To resize only, use the `size` property. Dimensions are relative to the gizmo, whose rotate rings have a radius of `1`.

Editors start from the shared `COMPACT_GIZMO_APPEARANCE` preset:

```ts
new TransformControls(camera, canvas, {
  appearance: {
    ...COMPACT_GIZMO_APPEARANCE,
    viewRing: false
  }
});
```

```ts
interface TransformGizmoAppearanceOptions {
  size?: number; // 0.09, fraction of the camera scale
  gap?: number; // 0, distance between the origin and the axis handles
  directions?: "positive" | "negative" | "both"; // "positive"
  handle?: TransformAxisHandleOptions; // { kind: "arrow" }, translate handles
  scaleHandle?: TransformAxisHandleOptions; // { kind: "cube" }
  axes?: TransformAxesAppearanceOptions; // overrides per axis
  center?: false | TransformCenterAppearanceOptions; // false
  planes?: false | TransformPlaneAppearanceOptions; // two-axis handles
  rings?: TransformRingAppearanceOptions; // rotate rings
  viewRing?: false | TransformViewRingAppearanceOptions; // screen-facing rotate ring
  outline?: false | TransformOutlineOptions; // dark, 2 CSS pixels wide
  picker?: TransformPickerOptions; // size of the invisible hit areas
  hoverColor?: THREE.ColorRepresentation; // "#ffd452"
  activeColor?: THREE.ColorRepresentation; // "#ffd452"
  hideAligned?: boolean; // false, hide handles too aligned with the view to drag
  flipTowardCamera?: boolean; // false, point handles toward the camera
  idleOpacity?: number; // 1, opacity while no handle is hovered or dragged
  hideInactive?: boolean; // false, show only the dragged handle
  depthTest?: boolean; // false, true lets the scene hide the gizmo
  renderOrder?: number; // 20
}
```

- `handle.kind` is `"arrow"`, `"sphere"`, `"cube"` or `"slab"`.
- `axes: { y: false }` removes the handles of an axis. To toggle one at runtime, use the `axes` property of the controls.
- `center` is only decorative unless `interactive: true`, which moves on the view plane or scales uniformly.

See `src/transform-controls/types.ts` for the nested options.

## Properties

On top of the live options:

```ts
readonly helper: THREE.Object3D;
readonly target: THREE.Object3D | null;
readonly camera: THREE.Camera;
readonly dragging: boolean;
readonly hoveredHandle: TransformHandle | null;
readonly activeHandle: TransformHandle | null;
size: number;
```

`object` is the camera, as on every `THREE.Controls`. The attached object is `target`.

```ts
type TransformHandle =
  | { kind: "axis"; axis: "x" | "y" | "z"; direction: 1 | -1; } // also rotate rings
  | { kind: "plane"; normal: "x" | "y" | "z"; } // normal "y" moves on X and Z
  | { kind: "center"; }
  | { kind: "view"; };
```

## Methods

### attach(target): void

Shows the gizmo on `target`.

### detach(): void

Hides the gizmo and ends the active gesture.

### isOverHandle(event): boolean

Tells whether a pointer event hits a handle. Check it before your own picking so the handle wins over the objects behind it.

### cancel(): void

Ends the active gesture and restores the transform. <kbd>Escape</kbd> does the same.

### connect(element): void

### disconnect(): void

Ends the active gesture and removes the listeners. The target stays attached.

### dispose(): void

Disconnects, detaches and releases the gizmo.

## Events

- `start`: a gesture begins.
- `change`: the target moved, including when a cancel restores it.
- `end`: the gesture ended. Adds `changed` and `cancelled` to the event.

```ts
interface TransformGestureEvent {
  mode: "translate" | "rotate" | "scale";
  handle: TransformHandle;
  position: THREE.Vector3; // local
  quaternion: THREE.Quaternion; // local
  scale: THREE.Vector3; // local
  worldPosition: THREE.Vector3;
}
```

The values are copies.

Suspend the camera controls during a gesture:

```ts
controls.addEventListener("start", () => {
  orbit.enabled = false;
});
controls.addEventListener("end", () => {
  orbit.enabled = true;
});
```
