# CameraComponent

Turns an actor into a camera. Move the actor to move the camera; writes to
the `THREE.Camera` itself are overwritten on every frame.

```ts
import { CameraComponent } from "@jolly-pixel/backend.three";

const actor = world.createActor("camera");
const camera = actor.addComponentAndGet(CameraComponent, { fov: 60 });

actor.transform.local.position = { x: 10, y: 10, z: 5 };
actor.transform.lookAt({ x: 0, y: 0, z: 0 });

camera.configure({ fov: 75 });
```

Add [Camera3DControls](./camera-3d-controls.md) or
[OrbitFlyControls](./orbit-fly-controls.md) to the same actor to move it with
the keyboard and the mouse.

## Options

```ts
interface CameraOptions {
  projectionMode?: "perspective" | "orthographic"; // "perspective"
  fov?: number; // 45, vertical, in degrees
  orthographicScale?: number; // 1, half-height in world units
  near?: number; // 0.1
  far?: number; // 10000
  viewport?: RenderViewport | null; // null, the full canvas
  depth?: number; // 0, lower draws first
  cullingMask?: LayerMask | number; // LayerMask.ALL
  overlay?: boolean; // false
  addAudioListener?: boolean; // false, hears sounds from the camera
  postProcessing?: PostProcessing | null; // null
}
```

If distant surfaces flicker, raise `near`. See the renderer page for
[post-processing](../rendering/renderer.md#post-processing).

## Properties

```ts
interface CameraComponent {
  readonly threeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly settings: Readonly<CameraSettings>;
  postProcessing: PostProcessing | null;
}
```

## Methods

### configure(settings): this

Changes any option except `addAudioListener` and `postProcessing`.

## Split screen

`viewport` is a part of the canvas, from 0 to 1, with `y: 0` at the bottom:

```ts
world.createActor("player-1").addComponent(CameraComponent, {
  viewport: { x: 0, y: 0, width: 0.5, height: 1 }
});
world.createActor("player-2").addComponent(CameraComponent, {
  viewport: { x: 0.5, y: 0, width: 0.5, height: 1 }
});
```

## Layers and overlays

A camera draws the actors that share a layer with its `cullingMask`. An
`overlay` camera draws over the previous ones without the background. Together
they keep a held weapon from sinking into walls:

```ts
import { LayerMask } from "@jolly-pixel/ecs";

const kWeapon = 1;

weapon.layers = LayerMask.from([kWeapon]);
sun.layers = LayerMask.from([0, kWeapon]);
mainCamera.configure({
  cullingMask: LayerMask.ALL.without(kWeapon)
});
world.createActor("weapon-camera").addComponent(CameraComponent, {
  cullingMask: LayerMask.from([kWeapon]),
  depth: 1,
  overlay: true
});
```

Actors start on layer 0. Lights follow layers too, so the sun above is on both:
a camera only uses the lights it can see.
