# ThreeRenderer

Draws the world with a `THREE.WebGPURenderer`, on WebGPU when the browser
supports it and WebGL 2 otherwise. The [Runtime](../runtime/Runtime.md)
creates it from its `renderer` option:

```ts
import { Runtime } from "@jolly-pixel/backend.three";

const runtime = await Runtime.create("canvas", {
  renderer: {
    webgpu: { antialias: false },
    output: { shadows: {} }
  }
});
```

It is then available as `runtime.renderer` or `world.renderer`.

## Options

```ts
interface ThreeRendererOptions {
  // Fixed once the renderer exists. Takes any THREE.WebGPURenderer parameter.
  webgpu?: {
    antialias?: boolean; // true
    alpha?: boolean; // true
    powerPreference?: "high-performance" | "low-power"; // "high-performance"
    forceWebGL?: boolean; // false
    logarithmicDepthBuffer?: boolean; // false
  };
  output?: {
    pixelRatio?: number; // the display's, up to maxPixelRatio
    maxPixelRatio?: number; // 2, and 1.5 on mobile
    shadows?: false | { type?: THREE.ShadowMapType; }; // false
    toneMapping?: THREE.ToneMapping; // THREE.NeutralToneMapping
    toneMappingExposure?: number; // 1.25
    outputColorSpace?: THREE.ColorSpace; // THREE.SRGBColorSpace
  };
}
```

- `shadows: {}` turns shadows on with `THREE.PCFShadowMap`.
- Turn `antialias` off for pixel art and voxels: it can bleed neighbouring
  tiles of a texture atlas along the edges.

## Properties

```ts
interface ThreeRenderer {
  readonly source: THREE.WebGPURenderer;
  readonly canvas: HTMLCanvasElement;
}
```

## Methods

### lockAspectRatio(ratio: number): void

Centers the canvas and letterboxes it to `ratio`, such as `16 / 9`. Throws a
`RangeError` for a negative or infinite ratio.

### unlockAspectRatio(): void

Fills the parent element again, as by default.

## Events

```ts
renderer.on("resize", ({ width, height }) => {
  console.log(`${width}×${height}`);
});

renderer.on("deviceLost", ({ message }) => {
  showReloadPrompt(message);
});
```

- `resize`: the canvas size changed.
- `deviceLost`: the GPU device is gone. The canvas stays blank until the page
  reloads.

## Post-processing

Give a [camera](../components/camera.md) a function that returns the output
node of a `THREE.RenderPipeline`:

```ts
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { pass } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  const color = pass(scene, camera).getTextureNode();

  return color.add(bloom(color, 0.5));
};
```

- Set it to `null` to render directly again.
- Pass `{ samples: 0 }` to a `pass()` whose depth or normals another node
  samples, as ambient occlusion does.

## three.js objects

Each actor owns a `THREE.Group`. Add your own objects to it, and move the
actor through `actor.transform`, not through its group.

```ts
import { disposeObject3D, findActor } from "@jolly-pixel/backend.three";

actor.node.object3D.add(mesh);

const picked = findActor(raycastHit.object);

disposeObject3D(mesh);
```

- `world.sceneManager.graph.scene` is the `THREE.Scene`.
- `findActor(object)` returns the actor that owns an object, or `null`.
- `disposeObject3D(root, options?)` detaches an object, and frees the
  geometries and materials under it. Pass `{ textures: true }` to free its
  textures too, when nothing else uses them.
