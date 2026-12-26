# RendererMetrics

`runtime.metrics.renderer` is the `RendererMetrics` of the three.js backend.

The runtime registers the `WebGPURenderer` counters in three groups:

- `Draw`: `calls` and `renderedTriangles`, with a sparkline.
- `Memory`: the byte counts `geometryMemory` and `textureMemory`.
- `Resources`: `geometries`, `textures` and `programs` (compiled shader
  programs).

Only `calls` joins the HUD cycle. `new RendererMetrics(renderer, { tile })`
puts every metric in it with `true`, none with `false`. `gpuTime: true` adds
the `gpuTime` metric.

The runtime also registers `batches`, the number of `BatchedMesh` the scene
graph draws for [batched actors](../systems/scene-graph.md#render-hints), and
`batchedMeshes`, the meshes they replace, in the `Draw` group.

A renderer created with `gpuTime: true` also gets `gpuTime`, the GPU
milliseconds of the latest frame read back, from the start of its first pass
to the end of its last one. It includes the time the GPU waits between passes,
so it can exceed the sum of the [pass times](./RenderPasses.md#gpu-times). It is
charted with the frame times in the `FRAME_METRIC_GROUP` group of
`@jolly-pixel/profiler`:

```ts
const runtime = await Runtime.create(canvas, {
  renderer: {
    gpuTime: true
  }
});
```

The metric is absent on a device without the `timestamp-query` feature. `runtime.metrics.renderer.gpuTime`
reads the same value, or `null` when it is not measured; `runtime.cadence` uses it
as the frame's cost. Every read-back copies the queries
out of the GPU, so leave the option off outside measurements.

Three.js resets `renderer.info.render` on every animation-loop tick, including
the ticks the `maxFps` cap skips, so a read outside a `"draw"` handler mostly
sees zero. Read `renderer.frame` instead:

```ts
const { drawCalls, triangles } = runtime.metrics.renderer.frame;
```

The runtime snapshots counters on `presented`, after overlays and any final
output quad. A held frame skips the quad and still reports the work it did.

It returns a new `RendererFrameStats` on every read. `drawCalls` and
`triangles` come from the last drawn frame; `geometries` and `textures` are
live. To refresh a display at the recorder's pace, read it from
`runtime.stats.subscribe()`.
