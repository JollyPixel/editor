<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Voxel engine and renderer

<p align="center">
  <img src="./docs/images/noise-world.png">
</p>

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm install @jolly-pixel/voxel.renderer
# or
$ yarn add @jolly-pixel/voxel.renderer
```

## 👀 Usage example

Load atlas textures before creating the view:

```ts
import {
  Face,
  VoxelDocument,
  VoxelView,
  loadBlocksets,
  type BlockDefinition
} from "@jolly-pixel/voxel.renderer";

const blocksets = await loadBlocksets([
  {
    id: "default",
    src: "blockset/UV_cube.png",
    tileSize: 32
  }
]);

const blocks: BlockDefinition[] = [
  {
    id: 1,
    name: "Dirt",
    shapeId: "cube",
    collidable: true,
    defaultTexture: {
      blocksetId: "default",
      col: 2,
      row: 0
    },
    faceTextures: {
      [Face.PosY]: {
        blocksetId: "default",
        col: 0,
        row: 2
      }
    }
  }
];

const document = new VoxelDocument({
  layers: ["Ground"],
  blocks
});
const view = new VoxelView(document, {
  blocksets
});

scene.add(view.root);
view.init();
```

Place voxels through the document; the view picks the edits up:

```ts
for (let x = 0; x < 8; x++) {
  for (let z = 0; z < 8; z++) {
    document.world.placeVoxel("Ground", {
      position: {
        x,
        y: 0,
        z
      },
      blockId: 1
    });
  }
}
```

Call `view.tick(deltaTime)` from the application's frame loop. Remove
`view.root` and call `view.dispose()` during teardown; `view.dispose()` leaves
the document alone, so call `document.dispose()` once nothing else uses it.
With the JollyPixel engine, [`VoxelRenderer`](docs/api/VoxelRenderer.md) does
all of this for you.

## 📖 Guides

- [Blocks and textures](docs/guides/blocks-and-textures.md)
- [Shapes](docs/guides/shapes.md)
- [Rendering and performance](docs/guides/rendering.md)
- [Saving and loading worlds](docs/guides/saving-and-loading-worlds.md)
- [Adding physics](docs/guides/adding-physics.md)
- [Sync and undo](docs/guides/sync-and-undo.md)

[GLOSSARY.md](GLOSSARY.md) defines the vocabulary.

## 📚 API

- [`VoxelDocument`](docs/api/VoxelDocument.md): the data of a world
- [`VoxelWorld`](docs/api/VoxelWorld.md): its layers, voxels, templates and objects
- [`VoxelView`](docs/api/VoxelView.md): draws a document
- [`BlockDefinition`](docs/api/BlockDefinition.md): describes a block
- [`VoxelRenderer`](docs/api/VoxelRenderer.md): the engine component and the
  `VoxelMap` scene component

The TypeScript types cover the rest of the exports.

## 🚀 Running the examples

```bash
pnpm --filter @jolly-pixel/voxel.renderer dev
```

Open `http://localhost:5173/` for the landing page, which links every example.

## 🧪 Benchmarks

```bash
pnpm run bench
pnpm run bench:light
pnpm run bench:render
```

[BENCHMARK.md](BENCHMARK.md) covers each suite's options, the `/noise-world/`
browser benchmark, and how to compare runs.

## 🔥 Troubleshooting

If something isn't working as expected, enable verbose logging to get detailed runtime output:

```ts
// Enable debug logs for the entire runtime
const { world } = runtime;
world.logger.level = "debug";
world.logger.enableNamespace("*");
```

Pass a custom logger to `VoxelDocument` and `VoxelView` when they are not
hosted by a runtime:

```ts
import { Systems } from "@jolly-pixel/ecs";
import {
  VoxelDocument,
  VoxelView
} from "@jolly-pixel/voxel.renderer";

const logger = new Systems.Logger({
  level: "trace",
  namespaces: ["*"]
});

const document = new VoxelDocument({
  logger
});
const view = new VoxelView(document, {
  logger
});
```

## Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

Once you have finished your development, check that the tests (and linter) are still good by running the following script:

```bash
$ pnpm run test
$ pnpm run lint
```

> [!CAUTION]
> In case you introduce a new feature or fix a bug, make sure to include tests for it as well.

## License

MIT

<!-- Reference-style links for DRYness -->

[npm]: https://docs.npmjs.com/getting-started/what-is-npm
[yarn]: https://yarnpkg.com
[contributing]: ../../CONTRIBUTING.md
