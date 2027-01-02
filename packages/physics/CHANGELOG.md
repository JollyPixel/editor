# @jolly-pixel/physics

## 3.0.0

### Major Changes

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

### Minor Changes

- [#1536](https://github.com/JollyPixel/editor/pull/1536) [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7) Thanks [@fraxken](https://github.com/fraxken)! - Follow components that come and go with `componentRef()`, `bindTo()` and `listen()`, pause a behavior whose `@Requires` components are missing (the scene inspector warns), clean up with `own()`, and look up `findComponent("RigidBody")`. Removed components stop receiving calls.

- [#1533](https://github.com/JollyPixel/editor/pull/1533) [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5) Thanks [@fraxken](https://github.com/fraxken)! - Use a physics engine published by someone else: install its package in the project folder and select it in the game settings. To write one, export a `PHYSICS_BACKEND` and declare it under `jollypixel.physics` in `package.json`.

- [#1422](https://github.com/JollyPixel/editor/pull/1422) [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582) Thanks [@fraxken](https://github.com/fraxken)! - Put actors on render layers with `actor.layers` and pick what cameras draw with `cullingMask` (every layer by default), also in the scene editor. Replace `layer: 3` with `layers: LayerMask.from([3])` and `enableLayer` with `applyLayers`.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581) Thanks [@fraxken](https://github.com/fraxken)! - Voxel maps now collide as one smooth trimesh per chunk, so bodies no longer bump on block edges; a body starting inside a block falls through. Rapier trimeshes now smooth shared edges and, like Box3D, collide on front faces only. `computeOcclusionMask()` now accepts any `FacePlacement` iterable.

### Patch Changes

- [#1553](https://github.com/JollyPixel/editor/pull/1553) [`22287cf`](https://github.com/JollyPixel/editor/commit/22287cf5c2bd5dc7a48072f427b830e4c078ddfe) Thanks [@fraxken](https://github.com/fraxken)! - `Camera3DControls` and `OrbitFlyCamera` (now `OrbitFlyControls`) are no longer cameras: add a `CameraComponent` beside them with the camera options, whose defaults differ (`addAudioListener`, `fov`, `far`). `scene.capture()` keeps changes made by code to audio, models and uniforms.

- [#1563](https://github.com/JollyPixel/editor/pull/1563) [`20d413d`](https://github.com/JollyPixel/editor/commit/20d413d912771d6a801eaaeed59ec63ef8524d2b) Thanks [@fraxken](https://github.com/fraxken)! - Scripts can import `@jolly-pixel/math` and `@jolly-pixel/asset`, and the Docs tab has a book for each. A third-party physics engine can leave `@jolly-pixel/math` out of its bundle.
- Updated dependencies [[`22287cf`](https://github.com/JollyPixel/editor/commit/22287cf5c2bd5dc7a48072f427b830e4c078ddfe), [`a4335f1`](https://github.com/JollyPixel/editor/commit/a4335f16701e8165cc249458903fe53f07ae03d7), [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7), [`479f8b5`](https://github.com/JollyPixel/editor/commit/479f8b56787f8059f895761a2dc06017327a2af1), [`f10ca1a`](https://github.com/JollyPixel/editor/commit/f10ca1ab43e787763c031ab16017385dc67e62dc), [`8a6455d`](https://github.com/JollyPixel/editor/commit/8a6455d0a5e50c7ffc11e2758781522a3d20e12b), [`03f1044`](https://github.com/JollyPixel/editor/commit/03f1044b31539007eeb9eead64936c65cb421868), [`20b942b`](https://github.com/JollyPixel/editor/commit/20b942b39215e711ea925dd4f6b4f6edf451cc4a), [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582), [`40baccb`](https://github.com/JollyPixel/editor/commit/40baccb3e2de144bcb19e4754dfd69d29e54b138), [`18a174c`](https://github.com/JollyPixel/editor/commit/18a174c99c937413ad24f9acd55ac74da70d5063), [`03f9398`](https://github.com/JollyPixel/editor/commit/03f9398efbe95b7753b39d9e0b9eb87c83bb15f5), [`e2a92cd`](https://github.com/JollyPixel/editor/commit/e2a92cda2d9a9b01be16fc697adade45712817e6), [`f2ba666`](https://github.com/JollyPixel/editor/commit/f2ba666200c5c37c352f313a030ee538c36e7dd1), [`55d8198`](https://github.com/JollyPixel/editor/commit/55d8198030b9e5587e77057932ff590af1cb5a08), [`e07f317`](https://github.com/JollyPixel/editor/commit/e07f3170b0cc3734a13029ec8bf676b2e18efa48), [`82d53b6`](https://github.com/JollyPixel/editor/commit/82d53b62ff25f893202f91820f0917668d5c6718), [`ad6e389`](https://github.com/JollyPixel/editor/commit/ad6e389f78af4d5f604eb1a4d77336843ece6f9f)]:
  - @jolly-pixel/ecs@2.0.0
  - @jolly-pixel/math@1.2.0

## 2.0.1

### Patch Changes

- Updated dependencies [[`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98), [`77cd509`](https://github.com/JollyPixel/editor/commit/77cd5098a278562aa5c195d67ba2cd55518dd8e9), [`f443210`](https://github.com/JollyPixel/editor/commit/f4432103d712201a77ea839aa9a00c898f7eadb6), [`49ce971`](https://github.com/JollyPixel/editor/commit/49ce971e19567af68ed544c31bbf2dac0735d7e8), [`5e9d6c6`](https://github.com/JollyPixel/editor/commit/5e9d6c6f7b6dc71ecb682a54e3d330757b6e6e68)]:
  - @jolly-pixel/ecs@1.1.0
  - @jolly-pixel/math@1.1.0

## 2.0.0

### Major Changes

- [#1276](https://github.com/JollyPixel/editor/pull/1276) [`7d7aa9c`](https://github.com/JollyPixel/editor/commit/7d7aa9cedaf294a4fddfc03b166e575e8f3c9140) Thanks [@fraxken](https://github.com/fraxken)! - `SignalEvent.connect` returns a `SignalConnection`, and scene files wire signals to methods. `UISprite` signals are renamed (`pointerEntered`, `clicked`…) and `RigidBody.contacts` splits into `contactStarted` and `contactEnded`.

### Patch Changes

- [#1280](https://github.com/JollyPixel/editor/pull/1280) [`dc99a29`](https://github.com/JollyPixel/editor/commit/dc99a2924185d97da740f597eb3b79de323a566b) Thanks [@fraxken](https://github.com/fraxken)! - `RuntimeCore` assigns its world to `globalThis.game`, which the ECS `World` no longer does.
  `RigidBodyEditView` extends `ActorComponent`, the ECS `Component` interface being gone.

- [#1207](https://github.com/JollyPixel/editor/pull/1207) [`f7572a4`](https://github.com/JollyPixel/editor/commit/f7572a4db2e9219c4fda9dc67277c16162e68b52) Thanks [@fraxken](https://github.com/fraxken)! - Split the engine into `@jolly-pixel/ecs` and `@jolly-pixel/backend.three`. Actors no longer own an `object3D`: use `actor.node.object3D`.

- [#1207](https://github.com/JollyPixel/editor/pull/1207) [`c9f075a`](https://github.com/JollyPixel/editor/commit/c9f075a25e55927134b0b2f649a3c1178f06d61b) Thanks [@fraxken](https://github.com/fraxken)! - Drop `get`/`set` method prefixes: `Transform` exposes `local` and `global` spaces, and voxel worlds read with `voxelAt` and write with `placeVoxel`.

- [#1279](https://github.com/JollyPixel/editor/pull/1279) [`cd88847`](https://github.com/JollyPixel/editor/commit/cd88847e7a7c8005a36c785768eeae6132e46e60) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/math`: allocation-free `vec3`, `quat` and `mat4` tuple math checked against three.js, replacing the pmndrs `math` dependency in ecs and physics.

- [#1232](https://github.com/JollyPixel/editor/pull/1232) [`70b0e15`](https://github.com/JollyPixel/editor/commit/70b0e15d612fa6f9720d81af22e743f51eeebff2) Thanks [@fraxken](https://github.com/fraxken)! - Update three.js to 0.187.0.
  `BakedRoomEnvironment` now bakes a 64 pixel PMREM cube with 4 mip levels, and `createRenderTarget` returns a `CubeRenderTarget` (generated on the WebGL 2 fallback).
- Updated dependencies []:
  - @jolly-pixel/ecs@1.0.1
