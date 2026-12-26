# ThreeRenderer

`ThreeRenderer` implements the `Renderer` interface of `@jolly-pixel/ecs`. It
draws through a `THREE.WebGPURenderer`, which uses WebGPU when the browser
supports it and WebGL2 otherwise. Each frame, `World` calls `draw(graph)`
with its [`ThreeSceneGraph`](scene-graph.md). It is created with an async
factory, since the GPU adapter is negotiated first:

```ts
import { ThreeRenderer } from "@jolly-pixel/backend.three";

const canvas = document.querySelector("canvas")!;
const renderer = await ThreeRenderer.create(canvas);
```

`create()` rejects when neither backend can start.

```ts
interface ThreeRendererOptions {
  /** Passed straight to `new THREE.WebGPURenderer()`. */
  webgpu?: THREE.WebGPURendererParameters;
  /** Mutable renderer state, applied after the GPU context exists. */
  output?: ThreeRendererOutputOptions;
  /** Measures the GPU time of frames and passes. Default `false`. */
  gpuTime?: boolean;
}
```

## Configuration

`webgpu` covers everything that can only be decided when the GPU
context is created:

```ts
await ThreeRenderer.create(canvas, {
  webgpu: {
    // MSAA shades partially covered pixels at the pixel centre, which
    // extrapolates UVs past the triangle edge: turn it off for pixel-art
    // and voxel projects that sample tight atlas regions.
    antialias: false,
    alpha: false,
    logarithmicDepthBuffer: true
  }
});
```

| Option | Default | Notes |
| ------ | ------- | ----- |
| `antialias` | `true` | Cannot be changed after construction |
| `alpha` | `true` | Set `false` when the scene always paints a background |
| `powerPreference` | `"high-performance"` | Avoids the integrated GPU on hybrid laptops |
| `forceWebGL` | `false` | Skip WebGPU and use the WebGL2 backend unconditionally |

`output` covers the renderer state that can change at any time:

```ts
await ThreeRenderer.create(canvas, {
  output: {
    maxPixelRatio: 1.5,
    shadows: { type: THREE.PCFShadowMap },
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1
  }
});
```

| Option | Default | Notes |
| ------ | ------- | ----- |
| `pixelRatio` | `min(devicePixelRatio, maxPixelRatio)` | An explicit value ignores the cap |
| `maxPixelRatio` | `2` | A 3× DPR display is 9× the fragments uncapped |
| `shadows` | `false` | `{}` enables it with `PCFShadowMap` |
| `outputColorSpace` | `THREE.SRGBColorSpace` | |
| `toneMapping` | `THREE.NeutralToneMapping` | |
| `toneMappingExposure` | `1.25` | Lower it if bright surfaces clip to white |

`resolveRendererSettings(options, devicePixelRatio)` returns the merged
settings without creating a context. Its `adaptivePixelRatio` is `true` when
the options set neither `pixelRatio` nor `maxPixelRatio`.

`adaptPixelRatio(ratio)` sets the pixel ratio of a renderer built adaptive,
and does nothing otherwise. `ThreeRenderer.create()` builds it adaptive from
`adaptivePixelRatio`; `new ThreeRenderer(source, { adaptivePixelRatio })`
chooses directly and defaults to `false`. The runtime calls it on `load()`.

`shadows.type` supports `THREE.BasicShadowMap`, `THREE.PCFShadowMap`, and
`THREE.VSMShadowMap`. `THREE.PCFSoftShadowMap` was removed from
`WebGPURenderer`; use `THREE.PCFShadowMap` for filtered shadows.

The underlying `THREE.WebGPURenderer` stays accessible via `source`:

```ts
const webGPU = renderer.source;
webGPU.toneMappingExposure = 1.5;
```

## Post-processing

A render component with a `postProcessing` function is drawn through a
`THREE.RenderPipeline` instead of a direct render. The function returns
the pipeline's output node and receives the objects to build it from:

