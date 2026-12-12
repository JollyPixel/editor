---
"@jolly-pixel/profiler": minor
"@jolly-pixel/desktop": minor
---

Recording "Play with profiler" now also captures the game's render passes and long frames. Use `CaptureRecorder.subscribeSpans` to hear each span a recording keeps, and `CaptureRecorder.record(during)` to record while a promise runs.
