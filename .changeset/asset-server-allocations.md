---
"@jolly-pixel/asset-server": minor
---

`AssetWriter` now saves `assets.json` at most once a second instead of after every write; call `writer.flush()` (or the backend's `flush()`) to write it at once. `AssetWriter.update()` accepts the `hash` of its data when the caller already computed it, and `CatalogProjection.reachRevision` tells when `reachableFrom()` may answer differently. Rooms of a kind with parts encode each command once for all members, and snapshot writes copy and hash the content less.
