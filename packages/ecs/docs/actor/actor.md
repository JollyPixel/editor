# Actor

An `Actor` is a named node of the scene tree with a
[Transform](actor-transform.md). It has no rendering or logic of its own:
[components](actor-component.md) add them. It extends
[ActorTree](actor-tree.md), so it holds child actors, which move with it.

## Creating an actor

```ts
import { Actor } from "@jolly-pixel/ecs";

const player = new Actor(world, { name: "Player" });
```

Each actor gets a numeric `id`, counted from 0 in each world, and a random
16-character hex `persistentId`. `toString()` returns
`"$name:$id-$persistentId"`.

```ts
console.log(`${player}`);
// "Player:0-a1b2c3d4e5f60708"
```

Pass `persistentId` to restore a known id, such as one from a saved scene.
The constructor throws when another actor of the world holds it.
`world.sceneManager.actors.find(persistentId)` looks an actor up by its id.

The constructor accepts an `ActorOptions` object:

```ts
interface ActorOptions {
  /** Display name used for tree lookups, mirrored on the scene graph node. */
  name: string;
  /** Parent actor; `null` adds to the scene root. @default null */
  parent?: Actor | null;
  /** Initial visibility of the actor node. @default true */
  visible?: boolean;
  /** Render layers, see Layers. @default LayerMask.DEFAULT */
  layers?: LayerMask;
  /** Restored persistent id. @default a new random id */
  persistentId?: string;
  /** Survives scene changes, see below. @default false */
  persistent?: boolean;
  /** Hints for the backend, see Render hints. @default the parent's hints */
  render?: RenderHints;
}
```

Without a `parent`, the actor is added at the root of the scene.

```ts
const hand = new Actor(world, {
  name: "RightHand",
  parent: player
});

// Nested actors can be found by path through ActorTree
const found = world.sceneManager.tree.findActor("Player/RightHand");
```

## Render hints

`actor.render` is a `RenderHints` value the backend reads when it builds the
actor's node. It never changes for the life of the actor.

```ts
const hints = RenderHints.NONE.inherit({ static: true });
const rock = new Actor(world, { name: "Rock", render: hints });
```

- `static`: the backend may stop recomputing the actor's transform each frame.
  Writing the transform still moves it.
- `batch`: the backend may draw the actor's meshes together with other
  batched meshes that share their material.
- `inherit(json)` returns hints with the fields `json` sets and keeps the
  others. `RenderHints.NONE` sets neither.

## Layers

`actor.layers` is the `LayerMask` of the render layers the actor is on. A
camera draws the actor when its culling mask shares one of these layers. An
actor starts on layer 0 only, and its children do not take its layers.

```ts
const hud = new Actor(world, { name: "Hud", layers: LayerMask.from([1]) });

hud.layers = hud.layers.with(2);
hud.layers.has(1); // true
```

