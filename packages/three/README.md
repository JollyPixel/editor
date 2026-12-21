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

Rendering requires `THREE.WebGPURenderer`.

### Components

- [AreaBox](docs/AreaBox.md): translucent box for zones.
- [MarqueeBox](docs/MarqueeBox.md): empty box with animated dashed edges, for 3D selections.
- [BoxControls](docs/BoxControls.md): moves, resizes, turns and mirrors either box with the pointer.
- [Grid](docs/Grid.md): ground grid that follows the camera.
- [MeshHighlight](docs/mesh-highlight/index.md): local and peer selection highlights.
- [Scene gizmos](docs/SceneGizmos.md): camera, light, audio and anchor markers.
- [StrokedLines](docs/StrokedLines.md): thick lines with a halo.
- [StudioSky](docs/Skies.md): neutral background for a viewport.
- [TransformControls](docs/TransformControls.md): translate, rotate and scale gizmo.
- [Utilities](docs/utilities.md): coordinates, ray picking, snapping, dragging and render target helpers.

### Network

Exported from `@jolly-pixel/three/network`. Requires the optional `@jolly-pixel/network` peer dependency.

- [Peer frustums](docs/network/frustums.md): shows where peers are looking from.
- [PeerHighlightSync](docs/network/selection.md): shares selection and hover.

## 🧪 Benchmarks

Measures what each component adds to a frame, in Chromium with WebGPU: draw
calls, triangles, CPU time with a still and an orbiting camera, and GPU time.

```bash
pnpm --filter @jolly-pixel/three bench
pnpm --filter @jolly-pixel/three bench --task TransformControls --samples 25
```

Times are medians of paired frames with and without the component. The
`Control` row adds nothing, so its value shows the noise. Compare numbers from
one machine only, with no other GPU-heavy application open. `--json` prints
JSON.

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