```ts
interface PostProcessingContext {
  renderer: THREE.WebGPURenderer;
  scene: THREE.Scene;
  camera: THREE.Camera;
}

type PostProcessing = (context: PostProcessingContext) => THREE.Node;
```

```ts
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { mrt, normalView, output, pass, vec3, vec4 } from "three/tsl";

camera.postProcessing = ({ scene, camera }) => {
  // GTAO samples depth with textureGather, which rejects MSAA textures.
  const scenePass = pass(scene, camera, { samples: 0 });
  scenePass.setMRT(mrt({ output, normal: normalView }));

  const occlusion = ao(
    scenePass.getTextureNode("depth"),
    scenePass.getTextureNode("normal"),
    camera
  ).getTextureNode();

  return scenePass.getTextureNode("output")
    .mul(vec4(vec3(occlusion.r), 1));
};
```

The default strategy builds one pipeline per camera and keeps it across
frames. It rebuilds the pipeline when the function, the scene or the
camera's `THREE.Camera` changes (`setProjectionMode`), and disposes it
when the camera is removed, loses its post-processing, or the strategy
is disposed.

- A `pass()` inherits the canvas MSAA sample count. Pass `{ samples: 0 }`
  to any pass whose depth or normals are sampled by a later node.
- The pipeline draws inside the camera's viewport and replaces what lower
  cameras drew there.
- The pipeline renders into its own target, which is then drawn through the
  renderer's tone mapping and output color space, so later cameras and
  overlays draw over it.
- Pass targets follow the canvas size, not the viewport size.
- A camera without post-processing uses the scene graph's
  `postProcessing` when it is set, unless it is an overlay.

## Cameras (render components)

A render component implements `ThreeRenderComponent`; in practice it is a
[`CameraComponent`](../components/camera.md), which registers itself in
`awake()`:

```ts
world.createActor("camera")
  .addComponent(Camera3DControls, { far: 4096 });
```

A render component exposes `threeCamera`, `postProcessing`, `overlay`,
`depth`, a `Viewport` or `null` as `viewport`, a `label` that names it in
warnings, and `prepareRender(canvas: CanvasDimensions)`, called before each
draw.

Each draw renders the cameras by ascending `depth` (background first,
registration order between equals), each inside its `viewport`. A `depth`
changed with `configure()` applies on the next draw.