A new actor pushes its mask to its [scene graph node](#scene-graph-node), and
so does setting `layers`; setting an equal mask does nothing. With the three.js backend, the mask covers
every object under the actor's group, including the ones added later, and stops
at nested actors.

`LayerMask` is an immutable set of layers 0 to 31:

- `LayerMask.from(layers)` builds a mask from layer numbers;
  `new LayerMask(bits)` from its bits, an integer from 0 to `0xFFFFFFFF`.
  Both throw a `RangeError` out of range. `LayerMask.parse(value)` returns
  `undefined` instead, for any value that is not such bits.
- `LayerMask.NONE`, `LayerMask.DEFAULT` (layer 0) and `LayerMask.ALL`.
- `has(layer)`, `overlaps(mask)`, `equals(mask)` and `isDefault` read it;
  `with(layer)` and `without(layer)` return a new mask.
- `layers()` iterates its layers in order, `bits` holds its bits, and
  `JSON.stringify` writes the bits.

## Adding components

`addComponent` returns the actor for chaining; `addComponentAndGet` returns
the component. See [ActorComponent](actor-component.md) for the lifecycle.

```ts
import { ModelRenderer } from "@jolly-pixel/backend.three";

const player = new Actor(world, { name: "Player" })
  .addComponent(ModelRenderer, { asset: KnightModel })
  .addComponent(PlayerBehavior);
```

```ts
const camera = actor.addComponentAndGet(Camera3DControls, {
  fov: 75
});
```

## Retrieving components

Use `findComponent` to look up a component by class or by type name.
Use `findComponents` to iterate over all matching instances:

```ts
const behavior = actor.findComponent(PlayerBehavior);

for (const enemyScript of actor.findComponents(EnemyBehavior)) {
  enemyScript.reset();
}
```

A type name infers its component when the package that owns it registers the
name, as the ones of `@jolly-pixel/backend.three`, `@jolly-pixel/physics/ecs`
and `@jolly-pixel/voxel.renderer/engine` do:

```ts
const body = actor.findComponent("RigidBody"); // RigidBody | null
```

Register your own by augmenting `ComponentTypes` with the `typeName` the
component gives to `super()`. This is not the type a
[scene file](../systems/scene-file.md) stores: a `VoxelMap` there builds a
`VoxelRenderer`. Any other name returns a plain `ActorComponent`.

```ts
declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    Health: Health;
  }
}
```

Iterating `actor.components` yields the components not pending destruction,
in the order they were added. `has(component)` checks membership, and
`updating` is `true` while one of them receives `update()` calls.

```ts
for (const component of actor.components) {
  console.log(component.typeName);
}
```

`hasComponent` takes the same class or type name and returns a
boolean. `ensureComponent` returns the component of that class when
the actor has one, and adds it with the given options otherwise:

```ts
const isCamera = actor.hasComponent("Camera");
const health = actor.ensureComponent(HealthBehavior);
```

`findComponentInChildren` searches the actor's descendants depth-first
and `findComponentInParent` walks up its ancestors, nearest first.
Neither looks at the actor itself or at an actor pending destruction.
Both return `null` when nothing matches. `findComponentsInChildren` and
`findComponentsInParent` iterate over every match in the same order.

```ts
const weapon = player.findComponentInChildren(WeaponBehavior);
const vehicle = seat.findComponentInParent(VehicleBehavior);

for (const model of player.findComponentsInChildren(ModelRenderer)) {
  model.group.visible = false;
}
```

A lookup result goes stale once the component is removed. Keep a
[live reference](live-ref.md) instead to hold on to one between frames.

## Removing components

`removeComponent` takes a component instance or a class, and destroys the
component at the end of the frame; lookups stop finding it at once. It
returns `false` when there was nothing to remove.

```ts
actor.removeComponent(ShieldBehavior);
```

## Scene graph node

`actor.node` is the [scene graph](../systems/scene-graph.md) node the
backend made for the actor. ECS pushes the actor's name, visibility,
layers, parent and local pose to it; never write the pose on the node itself.

With the three.js backend, `actor.node.object3D` is the node's
`THREE.Group`. Add meshes to it, and dispose them with `disposeObject3D`:

```ts
import { disposeObject3D } from "@jolly-pixel/backend.three";

actor.node.object3D.add(mesh);
disposeObject3D(mesh);
```

On destruction, the actor disposes its node and the Three.js children left
on it. It stops at nested actors and leaves textures alone, since they are
often shared.

## Scene tree hierarchy

[ActorTree](actor-tree.md) lookups and walks work from any actor:

```ts
for (const child of player) {
  console.log(child.name);
}
```

`findChild` looks among the direct children only, `findSibling` among the
other children of the same parent, or the other root actors, and
`findAncestor` walks up from the parent, nearest first. They match an exact
name, skip actors pending destruction and return `null` when nothing matches.

```ts
const start = platform.findSibling("Start");
const muzzle = weapon.findChild("Muzzle");
const vehicle = seat.findAncestor("Vehicle");
```

`root` returns the top-most ancestor, or the actor itself when it has
no parent. `hasDescendant(actor)` tells whether `actor` sits anywhere
below this one.

```ts
if (player.hasDescendant(pickedActor)) {
  select(pickedActor.root);
}
```

## Re-parenting

`parent` is read-only: `reparent` is the only way to move an actor, and it
keeps the actor's global position and orientation by default.

```ts
hand.reparent(otherActor);
```

Pass `keepLocal = true` to preserve the local values instead.

```ts
hand.reparent(otherActor, true);
```

## Active state

Setting `active` to `false` stops `update()` and `fixedUpdate()` for the
actor and its subtree. It keeps rendering: hide it with `transform.visible = false`. `activeInHierarchy` is `true` only when the actor and
all its ancestors are active.

```ts
enemy.active = false;
enemy.transform.visible = false;
```

A child keeps its own `active` value. Reactivating a parent does not
resume a child that was deactivated itself, and moving an actor under
an inactive parent pauses it.

## Persistent actors

A scene change destroys every actor except root actors with
`persistent: true` (option or property). They keep their children, components
and state. Destroy them yourself when no longer needed.

```ts
const player = world.createActor("Player", { persistent: true });
```

The flag only applies to root actors: a persistent child is destroyed
with its parent. When a [scene file](../systems/scene-file.md) holds an
actor whose id belongs to a live persistent actor, the live actor is
kept and the file's actor and its subtree are skipped.

## Destruction

`status` is `"alive"`, `"pending"` or `"destroyed"`.
`markDestructionPending()` marks the actor and its descendants pending: their
components receive no more callbacks, they cannot be used as a parent, and they
are destroyed at the end of the frame.

```ts
player.markDestructionPending();

if (player.pendingForDestruction) {
  // …
}
```

`destroy()` destroys the actor at once, and only once.
`pendingForDestruction` is `true` while pending and once destroyed.

## See also

- [ActorComponent](actor-component.md): the component base type
- [ActorTree](actor-tree.md): tree traversal and lookups
- [Live references](live-ref.md): components and actors that come and go
- [Transform](actor-transform.md): position, rotation, and scale
- [Behavior](../components/behavior.md): scripting with
  decorators and properties
