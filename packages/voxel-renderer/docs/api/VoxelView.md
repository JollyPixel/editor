# VoxelView

Draws a [`VoxelDocument`](./VoxelDocument.md) as meshes under a `THREE.Group`.
It follows the edits of the document. Several views can draw the same one.

```ts
import { VoxelDocument, VoxelView, loadBlocksets } from "@jolly-pixel/voxel.renderer";

const document = new VoxelDocument({ layers: ["Ground"] });
const view = new VoxelView(document, {
  blocksets: await loadBlocksets([
    { id: "default", src: "blockset.png", tileSize: 16 }
  ])
});

scene.add(view.root);
view.init();

// each frame
view.tick(deltaTime);
```

With the JollyPixel engine, use [`VoxelRenderer`](./VoxelRenderer.md) instead.

## Options

```ts
interface VoxelViewOptions {
  blocksets?: Iterable<AtlasSource>; // from loadBlocksets()
  shapes?: BlockShape[]; // custom shapes
  collider?: VoxelColliderFactory; // no collision
  rendering?: VoxelRenderingOptions;
  lighting?: VoxelLightingOptions;
  range?: VoxelRangeOptions;
  meshing?: VoxelMeshingOptions;
  inspector?: VoxelInspectorOptions;
  requestFrame?: () => void;
  logger?: VoxelLogger; // no-op
}

interface VoxelRenderingOptions {
  material?: "lambert" | "standard"; // "lambert"
  customizer?: MaterialCustomizerFn;
  alphaTest?: number; // 0.1
  alphaToCoverage?: boolean; // false, needs MSAA and an opaque canvas
  tileMinification?: "average" | "nearest"; // "average", less shimmer far away
  regions?: RegionLayout; // "off"
  singleDrawMaxFaces?: number; // 0
}

interface VoxelLightingOptions {
  ambientOcclusion?: number; // 0, from 0 to 1
  blockLight?: number; // 1, 0 or more
  blockLightFalloff?: "wide" | "focused"; // "wide"
  shadowFill?: number; // 0, 0 or more
  castShadow?: boolean; // false
  receiveShadow?: boolean; // false
}

interface VoxelRangeOptions {
  viewDistance?: number | ViewDistanceOptions | ViewDistance; // Infinity
  policy?: "hide" | "unload"; // "hide"
  farDistance?: number; // Infinity
  coarseDistances?: readonly number[]; // []
}

interface VoxelMeshingOptions {
  budgetMs?: number; // 8 per tick, 0 rebuilds everything at once
  workers?: MeshWorkerOptions; // main thread
}
```

- `material`, `customizer`, `alphaTest` and `meshing` are read once. Change the
  others through `view.rendering`, `view.lighting` and `view.range`.
- [Rendering and performance](../guides/rendering.md) explains these settings.

## Properties

```ts
readonly root: THREE.Group;
readonly document: VoxelDocument;
readonly atlases: BlocksetAtlases;
readonly shapes: BlockShapeRegistry;
readonly rendering: VoxelRendering;
readonly lighting: VoxelLighting;
readonly range: VoxelRange;
readonly layerVisibility: VoxelLayerVisibility;
readonly inspector: VoxelInspector;
readonly pendingRebuilds: number;
readonly meshVersion: number;
focus: THREE.Vector3Like | null;
```

- `focus` is a point in `root` local space. The closest chunks are built first,
  and distances are measured from it. Assign a live vector once.
- `layerVisibility.override(name, visible)` shows or hides a layer in this view
  only. `reset(name)` goes back to the layer's own visibility.
- `meshVersion` changes with the meshes. Use it to redraw a static shadow map
  only when needed.

## Methods

### `init(): void`

Builds the voxels already in the document.

### `tick(deltaTime): void`

Rebuilds the edited chunks, within `meshing.budgetMs`. Call it every frame.

### `flush(): void`

Rebuilds every edited chunk now.

### `whenIdle(): Promise<void>`

Resolves when no chunk in the view distance is left to build. Keep ticking while
you wait.

### `loadBlockset(definition, texture, options?): void`

Adds or replaces an atlas. It emits no command. `options.normal` is a
[normal atlas](../guides/blocks-and-textures.md#loading-atlases).

### `load(data, options?): void`

Registers the atlases in `options.blocksets`, then
[loads the world](../guides/saving-and-loading-worlds.md).

### `dispose(): void`

Frees meshes, materials and textures. Remove `root` from the scene yourself. The
document is left alone.

## Rendering on demand

`requestFrame` runs when the view changes outside `tick()`, for example after an
edit. Keep ticking while `pendingRebuilds` is above `0`.

## Raycasts

`root` works with `THREE.Raycaster`, but hits carry no `uv`. Pass the hit to
[`resolveSurfaceCell()`](./VoxelWorld.md#reading-voxels)
to find the cell.
