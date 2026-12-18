---
"@jolly-pixel/ecs": minor
"@jolly-pixel/backend.three": minor
"@jolly-pixel/voxel.renderer": minor
"@jolly-pixel/desktop": minor
---

Bind a mesh shader texture to a field another component provides, such as the blocks of a voxel map for a shoreline that follows the terrain. Code that calls `ComponentDefinition.create()` or `ComponentDefinitions.create()` itself must now pass `bindings` or `components`.
