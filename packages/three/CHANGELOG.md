# @jolly-pixel/three

## 6.2.0

### Minor Changes

- [#1448](https://github.com/JollyPixel/editor/pull/1448) [`caae86d`](https://github.com/JollyPixel/editor/commit/caae86d99005023cf9ae42e917d2dc3535b39159) Thanks [@fraxken](https://github.com/fraxken)! - Snap voxel-model drags and tune the steps from a toolbar popover; the Size tool moves only the side you pull. `TransformControls` takes `extent` and `snap.scaleGrid`, `snap.rotate` rounds the resulting angle, and `PopoverController` takes `keepWhileEditing`.

- [#1430](https://github.com/JollyPixel/editor/pull/1430) [`d635813`](https://github.com/JollyPixel/editor/commit/d63581335d47a91c45c1efd4ae1a3aea1a9c43fe) Thanks [@fraxken](https://github.com/fraxken)! - `PeerFrustumLabel` and `AreaBoxLabel` now fit their width to the name and shorten very long names with an ellipsis instead of clipping them, and `showNameBox` draws the name on a chip filled with the peer color instead of a dark pill with a colored border.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`404bd4c`](https://github.com/JollyPixel/editor/commit/404bd4c49bf86711eb4954d7f7bd111901e01065) Thanks [@fraxken](https://github.com/fraxken)! - The `shows` option of `PeerFrustumSync` picks whose frustum is drawn, and `showWatchers()` draws one dot per watcher on a frustum's name box.

- [#1565](https://github.com/JollyPixel/editor/pull/1565) [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e) Thanks [@fraxken](https://github.com/fraxken)! - Turn on Guests in Settings › Project › General to let people without an account watch a project and play its game. The people button in the studio header picks whose cursors and selections you see: everyone, members or only you.

- [#1564](https://github.com/JollyPixel/editor/pull/1564) [`c658dcc`](https://github.com/JollyPixel/editor/commit/c658dcc0314d90b1ad3d26e5f26617d02d8c0dd2) Thanks [@fraxken](https://github.com/fraxken)! - Use `SilhouetteRenderer` to outline a selection in screen space. Scene selections now follow the visible shape of combined models without drawing seams between blocks.

- [#1434](https://github.com/JollyPixel/editor/pull/1434) [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e) Thanks [@fraxken](https://github.com/fraxken)! - Peers no longer see a frozen copy of someone who reconnected or left. `PresenceChannel` gains `withdraw()`, and `PeerFrustumSync` gains `sharing`, turned off while an editor is hidden so its camera disappears for others.

- [#1527](https://github.com/JollyPixel/editor/pull/1527) [`c61bd46`](https://github.com/JollyPixel/editor/commit/c61bd46ee462e2e222fe5a1b42219ac1544805f8) Thanks [@fraxken](https://github.com/fraxken)! - Update three.js to 0.188.0, where hemisphere and ambient lights also reflect on standard materials.
  Breaking: install `three@^0.188.0` and replace the renderer option `webgpu.trackTimestamp` with `gpuTime`.

- [#1507](https://github.com/JollyPixel/editor/pull/1507) [`ec6d3b5`](https://github.com/JollyPixel/editor/commit/ec6d3b57351d6ec05f9c235cd5c53194659a0fb2) Thanks [@fraxken](https://github.com/fraxken)! - Draw thick lines with `StrokedLines` and `HaloLines`, and change gizmo appearance, grid extent and sky backdrop at runtime. `MeshHighlight` accepts `renderScene`, `visible` and `replaceTargets()`; `emphasize()` ignores unknown ids instead of throwing.

### Patch Changes

- [#1450](https://github.com/JollyPixel/editor/pull/1450) [`e753a1d`](https://github.com/JollyPixel/editor/commit/e753a1d954608e297a4d2bb8dbbcf40e509a6a16) Thanks [@fraxken](https://github.com/fraxken)! - Reduce draw calls for move and scale handles with matching axes or bordered planes in the Scene and voxel model editors.

- [#1508](https://github.com/JollyPixel/editor/pull/1508) [`89419dd`](https://github.com/JollyPixel/editor/commit/89419dd486314f62f5104d29156655eca5829869) Thanks [@fraxken](https://github.com/fraxken)! - Selecting and orbiting around a detailed mesh no longer stalls the viewport. `Grid` and `AnchorGizmo` cost less to draw; changing `showSection`, `showAxes` or `hideCellOnSection` on a `Grid` now recompiles its shader, so avoid animating them.

- [#1507](https://github.com/JollyPixel/editor/pull/1507) [`fc8510f`](https://github.com/JollyPixel/editor/commit/fc8510f9236359e3b43c409ea9c4c38130e04014) Thanks [@fraxken](https://github.com/fraxken)! - Orbiting around a selected object with a gizmo or a detailed outline is smoother: `TransformControls` now takes a single draw call per mode.

- [#1450](https://github.com/JollyPixel/editor/pull/1450) [`a61bc04`](https://github.com/JollyPixel/editor/commit/a61bc0406b9e5751f481c24c3529081d11e8179e) Thanks [@fraxken](https://github.com/fraxken)! - Skip fully transparent selection highlights and texture ghosts when they have no effect on the viewport.
- Updated dependencies [[`1de3fd8`](https://github.com/JollyPixel/editor/commit/1de3fd874e77322b068e31f883a93237b992504e), [`2c63e6a`](https://github.com/JollyPixel/editor/commit/2c63e6a1f3812b58f3330442ee2e0890b69c672d), [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e), [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e), [`dec18bb`](https://github.com/JollyPixel/editor/commit/dec18bbbb710f9e6689585aaa7ff2f1ba3866294), [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e), [`4ea2034`](https://github.com/JollyPixel/editor/commit/4ea20344d0220116e48288a573aa0c543ff8819d)]:
  - @jolly-pixel/network@8.1.0

## 6.1.0

### Minor Changes

- [#1363](https://github.com/JollyPixel/editor/pull/1363) [`f938cc3`](https://github.com/JollyPixel/editor/commit/f938cc326bbc254236a48be616a003f4a38c8f31) Thanks [@fraxken](https://github.com/fraxken)! - Export `computeLocalBoundingBox(target, { include })` to measure what a target draws in its local space, without highlight overlays. `HighlightBoundingBox` now covers every instance of an `InstancedMesh` or `BatchedMesh`.

- [#1391](https://github.com/JollyPixel/editor/pull/1391) [`f443210`](https://github.com/JollyPixel/editor/commit/f4432103d712201a77ea839aa9a00c898f7eadb6) Thanks [@fraxken](https://github.com/fraxken)! - Add `static` and `batch` render hints (`actor.render`) that skip transform updates and batch meshes sharing a material in Play. `MeshRenderer` and `TextRenderer` now share equal materials: change them through `configure`, not `threeMesh.material`.

- [#1290](https://github.com/JollyPixel/editor/pull/1290) [`af5c3cd`](https://github.com/JollyPixel/editor/commit/af5c3cd3d03230d86050ac3aa1555feb9d6a48a6) Thanks [@fraxken](https://github.com/fraxken)! - Add `RoomClaim` and ui's `DriveSession` so one peer can drive playback while others follow, `PeerFrustumSync.worldScale` to size peer frustums, and `FakeNetwork` from `@jolly-pixel/network/testing` for unit tests.

- [#1363](https://github.com/JollyPixel/editor/pull/1363) [`0da9d8c`](https://github.com/JollyPixel/editor/commit/0da9d8cc8696c136c5c3cdad0e12fe325fa1ecb9) Thanks [@fraxken](https://github.com/fraxken)! - Add `AnchorGizmo`, `DragPlacement`, ray picking helpers (`intersectGround`, `enterBox`, `pickBox`, `pickPoint`) and `snapValue` with a grid offset to `@jolly-pixel/three`, and `ColliderFill` to `@jolly-pixel/backend.three/physics`.

### Patch Changes

- [#1338](https://github.com/JollyPixel/editor/pull/1338) [`a40dd56`](https://github.com/JollyPixel/editor/commit/a40dd56294229116be0cb66d11d9f03b3afa0f3f) Thanks [@fraxken](https://github.com/fraxken)! - Box silhouettes follow off-center bounds, and `"silhouette"` draws them around `InstancedBufferGeometry` meshes such as voxel map chunks. `HighlightGroupSilhouette` no longer throws on meshes whose vertices all lie on one line.
- Updated dependencies [[`07fc4f6`](https://github.com/JollyPixel/editor/commit/07fc4f6e8b72cb30cdd8cef5dd24223a96b3d64f), [`7aeedb0`](https://github.com/JollyPixel/editor/commit/7aeedb025f78af4aeee84c8bd461df6348aab0c0), [`af5c3cd`](https://github.com/JollyPixel/editor/commit/af5c3cd3d03230d86050ac3aa1555feb9d6a48a6)]:
  - @jolly-pixel/network@8.0.0

## 6.0.0

### Major Changes

- [#1175](https://github.com/JollyPixel/editor/pull/1175) [`174d961`](https://github.com/JollyPixel/editor/commit/174d9612d9543c5c966a9e4e22783094f017bb83) Thanks [@fraxken](https://github.com/fraxken)! - `BakedRoomEnvironment` moves to the engine as `Systems.BakedRoomEnvironment`. Actor and logger patterns only support `*`, `?` and `**`, and `three` is a `^0.186.0` peer dependency.

- [#1228](https://github.com/JollyPixel/editor/pull/1228) [`c6ef608`](https://github.com/JollyPixel/editor/commit/c6ef608ea90157cfb2d891c65c3d967ced8c138c) Thanks [@fraxken](https://github.com/fraxken)! - `CameraGizmo` and `LightGizmo` draw screen-sized icons and show their shapes only while selected. `LightGizmo` takes `selectedColor` instead of `color`.

- [#1248](https://github.com/JollyPixel/editor/pull/1248) [`5b28d8b`](https://github.com/JollyPixel/editor/commit/5b28d8b4a0a06c1566afa19432017612a4fa7c76) Thanks [@fraxken](https://github.com/fraxken)! - Add shared environments (sky, sun, fog, tone mapping, glow) as an `environment` asset; `SceneFile.environment` is now a reference. `DaySky` and `NightSky` move to the engine.

- [#1269](https://github.com/JollyPixel/editor/pull/1269) [`6d2c67a`](https://github.com/JollyPixel/editor/commit/6d2c67aefd139d55e7783a1c66c0df3b1a4d7f4b) Thanks [@fraxken](https://github.com/fraxken)! - `CameraGizmo` and `PeerFrustum` draw crisp 2 px lines at any distance. `PeerFrustum` extends `THREE.Group`; use `color` and `opacity` instead of `geometry` and `material`.

### Minor Changes

- [#1203](https://github.com/JollyPixel/editor/pull/1203) [`c41299e`](https://github.com/JollyPixel/editor/commit/c41299eab87538146550d8b4576f1516cd62badc) Thanks [@fraxken](https://github.com/fraxken)! - Asset kinds can serve previews through `CatalogClient.preview`, and peers can join as observers hidden from presence. Three adds `renderToTarget` and `ReadbackPixels`.

- [#1140](https://github.com/JollyPixel/editor/pull/1140) [`319b303`](https://github.com/JollyPixel/editor/commit/319b303fb01533178b266ba6fd284e0a324a61f7) Thanks [@fraxken](https://github.com/fraxken)! - Add `bindOrbitFocus` to the engine (Escape leaves an `OrbitFlyCamera` pivot), and `COMPACT_GIZMO_APPEARANCE` and `createListedColorAllocator` to three. All three move out of the private editor host.

- [#1095](https://github.com/JollyPixel/editor/pull/1095) [`40d00c4`](https://github.com/JollyPixel/editor/commit/40d00c45ca7946f8205cc8cdb01ff043af5d0c16) Thanks [@fraxken](https://github.com/fraxken)! - Add scene files, `LightComponent`, `MeshRenderer` and gizmos, and frames skip actors with nothing to update. `Camera.configure()` replaces the camera setters, and the `Behavior` property mirror is removed.

- [#1265](https://github.com/JollyPixel/editor/pull/1265) [`fca751a`](https://github.com/JollyPixel/editor/commit/fca751ae2f7057726738885e9138e545cee848eb) Thanks [@fraxken](https://github.com/fraxken)! - Adds `AudioGizmo`, a speaker marker for sound sources in editor viewports.

- [#1269](https://github.com/JollyPixel/editor/pull/1269) [`ab93925`](https://github.com/JollyPixel/editor/commit/ab939256a733b2b8f44933ba664b760de2220327) Thanks [@fraxken](https://github.com/fraxken)! - Export `GizmoIcon` with ten new glyphs: `rect-area`, `listener`, `audio-zone`, `rigid-body`, `joint`, `text`, `script`, `anchor`, `prefab` and `warning`. `LightGizmo` draws `rect-area` for a `RectAreaLight`.

- [#1163](https://github.com/JollyPixel/editor/pull/1163) [`5f7d6ec`](https://github.com/JollyPixel/editor/commit/5f7d6ece37213086613de6e79259efff5a7a0718) Thanks [@fraxken](https://github.com/fraxken)! - Add the `doubleSided` option to `Grid`, so the grid stays visible from below.

- [#1211](https://github.com/JollyPixel/editor/pull/1211) [`bda10d6`](https://github.com/JollyPixel/editor/commit/bda10d6064ff87512270d64fa560eaed02595ee4) Thanks [@fraxken](https://github.com/fraxken)! - Add `StudioSky`, `DaySky` and `NightSky` TSL background nodes, moved from the voxel-map editor, and the `SkyConstructor` type.

- [#1135](https://github.com/JollyPixel/editor/pull/1135) [`e6572be`](https://github.com/JollyPixel/editor/commit/e6572beab0d4d5ab208f9f900ccdb0acdee355dc) Thanks [@fraxken](https://github.com/fraxken)! - Add `snap.grid` to `TransformControls`: the grid line offset that makes the translate step round the world position along the gizmo axes, instead of the travelled distance.

- [#1228](https://github.com/JollyPixel/editor/pull/1228) [`d8486de`](https://github.com/JollyPixel/editor/commit/d8486de2c3b6dbd558ab46e3430830ddb6084e19) Thanks [@fraxken](https://github.com/fraxken)! - `TransformControls` gains a live `size` property and the `idleOpacity` and `hideInactive` appearance options, which fade idle handles and hide the other handles during a gesture.
  Setting `mode` to the current mode no longer ends the active gesture.

### Patch Changes

- [#1239](https://github.com/JollyPixel/editor/pull/1239) [`9e5a641`](https://github.com/JollyPixel/editor/commit/9e5a641a1b55e6248cb0ed5c39eab2b188a48bd2) Thanks [@fraxken](https://github.com/fraxken)! - `HighlightGroupSilhouette` draws one convex hull outline around a group of several meshes instead of one outline per mesh.

- [#1184](https://github.com/JollyPixel/editor/pull/1184) [`83370eb`](https://github.com/JollyPixel/editor/commit/83370ebf0f4c9b62195dc895c0759ba469406ace) Thanks [@fraxken](https://github.com/fraxken)! - Silhouette highlights keep one `position` + `color` vertex layout, so a mesh that switches between a box and any other geometry no longer breaks WebGPU rendering.

- [#1232](https://github.com/JollyPixel/editor/pull/1232) [`70b0e15`](https://github.com/JollyPixel/editor/commit/70b0e15d612fa6f9720d81af22e743f51eeebff2) Thanks [@fraxken](https://github.com/fraxken)! - Update three.js to 0.187.0.
  `BakedRoomEnvironment` now bakes a 64 pixel PMREM cube with 4 mip levels, and `createRenderTarget` returns a `CubeRenderTarget` (generated on the WebGL 2 fallback).

- [#1269](https://github.com/JollyPixel/editor/pull/1269) [`f894df4`](https://github.com/JollyPixel/editor/commit/f894df4a172519e77c1bb5a33e36c0bce9dee3d9) Thanks [@fraxken](https://github.com/fraxken)! - Highlights and gizmos cost less per frame, and a filled `HighlightBoundingBox` no longer grows on every update.
- Updated dependencies [[`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`69ba6ea`](https://github.com/JollyPixel/editor/commit/69ba6ea57e3d74350f44c1b36e361c6c01ad2f8f), [`c41299e`](https://github.com/JollyPixel/editor/commit/c41299eab87538146550d8b4576f1516cd62badc), [`033a975`](https://github.com/JollyPixel/editor/commit/033a975db5003d093263c9f9820c0fde7b00ff39), [`d9cb732`](https://github.com/JollyPixel/editor/commit/d9cb7324a3b32509a5e3c9be31f0342bf947053c), [`5494a67`](https://github.com/JollyPixel/editor/commit/5494a67d7495071378b5eae430d51ef034cb5c35), [`0d95f1f`](https://github.com/JollyPixel/editor/commit/0d95f1f55a3020accd4e947a833aa68960267526), [`c1a8763`](https://github.com/JollyPixel/editor/commit/c1a87634da5e6c17e86fc3a1f9fcec587d9a5f64), [`9a805e5`](https://github.com/JollyPixel/editor/commit/9a805e5fa847c30d41495bda22051e1aa6ed02f5), [`24991a6`](https://github.com/JollyPixel/editor/commit/24991a6edf1f7230b9268ffa647151ebe52d808e), [`6f83ad9`](https://github.com/JollyPixel/editor/commit/6f83ad96f79668f426e90a6f7e183d6f676778ea), [`8890073`](https://github.com/JollyPixel/editor/commit/8890073623d0035da1b8b662c1477d217e58a09b), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`a89aeb7`](https://github.com/JollyPixel/editor/commit/a89aeb73fa118659494d3d9410dd9135fc39b551), [`5af0632`](https://github.com/JollyPixel/editor/commit/5af0632f9ae65a6005861f839adb4e97d22c209f), [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850), [`d26da53`](https://github.com/JollyPixel/editor/commit/d26da53c969781c9c1c3062f6f0b6df2f5b8ecfa)]:
  - @jolly-pixel/network@7.0.0

## 5.0.0

### Major Changes

- [#1024](https://github.com/JollyPixel/editor/pull/1024) [`9123c45`](https://github.com/JollyPixel/editor/commit/9123c4578d791cb8f9d3749e56d2c8268ee87ec7) Thanks [@fraxken](https://github.com/fraxken)! - Rename methods named `xOf`, `xFor` or `getX`/`setX` after what they do (for example `inverseOf` → `invert`, `UVRegion.rectFor` → `slotRect`, `MessageParser.of` → `fromProtocol`).
  The package docs list the new names; behavior is unchanged.

- [#1046](https://github.com/JollyPixel/editor/pull/1046) [`60f84a2`](https://github.com/JollyPixel/editor/commit/60f84a2fcd958453835f97638051c825284db028) Thanks [@fraxken](https://github.com/fraxken)! - `PeerHighlights` and `PeerHighlightSync` replace the peer selection and hover registries. `BoxControls` can be cancelled with `cancel()` or Escape.

### Minor Changes

- [#990](https://github.com/JollyPixel/editor/pull/990) [`4e6f3f2`](https://github.com/JollyPixel/editor/commit/4e6f3f297144e5bee51734b83ec5fe6a22cc3ea7) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add the `"silhouette"` highlight technique for any mesh. UV regions with triangle or compound faces can be resized; `UVRegion.resizable` is removed.

- [#913](https://github.com/JollyPixel/editor/pull/913) [`d9038e8`](https://github.com/JollyPixel/editor/commit/d9038e846d997950d592c319d631abbf5d397baf) Thanks [@fraxken](https://github.com/fraxken)! - `BoxControls` mirrors through the box centre, and vertical moves use Ctrl (⌘ on macOS) instead of Shift. Add `snapBypass`.

- [#905](https://github.com/JollyPixel/editor/pull/905) [`26b8b55`](https://github.com/JollyPixel/editor/commit/26b8b551d00aa70ea11b7b7e0097f70c1da43dc3) Thanks [@fraxken](https://github.com/fraxken)! - Add `clientToNdc(canvas, clientX, clientY, target?)`, the inverse of `projectToClient`, for aiming a `Raycaster` from pointer coordinates.

- [#1017](https://github.com/JollyPixel/editor/pull/1017) [`51891fd`](https://github.com/JollyPixel/editor/commit/51891fd155676510b2450f00eb7cd4c78691f522) Thanks [@fraxken](https://github.com/fraxken)! - Add `BakedRoomEnvironment`, a prefiltered `RoomEnvironment` reflection map loaded instead of generated at runtime.
  `TransformControls` builds the handles of a mode the first time that mode shows on a target.

- [#967](https://github.com/JollyPixel/editor/pull/967) [`75902c5`](https://github.com/JollyPixel/editor/commit/75902c51ba6fb64d72d322e9bc73a80e8dcfbce2) Thanks [@fraxken](https://github.com/fraxken)! - Peers are keyed by connection and read from `room.profile`. `ui` drops the `read*` presence helpers and renames `presencePeerOf`/`toPeerMetadata` to `toPresencePeer`/`toPeerProfileMetadata`.

### Patch Changes

- [#1018](https://github.com/JollyPixel/editor/pull/1018) [`c9726dc`](https://github.com/JollyPixel/editor/commit/c9726dc516927b5d119e066e7dfa0a1bca536eaf) Thanks [@fraxken](https://github.com/fraxken)! - Model loaders and the KTX2 loader load on first use. Catalog types validate with `zod/mini`, so malformed shapes throw `$ZodError`.
- Updated dependencies [[`334fb9b`](https://github.com/JollyPixel/editor/commit/334fb9b31baf67b797f0f9564ac4f6be2c689e11), [`e91817e`](https://github.com/JollyPixel/editor/commit/e91817e4dc21e0f659340de5ab426cdec4d45067), [`35f9459`](https://github.com/JollyPixel/editor/commit/35f94598ed00f46dfd07152c752f8604d6ce436f), [`5af5621`](https://github.com/JollyPixel/editor/commit/5af5621e4223fb97ab38b22530a64c0884d52051), [`176b005`](https://github.com/JollyPixel/editor/commit/176b005c86d6d2e62e6d03780d26cf6f770e2650), [`f174add`](https://github.com/JollyPixel/editor/commit/f174addea4b885bd601976b7fd730a91a0b047c4), [`9123c45`](https://github.com/JollyPixel/editor/commit/9123c4578d791cb8f9d3749e56d2c8268ee87ec7), [`ef2c7fe`](https://github.com/JollyPixel/editor/commit/ef2c7fe37e1d532b745e6462c26bb9f650ccc875), [`12dca6e`](https://github.com/JollyPixel/editor/commit/12dca6e98be8b71f9ef8517edcc17d8e8520fb72), [`c141b45`](https://github.com/JollyPixel/editor/commit/c141b453ebd7191ee44bd98b74825e8b9570264e), [`02172bd`](https://github.com/JollyPixel/editor/commit/02172bd0a88a1db4612b76a41d78e424517f5ba0), [`9bcc044`](https://github.com/JollyPixel/editor/commit/9bcc044e1feaaed69f3344d17bff5b7e7f3ea797), [`c86b214`](https://github.com/JollyPixel/editor/commit/c86b214c710a64428fa251465f3bcd7984471a36), [`85641f5`](https://github.com/JollyPixel/editor/commit/85641f5459de96c87aea28ae1ec5ef564991a760), [`40e16a4`](https://github.com/JollyPixel/editor/commit/40e16a4ae92fdb94931b59e9ba80af52330b1bc4), [`27cff63`](https://github.com/JollyPixel/editor/commit/27cff63c507ae72b62c0299999590c839f2ac492), [`28dae7b`](https://github.com/JollyPixel/editor/commit/28dae7b8ef17f600128ba02cfe33436afadf1c92), [`5fbedf2`](https://github.com/JollyPixel/editor/commit/5fbedf27124e3deb38992f3b70592b9536d9223c), [`8323f7d`](https://github.com/JollyPixel/editor/commit/8323f7d1ac6ccb05c46407561cccf13a85098285), [`13c7153`](https://github.com/JollyPixel/editor/commit/13c7153fcd2cfded9e0f9be6536e0aae8440ba19), [`3d53ea9`](https://github.com/JollyPixel/editor/commit/3d53ea9ae1d62eed99cde3dd80a1c8831deedffb), [`a75ee6d`](https://github.com/JollyPixel/editor/commit/a75ee6dc5ef94c274f0f3b69d8eeff73e018e495), [`e646731`](https://github.com/JollyPixel/editor/commit/e646731d6968af9a58604f5b503950e73dfa9681), [`a1c9713`](https://github.com/JollyPixel/editor/commit/a1c9713eafcdf644030bd565c4e119b84e3cfea8), [`f20007a`](https://github.com/JollyPixel/editor/commit/f20007a1717a9b9bbab779489156c36451be38a0), [`695ee81`](https://github.com/JollyPixel/editor/commit/695ee81072bd90cae25c03e5e850ce214153278b), [`6b9daee`](https://github.com/JollyPixel/editor/commit/6b9daee5304c6bf06fd77086633e682d35640afc), [`e1e86cb`](https://github.com/JollyPixel/editor/commit/e1e86cb232b5e021d839a58b8b68013194308349), [`75902c5`](https://github.com/JollyPixel/editor/commit/75902c51ba6fb64d72d322e9bc73a80e8dcfbce2), [`1a9db4f`](https://github.com/JollyPixel/editor/commit/1a9db4f0e48b42c9f23e302e117f24fcd1211e66)]:
  - @jolly-pixel/network@6.0.0

## 4.1.0

### Minor Changes

- [#809](https://github.com/JollyPixel/editor/pull/809) [`5d359a9`](https://github.com/JollyPixel/editor/commit/5d359a93ddd5985b9c7857fe382e82dbabd3e5cf) Thanks [@fraxken](https://github.com/fraxken)! - Add `BoxResizePolicy`: `BoxControls.resizeAxes` accepts `"none"` to hide every resize arrow and keep a box move-only.

- [#811](https://github.com/JollyPixel/editor/pull/811) [`9ad8868`](https://github.com/JollyPixel/editor/commit/9ad8868c41f9fc86c234d4dcff169b96a3a00441) Thanks [@fraxken](https://github.com/fraxken)! - `BoxControls` gains a corner arc (`rotateAxes`) that requests quarter turns around `pivot`, and mirror chips (`flipAxes`) with a mirror-plane preview.
  The host applies them from the new `rotate` and `flip` events.

- [#769](https://github.com/JollyPixel/editor/pull/769) [`4eb05ad`](https://github.com/JollyPixel/editor/commit/4eb05ad0723a9cc386cb7232009aa9a8a2fb6ebc) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add the `boxSilhouette` highlight technique for box meshes, and `occludedOpacityScale` to dim the hidden part of an indicator.

- [#845](https://github.com/JollyPixel/editor/pull/845) [`399e1e4`](https://github.com/JollyPixel/editor/commit/399e1e448a7cab33990ccb000c381ec266060de5) Thanks [@fraxken](https://github.com/fraxken)! - Add `renderOnDemand` to `Runtime`: the loop sleeps when nothing changes, and cameras, voxel views and peer syncs request the frames they need. Room joins load a much smaller snapshot.

- [#772](https://github.com/JollyPixel/editor/pull/772) [`4981bb9`](https://github.com/JollyPixel/editor/commit/4981bb99fb740a52641452686674df6f0f4a1b6f) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - `TransformControls` gains a `slab` handle for resizing. Fix `HighlightBoxSilhouette` throwing on a colour change, which hid existing selections from late-joining peers.

- [#821](https://github.com/JollyPixel/editor/pull/821) [`ad38d4e`](https://github.com/JollyPixel/editor/commit/ad38d4e8935e0a759c0d4f7add3771ab0543f9b0) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add `jolly-context-menu`, and `jolly-tree` emits `jolly-context-request` on right-click or Shift+F10. `MeshHighlight` can emphasize entries with `emphasize(ids)`.

### Patch Changes

- [#789](https://github.com/JollyPixel/editor/pull/789) [`b520e7e`](https://github.com/JollyPixel/editor/commit/b520e7e37c000763a492f68635af528ca461a285) Thanks [@fraxken](https://github.com/fraxken)! - Package subpaths follow one naming scheme (`/node`, `/client`, `/browser`), and every package declares `exports`; for example, import `event-store/node` instead of `event-store/sqlite`. Package roots are browser-safe.
- Updated dependencies [[`399e1e4`](https://github.com/JollyPixel/editor/commit/399e1e448a7cab33990ccb000c381ec266060de5), [`e206538`](https://github.com/JollyPixel/editor/commit/e2065388190abbe17facabbbe64fac562fa628de), [`8d33c94`](https://github.com/JollyPixel/editor/commit/8d33c9415c21955b94f3c294ceb347f733534787), [`1bbae1c`](https://github.com/JollyPixel/editor/commit/1bbae1ceddffa7431cbe9c711d41a3c401a5dc93), [`5d415e4`](https://github.com/JollyPixel/editor/commit/5d415e4f680fd90ba0ec3819b018baa5c59382fe), [`4a6ffd0`](https://github.com/JollyPixel/editor/commit/4a6ffd0841535389f5c61246cbf8d5b45d9f408e), [`71d300a`](https://github.com/JollyPixel/editor/commit/71d300a76e87200b52cb4a1e9394ce22793c2a8a), [`b520e7e`](https://github.com/JollyPixel/editor/commit/b520e7e37c000763a492f68635af528ca461a285)]:
  - @jolly-pixel/network@5.0.0

## 4.0.0

### Major Changes

- [#733](https://github.com/JollyPixel/editor/pull/733) [`9c2c92a`](https://github.com/JollyPixel/editor/commit/9c2c92a6a0f1e92a0b4ccb3df6dee7c4f0be8ba3) Thanks [@fraxken](https://github.com/fraxken)! - Rename `AreaBoxControls` to `BoxControls<TBox>` (`area` becomes `box`), which
  now also drives `MarqueeBox`; `Area*` policy, drag and state types take a `Box`
  prefix. `AreaBox` and `MarqueeBox` share a new `BoxVolume` base.

- [#733](https://github.com/JollyPixel/editor/pull/733) [`18727dc`](https://github.com/JollyPixel/editor/commit/18727dc442a89059f5a54ad8d82310fbdd9575c2) Thanks [@fraxken](https://github.com/fraxken)! - Add `MarqueeBox`, an empty 3D selection box with animated two-color dashed
  edges. Remove the exported `Vector3Like`, use `THREE.Vector3Like` instead.

- [#732](https://github.com/JollyPixel/editor/pull/732) [`0c8bfe0`](https://github.com/JollyPixel/editor/commit/0c8bfe0f1d4c1b5d08df50246c3393153f9f75e6) Thanks [@fraxken](https://github.com/fraxken)! - Rename the `selection` module to `mesh-highlight`: `SelectionSystem` becomes `MeshHighlight` and `SelectionManager` becomes `MeshHighlightState`.

- [#735](https://github.com/JollyPixel/editor/pull/735) [`37cdf85`](https://github.com/JollyPixel/editor/commit/37cdf8581496b58a0d0e73964b5699937f2baac5) Thanks [@fraxken](https://github.com/fraxken)! - Replace `TranslationControls` with `TransformControls`: translate, rotate and
  scale modes, plane and center handles, configurable orientation and pivot,
  per-mode snapping, axis policy, limits and cancellable gestures.

### Minor Changes

- [#735](https://github.com/JollyPixel/editor/pull/735) [`37cdf85`](https://github.com/JollyPixel/editor/commit/37cdf8581496b58a0d0e73964b5699937f2baac5) Thanks [@fraxken](https://github.com/fraxken)! - `TransformControls` and `BoxControls` show a `grab` cursor over a handle and
  `grabbing` during a gesture, then restore the element's previous cursor.

- [#765](https://github.com/JollyPixel/editor/pull/765) [`f92e245`](https://github.com/JollyPixel/editor/commit/f92e2453211663158b04606da2008ba25cc35529) Thanks [@fraxken](https://github.com/fraxken)! - Add `Runtime.nextFrame()`/`frames(count)`, `VoxelEngine.whenIdle()`, `projectToClient()` in three,
  and `textureClientPosition()` on the pixel-draw canvas viewport (typed `CanvasViewport`).

- [#750](https://github.com/JollyPixel/editor/pull/750) [`378e517`](https://github.com/JollyPixel/editor/commit/378e517c294ff66e37baef2a977b9bb1c83dc6a5) Thanks [@fraxken](https://github.com/fraxken)! - Export `createCanvas2D(width, height)` and its `Canvas2D` result, the sized
  canvas and 2D context pair behind the package's canvas-backed textures.

### Patch Changes

- [#741](https://github.com/JollyPixel/editor/pull/741) [`003ae39`](https://github.com/JollyPixel/editor/commit/003ae39e80dada8821a2f074c2660d7cf42ab73a) Thanks [@fraxken](https://github.com/fraxken)! - Bias the `AreaBox` fill and edges towards the camera so faces coplanar with
  grid-aligned geometry no longer z-fight.
- Updated dependencies [[`8d2c08f`](https://github.com/JollyPixel/editor/commit/8d2c08f484a8ab7b1ef055c6d45c8267f7c6fc6d), [`6321913`](https://github.com/JollyPixel/editor/commit/632191387a3708bbefaebfc8f59bf0c105c4f242), [`6321913`](https://github.com/JollyPixel/editor/commit/632191387a3708bbefaebfc8f59bf0c105c4f242)]:
  - @jolly-pixel/network@4.0.0

## 3.0.0

### Major Changes

- [#639](https://github.com/JollyPixel/editor/pull/639) [`55a1230`](https://github.com/JollyPixel/editor/commit/55a12309b7e3d4a3c7ba7efc47766655abaf10f9) Thanks [@fraxken](https://github.com/fraxken)! - Authenticate connections at the WebSocket handshake through an `AuthenticationProvider`. The client's `identity` becomes the untrusted `profile`, and roles missing from a rights table are denied.

- [#664](https://github.com/JollyPixel/editor/pull/664) [`271fba9`](https://github.com/JollyPixel/editor/commit/271fba955fe79253b972a13daf0419a696138788) Thanks [@fraxken](https://github.com/fraxken)! - Replace `SyncAdapter` with `CommandSync` and add `PresenceChannel`; presence set before `join()` travels with the join.

### Minor Changes

- [#634](https://github.com/JollyPixel/editor/pull/634) [`c2d5b26`](https://github.com/JollyPixel/editor/commit/c2d5b264696b45707615292a12451f4a1408a846) Thanks [@fraxken](https://github.com/fraxken)! - Add a live `section.show` grid option for hiding section lines.
  Keep fine grid lines visible when hidden sections would otherwise suppress them.

### Patch Changes

- [#699](https://github.com/JollyPixel/editor/pull/699) [`9f5cb54`](https://github.com/JollyPixel/editor/commit/9f5cb5412ba47200793de247e3de53e21e8b7ec4) Thanks [@fraxken](https://github.com/fraxken)! - Update three.js to 0.186.0.
  `disposeObject3D` now ignores the base `Object3D.dispose` added in 0.186, so a plain mesh's geometry and material are freed again.
  `snapValue` normalizes a negative zero result to positive zero.
- Updated dependencies [[`d61e341`](https://github.com/JollyPixel/editor/commit/d61e341ffbe1f555237cf0b586d628bf5c94c82f), [`55a1230`](https://github.com/JollyPixel/editor/commit/55a12309b7e3d4a3c7ba7efc47766655abaf10f9), [`ae6293b`](https://github.com/JollyPixel/editor/commit/ae6293bf83ef24d0e91569994594a87221577ea2), [`271fba9`](https://github.com/JollyPixel/editor/commit/271fba955fe79253b972a13daf0419a696138788)]:
  - @jolly-pixel/network@3.0.0

## 2.0.0

### Major Changes

- [#550](https://github.com/JollyPixel/editor/pull/550) [`e282c08`](https://github.com/JollyPixel/editor/commit/e282c08f6857bc99dc33f343a831395d0e8716fd) Thanks [@fraxken](https://github.com/fraxken)! - Rename `PeerFrustumSyncOptions.getLabel` and `getColor` to `label` and `color`,
  aligning the presence helpers with the repository naming rule that forbids a
  `get` prefix on non-accessor members.

### Minor Changes

- [#531](https://github.com/JollyPixel/editor/pull/531) [`7701ab0`](https://github.com/JollyPixel/editor/commit/7701ab0419a2aefca91c805f8fc52e3f494a526e) Thanks [@fraxken](https://github.com/fraxken)! - Expose `PeerFrustumSync` from a new `@jolly-pixel/three/network` entry point,
  with `@jolly-pixel/network` as an optional peer dependency.

- [#627](https://github.com/JollyPixel/editor/pull/627) [`deee8d4`](https://github.com/JollyPixel/editor/commit/deee8d4ebd3f3cb34d5e16c448a81f7cab0c378d) Thanks [@fraxken](https://github.com/fraxken)! - Add `Grid.toOptions()` and `Grid.cloneWith()` to rebuild a grid with a few settings changed.

- [#614](https://github.com/JollyPixel/editor/pull/614) [`0b785c2`](https://github.com/JollyPixel/editor/commit/0b785c2a1e7c12d40252475bfbb79d103fdb2c9d) Thanks [@fraxken](https://github.com/fraxken)! - `PeerFrustumSync` no longer allocates peer colours: without a `color` callback every peer uses `frustum.color`. `@jolly-pixel/color` is no longer a dependency.

- [#568](https://github.com/JollyPixel/editor/pull/568) [`33cba8e`](https://github.com/JollyPixel/editor/commit/33cba8e750bdd4cac96f409c3cf310159f73ad20) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add scene selection outlines and highlight passes, with peer selection and hover shown over a network room. Fix `PropertyRow`'s `hidden` attribute doing nothing.

- [#568](https://github.com/JollyPixel/editor/pull/568) [`33cba8e`](https://github.com/JollyPixel/editor/commit/33cba8e750bdd4cac96f409c3cf310159f73ad20) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Stop exporting the selection overlay internals; use the per-instance `SelectionManager.overlayRegistry` and `SelectionOverlayRegistry.create` instead of the global registry.

- [#598](https://github.com/JollyPixel/editor/pull/598) [`a5c560b`](https://github.com/JollyPixel/editor/commit/a5c560bc21d123906a8c7faa6a3d7ed783e89b4f) Thanks [@fraxken](https://github.com/fraxken)! - Add customizable axis-only translation controls with outlined arrow or sphere
  handles, an optional visual center, world/local dragging, and relative snapping.

- [#533](https://github.com/JollyPixel/editor/pull/533) [`999a690`](https://github.com/JollyPixel/editor/commit/999a69089d9c7a354eba3058802a64880cefda19) Thanks [@fraxken](https://github.com/fraxken)! - Add `AreaBox`, a translucent axis-aligned area anchored on its min corner, and
  `AreaBoxControls`, pointer controls that drag it on the ground plane and resize
  one face at a time with grid snapping, per-axis policies and bounds.

- [#539](https://github.com/JollyPixel/editor/pull/539) [`3bde59b`](https://github.com/JollyPixel/editor/commit/3bde59b0a25d61653b3200849c64bf93c3d30c8d) Thanks [@fraxken](https://github.com/fraxken)! - Add `AreaBox.color` and per-object `color` and `locked` on voxel objects. `disposeObject3D` no longer frees resources twice.

- [#595](https://github.com/JollyPixel/editor/pull/595) [`245bc85`](https://github.com/JollyPixel/editor/commit/245bc850a6f0798459b2e829ad99add3e0510c54) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-presence` rows can be `selectable`, and `PeerFrustumSync.poseOf()` gives a peer's camera pose. Peer frustums fade out up close.

### Patch Changes

- [#539](https://github.com/JollyPixel/editor/pull/539) [`3bde59b`](https://github.com/JollyPixel/editor/commit/3bde59b0a25d61653b3200849c64bf93c3d30c8d) Thanks [@fraxken](https://github.com/fraxken)! - Stop faulting the WebGPU queue from object-layer edits: `AreaBoxEdges.resize()`
  drops a resize to the size it already traces, and hiding an object or a layer
  now flips `visible` instead of disposing the area mid-frame.

- [#568](https://github.com/JollyPixel/editor/pull/568) [`33cba8e`](https://github.com/JollyPixel/editor/commit/33cba8e750bdd4cac96f409c3cf310159f73ad20) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Remove every type assertion from the selection sources: `HighlightEntry` is now
  a discriminated union on `instanceId`, and the peer registries type their
  `addEventListener`/`removeEventListener` on a per-class event map.

- [#551](https://github.com/JollyPixel/editor/pull/551) [`5b7385f`](https://github.com/JollyPixel/editor/commit/5b7385fd3e4e3d4f4f342d6d8296d1211103bace) Thanks [@fraxken](https://github.com/fraxken)! - Stop `AreaBoxEdges` faulting the WebGPU queue on a canvas resize: the material
  is now transparent only below a full opacity, so fully opaque edges no longer
  pull in the full-screen opaque copy that three recreates mid render pass.
- Updated dependencies [[`d6f6a22`](https://github.com/JollyPixel/editor/commit/d6f6a22e8d9a5644b1e27622aa00d5e1af594702), [`c9fa209`](https://github.com/JollyPixel/editor/commit/c9fa2090fc08b3151f107290459dbd050a584186), [`423db10`](https://github.com/JollyPixel/editor/commit/423db105df46e6ec7bb692beec0a37b1f9332fad), [`02b3b44`](https://github.com/JollyPixel/editor/commit/02b3b44814abf14c24bfea237afababa6ff8b09c), [`a9a6ca8`](https://github.com/JollyPixel/editor/commit/a9a6ca8279097ff6e64a800f797a96ab21597e1b)]:
  - @jolly-pixel/network@2.0.0

## 1.1.0

### Minor Changes

- [#405](https://github.com/JollyPixel/editor/pull/405) [`b2e9605`](https://github.com/JollyPixel/editor/commit/b2e960595e4106830419405c82edbbaa7a0e6880) Thanks [@fraxken](https://github.com/fraxken)! - Implement the first Grid component/utility

- [#456](https://github.com/JollyPixel/editor/pull/456) [`fd85f2c`](https://github.com/JollyPixel/editor/commit/fd85f2cfa0b25e60b312177d0367b926ec3c1236) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Feature: add PeerFustrum as Peer representation in 3D editors with multi support

- [#412](https://github.com/JollyPixel/editor/pull/412) [`c7e3e18`](https://github.com/JollyPixel/editor/commit/c7e3e181578e18ee94b99a6172cdbfba6a6b1257) Thanks [@fraxken](https://github.com/fraxken)! - Implement performance stats for Grid + Missing dispose() method

- [#458](https://github.com/JollyPixel/editor/pull/458) [`cf91f93`](https://github.com/JollyPixel/editor/commit/cf91f9336c32d8cc709a7915d2aa2fad264403c3) Thanks [@fraxken](https://github.com/fraxken)! - Cleanup three frustum implementation and introduce new PresenceOnlyExtension to network package

- [#408](https://github.com/JollyPixel/editor/pull/408) [`f4513d5`](https://github.com/JollyPixel/editor/commit/f4513d5bab6d365f0ab3c3d85c3902859b0bcb83) Thanks [@fraxken](https://github.com/fraxken)! - Implement new options to Grid utility
