`.scene.json` scenes

## 📌 About

Private asset workspace for `.scene.json` scenes (kind `scene`): a tree of actors whose components can reference other assets. Scenes are edited in `@jolly-pixel/editor.scene`.

Folders group actors in that tree. Only the editor sees them: the build a game loads leaves them out and parents each actor to its nearest actor ancestor, and hiding a folder hides its actors in the editor only. Files of version 1, which list `actors` instead of `nodes`, still load.

Browser code imports `@jolly-pixel/asset.scene/client`; the package root pulls in server dependencies. The golem entry (`@jolly-pixel/asset.scene/golem`, `src/golem/`) is what gives agents this kind: see [Golem](./docs/Golem.md).

The contract entry (`@jolly-pixel/asset.scene/contract`) is what a package implements to add component types to the scene editor: see [SceneComponentPackage](./docs/SceneComponentPackage.md). It also reads the text of actors or a component copied from a scene (`decodeSceneTransfer`), which checks it with zod and so stays out of the client entry.

The runtime entry (`@jolly-pixel/asset.scene/runtime`) registers the built-in components: `Camera`, `Light`, `Mesh`, `Text` and `RigidBody`.

## 🚀 Building

```bash
$ pnpm install
$ pnpm --filter @jolly-pixel/asset.scene build
```

Editors load the built `dist/` output, so rebuild after a change before running them.

## 🧪 Tests and checks

```bash
$ pnpm --filter @jolly-pixel/asset.scene test
$ pnpm --filter @jolly-pixel/asset.scene lint
```

## Contributors Guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

## License

MIT

<!-- Reference-style links for DRYness -->

[contributing]: ../../../CONTRIBUTING.md
