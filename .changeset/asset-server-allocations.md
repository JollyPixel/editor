---
"@jolly-pixel/asset-server": minor
---

`AssetWriter` now saves `assets.json` at most once a second instead of after every write; call `flush()` on the writer or the backend to save it at once. `AssetWriter.update()` accepts a precomputed `hash`.
