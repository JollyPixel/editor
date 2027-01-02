# @jolly-pixel/profiler

## 1.1.0

### Minor Changes

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`42f7812`](https://github.com/JollyPixel/editor/commit/42f7812cecd3d88bb5ac3f7ac660fb4bbb1e9d86) Thanks [@fraxken](https://github.com/fraxken)! - Recording "Play with profiler" now also captures the game's render passes and long frames. Use `CaptureRecorder.subscribeSpans` to hear each span a recording keeps, and `CaptureRecorder.record(during)` to record while a promise runs.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`6eca454`](https://github.com/JollyPixel/editor/commit/6eca45450c66577c121e4a031e4625179a3b22d2) Thanks [@fraxken](https://github.com/fraxken)! - Captures record frames, render passes and long tasks; read, summarize or compare them with `parseCapture` and `compareCaptures`, and download them with `downloadCaptureTrace`. Play can stream to the Debug tab. Read the heap metric as `heap`, in bytes, themed by `--jolly-stats-heap`.

### Patch Changes

- Updated dependencies [[`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c), [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41), [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a)]:
  - @jolly-pixel/utils@1.2.0
