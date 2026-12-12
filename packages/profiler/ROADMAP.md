# @jolly-pixel/profiler: ROADMAP

Done: metric recording; captures with frames, spans, summaries, A/B
comparison and a Chrome trace export; the runtime's `Profiler` (bottom drawer
or target); the editors' bottom profiler dock with its Passes and Capture
tabs; the frame breakdown; and Play with profiler. The scene's Draws tab is
the only editor-specific tab so far. Captures stay downloads, which
`parseCapture` reads back. Voxel-model keeps one bottom dock at a time.

The package stays free of the DOM and of three.js: renderers, hosts and the
studio feed it, and `@jolly-pixel/ui` displays it.

## Passes tab

- [ ] Per-pass metrics in the stats board. For now the Passes tab reads
      `RenderPasses.timings()`, because pass names change from scene to
      scene.

## Play debug mode

- [ ] Stream the game's spans (passes, long frames) too: Play captures hold
      metrics and frames only.

## Golem

With captures and summaries, Golem can measure rather than guess.

- [ ] A server-routed request from Golem to the studio shell, forwarded to
      the editor frame or the Play window. Golem has no way to reach a
      browser runtime yet; the tools below need it.
- [ ] An MCP tool in `@jolly-pixel/golem` that records a capture of N frames
      in an open editor or a debug Play session and answers with summaries
      and the slowest spans, not raw samples.
- [ ] An A/B tool: apply a change (a setting, a component, a batch toggle),
      capture, undo, capture, and answer with the comparison.
- [ ] Guide text in the Golem resources on reading summaries and on what
      each metric means.

## Open questions

- [ ] Voxel-map: a Chunks tab (meshing, uploads, visible chunks) if its
      metrics crowd the Frame tab. Not needed yet.
