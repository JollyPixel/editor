---
"@jolly-pixel/event-store": major
"@jolly-pixel/image": major
"@jolly-pixel/voxel.renderer": major
"@jolly-pixel/asset-server": minor
---

Remove the `event-store/node`, `image/browser` and `voxel.renderer/regions` entries: call `persistence.sqlite()` from `event-store`, and import `image` and `voxel.renderer` from their roots. A package can now contribute its root entry to a project with `"."` in its `jollypixel` manifest fields.
