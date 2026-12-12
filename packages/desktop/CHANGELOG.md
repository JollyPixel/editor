# @jolly-pixel/desktop

## 0.3.0

### Minor Changes

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`a1e2834`](https://github.com/JollyPixel/editor/commit/a1e2834489f4678452bdcd70c81be53fafee078a) Thanks [@fraxken](https://github.com/fraxken)! - Editor toolbar: a searchable asset breadcrumb, a History list, a read-only banner and one More actions menu. `jolly-dock-layout` zeroes `--jolly-edge-start`/`--jolly-edge-end` beside an expanded dock; `ContextMenuItem` takes a `shortcut`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`c67e349`](https://github.com/JollyPixel/editor/commit/c67e3493e503ee23ad3ec8bc176dd349a7a1cb2e) Thanks [@fraxken](https://github.com/fraxken)! - Scene, voxel-map and voxel-model view controls move to the editor toolbar. `ContextMenuItem` takes `checked`, `PopoverController` reports hover opens and calls `onPin`, and `--jolly-button-pressed-bg` styles a pressed `jolly-button`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`d23407e`](https://github.com/JollyPixel/editor/commit/d23407e57a2827ec72763d1b0cdf996f18225663) Thanks [@fraxken](https://github.com/fraxken)! - Open an editor in its own window by dragging its tab out, with Ctrl+Shift+O or from the asset browser. `jolly-tab` gains `detachable` and `detached`, and a busy tab draws a line: style `::part(loading)` instead of `::part(busy)`.

- [#1409](https://github.com/JollyPixel/editor/pull/1409) [`7feb392`](https://github.com/JollyPixel/editor/commit/7feb3928e4c0bbf170fe09f266170474e7922fac) Thanks [@fraxken](https://github.com/fraxken)! - Add `Welcome` and `lantern.greet()`: a first-visit dialog where the user picks how to start, from exploring alone to a full course of tours, now in the voxel-map editor. `lantern.reset()` starts it all over. Replace `Tour.followUp` with a welcome path listing tours in order.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581) Thanks [@fraxken](https://github.com/fraxken)! - Voxel maps now collide as one smooth trimesh per chunk, so bodies no longer bump on block edges; a body starting inside a block falls through. Rapier trimeshes now smooth shared edges and, like Box3D, collide on front faces only. `computeOcclusionMask()` now accepts any `FacePlacement` iterable.

### Patch Changes

- [#1412](https://github.com/JollyPixel/editor/pull/1412) [`09d67b3`](https://github.com/JollyPixel/editor/commit/09d67b3efe68c35c510fa5ffcc2e65ecc16f61af) Thanks [@fraxken](https://github.com/fraxken)! - Each release now lists its installers' SHA-256 checksums in a `SHA256SUMS` file.

- [#1415](https://github.com/JollyPixel/editor/pull/1415) [`2af409e`](https://github.com/JollyPixel/editor/commit/2af409e59ad869a1b267b9090f1ae8409da31764) Thanks [@fraxken](https://github.com/fraxken)! - Editors open faster: their code is compiled in the background while it loads.

- [#1416](https://github.com/JollyPixel/editor/pull/1416) [`ca3b774`](https://github.com/JollyPixel/editor/commit/ca3b774e1a475e589fad98305365a561400c251c) Thanks [@fraxken](https://github.com/fraxken)! - The texture size fields in the pixel-art bottom bar line up and sit evenly spaced from the separators.

- [#1411](https://github.com/JollyPixel/editor/pull/1411) [`852364b`](https://github.com/JollyPixel/editor/commit/852364bb5049d7c42dd889bfe25f4705e7010379) Thanks [@fraxken](https://github.com/fraxken)! - Number fields, sliders and points keep values inside `min`/`max` and can reach a bound off the step grid. Tree keyboard moves skip the moved branch's rows. OKHSL and OKHSV no longer give NaN at the ends of lightness.
- Updated dependencies [[`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581)]:
  - @jolly-pixel/voxel.renderer@9.2.0
  - @jolly-pixel/editor.environment@0.1.0
  - @jolly-pixel/editor.host@1.0.0
  - @jolly-pixel/editor.model@0.1.0
  - @jolly-pixel/editor.pixel-art@1.1.0
  - @jolly-pixel/editor.scene@0.1.0
  - @jolly-pixel/editor.script@0.1.0
  - @jolly-pixel/editor.sound@0.1.0
  - @jolly-pixel/editor.texture@0.1.0
  - @jolly-pixel/editor.voxel-map@1.2.0
  - @jolly-pixel/editor.voxel-model@1.0.3
  - @jolly-pixel/studio@0.1.0
  - @jolly-pixel/asset.scene@0.1.0
  - @jolly-pixel/asset.voxel-map@1.0.0
  - @jolly-pixel/asset.pixel-art@1.0.0
  - @jolly-pixel/golem@0.1.0
  - @jolly-pixel/pixel-draw.renderer@9.1.1
  - @jolly-pixel/server@0.1.0
  - @jolly-pixel/asset.model@0.1.0
  - @jolly-pixel/asset.script@0.1.0
  - @jolly-pixel/asset.sound@0.1.0
  - @jolly-pixel/asset.voxel-model@1.0.0

## 0.2.0

### Minor Changes

- [#1396](https://github.com/JollyPixel/editor/pull/1396) [`ac1e2cb`](https://github.com/JollyPixel/editor/commit/ac1e2cbf11da8256202455996d10a615ab46a02d) Thanks [@fraxken](https://github.com/fraxken)! - The Windows installer adds a Start menu shortcut, and the app downloads new releases by itself, then offers to restart into them. macOS gets updates once its builds are signed.

- [#1406](https://github.com/JollyPixel/editor/pull/1406) [`f44bee4`](https://github.com/JollyPixel/editor/commit/f44bee4bd8f0f889f1e29378bfe751ad589c4e2a) Thanks [@fraxken](https://github.com/fraxken)! - Add `runtime.cadence` (throttled or overloaded frames, shown in the HUD), an Energy saving setting capping 3D editors at 30 fps, and a duration returned by `StatsRecorder.end()`. A custom `RuntimeBackend` must add `gpuTime` (`null` if unmeasured).

### Patch Changes

- [#1405](https://github.com/JollyPixel/editor/pull/1405) [`b92eefc`](https://github.com/JollyPixel/editor/commit/b92eefcc0f0751243e7d42691e68413ae69af8f8) Thanks [@fraxken](https://github.com/fraxken)! - The renderer's first frame draws at the canvas's size instead of waiting for its first resize report, so 3D editors finish opening sooner. Fields check for a missing theme scope once per tag.

- [#1401](https://github.com/JollyPixel/editor/pull/1401) [`e842890`](https://github.com/JollyPixel/editor/commit/e8428905343f6f4e29c2ccfeebdaf3904c8a492d) Thanks [@fraxken](https://github.com/fraxken)! - The model, sound and texture editors no longer show a File folder inside the studio: replace and export those assets from the asset tree. The model editor's Animate controls now line up with the edges of the pane.

- [#1401](https://github.com/JollyPixel/editor/pull/1401) [`76a991b`](https://github.com/JollyPixel/editor/commit/76a991b4a9814e04198da858c9d3759433cea25d) Thanks [@fraxken](https://github.com/fraxken)! - The environment editor splits its form into Lighting and Effects tabs, and its folders now reach the edges of the pane.

- [#1401](https://github.com/JollyPixel/editor/pull/1401) [`4acc694`](https://github.com/JollyPixel/editor/commit/4acc694462b0d404bce42ba6ddd2bb4687900633) Thanks [@fraxken](https://github.com/fraxken)! - 3D asset previews now frame the asset tightly and take its shape, so wide voxel maps get a wide image that fills the Details card instead of a small square.

- [#1401](https://github.com/JollyPixel/editor/pull/1401) [`a71c2c1`](https://github.com/JollyPixel/editor/commit/a71c2c12e4bf8ea6fd755980013f55635f5a0c64) Thanks [@fraxken](https://github.com/fraxken)! - Clicking into a script after scrolling no longer jumps back to the top of the file.

- [#1405](https://github.com/JollyPixel/editor/pull/1405) [`83fa128`](https://github.com/JollyPixel/editor/commit/83fa12891ff34d9de3626fda1f1721f1e674cc29) Thanks [@fraxken](https://github.com/fraxken)! - Avatars and game builds a browser already holds come back as a 304. `@jolly-pixel/accounts/node` exports `SqliteDatabase`, whose `run` returns `changes` and `lastInsertRowid`, and `ProjectFile` exposes a `revision` for its current document.

- [#1405](https://github.com/JollyPixel/editor/pull/1405) [`9ea74af`](https://github.com/JollyPixel/editor/commit/9ea74af580be5084b58f9ba2a115890363c1d31e) Thanks [@fraxken](https://github.com/fraxken)! - The voxel-map block library shows its thumbnails from a cache when a map opens again, and no longer renders every block twice while the editor loads.
- Updated dependencies [[`157294e`](https://github.com/JollyPixel/editor/commit/157294ebf68b094606641c2d28448d574bf29084), [`869f02d`](https://github.com/JollyPixel/editor/commit/869f02dbca23cc13eccbb13a4fa97a5c788b7229), [`a2ee3ac`](https://github.com/JollyPixel/editor/commit/a2ee3ac239bc1d8f6b42ba73efc420848e3a6c52), [`d999cdc`](https://github.com/JollyPixel/editor/commit/d999cdc87f2d0fb5c43c389af4c210de7f4e6590), [`c3ed6b1`](https://github.com/JollyPixel/editor/commit/c3ed6b194b65a4df11bfc419d48a37fff9db9aab), [`f1b5ddc`](https://github.com/JollyPixel/editor/commit/f1b5ddc90bf70d57ab0d69ef883c9c7688d500f3), [`b92eefc`](https://github.com/JollyPixel/editor/commit/b92eefcc0f0751243e7d42691e68413ae69af8f8), [`a5e721a`](https://github.com/JollyPixel/editor/commit/a5e721a52e60fa2e8da20f2435199fdbfb84a386), [`379b183`](https://github.com/JollyPixel/editor/commit/379b183fe3f93d50f8003992436b9dd5373071a7), [`83fa128`](https://github.com/JollyPixel/editor/commit/83fa12891ff34d9de3626fda1f1721f1e674cc29), [`9e97b36`](https://github.com/JollyPixel/editor/commit/9e97b36b2d4453b67328fe656e429f9c65a8651a), [`b2e8099`](https://github.com/JollyPixel/editor/commit/b2e8099aee2aae5df2b91ad2b0e51f7b7b7f1751), [`86ab7a3`](https://github.com/JollyPixel/editor/commit/86ab7a38a19ce6d1075f98bbb3fb362a3096b6ca), [`37d7c6a`](https://github.com/JollyPixel/editor/commit/37d7c6a79627c8a1d05f41581808bbb2a3ec6228), [`0004355`](https://github.com/JollyPixel/editor/commit/00043552d23f52678f4fc0182b828f5ba52151c3), [`437bed9`](https://github.com/JollyPixel/editor/commit/437bed97e831f230791f09b7e8c6ddef088b555c), [`eda9e18`](https://github.com/JollyPixel/editor/commit/eda9e1877e7b4ef8104368aaad4ee47891e04f70)]:
  - @jolly-pixel/accounts@2.1.0
  - @jolly-pixel/pixel-draw.renderer@9.1.0
  - @jolly-pixel/voxel.renderer@9.1.0
  - @jolly-pixel/golem@0.1.0
  - @jolly-pixel/server@0.1.0
  - @jolly-pixel/studio@0.1.0
  - @jolly-pixel/asset.environment@0.1.0
  - @jolly-pixel/asset.font@0.1.0
  - @jolly-pixel/asset.model@0.1.0
  - @jolly-pixel/asset.pixel-art@1.0.0
  - @jolly-pixel/asset.scene@0.1.0
  - @jolly-pixel/asset.script@0.1.0
  - @jolly-pixel/asset.sound@0.1.0
  - @jolly-pixel/asset.voxel-animation@1.0.0
  - @jolly-pixel/asset.voxel-map@1.0.0
  - @jolly-pixel/asset.voxel-model@1.0.0
  - @jolly-pixel/editor.environment@0.1.0
  - @jolly-pixel/editor.host@1.0.0
  - @jolly-pixel/editor.model@0.1.0
  - @jolly-pixel/editor.pixel-art@1.1.0
  - @jolly-pixel/editor.scene@0.1.0
  - @jolly-pixel/editor.script@0.1.0
  - @jolly-pixel/editor.sound@0.1.0
  - @jolly-pixel/editor.texture@0.1.0
  - @jolly-pixel/editor.voxel-map@1.2.0
  - @jolly-pixel/editor.voxel-model@1.0.3
