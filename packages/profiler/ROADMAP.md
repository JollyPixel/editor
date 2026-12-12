# @jolly-pixel/profiler: ROADMAP

Done: metric recording, captures with a Chrome trace export, the runtime's
`Profiler` (bottom drawer or target) and the editors' bottom profiler dock
with its toolbar button, `Ctrl+Shift+P` and the `runtime.profiler` console
variable. The scene's Draws tab is the only editor-specific tab so far.

The package stays free of the DOM and of three.js: renderers, hosts and the
studio feed it, and `@jolly-pixel/ui` displays it.

## Capture format

Every later step records more than counters. Extend the format first, so the
Passes tab, the frame breakdown, Play and Golem share one shape.

- [ ] Spans: a name, a start and a duration in milliseconds from the capture
      start, an optional parent. Exported as Chrome complete events
      (`ph: "X"`). Bump `CaptureJSON.version` to 2 and keep reading 1.
- [ ] Summaries: per metric mean, p95, worst and sample count, computed by
      `Capture`, so a reader gets the gist without the samples.
- [ ] A comparison of two captures (A/B): per metric the change in mean and
      p95, and whether it is within noise. This is webgpu-tracer's "effects"
      measurement: toggle one thing, capture the same frames, compare.

## Passes tab

three.js r187 times each render and compute pass through `renderer.inspector`
(`InspectorBase` from `three/webgpu`; `RendererInspector` in
`three/examples/jsm/inspector`). Use its data, not its UI.

- [ ] A `backend.three` source that installs an inspector, reads the pass
      timings each frame and reports them as spans and per-pass metrics. GPU
      times need the `timestamp-query` feature, as `gpuTime` already does;
      without it, show CPU times only and say so.
- [ ] A "Passes" tab in the editors' profiler dock, next to Frame: one row
      per pass, CPU and GPU time, sorted by cost.
- [ ] Check the inspector's own cost before turning it on by default: it may
      only run while the tab is shown.

## Frame breakdown

The Frame tab says a frame was slow, not why.

- [ ] Long animation frames: a `PerformanceObserver` on
      `long-animation-frame` (Chromium), with its script attribution, as
      spans. Feature-detected; nothing elsewhere.
- [ ] Event-loop metrics: input delay and the time between the end of one
      frame and the next `requestAnimationFrame`.
- [ ] The ECS logger's boot and load steps, already User Timing measures,
      as spans in a capture started at boot.
- [ ] A timeline view of the spans for one selected frame.

## Play debug mode

Games have no profiler yet.

- [ ] A debug launch of Play from the studio (a menu entry next to Play)
      that turns on the profiler in the game.
- [ ] The game page streams samples to the studio over the Play protocol (a
      new message in `protocol.ts`), batched at the recorder's 250 ms flush.
- [ ] The studio Debug tab shows them with `jolly-stats-board` and records
      captures from there, so the game window stays clean.
- [ ] An exported game never includes the profiler unless built for debug.

## Golem

With captures and summaries, Golem can measure rather than guess.

- [ ] An MCP tool in `@jolly-pixel/golem` that records a capture of N frames
      in an open editor or a debug Play session and answers with summaries
      and the slowest spans, not raw samples.
- [ ] An A/B tool: apply a change (a setting, a component, a batch toggle),
      capture, undo, capture, and answer with the comparison.
- [ ] Guide text in the Golem resources on reading summaries and on what
      each metric means.

## Open questions

- [ ] Where do captures go: a download as now, a project asset, or both?
- [ ] Voxel-model shows one bottom dock at a time, so the timeline blocks the
      profiler. Should animation playback be profiled, in a tab of the
      timeline dock or by sharing one dock?
- [ ] Voxel-map: a Chunks tab (meshing, uploads, visible chunks) if its
      metrics crowd the Frame tab.