A camera that another one draws over entirely is prepared but not drawn. A
later camera covers it when the part of the canvas it draws contains the
other's and it replaces what is behind: the scene has a background, or the
later camera has a viewport or post-processing. An
[overlay camera](../components/camera.md#overlays) layers over the others
instead.

## Aspect ratio

By default the renderer fills its parent element. An explicit
aspect ratio can be enforced with `lockAspectRatio`. A negative or infinite
ratio throws a `RangeError`:

```ts
renderer.lockAspectRatio(16 / 9);

// Fill the parent again
renderer.unlockAspectRatio();
```

When a ratio is set, the canvas is centered and letter-boxed
within the viewport. While the renderer observes its size, both calls resize
the canvas right away.

## Resize

Each draw applies the size last reported by the `ResizeObserver` that
`observeResize()` installs (called by `World.connect()`). `observeResize()`
also reads the observed element's content box right away, so the first frame
draws at the canvas's size instead of waiting for the observer's first report.
A zero size, as in a hidden iframe, is skipped.

`"resize"` fires after each actual change, with the new `CanvasDimensions`
(`width`, `height`, `aspect`, `isEmpty`, `equals()`):

```ts
renderer.on("resize", ({ width, height }) => {
  console.log(`Canvas resized to ${width}×${height}`);
});
```

## Draw and clear

`draw(scene)` performs a full render frame:

1. Resizes if needed, and skips the frame entirely while the canvas
   is still zero-sized.
2. Refreshes the depth-sorted camera order if it changed.
3. Clears the frame target, a half-float render target sized to the canvas,
   and renders every camera into it after calling its `prepareRender`.
4. Emits the `"draw"` event while the frame target is still bound.
5. Copies the frame target to the canvas once, applying tone mapping and the
   output color space, unless the frame is held (see
   [Pipeline compiles](#pipeline-compiles)).

A `"draw"` handler that renders draws over the finished cameras, before the
frame reaches the canvas. `setViewport()`, `setScissor()` and
`setScissorTest()` apply to the frame target during the handler, so an
overlay can draw into a corner:

```ts
renderer.on("draw", ({ source }) => {
  source.clearDepth();
  source.setViewport(16, 16, 128, 128);
  source.render(overlay, overlayCamera);
  source.setViewport(0, 0, width, height);
});
```

The frame target is multisampled with the renderer's `samples` only when a
camera renders without post-processing. Depth is cleared after each
post-processed camera.

`source.info.render` is only valid inside a `"draw"` handler: three.js resets
it on every animation-loop tick. Under a [`Runtime`](../runtime/Runtime.md),
read `runtime.metrics.renderer` instead.

`clear()` clears the frame buffer without rendering.

## Pipeline compiles

`ThreeRenderer` compiles every render pipeline asynchronously, so frames keep
presenting while shaders compile. An object whose pipeline is still compiling
is drawn by a later frame. When the last pending compile settles, the
renderer emits `"compiled"`.

A change that recompiles every material, such as switching the fog kind,
the scene environment, the sky node or the scene post-processing, holds the
canvas on the last presented frame until those pipelines compile, for at most
one second. Fog, sky color and other value changes keep presenting.
Switching tone mapping or the output color space keeps the previous output
until the new one compiles, then emits `"compiled"`. A canvas resize always
presents.

```ts
interface ThreeRenderer {
  /** Pipelines still compiling. */
  readonly pendingCompiles: number;
  /** Resolves once no pipeline is compiling, at once when none is. */
  compiled(): Promise<void>;
}
```

A render that runs once, into a target or a shadow map that is not redrawn
every frame, comes out incomplete while its pipelines compile. Render it, wait
for `compiled()`, then render it again:

```ts
const generator = new THREE.PMREMGenerator(renderer.source);
const target = generator.fromScene(room, 0.04);
scene.environment = target.texture;

await renderer.compiled();
generator.fromScene(room, 0.04, 0.1, 100, { renderTarget: target });
generator.dispose();
```

A failed compile settles like a successful one: three.js logs it and never
draws the object.

`renderComponents` lists the registered cameras in the order of the last
draw. It is read-only; register and remove cameras with `addRenderComponent()` and
`removeRenderComponent()`.

## Dispose

`dispose()` releases the GPU context and stops the `ResizeObserver`. Prefer
`world.dispose()`, which also stops the loop and disconnects. The renderer must not be used after disposal.

## Events

`ThreeRenderer` is an `Emitter` (`@openally/emitt`) and emits:

| Event | Payload | When it fires |
| ----- | ------- | ------------- |
| `resize` | `CanvasDimensions` | After the canvas size changes |
| `draw` | `{ source: THREE.WebGPURenderer }` | After the cameras of each frame, before it reaches the canvas |
| `compiled` | none | When the last pending [pipeline compile](#pipeline-compiles) settles |
| `deviceLost` | `{ api, message, reason }` | When the GPU device or WebGL context is lost |
| `cameraCovered` | `{ camera, by }`, two render components | Once per camera, when another one [covers](#cameras-render-components) it on its first frame |

After `deviceLost` the canvas stays blank until the page creates a new
renderer, so show a reload prompt:

```ts
renderer.on("deviceLost", ({ api, message }) => {
  showReloadPrompt(`${api} device lost: ${message}`);
});
```

## See also

- [Camera](../components/camera.md): how a camera's transform is driven
- [Scene graph](scene-graph.md): the `THREE.Scene` that is rendered
