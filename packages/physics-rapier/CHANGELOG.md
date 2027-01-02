# @jolly-pixel/physics.rapier

## 1.1.0

### Minor Changes

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

- [#1533](https://github.com/JollyPixel/editor/pull/1533) [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5) Thanks [@fraxken](https://github.com/fraxken)! - Use a physics engine published by someone else: install its package in the project folder and select it in the game settings. To write one, export a `PHYSICS_BACKEND` and declare it under `jollypixel.physics` in `package.json`.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581) Thanks [@fraxken](https://github.com/fraxken)! - Voxel maps now collide as one smooth trimesh per chunk, so bodies no longer bump on block edges; a body starting inside a block falls through. Rapier trimeshes now smooth shared edges and, like Box3D, collide on front faces only. `computeOcclusionMask()` now accepts any `FacePlacement` iterable.

### Patch Changes

- Updated dependencies [[`22287cf`](https://github.com/JollyPixel/editor/commit/22287cf5c2bd5dc7a48072f427b830e4c078ddfe), [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7), [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c), [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5), [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582), [`20d413d`](https://github.com/JollyPixel/editor/commit/20d413d912771d6a801eaaeed59ec63ef8524d2b), [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581)]:
  - @jolly-pixel/physics@3.0.0

## 1.0.2

### Patch Changes

- Updated dependencies []:
  - @jolly-pixel/physics@2.0.1

## 1.0.1

### Patch Changes

- Updated dependencies [[`dc99a29`](https://github.com/JollyPixel/editor/commit/dc99a2924185d97da740f597eb3b79de323a566b), [`f7572a4`](https://github.com/JollyPixel/editor/commit/f7572a4db2e9219c4fda9dc67277c16162e68b52), [`c9f075a`](https://github.com/JollyPixel/editor/commit/c9f075a25e55927134b0b2f649a3c1178f06d61b), [`cd88847`](https://github.com/JollyPixel/editor/commit/cd88847e7a7c8005a36c785768eeae6132e46e60), [`7d7aa9c`](https://github.com/JollyPixel/editor/commit/7d7aa9cedaf294a4fddfc03b166e575e8f3c9140), [`70b0e15`](https://github.com/JollyPixel/editor/commit/70b0e15d612fa6f9720d81af22e743f51eeebff2)]:
  - @jolly-pixel/physics@2.0.0
