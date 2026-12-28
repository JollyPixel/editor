# @jolly-pixel/physics.box3d

Box3D backend for physics

A `@jolly-pixel/physics` backend running [Box3D][box3d], Erin Catto's 3D
physics engine, through the [box3d.js][box3d-js] WebAssembly bindings. The
module is inlined, so it loads in browsers and Node.js with no bundler setup.
The browser needs WebAssembly SIMD.

> [!WARNING]
> Box3D and box3d.js are both at version 0.1. Expect the simulation to change
> between releases.

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/physics @jolly-pixel/physics.box3d
# or
$ yarn add @jolly-pixel/physics @jolly-pixel/physics.box3d
```

## 👀 Usage example

```ts
import { Box3DBackend } from "@jolly-pixel/physics.box3d";

const backend = await Box3DBackend.load();
const world = backend.createWorld();

const ball = world.createBody({
  kind: "dynamic",
  position: { x: 0, y: 5, z: 0 }
});
ball.attach({
  shape: {
    type: "sphere",
    radius: 0.5
  }
});

world.step(1 / 60);
console.log(ball.position.y);
```

## 📚 API

**Box3DBackend** is the **PhysicsBackend** of `@jolly-pixel/physics`.

### static load()

```ts
static load(): Promise<Box3DBackend>
```

Initializes the Box3D WebAssembly module, once per page or process, and
returns a backend. Create backends through `load()` only.

### createWorld(options?)

```ts
createWorld(options?: PhysicsWorldOptions): Box3DWorld
```

Creates a world. `Box3DWorld`, `Box3DBody` and `Box3DCollider` implement
`PhysicsWorld`, `PhysicsBody` and `PhysicsCollider`.

### PHYSICS_BACKEND

```ts
const PHYSICS_BACKEND: PhysicsBackendModule
```

The entry the studio's player loads. `PHYSICS_BACKEND.load()` calls
`Box3DBackend.load()`.

### Native objects

```ts
class Box3DBackend { readonly module: Box3DModule; }
class Box3DWorld { readonly module: Box3DModule; readonly native: b3WorldId; }
class Box3DBody { readonly native: b3BodyId; }
class Box3DCollider { readonly native: b3ShapeId; }
```

Call `module` functions with a `native` id for Box3D features the contract
does not cover, such as joints or the mover functions. Destroying a native
object behind the wrapper's back leaves the wrapper broken.

## 🔍 Box3D specifics

Where the contract leaves a case open, Box3D decides:

- A world steps with 4 sub-steps.
- A body may still catch where two trimeshes meet, even when their triangles
  line up.
- `drainContacts()` reports no contact between two bodies that are each fixed
  or kinematic.

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[box3d]: https://github.com/erincatto/box3d
[box3d-js]: https://github.com/isaac-mason/box3d.js
[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
