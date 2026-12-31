---
"@jolly-pixel/ecs": major
"@jolly-pixel/voxel.renderer": patch
"@jolly-pixel/desktop": minor
---

`destroy()` on an actor is deferred, and never called on a component: clean up in `onDestroy()`. Read `live`, not `status`; give `findComponent()` a `scope` to search relatives; replace `ensureComponent()` with `addComponentAndGet()`; call `listen()` and `schedule()` only inside the component.
