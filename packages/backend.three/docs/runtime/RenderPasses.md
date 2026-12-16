# RenderPasses

`runtime.passes` times each render and compute pass of the `WebGPURenderer`,
through `renderer.inspector`. It only runs while something retains it.

```ts
const release = runtime.passes.retain();

for (const timing of runtime.passes.timings()) {
  console.log(timing.name, timing.cpu, timing.gpu);
}

release();
```

## Properties

```ts
interface RenderPasses {
  /** Whether its inspector is installed. */
  readonly active: boolean;
  /** Whether GPU times are measured: the renderer tracks timestamps. */
  readonly gpuTimed: boolean;
}
```

## Methods

### `retain(): () => void`

Installs the pass inspector on `renderer.inspector` and returns its release.
The previous inspector comes back once every retain is released. Calling a
release twice does nothing.

### `timings(): RenderPassTiming[]`

Per pass name and kind, the average per frame over the last 60 frames,
costliest first (the higher of CPU and GPU). Empty while inactive.

```ts
interface RenderPassTiming {
  readonly name: string;
  readonly kind: "render" | "compute";
  readonly cpu: number; // ms per frame, nested passes excluded
  readonly gpu: number | null; // ms per frame, null without timestamps
  readonly count: number; // runs per frame
}
```

### `subscribe(listener: (frame: RenderPassFrame) => void): () => void`

The listener receives every frame's passes, in the order they began.

```ts
interface RenderPassFrame {
  readonly passes: readonly RenderPass[];
}

interface RenderPass {
  readonly name: string;
  readonly kind: "render" | "compute";
  readonly start: number; // performance.now() when it began
  readonly duration: number; // CPU ms, nested passes included
  readonly selfTime: number; // CPU ms, nested passes excluded
  readonly gpu: number | null;
}
```

### `subscribeActive(listener: (active: boolean) => void): () => void`

The listener hears `true` when the first retain installs the inspector, and
`false` when the last release or `dispose()` removes it.

## Naming

- A render pass is named after its scene's `name`, or its type such as
  `Scene` or `Mesh`, followed by the camera's name in parentheses when it
  has one. The final output quad is `Output`.
- A compute pass is named after its compute node, or `Compute`.

## GPU times

GPU times need timestamp queries: a renderer created with
`webgpu.trackTimestamp` on a device with the `timestamp-query` feature.
Without them, `gpu` is `null`. A frame waits for its GPU times; after eight
newer frames it is reported without them.

## Captures

While `runtime.captures` records, the runtime retains the passes and adds
each pass as a span on the `Passes` track (`PASS_TRACK`), with `kind` and
`gpu` in its args. A pass that ran inside another lies within its span.

## Metrics

While the passes are active, `runtime.stats` holds one metric per pass, in
the `Passes` group (`PASS_TRACK`): id `pass:<kind>:<name>`, labelled with
the pass name, in ms. It averages, per frame, the higher of the pass's self
CPU time and GPU time, summed over its runs in that frame. A pass that does
not run for 60 frames loses its metric, and every pass metric goes when the
last retain is released. Captures therefore
sample each pass, and their summaries and comparisons cover it.

## Draw attribution

Each pass exposes optional `stats` copied into the capture span. Group by
renderer frame number (`frame`). The first pass carries the backend, drawing
buffer width and height in pixels, effective pixel ratio, MSAA samples,
cached pipeline count when available, and whether timestamps were requested
(`gpuRequested` is 0 or 1). Each render pass identifies its camera, target
dimensions in pixels and target samples. Zero samples means no MSAA.

Sum exclusive `drawCalls` across passes and add the first pass's
`unattributedDrawCalls` to recover `frameDrawCalls`. A negative remainder
indicates inconsistent accounting. Each update to Three's draw counter belongs
to the innermost pass. The disjoint categories are voxel, batched, instanced,
output and other. A multi-draw counts as Three reports it. Indirect voxel,
shadow and transparent draws overlap those categories. Transparency uses a
single source material, excluding shadow overrides and material arrays.
Objects, batches and visible chunk keys are distinct within each pass.

`gpuStatus` is measured, missing or disabled. Only measured passes carry
`gpu` in milliseconds. Pending frames can fall outside the recording at stop.

The Draw group averages the source counts, shadow and transparency counts, indirect voxel draws, unattributed remainder and available pipeline count over recorded frames in each sample. Releasing the last pass observer removes those metrics.
