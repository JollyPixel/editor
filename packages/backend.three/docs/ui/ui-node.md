# UINode

Places an actor on the screen, and keeps it there when the canvas resizes.
[UISprite](./ui-sprite.md) extends it. Its actor must be a child of the
[UIRenderer](./ui-renderer.md) actor.

```ts
import { UINode } from "@jolly-pixel/backend.three";

const node = world.createActor("minimap", { parent: hud })
  .addComponentAndGet(UINode, {
    anchor: { x: "right", y: "top" },
    offset: { x: -16, y: -16 },
    size: { width: 100, height: 100 }
  });
```

## Options

```ts
interface UINodeOptions {
  anchor?: {
    x?: "left" | "center" | "right"; // "center"
    y?: "top" | "center" | "bottom"; // "center"
  };
  offset?: { x?: number; y?: number; }; // 0
  size?: { width?: number; height?: number; }; // 0
  pivot?: { x?: number; y?: number; }; // 0.5
}
```

- Sizes and offsets are in CSS pixels.
- `anchor` puts the element against an edge of the screen, fully visible.
- `offset` moves it from there: positive `x` goes right, positive `y` goes up.
- `pivot` shifts it by a share of its size: `0` moves it half its size right or
  up, and `1` half its size left or down.

## Methods

### addChildren(object: THREE.Object3D): void

Attaches a three.js object to the element.
