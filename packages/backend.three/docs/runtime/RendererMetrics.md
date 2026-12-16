# RendererMetrics

`runtime.metrics.renderer` is the `RendererMetrics` of the three.js backend.

The runtime registers the `WebGPURenderer` counters in three groups:

- `Draw`: `calls` and `renderedTriangles`, with a sparkline.
- `Memory`: the byte counts `geometryMemory` and `textureMemory`.
- `Resources`: `geometries`, `textures` and `programs` (compiled shader
  programs).

Only `calls` joins the HUD cycle. `new RendererMetrics(renderer, { tile })`
puts every metric in it with `true`, none with `false`.

The runtime also registers `batches`, the number of `BatchedMesh` the scene
graph draws for [batched actors](../systems/scene-graph.md#render-hints), and
`batchedMeshes`, the meshes they replace, in the `Draw` group.

A renderer created with timestamp tracking also gets `gpuTime`, the GPU
milliseconds of the latest completed readback. Active pass inspection owns
the timestamp queries so the frame metric can reuse the same result. It is
charted with the frame times in the `FRAME_METRIC_GROUP` group of
`@jolly-pixel/profiler`:

```ts
const runtime = await Runtime.create(canvas, {
  renderer: {
    webgpu: {
      trackTimestamp: true
    }
  }
});
```

Three.js turns tracking off on a device without the `timestamp-query`
feature, and the metric is then absent. `runtime.metrics.renderer.gpuTime`
reads the same value, or `null` without tracking; `runtime.cadence` uses it
as the frame's cost. Every read-back copies the queries
out of the GPU, so keep tracking off outside measurements. A frame drawn while
the previous read-back is still pending is added to the next value.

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
