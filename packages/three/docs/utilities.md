# Utilities

Standalone helpers exported from `@jolly-pixel/three`.

## Coordinates

`canvas` can be any object with a `getBoundingClientRect()` method.

### projectToClient(camera, canvas, point): THREE.Vector2Like | null

Projects a world point to client coordinates, to place HTML over a 3D view. Returns `null` when the point is outside the near and far range of the camera.

```ts
const anchor = projectToClient(camera, renderer.domElement, object.position);
if (anchor !== null) {
  label.style.translate = `${anchor.x}px ${anchor.y}px`;
}
```

### clientToNdc(canvas, clientX, clientY, target?): THREE.Vector2 | null

Converts client coordinates to the `-1` to `1` range that `Raycaster.setFromCamera()` takes. Points outside the canvas go past that range. Returns `null` when the canvas has no area.

```ts
if (clientToNdc(canvas, event.clientX, event.clientY, pointer) !== null) {
  raycaster.setFromCamera(pointer, camera);
}
```

### castPointer(camera, canvas, pointer, target?): THREE.Raycaster | null

Returns a raycaster going through a pointer event. Returns `null` when the canvas has no area. Pass `target` to reuse a raycaster.

```ts
const hits = castPointer(camera, canvas, event)?.intersectObjects(meshes) ?? [];
```

## Rays

### intersectGround(ray, options?): GroundHit | null

Returns the `point` and `distance` where the ray meets a horizontal plane, or `null`.

```ts
interface GroundHitOptions {
  height?: number; // 0
  maxDistance?: number; // Infinity
  halfSize?: number; // Infinity, half the side of a square around the origin
}
```

### enterBox(ray, box, target?): THREE.Vector3 | null

Returns the point where the ray enters `box`. Returns `null` when it misses the box or starts inside.

### pickBox(ray, boxes): number | null

Returns the index of the first box the ray enters.

### pickPoint(ray, points, radius): number | null

Returns the index of the closest point within `radius` of the ray.

## Snapping

### snapValue(value, step, offset?): number

Rounds `value` to a multiple of `step`, shifted by `offset` (`0`). An offset of half the step lands on cell centers. A step that is not positive returns `value` unchanged.

## Dragging

### DragPlacement

Moves an object with the pointer, along the ground or vertically.

```ts
import { DragPlacement } from "@jolly-pixel/three";

const placement = new DragPlacement({
  plane: "ground",
  grab: hit.point,
  eye: camera.getWorldPosition(new THREE.Vector3()),
  footprint: {
    position: object.position,
    bounds: new THREE.Box3().setFromObject(object)
  }
});

canvas.addEventListener("pointermove", () => {
  if (placement.follow(raycaster.ray, null, { translate: 1, grid: 0.5 }, target)) {
    object.position.copy(target);
  }
});
```

```ts
interface DragPlacementOptions {
  plane: "ground" | "vertical";
  grab: THREE.Vector3Like; // the point grabbed by the pointer
  eye: THREE.Vector3Like; // the camera position
  footprint: {
    position: THREE.Vector3Like;
    bounds: THREE.Box3; // world bounds of the object
  };
}
```

#### follow(ray, surface, snap, target): boolean

Writes the new position into `target`. Returns `false` when the ray misses the drag plane.

- `surface` is a point to rest the object on, or `null` to slide along the ground. Ignored by a `"vertical"` drag.
- `snap` takes the `translate` and `grid` fields of [`TransformControls`](./TransformControls.md#snapping), and always rounds the position. Pass `{}` for a free move.

## Canvas and render targets

### createCanvas2D(width, height): Canvas2D

Creates a `canvas` with its 2D `context`, for canvas-backed textures. Throws when no 2D context is available.

### createCaptureTarget(width?, height?): THREE.RenderTarget

Creates an antialiased sRGB render target, ready for the two helpers below. The size defaults to `1` by `1`.

### renderToTarget(renderer, scene, camera, target): void

Renders `scene` into `target` over a transparent background, then restores the renderer state.

### ReadbackPixels.fromRenderTarget(renderer, target): Promise\<ReadbackPixels\>

Reads an sRGB RGBA8 render target into pixels that a 2D canvas can draw, exposed as `data`, `width`, `height` and `toImageData()`.

```ts
const target = createCaptureTarget(512, 512);
renderToTarget(renderer, scene, camera, target);
const pixels = await ReadbackPixels.fromRenderTarget(renderer, target);
context.putImageData(pixels.toImageData(), 0, 0);
```

Use `ReadbackPixels.fromReadback({ data, width, height, bottomUp })` for bytes you already read. Set `bottomUp` on the WebGL backend.
