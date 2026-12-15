<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Heightfield terrain engine and renderer

## 📌 About

Private workspace for heightfield terrains: the headless chunk data, surface queries, streaming and brush stamps, and a CDLOD `TerrainView` drawn with Three.js. Terrains are edited in `@jolly-pixel/editor.terrain`, whose design notes cover the data model and rendering.

A `TerrainView` redraws the edits it receives through its `changes` option, any object that emits `TerrainEvents`, such as a `TerrainStream`. Without it, the view keeps drawing the terrain as it was when the view was created.

The `@jolly-pixel/terrain.renderer/engine` entry adds the `TerrainRenderer` component and the `Terrain` scene component for `@jolly-pixel/ecs` worlds drawn by `@jolly-pixel/backend.three`.

## 🚀 Building

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/terrain.renderer build
```

Editors load the built `dist/` output, so rebuild after a change before running them.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/terrain.renderer test
$ pnpm --filter @jolly-pixel/terrain.renderer lint
```

## Contributors Guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

## License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../CONTRIBUTING.md
