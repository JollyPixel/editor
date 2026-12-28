# Adding physics

Pass a `collider` factory to the view. `PhysicsVoxelCollider` adds the voxels to
a `@jolly-pixel/physics` world, and `@jolly-pixel/physics.rapier` provides one
backed by Rapier.

```ts
import { PhysicsSystem } from "@jolly-pixel/physics/ecs";
import { RapierBackend } from "@jolly-pixel/physics.rapier";
import { PhysicsVoxelCollider } from "@jolly-pixel/voxel.renderer";
import { VoxelRenderer } from "@jolly-pixel/voxel.renderer/engine";
import * as THREE from "three";

const backend = await RapierBackend.load();
const physicsSystem = PhysicsSystem.attach(runtime.world, backend);

const map = runtime.world.createActor("map");
map.addComponent(VoxelRenderer, {
  document: { layers: ["Ground"] },
  collider: (context) => new PhysicsVoxelCollider({
    world: physicsSystem.ownedBodies(map),
    placement: new THREE.Matrix4().fromArray(map.transform.global.matrix),
    ...context
  })
});
```

- `ownedBodies(map)` makes ray hits and contacts name the `map` actor. Without
  an actor, pass `physicsSystem.physics`.
- `placement` is the world matrix of the map, read once. Without it the colliders
  stay at the origin.
- Colliders follow edits. A hidden layer has none.

## What collides

- Each chunk is one fixed triangle mesh of the outer surface, so bodies roll
  across blocks without catching on their edges.
- The mesh is hollow. A body that starts inside a block falls through it.
- Cubes and slabs collide as boxes, other built-in shapes with their own faces.
- Set `collidable: false` on a block for decoration.

## In a scene file

Set `collision: true` on the `VoxelMap` component and give its
[definition](../api/VoxelRenderer.md#scene-files) a collider. The world needs its
`PhysicsSystem` before the scene loads.

```ts
import { VoxelMapDefinition } from "@jolly-pixel/voxel.renderer/engine";

const definition = new VoxelMapDefinition({
  collider: (actor) => (context) => new PhysicsVoxelCollider({
    world: PhysicsSystem.require(actor.world).ownedBodies(actor),
    placement: new THREE.Matrix4().fromArray(actor.transform.global.matrix),
    ...context
  })
});
```

## Another physics engine

Return your own `VoxelCollider` from the factory:

```ts
interface VoxelCollider {
  rebuildChunk(key: string, collision: VoxelChunkCollision): void;
  removeChunk(key: string): void;
  dispose(): void;
}
```

`rebuildChunk()` replaces whatever `key` held. `collision.origin` is the world
corner of the chunk, and `collision.geometries` holds its drawn geometries,
relative to that corner.
