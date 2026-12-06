---
"@jolly-pixel/ecs": minor
---

Add `SceneInstance.refreshAsset(assetId)` to build again every component whose slots reference an asset, including those whose definition built nothing while it loaded. `expandedComponent(id)` now also returns those waiting components.
