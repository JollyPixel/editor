# ColliderShape

The shape and material of a collider, passed to
[`PhysicsBody.attach()`](./PhysicsBody.md).
Shapes are plain data, in world units.

```ts
body.attach({
  shape: { type: "capsule", halfHeight: 0.5, radius: 0.3 },
  offset: { x: 0, y: 0.8, z: 0 },
  friction: 0.2
});
```

## Shapes

```ts
type ColliderShape =
  | { type: "box"; halfExtents: Vector3Like; }
  | { type: "sphere"; radius: number; }
  | { type: "capsule"; halfHeight: number; radius: number; } // along Y
  | { type: "trimesh"; vertices: Float32Array; indices: Uint32Array; };
```

- A capsule's total height is `2 * (halfHeight + radius)`.
- `vertices` holds `x, y, z` triples relative to the collider; `indices` holds
  three vertex indices per triangle. Use a trimesh on fixed bodies: it has no
  volume, so it gives a dynamic body no mass.
- A triangle collides on its front face only, the side from which its
  vertices run counter-clockwise.
- Triangles that share an edge through the same two vertex indices form one
  surface: a body rolling or sliding across that edge does not catch on it.
  Triangles that only repeat the positions may catch, so weld the vertices.
  Two trimeshes never share an edge, even when they touch.
- `QueryShape` is the box, sphere or capsule a query sweeps or overlaps.

## ColliderDesc

```ts
interface ColliderDesc {
  shape: ColliderShape;
  offset?: Vector3Like; // relative to the body, default origin
  rotation?: QuaternionLike; // relative to the body, default identity
  friction?: number; // default 0.5
  restitution?: number; // bounciness, default 0
  density?: number; // default 1
  sensor?: boolean; // reports contacts without pushing back, default false
  groups?: CollisionGroups; // default every group, colliding with every group
}
```

`COLLIDER_DEFAULTS` holds the material defaults.

## CollisionGroups

```ts
interface CollisionGroups {
  memberships: number; // the groups the collider is in
  filter: number; // the groups it collides with
}

const COLLISION_GROUP_COUNT = 16;
const ALL_COLLISION_GROUPS = 0xFFFF;

function collisionMask(mask: number): number;
```

Each is a 16-bit mask, one bit per group; higher bits are ignored.
`collisionMask()` returns the bits of `mask` that count, and a backend applies
it to every mask it receives. Two
colliders collide, and report contacts, when each one's `memberships` share a
bit with the other's `filter`.

```ts
const kPlayer = 0b01;
const kGhost = 0b10;

ghost.attach({
  shape: { type: "sphere", radius: 0.5 },
  groups: { memberships: kGhost, filter: ALL_COLLISION_GROUPS & ~kPlayer }
});
```
