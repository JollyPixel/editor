# Actor

An `Actor` is a named node of the scene tree with a
[Transform](actor-transform.md). It has no rendering or logic of its own:
[components](actor-component.md) add them. It extends
[ActorTree](actor-tree.md), so it holds child actors, which move with it.

## Creating an actor

```ts
const player = world.createActor("Player");
const hand = world.createActor("RightHand", {
  parent: player
});
```

`world.createActor(name, options?)` is a shortcut for
`new Actor(world, { name, ...options })`. The options are:

```ts
interface ActorOptions {
  /** Display name used for lookups. */
  name: string;
  /** Parent actor; `null` adds to the scene root. @default null */
  parent?: Actor | null;
  /** Initial visibility. @default true */
  visible?: boolean;
  /** Render layers, see Layers. @default LayerMask.DEFAULT */
  layers?: LayerMask;
  /** Restored persistent id. @default a new random id */
  persistentId?: string;
  /** Survives scene changes, see below. @default false */
  persistent?: boolean;
  /** See Render hints. @default the parent's hints */
  render?: RenderHints;
}
```

Each actor has a numeric `id`, unique in its world, and a `persistentId` that
[scene files](../systems/scene-file.md) keep. Creating an actor with a
`persistentId` already in use throws.
`world.sceneManager.actors.find(persistentId)` returns the actor holding one, or
`null`.

## Adding components

`addComponent` returns the actor for chaining; `addComponentAndGet` returns
the component. See [ActorComponent](actor-component.md) for the lifecycle.

```ts
import { ModelRenderer } from "@jolly-pixel/backend.three";

const player = world.createActor("Player")
  .addComponent(ModelRenderer, { asset: KnightModel })
  .addComponent(PlayerBehavior);
```

```ts
const camera = actor.addComponentAndGet(CameraComponent, {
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
component gives to `super()`. Any other name returns a plain
`ActorComponent`.

```ts
declare module "@jolly-pixel/ecs" {
  interface ComponentTypes {
    Health: Health;
  }
}
```

Iterating `actor.components` yields them in the order they were added.

```ts
for (const component of actor.components) {
  console.log(component.typeName);
}
```

`hasComponent` takes the same class or type name and returns a boolean.

```ts
const isCamera = actor.hasComponent("Camera");
```

Both lookups search other actors with a `scope`: `"descendants"` depth-first,
`"ancestors"` nearest first, or the whole `"scene"`. The first two leave out the
actor itself. Add `actor` to keep only the actors of that name, as in
[live references](live-ref.md#component-references).

```ts
const weapon = player.findComponent(WeaponBehavior, { scope: "descendants" });
const vehicle = seat.findComponent(VehicleBehavior, { scope: "ancestors" });
const score = this.actor.findComponent(ScoreBehavior, { scope: "scene", actor: "Hud" });

for (const model of player.findComponents(ModelRenderer, { scope: "descendants" })) {
  model.group.visible = false;
}
```

A lookup result goes stale once the component is removed. Keep a
[live reference](live-ref.md) instead to hold on to one between frames.

## Removing components

`removeComponent` takes a component instance or a class, and destroys the
component like [an actor](#destruction): lookups stop finding it at once. It
returns `false` when there was nothing to remove.

```ts
actor.removeComponent(ShieldBehavior);
```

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
name, skip destroyed actors and return `null` when nothing matches.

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
actor and its subtree. It keeps rendering: hide it with
`transform.visible = false`. `activeInHierarchy` is `true` only when the actor
and all its ancestors are active.

```ts
enemy.active = false;
enemy.transform.visible = false;
```

A child keeps its own `active` value. Reactivating a parent does not
resume a child that was deactivated itself, and moving an actor under
an inactive parent pauses it.

## Destruction

`destroy()` destroys the actor and its descendants. From then on `live` is
`false`, lookups skip them, their components receive no more callbacks, and they
cannot be used as a parent.

```ts
enemy.destroy();
enemy.live; // false
```

Their cleanup and their removal from the screen come at the end of the frame, or
before the next one when `destroy()` is called between two frames. Calling it
again does nothing.

A destroyed actor still finds its own components until they are cleaned up, so
`onDestroy()` can use them. A [live reference](live-ref.md) to them is already
`null`.

Check `live` before using an actor kept in a field:

```ts
if (this.target?.live) {
  this.follow(this.target);
}
```

## Persistent actors

A scene change destroys every actor except root actors with
`persistent: true` (option or property). They keep their children, components
and state. Destroy them yourself when no longer needed.

```ts
const player = world.createActor("Player", { persistent: true });
```

The flag only applies to root actors: a persistent child is destroyed
with its parent.

## Scene graph node

With the three.js backend, `actor.node.object3D` is the `THREE.Group` of the
actor. Add your own meshes to it, and dispose them with `disposeObject3D`:

```ts
import { disposeObject3D } from "@jolly-pixel/backend.three";

actor.node.object3D.add(mesh);
disposeObject3D(mesh);
```

- Move the actor through its [transform](actor-transform.md), never through the
  group.
- Meshes still on the group are disposed with the actor. Textures are not, since
  they are often shared.

## Layers

`actor.layers` is the `LayerMask` of the render layers the actor is on. A
camera draws the actor when its culling mask shares one of these layers. An
actor starts on layer 0 only, and its children do not take its layers.

```ts
const hud = world.createActor("Hud", { layers: LayerMask.from([1]) });

hud.layers = hud.layers.with(2);
hud.layers.has(1); // true
```

`LayerMask` is an immutable set of layers 0 to 31:

- `LayerMask.from(layers)` builds a mask from layer numbers. It throws a
  `RangeError` out of range.
- `LayerMask.NONE`, `LayerMask.DEFAULT` (layer 0) and `LayerMask.ALL`.
- `has(layer)`, `overlaps(mask)` and `equals(mask)` read it; `layers()` iterates
  its layers.
- `with(layer)` and `without(layer)` return a new mask.
- `bits` holds it as an integer, which `new LayerMask(bits)` reads back.

## Render hints

Hints that make an actor cheaper to draw. They are set at creation and read
from `actor.render`.

```ts
const rock = world.createActor("Rock", {
  render: RenderHints.NONE.inherit({ static: true })
});
```

- `static`: the actor rarely moves. Writing its transform still moves it.
- `batch`: its meshes may be drawn together with others that share their
  material.

## See also

- [ActorComponent](actor-component.md): the component base type
- [ActorTree](actor-tree.md): tree traversal and lookups
- [Live references](live-ref.md): components and actors that come and go
- [Transform](actor-transform.md): position, rotation, and scale
- [Behavior](../components/behavior.md): scripting with
  decorators and properties
