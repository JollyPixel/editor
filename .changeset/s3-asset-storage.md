---
"@jolly-pixel/asset-server": minor
---

Asset files that could not be written are retried until they are, instead of waiting for the next edit or for the project to close. `createAssetBackend` takes a `seed`. `AssetServer` now logs such failures by default, and no longer seeds a project whose event log holds anything.
