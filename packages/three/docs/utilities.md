# Utilities

Standalone helpers exported from `@jolly-pixel/three`.

## Coordinates

### `projectToClient`

```ts
function projectToClient(
  camera: THREE.Camera,
  canvas: ClientTarget,
  point: THREE.Vector3Like
): THREE.Vector2Like | null;
```

Projects a world point to client coordinates over `canvas.getBoundingClientRect()`, y pointing down. Use it to place HTML over a 3D view or to aim synthetic pointer events.

The camera's world matrices are refreshed first, so a camera moved since the last render projects from its new pose. Returns `null` when the point is outside the camera's near and far range, including behind it.

```ts
const anchor = projectToClient(camera, renderer.domElement, object.position);
if (anchor !== null) {
  label.style.translate = `${anchor.x}px ${anchor.y}px`;
}
```

### `clientToNdc`

```ts
function clientToNdc(
  canvas: ClientTarget,
  clientX: number,
  clientY: number,
  target?: THREE.Vector2
): THREE.Vector2 | null;
```

The inverse of `projectToClient`: maps client coordinates over `canvas.getBoundingClientRect()` to normalized device coordinates, `-1` to `1` with y pointing up, ready for `Raycaster.setFromCamera`.

Points outside the canvas map past that range rather than being clamped, so a drag that leaves the canvas keeps tracking. The result is written into `target` when given, otherwise into a new `Vector2`. Returns `null` when the canvas has no area.

```ts
const pointer = new THREE.Vector2();

canvas.addEventListener("pointermove", (event) => {
  if (clientToNdc(canvas, event.clientX, event.clientY, pointer) !== null) {
    raycaster.setFromCamera(pointer, camera);
  }
});
```

### `ClientTarget`

```ts
interface ClientTarget {
  getBoundingClientRect(): Pick<
    DOMRectReadOnly,
    "left" | "top" | "width" | "height"
  >;
}
```

Any element works, a canvas included. Tests can pass a plain object returning fixed bounds.

## Rays

### `intersectGround`

```ts
function intersectGround(
  ray: THREE.Ray,
  options?: GroundHitOptions
): GroundHit | null;

interface GroundHitOptions {
  maxDistance?: number; // Infinity
  halfSize?: number; // Infinity, half the side of a square around the origin
}

interface GroundHit {
  point: THREE.Vector3;
  distance: number; // from the ray origin
}
```

Meets the `y = 0` plane. Returns `null` when the ray runs parallel to it or away from it, when the point lies outside the square, or when it is farther than `maxDistance`.

```ts
const pivot = intersectGround(raycaster.ray, { maxDistance: 100 })?.point ??
  raycaster.ray.at(10, new THREE.Vector3());
```

### `enterBox`

```ts
function enterBox(
  ray: THREE.Ray,
  box: THREE.Box3,
  target?: THREE.Vector3
): THREE.Vector3 | null;
```

Writes the point where the ray enters `box` into `target`, or a new `Vector3`. Returns `null` when the ray misses the box or starts inside it, so a camera inside a box can still pick what lies beyond.

### `pickBox`

```ts
function pickBox(
  ray: THREE.Ray,
  boxes: Iterable<THREE.Box3>
): number | null;
```

Returns the index of the box the ray enters first, following `enterBox`, or `null` when it enters none.

### `pickPoint`

```ts
function pickPoint(
  ray: THREE.Ray,
  points: Iterable<THREE.Vector3Like>,
  radius: number
): number | null;
```

Returns the index of the point closest to the ray origin among those within `radius` of the ray, or `null`. A point behind the origin counts by its distance to the origin.

```ts
const index = pickPoint(raycaster.ray, markers.map((marker) => marker.position), 0.25);
```

## Snapping

### `snapValue`

```ts
function snapValue(
  value: number,
  step: number,
  offset?: number // 0
): number;
```

Rounds `value` to the closest line of a grid spaced by `step` and shifted by `offset`; an offset of half the step lands on cell centers. A step that is not a positive finite number leaves the value untouched. Never returns `-0`.

```ts
type SnapStep = number | THREE.Vector3Like | null;
```

A step shared by every axis, one per axis, or `null` for none, as `TransformControls`, `BoxControls` and `DragPlacement` take it.

## Dragging

### `DragPlacement`

Moves an object with the pointer, on the ground plane or on an upright plane facing the camera. On the ground it can also rest the object on a surface under the pointer.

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
  grab: THREE.Vector3Like; // the point the pointer grabbed, in world space
  eye: THREE.Vector3Like; // the camera position, which the vertical plane faces
  footprint: DragFootprint;
}

interface DragFootprint {
  position: THREE.Vector3Like;
  bounds: THREE.Box3; // world bounds of what the object draws
}

type DragPlacementSnap = Pick<TransformSnapOptions, "translate" | "grid">;
```

#### follow(ray, surface, snap, target): boolean

Writes the new position into `target` and returns `true`, or returns `false` and leaves `target` alone when the ray misses the drag plane.

- `"ground"` moves `x` and `z` by how far the pointer travelled on the horizontal plane through `grab`; `"vertical"` moves only `y`.
- With a `surface` point and a ground plane, the object rests on it instead: the bottom of `bounds` sits on the point and the center of `bounds` sits above it. Once the surface is gone, sliding resumes from the rest position. A `"vertical"` plane ignores `surface`.
- `snap` rounds the moved axes with `snapValue`, `translate` as the step and `grid` as the offset. Pass `{}` for a free move.

## Canvas

### `createCanvas2D`

```ts
function createCanvas2D(
  width: number,
  height: number
): Canvas2D;

interface Canvas2D {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
}
```

Creates a canvas of the given size, in pixels, with its 2D context, for canvas-backed textures. Throws when no 2D context is available.

```ts
const { canvas, context } = createCanvas2D(64, 64);
context.fillRect(0, 0, 32, 32);

const texture = new THREE.CanvasTexture(canvas);
```

## Render targets

### `renderToTarget`

```ts
function renderToTarget(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Object3D,
  camera: THREE.Camera,
  target: THREE.RenderTarget
): void;
```

Renders `scene` into `target` over a transparent clear, then puts back the
renderer's render target, clear color, clear alpha and `autoClear`, even when
the render throws.

### `ReadbackPixels`

```ts
class ReadbackPixels {
  static fromRenderTarget(
    renderer: THREE.WebGPURenderer,
    target: THREE.RenderTarget
  ): Promise<ReadbackPixels>;
  static fromReadback(readback: PixelReadback): ReadbackPixels;

  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;

  toImageData(): ImageData;
}

interface PixelReadback {
  data: THREE.TypedArray;
  width: number;
  height: number;
  bottomUp: boolean;
}
```

Turns the bytes of `readRenderTargetPixelsAsync` on an sRGB RGBA8 target into
tightly packed, top-down, straight-alpha RGBA that a 2D canvas can draw.

- Row padding is dropped. WebGPU pads each row to 256 bytes; the stride is
  derived from `data.length`.
- Set `bottomUp` on the WebGL backend, which reads the bottom row first.
- Premultiplied colors are divided by alpha in linear light, so an
  antialiased edge keeps its color instead of darkening.

`fromRenderTarget` reads the whole target and sets `bottomUp` from the
renderer's coordinate system. `fromReadback` takes bytes already read.

```ts
renderToTarget(renderer, scene, camera, target);
const pixels = await ReadbackPixels.fromRenderTarget(renderer, target);
context.putImageData(pixels.toImageData(), 0, 0);
```
