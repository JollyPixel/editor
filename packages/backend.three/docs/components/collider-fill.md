# ColliderFill

A translucent green `THREE.Mesh` that shades one collider, for an editor
that shows which collider is being edited. It is drawn over the scene and
raycasts never hit it.

```ts
import { ColliderFill } from "@jolly-pixel/backend.three/physics";

const fill = new ColliderFill();
scene.add(fill);
fill.draw(collider, actorScale, { x: 0, y: 0, z: 0 });
```

## draw(collider, scale, origin): void

Sizes the fill to `collider` scaled by `scale`, the way `RigidBody` scales
it, and moves it to the scaled offset plus `origin`. The geometry is rebuilt
only when the scaled shape changes. A `trimesh` draws nothing.

The fill takes no rotation: put it under a group that carries the actor's
world rotation.

## dispose(): void

Disposes the geometry and the material.
