<p align="center">
  <img src="./docs/banner.png" alt="JollyPixel">
</p>

Three.js backend for the ECS

## 📌 About

The three.js backend of `@jolly-pixel/ecs`. It draws the world with a `THREE.WebGPURenderer` and adds the renderers, cameras, lights, audio, in-game UI, asset loaders and the browser `Runtime` that boots a game on a canvas.

## 💃 Getting Started

This package is available in the Node Package Repository and can be easily installed with [npm][npm] or [yarn][yarn].

```bash
$ npm i @jolly-pixel/ecs @jolly-pixel/backend.three three
# or
$ yarn add @jolly-pixel/ecs @jolly-pixel/backend.three three
```

`three` is a peer dependency.

## 👀 Usage example

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  assets: {
    catalog: new URL("assets.json", document.baseURI)
  }
});

await runtime.load({
  scene: new GameScene()
});
```

The [Hello World guide](./docs/guides/hello-world.md) builds a first scene from
scratch, then publishes it on the web and on desktop.

## 📚 API

- [Runtime](./docs/runtime/Runtime.md): boots the game, with its loading
  screen, frame rate and performance HUD.
- [Assets](./docs/assets.md): catalog, built-in types and custom loaders.
- [ThreeRenderer](./docs/rendering/renderer.md): graphics options, shadows,
  post-processing and access to the three.js objects.

### 🧩 Components

- [MeshRenderer](./docs/components/mesh-renderer.md): primitive shapes and
  shaders.
- [ModelRenderer](./docs/components/model-renderer.md): animated 3D models.
- [SpriteRenderer](./docs/components/sprite-renderer.md): 2D spritesheets.
- [TextRenderer](./docs/components/text-renderer.md): extruded 3D text.
- [LightComponent](./docs/components/light.md): every kind of light.
- [CameraComponent](./docs/components/camera.md): cameras, split screen and
  layers.
  - [Camera3DControls](./docs/components/camera-3d-controls.md): first-person
    controls.
  - [OrbitFlyControls](./docs/components/orbit-fly-controls.md): the editors'
    free-fly camera.

### 🔊 Audio

- [Audio](./docs/audio/audio.md): plays sounds, with categories and fades.
- [AudioBackground](./docs/audio/audio-background.md): music playlists.
- [Audio components](./docs/components/audio.md): sources, listener and zones
  placed in a scene.

### 🖼️ UI

- [UIRenderer](./docs/ui/ui-renderer.md): the HUD drawn over the scene, and its
  text labels.
- [UINode](./docs/ui/ui-node.md): places an element on the screen.
- [UISprite](./docs/ui/ui-sprite.md): buttons, panels and icons.

## 🧪 Benchmarks

`ThreeSceneGraph` runs the ECS actor lifecycle and `Transform` rows again,
where each actor owns an `Object3D`. `CameraCompositor#render` draws one
fullscreen camera, then three cameras with viewports, on a stub renderer.

```bash
pnpm --filter @jolly-pixel/backend.three bench -- --allocations
```

## Contributors guide

If you are a developer **looking to contribute** to the project, you must first read the [CONTRIBUTING][contributing] guide.

`pnpm run dev` serves the `examples/` pages. Once you have finished your development, check that the tests (and linter) are still good by running the following script:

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
