<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Three.js components shared by the editors

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/three
# or
$ yarn add @jolly-pixel/three
```

## 👀 Usage example

```ts
import { Grid } from "@jolly-pixel/three";

const grid = new Grid({
  cell: { size: 1 },
  section: { size: 10 }
});
scene.add(grid); // self-updating: no manual .update() call needed
```

## 📚 API

### Components

- [AreaBox](docs/AreaBox.md): Translucent axis-aligned area, moved and resized on a grid by [BoxControls](docs/BoxControls.md).
- [Grid](docs/Grid.md): Ground-plane grid mesh. (TSL, `THREE.WebGPURenderer`).
- [MarqueeBox](docs/MarqueeBox.md): Empty axis-aligned box with animated two-color dashed edges, for 3D selections, moved and resized by [BoxControls](docs/BoxControls.md). (TSL, `THREE.WebGPURenderer`).
- [MeshHighlight](docs/mesh-highlight/index.md): Draws local and peer selection, with outline and postprocess rendering techniques.
- [Scene gizmos](docs/SceneGizmos.md): Wireframe camera frustum, light, audio and anchor markers for an editor viewport.
- [Skies](docs/Skies.md): Studio, day and night background nodes for an editor viewport. (TSL, `THREE.WebGPURenderer`).
- [TransformControls](docs/TransformControls.md): Customizable translate, rotate and scale gizmo for one `THREE.Object3D`, with a configurable orientation and pivot.

### Utilities

- [Utilities](docs/utilities.md): Coordinate conversions between world, client and normalized device space (`projectToClient`, `clientToNdc`), ray picking (`intersectGround`, `pickBox`, `pickPoint`), `snapValue`, `DragPlacement` for dragging objects with the pointer, and `createCanvas2D` for canvas-backed textures.

### Network

Optional integrations are exported from `@jolly-pixel/three/network`.

- [Network guide](docs/network/index.md): Peer cameras, selection, and hover presence with `@jolly-pixel/network`.

## ✨ Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

## 📃 License

MIT

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
