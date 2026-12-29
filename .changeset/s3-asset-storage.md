---
"@jolly-pixel/asset-server": minor
"@jolly-pixel/asset-source": minor
"@jolly-pixel/utils": minor
---

Add `ObjectAssetSource`, for assets in an S3-like service, and `mapConcurrently`, which limits parallel work. `AssetServer` retries and logs failed file writes, and only seeds a project whose event log is empty.
