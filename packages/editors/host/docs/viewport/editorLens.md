# EDITOR_LENS

The field of view (60 degrees) and far plane (2000 units) of the 3D editors,
from `@jolly-pixel/editor.host/viewport`. Give it to the `CameraComponent` that
sits beside the `OrbitFlyControls` of the editor.

```ts
const flyControls = world.createActor("camera")
  .addComponent(CameraComponent, EDITOR_LENS)
  .addComponentAndGet(OrbitFlyControls);
```
