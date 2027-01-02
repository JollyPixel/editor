# @jolly-pixel/physics.box3d

## 0.1.0

### Minor Changes

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

- [#1533](https://github.com/JollyPixel/editor/pull/1533) [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5) Thanks [@fraxken](https://github.com/fraxken)! - Use a physics engine published by someone else: install its package in the project folder and select it in the game settings. To write one, export a `PHYSICS_BACKEND` and declare it under `jollypixel.physics` in `package.json`.

### Patch Changes

- Updated dependencies [[`22287cf`](https://github.com/JollyPixel/editor/commit/22287cf5c2bd5dc7a48072f427b830e4c078ddfe), [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7), [`f10ca1a`](https://github.com/JollyPixel/editor/commit/f10ca1ab43e787763c031ab16017385dc67e62dc), [`8a6455d`](https://github.com/JollyPixel/editor/commit/8a6455d0a5e50c7ffc11e2758781522a3d20e12b), [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c), [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5), [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582), [`20d413d`](https://github.com/JollyPixel/editor/commit/20d413d912771d6a801eaaeed59ec63ef8524d2b), [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581)]:
  - @jolly-pixel/physics@3.0.0
  - @jolly-pixel/math@1.2.0
