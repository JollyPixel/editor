---
"@jolly-pixel/voxel.renderer": major
"@jolly-pixel/asset-server": minor
"@jolly-pixel/desktop": patch
---

Voxel writes now emit a single compact `"voxels-patched"` command; `"voxel-set"`, `"voxel-removed"` and their bulk forms are gone. Pass a `VoxelPatch` built with `VoxelPatchBuilder` to `patchVoxels()`. An asset kind's `commands.upcast` also receives the state being replayed.
