<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

`.terrain.json` heightfield terrains

## 📌 About

Private asset workspace for `.terrain.json` heightfield terrains (kind `terrain`), stored as a chunk list with a heights part and a splat part per chunk, plus a holes part for each chunk that has holes. Terrains are edited in `@jolly-pixel/editor.terrain`.

Browser code imports `@jolly-pixel/asset.terrain/client`. Games and the scene editor import `@jolly-pixel/asset.terrain/runtime`, which holds the terrain loader and registers the `Terrain` scene component with its ground collision; the package root and `@jolly-pixel/asset.terrain/server` pull in server dependencies.

## 🚀 Building

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/asset.terrain build
```

Editors load the built `dist/` output, so rebuild after a change before running them.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/asset.terrain test
$ pnpm --filter @jolly-pixel/asset.terrain lint
```

## Contributors Guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

## License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../../CONTRIBUTING.md
