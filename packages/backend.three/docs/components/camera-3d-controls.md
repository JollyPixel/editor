# Camera3DControls

First-person controls: keys move the actor and the mouse turns it. Put them on
the actor of a [camera](./camera.md). They keep their speed in slow motion and
while the game is paused.

```ts
import {
  Camera3DControls,
  CameraComponent
} from "@jolly-pixel/backend.three";

const camera = world.createActor("camera")
  .addComponent(CameraComponent, { addAudioListener: true })
  .addComponent(Camera3DControls, {
    speed: 15,
    rotationSpeed: 0.5
  });

camera.transform.local.position = { x: 10, y: 10, z: 5 };
camera.transform.lookAt({ x: 0, y: 0, z: 0 });
```

## Options

```ts
interface Camera3DControlsOptions {
  speed?: number; // 7.5, units per second
  rotationSpeed?: number; // 1
  maxRollUp?: number; // π / 2, highest pitch in radians
  maxRollDown?: number; // -π / 2, lowest pitch in radians
  bindings?: {
    forward?: InputKeyboardAction; // "KeyW"
    backward?: InputKeyboardAction; // "KeyS"
    left?: InputKeyboardAction; // "KeyA"
    right?: InputKeyboardAction; // "KeyD"
    up?: InputKeyboardAction; // "Space"
    down?: InputKeyboardAction; // "ShiftLeft"
    lookAround?: "left" | "middle" | "right"; // "middle", held to look
  };
}
```

## Properties

```ts
interface Camera3DControls {
  set speed(value: number);
  set rollSpeed(value: number); // the rotationSpeed option
}
```
