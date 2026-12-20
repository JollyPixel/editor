---
"@jolly-pixel/voxel.renderer": minor
"@jolly-pixel/asset-server": minor
"@jolly-pixel/desktop": minor
---

Set Rendering regions and the Single draw face limit per project in Settings › Project › Assets › Voxel map. `VoxelRenderer` reads them from `world.context.runtimeOptions.voxelmap`, which replaces `world.context.voxelRegions`. Add `kindOptionMeta` to describe a kind package option.
