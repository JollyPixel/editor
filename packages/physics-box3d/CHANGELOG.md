# @jolly-pixel/physics.box3d

## 0.1.0

### Minor Changes

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

### Patch Changes

- Updated dependencies [[`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c), [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581)]:
  - @jolly-pixel/physics@3.0.0
