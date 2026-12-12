# PhysicsWorld

The simulation a backend package provides. Code written against this contract
runs on any backend.

Two backends exist: `@jolly-pixel/physics.rapier` and the experimental
`@jolly-pixel/physics.box3d`. Switching keeps every description and call
valid; bodies may still move a little differently.

```ts
import { RapierBackend } from "@jolly-pixel/physics.rapier";

const backend = await RapierBackend.load();
const world = backend.createWorld({ gravity: { x: 0, y: -9.81, z: 0 } });

const ball = world.createBody({ kind: "dynamic", position: { x: 0, y: 5, z: 0 } });
ball.attach({ shape: { type: "sphere", radius: 0.5 } });

world.step(1 / 60);
```

## PhysicsBackend

```ts
interface PhysicsBackend {
  readonly name: string;
  createWorld(options?: PhysicsWorldOptions): PhysicsWorld;
}

interface PhysicsWorldOptions {
  gravity?: Vector3Like; // default DEFAULT_GRAVITY, { x: 0, y: -9.81, z: 0 }
}
```

A backend loads its engine before handing out a `PhysicsBackend`, so
`createWorld()` is synchronous.

## Properties

```ts
interface PhysicsWorld {
  gravity: Vector3Like;
}
```

Reading `gravity` returns a copy.

## Methods

### createBody(desc: BodyDesc): PhysicsBody

Adds a body with no collider. See [`PhysicsBody`](./PhysicsBody.md). Throws
after `dispose()`.

### step(seconds: number): void

Advances the simulation by `seconds`. Call it with a fixed delta. Throws after
`dispose()`.

### drainContacts(listener: ContactListener): void

Calls `listener` for each contact that started or ended during the last
`step()`, then forgets them. Events not drained before the next `step()` are
dropped.

```ts
interface ContactEvent {
  started: boolean; // false when the two colliders stopped touching
  first: PhysicsCollider;
  second: PhysicsCollider;
  touch: ContactTouch | null;
}

interface ContactTouch {
  point: Vector3Like; // world space, the average of the first contact manifold's points
  normal: Vector3Like; // unit length, from `first` towards `second`
}

type ContactListener = (event: ContactEvent) => void;

function reversedTouch(touch: ContactTouch): ContactTouch;
```

`reversedTouch()` returns a new touch seen from `second`: the same point and
the opposite normal.

`touch` is set on a started contact between two solid colliders. It is
`null` on an ended contact, on a contact with a sensor, and when the engine
has no contact point yet. Two sensors never report a contact.

### Queries

Queries skip sensors and the colliders of `exclude`. A collider is tested
when one of its `groups.memberships` bits is in the query's `filter`, and
its `groups.filter` is not zero. See
[`CollisionGroups`](./ColliderShape.md#collisiongroups).

```ts
interface QueryFilter {
  exclude?: PhysicsBody;
  filter?: number; // default ALL_COLLISION_GROUPS
}

interface CastHit {
  collider: PhysicsCollider;
  distance: number; // along the direction, in world units
  point: Vector3Like; // on the hit collider
  normal: Vector3Like; // the hit collider's surface normal
}
```

### castRay(ray: Ray): CastHit | null

Returns the nearest collider along the ray, or `null` when nothing is within
`maxDistance` or `direction` has zero length.

```ts
interface Ray extends QueryFilter {
  origin: Vector3Like;
  direction: Vector3Like; // need not be normalized
  maxDistance: number;
}
```

### castShape(cast: ShapeCast): CastHit | null

Sweeps `shape` from `position` along `direction` and returns the first
collider it touches, or `null` when nothing is within `maxDistance` or
`direction` has zero length. `distance` is how far the shape travelled.
A shape that starts inside a collider hits it at distance 0.

```ts
interface ShapeCast extends ShapeOverlap {
  direction: Vector3Like; // need not be normalized
  maxDistance: number;
}
```

### overlapShape(overlap: ShapeOverlap): PhysicsCollider[]

Returns every collider that `shape` overlaps, in no particular order.

```ts
interface ShapeOverlap extends QueryFilter {
  shape: QueryShape; // box, sphere or capsule
  position: Vector3Like;
  rotation?: QuaternionLike; // default IDENTITY_ROTATION, { x: 0, y: 0, z: 0, w: 1 }
}
```

### dispose(): void

Frees the engine's memory. A second call does nothing.
