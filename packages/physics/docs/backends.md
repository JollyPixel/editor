# Writing a backend

A backend runs the simulation behind [`PhysicsWorld`](./PhysicsWorld.md). Any
npm package can provide one. A JollyPixel project installs it, selects it in
Settings › Project › Game, and uses it in Play and in exported games.

## Module

The module exports `PHYSICS_BACKEND`:

```ts
import type { PhysicsBackendModule } from "@jolly-pixel/physics";
import { JoltBackend } from "./JoltBackend.ts";

export const PHYSICS_BACKEND: PhysicsBackendModule = {
  contract: 1,
  load: () => JoltBackend.load()
};
```

```ts
interface PhysicsBackendModule {
  readonly contract: number;
  load(): Promise<PhysicsBackend>;
}
```

- `contract`: the version of the contract the backend implements. Write the
  number, not `PHYSICS_CONTRACT`: the player compares the two and refuses a
  backend whose number differs. `PHYSICS_CONTRACT` is `1` and rises only when
  existing backends must change.
- `load()`: initializes the engine, WebAssembly included. The player calls it
  before the first scene that uses physics, and calls it again if it rejected.

## Package

`package.json` names the module and the label Settings shows:

```json
{
  "name": "@acme/physics.jolt",
  "type": "module",
  "jollypixel": {
    "physics": {
      "module": "./dist/backend.js",
      "label": "Jolt"
    }
  }
}
```

`module` is one browser-ready ES module file inside the package. Bundle
everything into it, with the WebAssembly inlined as base64: the player serves
and exports this file alone. It may import `@jolly-pixel/physics`, which the
player provides; mark it as external in your bundler. Bundle
`@jolly-pixel/math`, which the player does not provide.

A package is listed when it is in the `dependencies` of the project's own
`package.json` and declares both fields.

## Testing

Run the [contract cases](./testing.md) in the package's own test suite. They
pin the behaviour scenes rely on when a project switches engines.
