---
"@jolly-pixel/asset-server": minor
"@jolly-pixel/asset-source": minor
"@jolly-pixel/utils": minor
---

Add `ObjectAssetSource`, for assets in an S3-like service, and `mapConcurrently`, which limits parallel work. `AssetServer` retries failed writes, seeds only a project with an empty event log, and with `reconcile.onStart: "once"` skips comparing files on later starts.
