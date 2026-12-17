# Camera

`CameraComponent` turns an actor into a camera. It owns a
`THREE.PerspectiveCamera` or `THREE.OrthographicCamera`, registers
itself with the [Renderer](../systems/renderer.md) on `awake()`, and
updates its projection whenever the canvas or its settings change.

```ts
world.createActor("camera")
  .addComponent(CameraComponent, {
    fov: 60,
    near: 0.5,
    far: 2000
  });
```

## The actor drives the camera

The camera copies the actor's world matrix before every draw, so writes to
the `THREE.Camera` are overwritten on the next frame:

```ts
// ❌ silently reverted every frame
component.threeCamera.position.set(10, 10, 5);

// ✅
component.actor.transform.local.position = { x: 10, y: 10, z: 5 };
component.actor.transform.lookAt({ x: 0, y: 0, z: 0 });
```

A camera actor parented to another actor follows it.

## Options

```ts
interface CameraOptions {
  projectionMode?: "perspective" | "orthographic";
  fov?: number;
  near?: number;
  far?: number;
  orthographicScale?: number;
  viewport?: RenderViewport | null;
  depth?: number;
  cullingMask?: LayerMask | number;
  overlay?: boolean;
  addAudioListener?: boolean;
  postProcessing?: PostProcessing | null;
  render?: boolean;
}
```

| Option | Default | Description |
| ------ | ------- | ----------- |
| `projectionMode` | `"perspective"` | |
| `fov` | `45` | Vertical field of view, degrees |
| `near` | `0.1` | Near clipping plane |
| `far` | `10000` | Far clipping plane |
| `orthographicScale` | `1` | Ortho half-height in world units |
| `viewport` | `null` | Normalized rect, each value clamped to `[0, 1]`; `null` is the full canvas |
| `depth` | `0` | Render order, lower first |
| `cullingMask` | `LayerMask.ALL` | Layers the camera draws, as a `LayerMask` or its bits; see [layers](#layers) |
| `overlay` | `false` | Draws over the earlier cameras without the scene background; see [overlays](#overlays) |
| `addAudioListener` | `false` | Attaches the world's `THREE.AudioListener` |
| `postProcessing` | `null` | Builds the camera's output node; see [post-processing](#post-processing) |
| `render` | `true` | Registers the camera with the renderer; `false` keeps the settings without drawing |

`CAMERA_DEFAULTS` holds these defaults.

> [!NOTE]
> The default `near`/`far` ratio is 100,000:1, which leaves little depth
> precision far out. For large worlds, raise `near`, or enable
> `logarithmicDepthBuffer` through the
> [renderer's `webgpu` options](../systems/renderer.md#configuration).

## Viewport and depth

`depth` orders cameras within a frame: lower renders first. `viewport`
restricts a camera to a normalized rect of the canvas, with `y = 0` at the
bottom.

```ts
// Split screen
world.createActor("p1").addComponent(CameraComponent, {
  viewport: { x: 0, y: 0, width: 0.5, height: 1 }
});
world.createActor("p2").addComponent(CameraComponent, {
  viewport: { x: 0.5, y: 0, width: 0.5, height: 1 }
});
```

A camera with a `viewport` erases that part of the canvas before it draws. A
later camera that hides an earlier one completely makes the renderer
[skip the hidden camera](../systems/renderer.md#cameras-render-components).

## Layers

A camera draws the objects of an actor when its `cullingMask` shares at least
one layer with the actor's `layers`, a `LayerMask` of `@jolly-pixel/ecs`.
Every camera draws every layer by default, and every actor starts on layer 0.
Lights follow the same rule: a camera lights its view only with the lights of
the actors it draws.

```ts
import { LayerMask } from "@jolly-pixel/ecs";

const kHud = 1;

hud.layers = LayerMask.from([kHud]);
world.createActor("hud-camera").addComponent(CameraComponent, {
  cullingMask: LayerMask.from([kHud]),
  depth: 1,
  overlay: true
});
mainCamera.configure({
  cullingMask: LayerMask.ALL.without(kHud)
});
```

`cullingMask` returns the camera's mask. In a scene file the Camera
component stores it as `cullingMask` bits; bits that are not an integer from
0 to `0xFFFFFFFF` read as every layer.

## Overlays

Every camera draws the scene background, so a second full-screen camera hides
the first one. Set `overlay` on a camera that draws over the others, such as a
HUD or a held weapon: it draws no background, always ends up in front of what
earlier cameras drew, and skips the scene's own post-processing, glow
included. Its own `postProcessing`, if any, still replaces what is behind.

## Post-processing

`postProcessing` returns the output node of a `THREE.RenderPipeline`
that replaces the camera's direct render. See
[post-processing](../systems/renderer.md#post-processing).

```ts
import { pass } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  return pass(scene, camera);
};

// Back to a direct render
camera.postProcessing = null;
```

## Runtime changes

`configure(settings)` takes any of `projectionMode`, `fov`, `near`, `far`,
`orthographicScale`, `viewport`, `depth`, `cullingMask` and `overlay`, and
keeps the ones it is not given. The projection matrix is rewritten at once; the render order applies
on the next draw. `settings` returns the current values, with `viewport` as
a `Viewport` and `cullingMask` as a `LayerMask`.

```ts
camera.configure({
  fov: 75,
  near: 0.5,
  far: 5000,
  viewport: null,
  depth: 10
});
```

A new `projectionMode` replaces `threeCamera` with one of the other kind,
keeping its attached objects and culling mask:

```ts
camera.configure({ projectionMode: "orthographic" });
```

`projection` is the `CameraProjection` behind `threeCamera`: a
`PerspectiveProjection` or an `OrthographicProjection`.
`projection.requirePerspective()` returns the `THREE.PerspectiveCamera`
and throws for an orthographic projection.

## See also

- [Camera3DControls](camera-3d-controls.md): first-person controller
- [OrbitFlyCamera](orbit-fly-camera.md): fly camera with an optional orbit/elastic pivot
- [Renderer](../systems/renderer.md): how cameras are drawn
