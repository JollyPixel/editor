# Scene gizmos

Markers for objects that draw nothing on their own: cameras, lights, sounds and anchors. They are drawn over the scene, and their icons keep the same size on screen.

```ts
import { CameraGizmo, LightGizmo } from "@jolly-pixel/three";

const cameraGizmo = new CameraGizmo();
const lightGizmo = new LightGizmo();
scene.add(cameraGizmo, lightGizmo);

cameraGizmo.update({
  projection: "perspective",
  fov: 50,
  near: 0.1,
  far: 1000,
  orthographicScale: 10
}, cameraActor.matrixWorld);
lightGizmo.update(sun);

lightGizmo.selected = true;
```

Add gizmos to the scene root and call `update()` every frame. Each one has:

- a `selected` property, which draws it in `selectedColor`;
- a `selectedColor` option, `GIZMO_SELECTED_COLOR` (`"#f5c46b"`) by default;
- a `dispose()` method.

## CameraGizmo

A camera icon and its frustum.

```ts
interface CameraGizmoOptions {
  color?: THREE.ColorRepresentation; // "#aab4c3"
  selectedColor?: THREE.ColorRepresentation;
  aspect?: number; // 16 / 9
  depth?: number; // 3, longest drawn distance past near
}

interface CameraGizmoLens {
  projection: "perspective" | "orthographic";
  fov: number; // degrees
  near: number;
  far: number;
  orthographicScale: number; // view height in world units
}
```

### update(lens, matrixWorld): void

The scale of `matrixWorld` is ignored.

To pick the frustum lines, set up the raycaster with `setFromCamera()`.

## LightGizmo

An icon for the type of light, tinted with its color. When selected, it also shows the direction, cone or range of a directional, spot or point light.

### update(light): void

## AudioGizmo

A speaker icon.

### update(position, color): void

## AnchorGizmo

A wireframe octahedron with the axes of a point. Takes a `color` option, `"#6bc4f5"` by default.

### update(matrixWorld): void

The scale of `matrixWorld` is ignored.

## GizmoIcon

The sprite behind those icons, to mark any other object. Position it yourself.

```ts
import { GIZMO_SELECTED_COLOR, GizmoIcon } from "@jolly-pixel/three";

const icon = new GizmoIcon("rigid-body", GIZMO_SELECTED_COLOR);
icon.position.copy(body.position);
scene.add(icon);
```

```ts
type GizmoIconGlyph =
  | "camera" | "point" | "spot" | "directional"
  | "hemisphere" | "ambient" | "rect-area"
  | "speaker" | "listener" | "audio-zone"
  | "rigid-body" | "joint"
  | "text" | "script" | "anchor" | "prefab"
  | "warning";
```

`glyph`, `color` (white by default) and `selected` can change at any time.
