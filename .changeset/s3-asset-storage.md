---
"@jolly-pixel/asset-server": minor
"@jolly-pixel/asset-source": minor
---

Add `ObjectAssetSource`, which keeps assets in an S3-like service through an `ObjectStore` you implement. `AssetServer` retries and logs failed file writes, and only seeds a project whose event log is empty.
