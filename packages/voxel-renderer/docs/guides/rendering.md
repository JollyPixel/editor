# Rendering and performance

Most settings can change at runtime through `view.range`, `view.lighting` and
`view.rendering`. [`VoxelView`](../api/VoxelView.md) lists them all.

```ts
view.range.farDistance = 10;
view.lighting.ambientOcclusion = 0.5;
```

## View distance

Distances are counted in chunks from `view.focus`, a point in `view.root` local
space. They do nothing while it is `null`.

```ts
import { ViewDistance } from "@jolly-pixel/voxel.renderer";

view.focus = camera.position;
view.range.viewDistance = new ViewDistance({
  chunks: 12,
  shape: "sphere"
});
view.range.policy = "unload";
```

- The `range` option of the view also takes a plain number of chunks.
- `shape` is `"xz"` by default, which ignores height.
- `policy: "hide"` keeps the geometry of chunks that leave the range.
  `"unload"` frees it and builds the chunk again on return.
- The view distance does not affect colliders.

## Distant terrain

```ts
view.range.coarseDistances = [8, 16];
view.range.farDistance = 10;
```

- `coarseDistances` draws cubes of 2×2×2 chunks at half resolution past the
  first distance, then 4×4×4 at a quarter past the second. Values must
  increase. Coarse meshes have no block light, and raycasts pass through them.
- `farDistance` draws each face in one flat colour and makes blended blocks
  opaque. It never rebuilds a mesh.

## Mesh workers

Without workers, `tick()` rebuilds chunks for up to `meshing.budgetMs` per
frame. Workers move that off the main thread:

```ts
// meshWorker.ts
import { runMeshWorker } from "@jolly-pixel/voxel.renderer";

runMeshWorker(self);
```

```ts
const view = new VoxelView(document, {
  meshing: {
    workers: {
      createWorker: () => new Worker(
        new URL("./meshWorker.ts", import.meta.url),
        { type: "module" }
      )
    }
  }
});
```

- The page must be cross-origin isolated (`Cross-Origin-Opener-Policy:
  same-origin`, `Cross-Origin-Embedder-Policy: require-corp`). Otherwise
  meshing stays on the main thread and logs a warning.
- `init()` and `load()` then return before the world is meshed. Await
  `view.whenIdle()` while ticking.

## Draw calls

Two settings lower the draw count. Measure both on your own map.

- `view.rendering.regions = "world"` groups neighbouring opaque chunks. It uses
  more memory and may draw more triangles at the edge of the screen. `"x"`,
  `"xy"` and the other axis names shift the grouping by one chunk.
- `view.rendering.singleDrawMaxFaces = 64` draws opaque meshes of up to 64 faces
  in one call, on WebGPU only.

## Ambient occlusion

`view.lighting.ambientOcclusion`, from `0` to `1`, darkens the creases between
blocks. It is baked into the meshes, so turning it on or off rebuilds every
chunk and chunk builds take about twice as long. Changing the strength is free.

## Shadows

```ts
view.lighting.castShadow = true;
view.lighting.receiveShadow = true;
```

Give the light a `shadow.normalBias` of one to two shadow-map texels, in world
units, or lit faces shadow themselves.

## Block light

Blocks whose [material group](./blocks-and-textures.md#material-groups) has a
`lightLevel` light their surroundings. The light loses one level per cell and
takes the hue of `emissive`.

- It goes around opaque cubes and through every other block.
- `view.lighting.blockLight` scales it.
- `view.lighting.blockLightFalloff` is `"wide"` for an even light, or
  `"focused"` for a lamp.
- `view.lighting.shadowFill` lets it wash out sun shadows.
- It is computed on the CPU, and never saved or sent to peers.

## Transparency pass

`voxelTransparencyPass()` replaces the `pass()` of three.js so overlapping water
and glass blend without sorting:

```ts
import * as THREE from "three/webgpu";
import { voxelTransparencyPass } from "@jolly-pixel/voxel.renderer";

const pipeline = new THREE.RenderPipeline(
  renderer,
  voxelTransparencyPass(scene, camera)
);
```

With `@jolly-pixel/backend.three`, return it from the camera:

```ts
camera.postProcessing = ({ scene, camera }) => voxelTransparencyPass(scene, camera);
```

- Every transparent material of the scene goes through it, and its own blend
  settings are ignored. Additive effects need a separate pass.
- The colour is a weighted average. It can shift slightly as the camera moves.
- `getTextureNode()` returns the opaque image only. Wrap the pass in `rtt()` for
  nodes that need the final colour, such as `traa()`.

To make only glowing blocks bloom, read the `emissive` output:

```ts
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { emissive, mrt, output } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  const scenePass = voxelTransparencyPass(scene, camera);
  scenePass.setMRT(mrt({ output, emissive }));

  return scenePass.add(bloom(scenePass.getTextureNode("emissive"), 0.6, 0.2));
};
```

## Material customizer

`rendering.customizer` runs once per new chunk material:

```ts
const view = new VoxelView(document, {
  rendering: {
    material: "standard",
    customizer: (material, blocksetId, surface) => {
      material.fog = false;
    }
  }
});
```

- Leave `positionNode` alone: it builds the faces.
- Do not read the `position`, `normal` or `uv` attributes, or `map`.
- Replacing `colorNode` drops the tile textures and ambient occlusion.

## Finding what is slow

```ts
view.inspector.mode = "wireframe"; // or "overlay", "off"
view.inspector.chunkBounds = true;

const { meshes, faces, buildTimeMs } = view.inspector.mesh.stats;
```

`runtime.stats.addSource(view.inspector)` adds the same counters to the
runtime's performance stats.
