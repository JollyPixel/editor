# OrbitFlyControls

The free-fly controls of the JollyPixel editors, handy in a prototype or a
debug view. They can also orbit a point. Put them on the actor of a
[camera](./camera.md).

```ts
import {
  CameraComponent,
  OrbitFlyControls
} from "@jolly-pixel/backend.three";

const controls = world.createActor("camera")
  .addComponent(CameraComponent, { fov: 60 })
  .addComponentAndGet(OrbitFlyControls, {
    position: { x: 8, y: 12, z: 32 },
    focusMode: "lock"
  });

controls.enterOrbitFocus({ x: 0, y: 0, z: 0 });
```

- Move with WASD or the arrows, Space and Shift.
- Look with the middle button, Alt and the left button, or I, J, K and L.
- The wheel changes the speed, or the distance while orbiting.

## Options

```ts
interface OrbitFlyControlsOptions {
  position?: Vector3Like; // { x: 16, y: 20, z: 40 }
  yaw?: number; // 0, radians
  pitch?: number; // -0.2, radians
  moveSpeed?: number; // 18, units per second
  mouseSensitivity?: number; // 0.003
  invertY?: boolean; // false
  focusMode?: "none" | "lock" | "elastic"; // "none"
  keys?: OrbitFlyKeys; // OrbitFlyKeys.default
}
```

`"lock"` orbits the point given to `enterOrbitFocus()`. `"elastic"` trails
behind a point that the keys move.

## Methods

Set `enabled` to `false` to freeze the camera. `camera` is the
`CameraComponent` of the actor; reading it throws when there is none.

### teleport(pose): void

Moves the camera at once.

### enterOrbitFocus(point?): void

Orbits `point`, in `"lock"` mode.

### exitOrbitFocus(): void

Flies freely again.

### frame(bounds: THREE.Box3): void

Moves back until `bounds` fits the view. Throws without a `CameraComponent` on
the actor.
