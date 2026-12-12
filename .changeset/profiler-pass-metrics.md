---
"@jolly-pixel/backend.three": minor
"@jolly-pixel/desktop": minor
---

While render passes are timed (the profiler's Passes tab is shown or a capture records), `runtime.stats` holds one metric per pass in the `Passes` group, so captures, summaries and comparisons include each pass. `RenderPasses.subscribeActive` tells when pass timing starts and stops.
