---
"@jolly-pixel/voxel.renderer": major
"@jolly-pixel/desktop": minor
---

Change the chunk size of an existing voxel map with `map.rechunk` in the editor console, or `world.rechunk()` in code. Loading a world now takes the chunk size it was saved with; call `world.rechunk()` after loading to keep yours.
