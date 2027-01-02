# @jolly-pixel/ui

## 6.0.0

### Major Changes

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/profiler` (a bottom profiler dock in 3D editors), `jolly-figure` and strip `actions` on `jolly-pane-group`. Import `StatsRecorder` from it, replace `mountPanel()` with `mountProfiler({ target })`, and match metrics by `id`: labels changed and `RendererMetrics` drops `group`.

- [#1512](https://github.com/JollyPixel/editor/pull/1512) [`a820c8c`](https://github.com/JollyPixel/editor/commit/a820c8c2ede344e1906ddea40c1892fcd617585a) Thanks [@fraxken](https://github.com/fraxken)! - Edit dock layouts with `PaneLayout` and tree drops with `TreeReparent`; Alt+arrow now nudges `jolly-point2d`. Replace the removed layout and tree functions with these or `TreeSnapshot`; `dockPanes`, `hasChildren` and `resolveRowDropZone` are gone.

### Minor Changes

- [#1422](https://github.com/JollyPixel/editor/pull/1422) [`f431796`](https://github.com/JollyPixel/editor/commit/f431796938c3f29bc43808549e5d05817c85bee4) Thanks [@fraxken](https://github.com/fraxken)! - A right dock mirrors a left dock: fields and labels sit flush against its resize handle and stop a space short of the window edge. Add `--jolly-field-label-gap` to set the space before a field label.

- [#1448](https://github.com/JollyPixel/editor/pull/1448) [`caae86d`](https://github.com/JollyPixel/editor/commit/caae86d99005023cf9ae42e917d2dc3535b39159) Thanks [@fraxken](https://github.com/fraxken)! - Snap voxel-model drags and tune the steps from a toolbar popover; the Size tool moves only the side you pull. `TransformControls` takes `extent` and `snap.scaleGrid`, `snap.rotate` rounds the resulting angle, and `PopoverController` takes `keepWhileEditing`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`a1e2834`](https://github.com/JollyPixel/editor/commit/a1e2834489f4678452bdcd70c81be53fafee078a) Thanks [@fraxken](https://github.com/fraxken)! - Editor toolbar: a searchable asset breadcrumb, a History list, a read-only banner and one More actions menu. `jolly-dock-layout` zeroes `--jolly-edge-start`/`--jolly-edge-end` beside an expanded dock; `ContextMenuItem` takes a `shortcut`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`c67e349`](https://github.com/JollyPixel/editor/commit/c67e3493e503ee23ad3ec8bc176dd349a7a1cb2e) Thanks [@fraxken](https://github.com/fraxken)! - Scene, voxel-map and voxel-model view controls move to the editor toolbar. `ContextMenuItem` takes `checked`, `PopoverController` reports hover opens and calls `onPin`, and `--jolly-button-pressed-bg` styles a pressed `jolly-button`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`d23407e`](https://github.com/JollyPixel/editor/commit/d23407e57a2827ec72763d1b0cdf996f18225663) Thanks [@fraxken](https://github.com/fraxken)! - Open an editor in its own window by dragging its tab out, with Ctrl+Shift+O or from the asset browser. `jolly-tab` gains `detachable` and `detached`, and a busy tab draws a line: style `::part(loading)` instead of `::part(busy)`.

- [#1507](https://github.com/JollyPixel/editor/pull/1507) [`58455ec`](https://github.com/JollyPixel/editor/commit/58455ec8b5788f9b88f9527f0ed8e7a46e285ddd) Thanks [@fraxken](https://github.com/fraxken)! - Add `addBindings(object, fields, onChange?)` to facade containers to bind several properties with one shared handler. Bindings also write vector edits back to accessors that return a copy, and `document.createElement("jolly-control")` no longer throws.

- [#1504](https://github.com/JollyPixel/editor/pull/1504) [`08bbe91`](https://github.com/JollyPixel/editor/commit/08bbe919772ab5f6e3cc39218d42e62e8dabbd54) Thanks [@fraxken](https://github.com/fraxken)! - The "Opened editors" popover of the studio opens beside the Users pane, level with the person's row, instead of over it. `jolly-context-request` of `jolly-tree` carries `row`, the row's viewport rectangle.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`3388932`](https://github.com/JollyPixel/editor/commit/33889324e012c8432a2a723ef9a990a9b28477fb) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-presence-stack` emits `jolly-peer-context-request` on a right-click, `jolly-rail` reads `--jolly-rail-opacity`, and `jolly-dock-layout` gains `activePanes()` and `previewPanes()`, which switches pane tabs without saving.

- [#1537](https://github.com/JollyPixel/editor/pull/1537) [`30e183c`](https://github.com/JollyPixel/editor/commit/30e183cf007b19c0486fdb2f0b954a54ac6b637e) Thanks [@fraxken](https://github.com/fraxken)! - `@jolly-pixel/ui/network` adds `PeerFollow`, `FollowedPeer`, `PeerMirror`, `PeerWatchers` and `mirrorPanes()` to follow a person's view in a room. `@jolly-pixel/asset-server/client` adds the `AssetLease`, `AssetRoomLease`, `AssetDocumentKind` and `AssetOpener` types.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`6eca454`](https://github.com/JollyPixel/editor/commit/6eca45450c66577c121e4a031e4625179a3b22d2) Thanks [@fraxken](https://github.com/fraxken)! - Captures record frames, render passes and long tasks; read, summarize or compare them with `parseCapture` and `compareCaptures`, and download them with `downloadCaptureTrace`. Play can stream to the Debug tab. Read the heap metric as `heap`, in bytes, themed by `--jolly-stats-heap`.

- [#1565](https://github.com/JollyPixel/editor/pull/1565) [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e) Thanks [@fraxken](https://github.com/fraxken)! - Turn on Guests in Settings › Project › General to let people without an account watch a project and play its game. The people button in the studio header picks whose cursors and selections you see: everyone, members or only you.

- [#1472](https://github.com/JollyPixel/editor/pull/1472) [`2918517`](https://github.com/JollyPixel/editor/commit/29185176def299daad3bfbbc259b360d52950971) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-context-menu` has a `gap` property that sets its distance from its point or trigger, and `PopoverController` takes `gap` as a callback. The editor toolbar menus now sit as far from their button as the snapping popover.

- [#1497](https://github.com/JollyPixel/editor/pull/1497) [`2e388b7`](https://github.com/JollyPixel/editor/commit/2e388b76c45349f06cae39613764c45ddceae32b) Thanks [@fraxken](https://github.com/fraxken)! - A locked `jolly-tree` row now shows a red lock and a faint red tint, and `TreeNode.locked` accepts `"inherited"` to mark a row locked by a row above it. The scene and voxel-model hierarchies show both.

- [#1566](https://github.com/JollyPixel/editor/pull/1566) [`a572e49`](https://github.com/JollyPixel/editor/commit/a572e49ae7ec2e4a962a1ff9fb5b4101d43f55d1) Thanks [@fraxken](https://github.com/fraxken)! - Set `TreeNode.iconColor` to customize individual tree icons. The voxel map editor now shows each object's color in the Layers tab.

### Patch Changes

- [#1443](https://github.com/JollyPixel/editor/pull/1443) [`15646fb`](https://github.com/JollyPixel/editor/commit/15646fbad577d4229fe2554067e41ac4bba68858) Thanks [@fraxken](https://github.com/fraxken)! - Clicking the information button of a `jolly-control` now always opens its description, instead of sometimes closing the one hovering had just opened.

- [#1483](https://github.com/JollyPixel/editor/pull/1483) [`1f6f75c`](https://github.com/JollyPixel/editor/commit/1f6f75c179458138e4b1d846906580ed45c209fd) Thanks [@fraxken](https://github.com/fraxken)! - The pixel-art tool rail now has the same gap on both sides of its buttons in the studio. Panes in a right dock, in the second column of a left dock or in a floating window read `--jolly-edge-start` as `--jolly-space-1`, even on a page that sets it to `0px`.

- [#1524](https://github.com/JollyPixel/editor/pull/1524) [`6dd85dd`](https://github.com/JollyPixel/editor/commit/6dd85dd9b8ce304671853eade42f7edb51f7094f) Thanks [@fraxken](https://github.com/fraxken)! - `FrameUpdateController` no longer keeps rendering an element that was removed from the page, and resumes a pending update when the element is attached again.

- [#1499](https://github.com/JollyPixel/editor/pull/1499) [`d8970f2`](https://github.com/JollyPixel/editor/commit/d8970f2643f57404ce4e0ff7fb77454a28767a62) Thanks [@fraxken](https://github.com/fraxken)! - Settings › Project › Game names render and collision layers from a layer grid: pick a layer, then edit its name. `jolly-layer-grid` underlines the cells that have a name.

- [#1411](https://github.com/JollyPixel/editor/pull/1411) [`852364b`](https://github.com/JollyPixel/editor/commit/852364bb5049d7c42dd889bfe25f4705e7010379) Thanks [@fraxken](https://github.com/fraxken)! - Number fields, sliders and points keep values inside `min`/`max` and can reach a bound off the step grid. Tree keyboard moves skip the moved branch's rows. OKHSL and OKHSV no longer give NaN at the ends of lightness.

- [#1512](https://github.com/JollyPixel/editor/pull/1512) [`d245bca`](https://github.com/JollyPixel/editor/commit/d245bcad2bcab4280de4108dac0cf6fa37c02330) Thanks [@fraxken](https://github.com/fraxken)! - `PeerMarks.badges()` returns the new `PeerBadge` type, still accepted as the `badges` of a tree node.

- [#1515](https://github.com/JollyPixel/editor/pull/1515) [`5732498`](https://github.com/JollyPixel/editor/commit/57324983f05482c9e37ce28b44d54a66d6cb3d6a) Thanks [@fraxken](https://github.com/fraxken)! - Committing an unchanged channel in the color picker no longer shifts a near-gray color, and stepping a number back to zero gives `0` instead of `-0`.

- [#1473](https://github.com/JollyPixel/editor/pull/1473) [`756de2e`](https://github.com/JollyPixel/editor/commit/756de2e57aebae9da01c74e09941dde4cc1aa980) Thanks [@fraxken](https://github.com/fraxken)! - Axis letters of vector and quaternion fields now line up with their values.
- Updated dependencies [[`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c), [`f10ca1a`](https://github.com/JollyPixel/editor/commit/f10ca1ab43e787763c031ab16017385dc67e62dc), [`8a6455d`](https://github.com/JollyPixel/editor/commit/8a6455d0a5e50c7ffc11e2758781522a3d20e12b), [`1de3fd8`](https://github.com/JollyPixel/editor/commit/1de3fd874e77322b068e31f883a93237b992504e), [`2c63e6a`](https://github.com/JollyPixel/editor/commit/2c63e6a1f3812b58f3330442ee2e0890b69c672d), [`4a706db`](https://github.com/JollyPixel/editor/commit/4a706dbee8d55766d6d8741d3a6e7ac11702d202), [`42f7812`](https://github.com/JollyPixel/editor/commit/42f7812cecd3d88bb5ac3f7ac660fb4bbb1e9d86), [`6eca454`](https://github.com/JollyPixel/editor/commit/6eca45450c66577c121e4a031e4625179a3b22d2), [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e), [`852364b`](https://github.com/JollyPixel/editor/commit/852364bb5049d7c42dd889bfe25f4705e7010379), [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41), [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a), [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e), [`dec18bb`](https://github.com/JollyPixel/editor/commit/dec18bbbb710f9e6689585aaa7ff2f1ba3866294), [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e), [`4ea2034`](https://github.com/JollyPixel/editor/commit/4ea20344d0220116e48288a573aa0c543ff8819d)]:
  - @jolly-pixel/utils@1.2.0
  - @jolly-pixel/math@1.2.0
  - @jolly-pixel/network@8.1.0
  - @jolly-pixel/color@3.0.1
  - @jolly-pixel/profiler@1.1.0

## 5.1.0

### Minor Changes

- [#1315](https://github.com/JollyPixel/editor/pull/1315) [`402009d`](https://github.com/JollyPixel/editor/commit/402009dec659fd48f592b211d947902761075b52) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-button-group` takes `layout="strip"`: options with no background, the selected one underlined, wrapping when the row is full.

- [#1288](https://github.com/JollyPixel/editor/pull/1288) [`c8f48d9`](https://github.com/JollyPixel/editor/commit/c8f48d9dca675cd65c6b27d4e5d8603a70c60e77) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-button` takes `type="submit"` to submit the form it sits in.

- [#1342](https://github.com/JollyPixel/editor/pull/1342) [`101e915`](https://github.com/JollyPixel/editor/commit/101e915a7adbf128f48dcfaa9929a6780f4f9e45) Thanks [@fraxken](https://github.com/fraxken)! - Dialogs share one inset, scroll a tall body under a fixed header and footer, show a close button when dismissible and fill a danger action. Add a `size` property, a `leading` footer slot and a `FormDialog` base class.

- [#1381](https://github.com/JollyPixel/editor/pull/1381) [`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98) Thanks [@fraxken](https://github.com/fraxken)! - Add `Easing` (math, re-exported by ecs) to evaluate and edit easing curves stored as JSON, `@SceneProperty({ type: "Easing" })` behavior fields, and the `jolly-easing` field with its `jolly-easing-editor` curve editor in ui.

- [#1393](https://github.com/JollyPixel/editor/pull/1393) [`ef08f5c`](https://github.com/JollyPixel/editor/commit/ef08f5c83170536678f0f9c47e71be8f26ee39a5) Thanks [@fraxken](https://github.com/fraxken)! - Add `description-display="caption"` (fold it with `foldedFieldCaptions`), `jolly-separator` descriptions, `fieldTextIndent`, a `jolly-number` unit and a `jolly-toggle` icon. Stacked values now line up with their label under any `--jolly-field-inset-start`.

- [#1290](https://github.com/JollyPixel/editor/pull/1290) [`af5c3cd`](https://github.com/JollyPixel/editor/commit/af5c3cd3d03230d86050ac3aa1555feb9d6a48a6) Thanks [@fraxken](https://github.com/fraxken)! - Add `RoomClaim` and ui's `DriveSession` so one peer can drive playback while others follow, `PeerFrustumSync.worldScale` to size peer frustums, and `FakeNetwork` from `@jolly-pixel/network/testing` for unit tests.

- [#1406](https://github.com/JollyPixel/editor/pull/1406) [`f44bee4`](https://github.com/JollyPixel/editor/commit/f44bee4bd8f0f889f1e29378bfe751ad589c4e2a) Thanks [@fraxken](https://github.com/fraxken)! - Add `runtime.cadence` (throttled or overloaded frames, shown in the HUD), an Energy saving setting capping 3D editors at 30 fps, and a duration returned by `StatsRecorder.end()`. A custom `RuntimeBackend` must add `gpuTime` (`null` if unmeasured).

- [#1313](https://github.com/JollyPixel/editor/pull/1313) [`ee8314e`](https://github.com/JollyPixel/editor/commit/ee8314eee39c30b91baf601a669774a35570c309) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tabs` emits `jolly-tab-context-request` with the tab's value and a menu position on a right click, the context menu key or Shift+F10.

- [#1384](https://github.com/JollyPixel/editor/pull/1384) [`9c4a434`](https://github.com/JollyPixel/editor/commit/9c4a4346ad1ca0a1e899a45ec23d3ce84a8422cd) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-pane` `clearSearch()` and `jolly-tree` `filtersOut(id)`, so a panel can clear a search that hides the row it reveals or renames.

- [#1322](https://github.com/JollyPixel/editor/pull/1322) [`9a1240d`](https://github.com/JollyPixel/editor/commit/9a1240d9bff05cd84e04149d1d24d886182603e5) Thanks [@fraxken](https://github.com/fraxken)! - Add a built-in `more` icon (three horizontal dots) for overflow-menu buttons.

### Patch Changes

- [#1394](https://github.com/JollyPixel/editor/pull/1394) [`35a8c87`](https://github.com/JollyPixel/editor/commit/35a8c871fb911559d2138ae43fc8c3fb75731694) Thanks [@fraxken](https://github.com/fraxken)! - Fix `jolly-dialog` briefly stretching its content while it fades out on close.

- [#1405](https://github.com/JollyPixel/editor/pull/1405) [`b92eefc`](https://github.com/JollyPixel/editor/commit/b92eefcc0f0751243e7d42691e68413ae69af8f8) Thanks [@fraxken](https://github.com/fraxken)! - The renderer's first frame draws at the canvas's size instead of waiting for its first resize report, so 3D editors finish opening sooner. Fields check for a missing theme scope once per tag.

- [#1314](https://github.com/JollyPixel/editor/pull/1314) [`556a2d8`](https://github.com/JollyPixel/editor/commit/556a2d8d0e0bcfdb4516cfb57db5b49f46341a50) Thanks [@fraxken](https://github.com/fraxken)! - Dialogs, menus, popovers, notifications and the console stay clickable where they cover a window drag region (`app-region: drag`), such as a desktop app's custom title bar.

- [#1311](https://github.com/JollyPixel/editor/pull/1311) [`27e1985`](https://github.com/JollyPixel/editor/commit/27e19856458bcd56c03646f245c33dd83ee762be) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` indent guides under a `collapsible: false` row now drop from the row's icon instead of its empty toggle slot.
- Updated dependencies [[`07fc4f6`](https://github.com/JollyPixel/editor/commit/07fc4f6e8b72cb30cdd8cef5dd24223a96b3d64f), [`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98), [`7aeedb0`](https://github.com/JollyPixel/editor/commit/7aeedb025f78af4aeee84c8bd461df6348aab0c0), [`af5c3cd`](https://github.com/JollyPixel/editor/commit/af5c3cd3d03230d86050ac3aa1555feb9d6a48a6)]:
  - @jolly-pixel/network@8.0.0
  - @jolly-pixel/math@1.1.0

## 5.0.1

### Patch Changes

- Updated dependencies [[`f711a5f`](https://github.com/JollyPixel/editor/commit/f711a5ff57a7d3513f7d2edb9a469b1f08884b25)]:
  - @jolly-pixel/utils@1.1.1
  - @jolly-pixel/network@7.0.1

## 5.0.0

### Major Changes

- [#1088](https://github.com/JollyPixel/editor/pull/1088) [`ce24126`](https://github.com/JollyPixel/editor/commit/ce241266470accee7375a2f45745c0c71f0ce1e1) Thanks [@fraxken](https://github.com/fraxken)! - Register UI elements from `@jolly-pixel/ui/elements/<name>` and import the facade from `@jolly-pixel/ui/facade`; the root entry no longer registers anything.

- [#1206](https://github.com/JollyPixel/editor/pull/1206) [`24991a6`](https://github.com/JollyPixel/editor/commit/24991a6edf1f7230b9268ffa647151ebe52d808e) Thanks [@fraxken](https://github.com/fraxken)! - `PeerMarks` and `PeerMarkSync` replace `PeerMarkMap` and its helpers, and `FieldLockSource`/`RoomFieldLocks`/`pane.fieldLocks` replace the presence sources; a field's `peers` becomes `editors`.

- [#1192](https://github.com/JollyPixel/editor/pull/1192) [`d26da53`](https://github.com/JollyPixel/editor/commit/d26da53c969781c9c1c3062f6f0b6df2f5b8ecfa) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/utils` for shared helpers; `saveFile` and `formatBytes` move there from `@jolly-pixel/ui`.

### Minor Changes

- [#1203](https://github.com/JollyPixel/editor/pull/1203) [`c41299e`](https://github.com/JollyPixel/editor/commit/c41299eab87538146550d8b4576f1516cd62badc) Thanks [@fraxken](https://github.com/fraxken)! - Asset kinds can serve previews through `CatalogClient.preview`, and peers can join as observers hidden from presence. Three adds `renderToTarget` and `ReadbackPixels`.

- [#1243](https://github.com/JollyPixel/editor/pull/1243) [`7e29f56`](https://github.com/JollyPixel/editor/commit/7e29f562bacca1d65487e7503078054dfb7f6d58) Thanks [@fraxken](https://github.com/fraxken)! - Add the `tiles` layout to `jolly-button-group`: each option's icon stacks over its label, with the new optional `JollyOption.caption` on a muted line below.

- [#1243](https://github.com/JollyPixel/editor/pull/1243) [`cb05510`](https://github.com/JollyPixel/editor/commit/cb0551060632c2efc33c4af9018b4428fe8b1707) Thanks [@fraxken](https://github.com/fraxken)! - Add `openBelow`, `align` and `hover` to `jolly-context-menu` for menu buttons, a `success` variant to `jolly-button`, and the `AnchorAlign` type.
  `PopoverController` takes `align` as a callback and restores focus before `onClose`.

- [#1212](https://github.com/JollyPixel/editor/pull/1212) [`0d95f1f`](https://github.com/JollyPixel/editor/commit/0d95f1f55a3020accd4e947a833aa68960267526) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-context-menu` items accept a colour `swatch`, and items no longer get an extra indent for a submenu chevron.

- [#1274](https://github.com/JollyPixel/editor/pull/1274) [`c1f706c`](https://github.com/JollyPixel/editor/commit/c1f706ca4946937ef4a76648c8ab15cbdc93dadf) Thanks [@fraxken](https://github.com/fraxken)! - `AssetKindHandler.create(assetId, path?)` receives the path a new asset or seed entry is written to, after any conflict suffix.
  `jolly-tree` emits `jolly-rename-end` when a rename ends, with the committed name or `null` when cancelled.

- [#1095](https://github.com/JollyPixel/editor/pull/1095) [`40d00c4`](https://github.com/JollyPixel/editor/commit/40d00c45ca7946f8205cc8cdb01ff043af5d0c16) Thanks [@fraxken](https://github.com/fraxken)! - Add scene files, `LightComponent`, `MeshRenderer` and gizmos, and frames skip actors with nothing to update. `Camera.configure()` replaces the camera setters, and the `Behavior` property mirror is removed.

- [#1212](https://github.com/JollyPixel/editor/pull/1212) [`74a48b4`](https://github.com/JollyPixel/editor/commit/74a48b4b1ff967b5025ede4b3a6d719cd36bdeb0) Thanks [@fraxken](https://github.com/fraxken)! - `--jolly-field-inset-end` now defaults to `0px`: a field's value ends flush with its container, and an unlabeled field no longer leaves a gap on either side. Set it back to `var(--jolly-space-1)` to restore the old trailing inset.

- [#1183](https://github.com/JollyPixel/editor/pull/1183) [`5974b66`](https://github.com/JollyPixel/editor/commit/5974b66d6663c265b1baa904f90f39407aec2dd6) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-icon` reads `--jolly-icon-ink-strength` (default `0%`) to tint strokes and `currentColor` parts towards the icon tone.

- [#1243](https://github.com/JollyPixel/editor/pull/1243) [`63fd8b0`](https://github.com/JollyPixel/editor/commit/63fd8b0e8da8d86609df90d1c12dfd8a68522310) Thanks [@fraxken](https://github.com/fraxken)! - Add the `tone-wash` icon class: a faint tint of the `tone-ink` color for the closed shape under a glyph's outline.

- [#1164](https://github.com/JollyPixel/editor/pull/1164) [`505d6e0`](https://github.com/JollyPixel/editor/commit/505d6e0444dc3bc5bcb365486f085c169eb2caa8) Thanks [@fraxken](https://github.com/fraxken)! - Palettes hold 1 to 256 colours (`COLOR_PALETTE_MAX_SIZE` replaces `COLOR_PALETTE_SIZE`), brushes get an `ink` mode, and the colour picker adds OKHSL and an eyedropper.

- [#1231](https://github.com/JollyPixel/editor/pull/1231) [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0) Thanks [@fraxken](https://github.com/fraxken)! - Peers can publish a short activity in their presence (e.g. "Placing trees · 40%"), shown by `jolly-presence-stack` on a second tooltip line.

- [#1132](https://github.com/JollyPixel/editor/pull/1132) [`5237776`](https://github.com/JollyPixel/editor/commit/52377760dd35b9d5cf280119a7a2ea9f26852ab5) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` gains `reveal(id)` to scroll a row into view and flash it. Add `VoxelMapAnchorKey` to `@jolly-pixel/voxel.renderer/engine`.

- [#1237](https://github.com/JollyPixel/editor/pull/1237) [`5af0632`](https://github.com/JollyPixel/editor/commit/5af0632f9ae65a6005861f839adb4e97d22c209f) Thanks [@fraxken](https://github.com/fraxken)! - Asset kinds can declare capabilities, and one backend snapshot policy replaces the per-kind `snapshot` option. `jolly-text` gains `suggestions` and `select()`.

- [#1144](https://github.com/JollyPixel/editor/pull/1144) [`2716e31`](https://github.com/JollyPixel/editor/commit/2716e316cc176144c6cb2f13551f89556750648c) Thanks [@fraxken](https://github.com/fraxken)! - Add `--jolly-tab-text-max-width` to `jolly-tabs`: a label wider than it ends with an ellipsis.

- [#1183](https://github.com/JollyPixel/editor/pull/1183) [`0aa07e6`](https://github.com/JollyPixel/editor/commit/0aa07e6c2d954691e463ebc1c2ed2def6fbf9916) Thanks [@fraxken](https://github.com/fraxken)! - Add `tooltip-align` to `jolly-tool-button` to line its tooltip up with the button's start or end edge instead of centering it.

- [#1183](https://github.com/JollyPixel/editor/pull/1183) [`3f99e1d`](https://github.com/JollyPixel/editor/commit/3f99e1d2343d203f0f0c366b784c16ae782e317a) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-transform` gains `rotation-format="euler"` to edit rotations in degrees, and its change event names the edited row in `field`.

- [#1162](https://github.com/JollyPixel/editor/pull/1162) [`58361ea`](https://github.com/JollyPixel/editor/commit/58361ea65885b094c8876ceeb058d508f126fbc2) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` keeps the children of a non-collapsible branch nested under its icon. Headers can be themed with `--jolly-header-texture-color` and `--jolly-header-texture-opacity`.

- [#1243](https://github.com/JollyPixel/editor/pull/1243) [`bfc3fbb`](https://github.com/JollyPixel/editor/commit/bfc3fbb7102c6e8292b5a2ae1e9ab7549004b20d) Thanks [@fraxken](https://github.com/fraxken)! - Add `reserveToggle` (`reserve-toggle="tree"`) to `jolly-tree` and a matching `TreeSnapshot` argument: every leaf reserves the toggle width once the tree has a branch, so nested leaves indent past root ones.

- [#1183](https://github.com/JollyPixel/editor/pull/1183) [`0572352`](https://github.com/JollyPixel/editor/commit/0572352e155d80126f71a0b0ad2f765f3c4f45ae) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-select` from `jolly-tree` now carries `id`: the row the click or key acted on, or `null` when a click on the empty area cleared the selection.

- [#1188](https://github.com/JollyPixel/editor/pull/1188) [`82061f5`](https://github.com/JollyPixel/editor/commit/82061f554182b7413961a8a92a14e10a088192ba) Thanks [@fraxken](https://github.com/fraxken)! - Add `bindPresenceStack` and its `PeerListSource`, which keep a `jolly-presence-stack` in step with a peer list. They move out of the private editor host.

- [#1104](https://github.com/JollyPixel/editor/pull/1104) [`e083d5c`](https://github.com/JollyPixel/editor/commit/e083d5c062837c944609484f833d462eb9f88a52) Thanks [@fraxken](https://github.com/fraxken)! - Add `pressed` to `jolly-button`, `count` to `jolly-tool-button` and `floating` to `jolly-rail`.
  Export `FolderReorder`, the folder grip controller panes use. `jolly-folder` no longer toggles its own grab: its handler sets the new `grabbed` property.

- [#1273](https://github.com/JollyPixel/editor/pull/1273) [`b940847`](https://github.com/JollyPixel/editor/commit/b940847119a5b02966ffa9db8fc70e3f0d91b651) Thanks [@fraxken](https://github.com/fraxken)! - A field that comes first in a pane gets a top margin (`--jolly-field-lead`, `--jolly-space-1` in a pane), so it no longer touches the pane header.
  Folders and toolbars reset it to `0px`.

- [#1163](https://github.com/JollyPixel/editor/pull/1163) [`5f7d6ec`](https://github.com/JollyPixel/editor/commit/5f7d6ece37213086613de6e79259efff5a7a0718) Thanks [@fraxken](https://github.com/fraxken)! - Add `FrameUpdateController`, which repaints a Lit host on the next animation frame however often it is scheduled.

- [#1090](https://github.com/JollyPixel/editor/pull/1090) [`063c4aa`](https://github.com/JollyPixel/editor/commit/063c4aac17e1c73d74ac2c2309a8c25174fb8d52) Thanks [@fraxken](https://github.com/fraxken)! - Add `menuPointBelow(event)` to `ui`, the point below a button where its context menu opens.

- [#1171](https://github.com/JollyPixel/editor/pull/1171) [`9d2fe7a`](https://github.com/JollyPixel/editor/commit/9d2fe7a12a1c99c72d87b73cb8fe11c072a82ae9) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-notifications`, a corner stack of toned notification chips (success, info, warning, error, loading with an optional progress bar), and the DOM-free `NotificationQueue` that owns their timers.
  Add the `error` builtin icon.

- [#1270](https://github.com/JollyPixel/editor/pull/1270) [`f4be520`](https://github.com/JollyPixel/editor/commit/f4be52084e187c8738a78a80bd22aade1d95af3b) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-number` shows up and down step arrows at the input's right edge; holding one repeats the step and commits once on release.
  Set `noSteppers` (`no-steppers` attribute) to hide them.

- [#1251](https://github.com/JollyPixel/editor/pull/1251) [`47f8ad5`](https://github.com/JollyPixel/editor/commit/47f8ad5fecaa97928e0ed7d446d8345fc8e96ae3) Thanks [@fraxken](https://github.com/fraxken)! - `PeerRoster` lists a person with several tabs once, and announces them only on their first join and last leave. Add `personKey` and `localPeer` to `./network`.

- [#1209](https://github.com/JollyPixel/editor/pull/1209) [`6268c47`](https://github.com/JollyPixel/editor/commit/6268c4717783c25bda4ab5542b1c32959c18da39) Thanks [@fraxken](https://github.com/fraxken)! - `PopoverController` takes a `placeAgainst` rectangle to place a menu against something other than its anchor. Fix color picker settings alignment.

- [#1108](https://github.com/JollyPixel/editor/pull/1108) [`3bfec4a`](https://github.com/JollyPixel/editor/commit/3bfec4aa2597e4923db19237593bcd928ff5f93a) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-reference`, a field that shows a referenced key by name with browse and clear buttons; it emits `jolly-browse` and `jolly-open` and leaves the picker to the consumer.
  Add the `folder` built-in icon.

- [#1188](https://github.com/JollyPixel/editor/pull/1188) [`b13074b`](https://github.com/JollyPixel/editor/commit/b13074b8ae53a3a6b454cc0572d88aca747d17de) Thanks [@fraxken](https://github.com/fraxken)! - Add `saveFile(blob, fileName)` to the root entry: it downloads a blob under a file name. It moves out of the private editor host.

- [#1235](https://github.com/JollyPixel/editor/pull/1235) [`a2e6a27`](https://github.com/JollyPixel/editor/commit/a2e6a27dc11dedbd444ea7698158f320f1cb4402) Thanks [@fraxken](https://github.com/fraxken)! - Add `DialogRequest`, `jolly-rail-group`, `jolly-message`, `jolly-fields`, `createExamplePane()` and ten built-in icons. Add `pickFiles()` to `@jolly-pixel/utils/dom`.

- [#1106](https://github.com/JollyPixel/editor/pull/1106) [`a287fa7`](https://github.com/JollyPixel/editor/commit/a287fa7d5d01b07d93f672b5147b6c9aebba0901) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-show-more`, which folds rows past a `limit` behind a "Show N more" button and can remember its state.

- [#1111](https://github.com/JollyPixel/editor/pull/1111) [`fee3858`](https://github.com/JollyPixel/editor/commit/fee3858c166edfccffe9c218020c1ffc38b5ca53) Thanks [@fraxken](https://github.com/fraxken)! - Add the `trash` built-in icon, toned `coral`.

- [#1150](https://github.com/JollyPixel/editor/pull/1150) [`0ca160a`](https://github.com/JollyPixel/editor/commit/0ca160ad8fb9a86333f5c8766c20cb96fd1e1aea) Thanks [@fraxken](https://github.com/fraxken)! - Add `TreeNode.pending` to `jolly-tree`: a spinner replaces the row icon and the label dims while the row is still being created or processed.

### Patch Changes

- [#1166](https://github.com/JollyPixel/editor/pull/1166) [`1172e00`](https://github.com/JollyPixel/editor/commit/1172e00ffa43d52a158fdf48ec47550cb856da6b) Thanks [@fraxken](https://github.com/fraxken)! - Add the immutable `Color` object and `Gradient`, which replace the `parseColor`, `format*`, mixing and ramp functions. Near-gray colours now convert as grays.

- [#1270](https://github.com/JollyPixel/editor/pull/1270) [`9fd6a1c`](https://github.com/JollyPixel/editor/commit/9fd6a1c4bc8629aeafc8ebdd0e062d2e1527bf13) Thanks [@fraxken](https://github.com/fraxken)! - Modified fields no longer draw a left bar or reflect a `modified` attribute;
  their revert button marks them.

- [#1213](https://github.com/JollyPixel/editor/pull/1213) [`7d1f07d`](https://github.com/JollyPixel/editor/commit/7d1f07da916e2f63622e4d3f49e24a4c4d3742ec) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-pane-group` and `jolly-context-menu` no longer schedule an update from inside a finished one (Lit "change-in-update" warning).
  `CommandDocument` allows 32 listeners per event before the emitter warns about a leak.

- [#1214](https://github.com/JollyPixel/editor/pull/1214) [`814127c`](https://github.com/JollyPixel/editor/commit/814127c359d544bc17b1f0de11112579d4f84bd2) Thanks [@fraxken](https://github.com/fraxken)! - The runtime loading screen shows the decoded file name of each asset instead of its full path or URL.
  The `jolly-loading` asset label no longer grows wider than the screen because of its padding.

- [#1210](https://github.com/JollyPixel/editor/pull/1210) [`947911a`](https://github.com/JollyPixel/editor/commit/947911ad6309a2b4a922cfc8eea1360f8aeb2c55) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-select` and `jolly-reference` no longer keep the focus fill after a pointer focuses them; keyboard focus still shows it.

- [#1273](https://github.com/JollyPixel/editor/pull/1273) [`b940847`](https://github.com/JollyPixel/editor/commit/b940847119a5b02966ffa9db8fc70e3f0d91b651) Thanks [@fraxken](https://github.com/fraxken)! - Disabled buttons, button-group segments and tool buttons show their icons without tone colour.

- [#1234](https://github.com/JollyPixel/editor/pull/1234) [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850) Thanks [@fraxken](https://github.com/fraxken)! - Move shared helpers such as `delay`, `withTimeout`, `DeepReadonly` and `sha256Hex` into `@jolly-pixel/utils`.
- Updated dependencies [[`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`69ba6ea`](https://github.com/JollyPixel/editor/commit/69ba6ea57e3d74350f44c1b36e361c6c01ad2f8f), [`c41299e`](https://github.com/JollyPixel/editor/commit/c41299eab87538146550d8b4576f1516cd62badc), [`033a975`](https://github.com/JollyPixel/editor/commit/033a975db5003d093263c9f9820c0fde7b00ff39), [`d9cb732`](https://github.com/JollyPixel/editor/commit/d9cb7324a3b32509a5e3c9be31f0342bf947053c), [`5494a67`](https://github.com/JollyPixel/editor/commit/5494a67d7495071378b5eae430d51ef034cb5c35), [`0d95f1f`](https://github.com/JollyPixel/editor/commit/0d95f1f55a3020accd4e947a833aa68960267526), [`1172e00`](https://github.com/JollyPixel/editor/commit/1172e00ffa43d52a158fdf48ec47550cb856da6b), [`c1a8763`](https://github.com/JollyPixel/editor/commit/c1a87634da5e6c17e86fc3a1f9fcec587d9a5f64), [`9a805e5`](https://github.com/JollyPixel/editor/commit/9a805e5fa847c30d41495bda22051e1aa6ed02f5), [`24991a6`](https://github.com/JollyPixel/editor/commit/24991a6edf1f7230b9268ffa647151ebe52d808e), [`6f83ad9`](https://github.com/JollyPixel/editor/commit/6f83ad96f79668f426e90a6f7e183d6f676778ea), [`8890073`](https://github.com/JollyPixel/editor/commit/8890073623d0035da1b8b662c1477d217e58a09b), [`505d6e0`](https://github.com/JollyPixel/editor/commit/505d6e0444dc3bc5bcb365486f085c169eb2caa8), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`40b7a52`](https://github.com/JollyPixel/editor/commit/40b7a52eb6d394cfb4959aeb07abe807fb599bb0), [`a89aeb7`](https://github.com/JollyPixel/editor/commit/a89aeb73fa118659494d3d9410dd9135fc39b551), [`5af0632`](https://github.com/JollyPixel/editor/commit/5af0632f9ae65a6005861f839adb4e97d22c209f), [`f5350de`](https://github.com/JollyPixel/editor/commit/f5350de576d82af8592928a4456f43702befff26), [`a2e6a27`](https://github.com/JollyPixel/editor/commit/a2e6a27dc11dedbd444ea7698158f320f1cb4402), [`f998437`](https://github.com/JollyPixel/editor/commit/f998437cc19077ec578beaf254cc826407e378f5), [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850), [`974ed36`](https://github.com/JollyPixel/editor/commit/974ed36053e2e6aab2a71cbc7e47e3e0fcb77f58), [`d26da53`](https://github.com/JollyPixel/editor/commit/d26da53c969781c9c1c3062f6f0b6df2f5b8ecfa)]:
  - @jolly-pixel/network@7.0.0
  - @jolly-pixel/color@3.0.0
  - @jolly-pixel/utils@1.1.0

## 4.0.0

### Major Changes

- [#895](https://github.com/JollyPixel/editor/pull/895) [`912d0f7`](https://github.com/JollyPixel/editor/commit/912d0f702ab8697c5a501df6289674e97c498059) Thanks [@fraxken](https://github.com/fraxken)! - A field's revert button sits at the end of its label, so modified rows stay aligned; `--jolly-field-trailing-width` is removed. Fields gain `labelPosition: "auto"` and `descriptionDisplay: "tooltip"`.

- [#1024](https://github.com/JollyPixel/editor/pull/1024) [`9123c45`](https://github.com/JollyPixel/editor/commit/9123c4578d791cb8f9d3749e56d2c8268ee87ec7) Thanks [@fraxken](https://github.com/fraxken)! - Rename methods named `xOf`, `xFor` or `getX`/`setX` after what they do (for example `inverseOf` → `invert`, `UVRegion.rectFor` → `slotRect`, `MessageParser.of` → `fromProtocol`).
  The package docs list the new names; behavior is unchanged.

- [#930](https://github.com/JollyPixel/editor/pull/930) [`66697bd`](https://github.com/JollyPixel/editor/commit/66697bd469e84f261a4b1a018720b92d33befd04) Thanks [@fraxken](https://github.com/fraxken)! - `LogQueue` drops the `now` and `schedule` options and the `LogScheduler` type: expiry always runs on `setTimeout` and `Date.now()`, which tests drive with `mock.timers`.

- [#1008](https://github.com/JollyPixel/editor/pull/1008) [`e89d8e0`](https://github.com/JollyPixel/editor/commit/e89d8e06fc1a22f7656cd8519d7f6c2730497780) Thanks [@fraxken](https://github.com/fraxken)! - `Dock.dragZones()` and `PaneGroup.dragStack()` replace the separate drop-zone and tab-placement methods; use `TreeSnapshot.ancestorChain` instead of the exported helpers.

- [#967](https://github.com/JollyPixel/editor/pull/967) [`75902c5`](https://github.com/JollyPixel/editor/commit/75902c51ba6fb64d72d322e9bc73a80e8dcfbce2) Thanks [@fraxken](https://github.com/fraxken)! - Peers are keyed by connection and read from `room.profile`. `ui` drops the `read*` presence helpers and renames `presencePeerOf`/`toPeerMetadata` to `toPresencePeer`/`toPeerProfileMetadata`.

### Minor Changes

- [#945](https://github.com/JollyPixel/editor/pull/945) [`c0643f9`](https://github.com/JollyPixel/editor/commit/c0643f9978941d93eb2fee7ca4d524fc20e23339) Thanks [@fraxken](https://github.com/fraxken)! - The first account owns the server and can transfer ownership. `new Accounts()` takes `{ database, roles }`, with `AccountsDatabase` replacing `AccountStore`.

- [#975](https://github.com/JollyPixel/editor/pull/975) [`6358611`](https://github.com/JollyPixel/editor/commit/6358611ff4dc5d3f789cb643c66d10db38fbd6bc) Thanks [@fraxken](https://github.com/fraxken)! - `AmbientThemeController` reports theme changes through `onChange` instead of writing the host's `theme` attribute. Add `resolveAmbientTheme()` and `DocumentTheme`.

- [#1083](https://github.com/JollyPixel/editor/pull/1083) [`d866130`](https://github.com/JollyPixel/editor/commit/d86613035c5f949c9449ce152bd5a8bcd570bac5) Thanks [@fraxken](https://github.com/fraxken)! - Add OKLCH, OKHSV and OKHSL colour spaces, harmonies and `ColorSequence` (which replaces `ColorPalette`), plus a configurable `jolly-color-picker`.

- [#874](https://github.com/JollyPixel/editor/pull/874) [`5d51844`](https://github.com/JollyPixel/editor/commit/5d51844c63797adadd53070d1080e1c151cf343e) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-context-menu` items can open nested submenus, by mouse or keyboard.

- [#989](https://github.com/JollyPixel/editor/pull/989) [`2ea51da`](https://github.com/JollyPixel/editor/commit/2ea51dad091d4f8ac132948e1c6a5e4d54268b78) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-dialog` emits `jolly-exited` once its exit transition ends and exposes a read-only `closing` flag until then, so an owner can keep the body unchanged while the dialog fades out.

- [#1085](https://github.com/JollyPixel/editor/pull/1085) [`8d789e8`](https://github.com/JollyPixel/editor/commit/8d789e8052b3501dbac4d3e4e08a8f0a27a34fbc) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-dialog` without a `tone` takes the tone of the `jolly-pane` it opens in before the tone of its `icon`.
  `DialogHeaderSource` takes a required `paneTone`.

- [#1002](https://github.com/JollyPixel/editor/pull/1002) [`61b6d3b`](https://github.com/JollyPixel/editor/commit/61b6d3bb65427a2f00e13db26975b369f3da87ca) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-dock` takes a `drop` attribute: `"tabs"` turns every drop into a merge with the nearest pane group instead of a new slot, and `"none"` stops the dock from taking dragged or keyboard-moved panes.

- [#867](https://github.com/JollyPixel/editor/pull/867) [`f03cb7a`](https://github.com/JollyPixel/editor/commit/f03cb7a89b574ba6965f3b88d0ad5796de6cbdce) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Rooms broadcast a fresh snapshot when an asset changes on disk, and peers' UV selections are outlined. Truncated UI labels show their full text on hover, and narrow tab strips collapse to icons.

- [#939](https://github.com/JollyPixel/editor/pull/939) [`a23ea74`](https://github.com/JollyPixel/editor/commit/a23ea74dca38f8684e890f0abed659277ccc230e) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - `CommandHistory` drops its `scopes` option: a scope starts with its first step and `removeScope()` drops it.

- [#888](https://github.com/JollyPixel/editor/pull/888) [`9ed0ad8`](https://github.com/JollyPixel/editor/commit/9ed0ad82e1bc15518d64314cf1859dee71c1bb5d) Thanks [@fraxken](https://github.com/fraxken)! - Add opt-in hover opening and closing with configurable delays to PopoverController.
  Allow placement side callbacks for triggers that move between toolbars.

- [#976](https://github.com/JollyPixel/editor/pull/976) [`b624786`](https://github.com/JollyPixel/editor/commit/b624786135da5a7205deb53f21042ccde88dc4e7) Thanks [@fraxken](https://github.com/fraxken)! - Dragging a tab slides the other tabs aside live and glides it into place on drop, and releasing a dragged tab no longer selects it.

- [#922](https://github.com/JollyPixel/editor/pull/922) [`12dca6e`](https://github.com/JollyPixel/editor/commit/12dca6e98be8b71f9ef8517edcc17d8e8520fb72) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add `CommandHistory` for per-person undo and redo on synced documents, refusing a step a peer changed since. `jolly-tree` gains `validateRename` and row warnings.

- [#1017](https://github.com/JollyPixel/editor/pull/1017) [`02ab0a3`](https://github.com/JollyPixel/editor/commit/02ab0a3a9eeef46f26b5d45846c057249729b3c3) Thanks [@fraxken](https://github.com/fraxken)! - `GameLoop` takes an `idleDelay` before it sleeps. The runtime sets it to 2 s with `renderOnDemand` in place of rendering every frame while the pointer hovers the canvas.
  `StatsRecorder.skipGap()` keeps the time the loop slept out of the FPS graph.

- [#1037](https://github.com/JollyPixel/editor/pull/1037) [`a11f91d`](https://github.com/JollyPixel/editor/commit/a11f91da7ecf7e2b9f3e778641788eb5707a8d90) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-select` gains a grid layout of icon tiles and option groups; popovers accept `align: "end"`.

- [#963](https://github.com/JollyPixel/editor/pull/963) [`f20007a`](https://github.com/JollyPixel/editor/commit/f20007a1717a9b9bbab779489156c36451be38a0) Thanks [@fraxken](https://github.com/fraxken)! - Add view-only share links: guests see a read-only catalog limited to one asset and what it depends on.

- [#977](https://github.com/JollyPixel/editor/pull/977) [`b9d33d2`](https://github.com/JollyPixel/editor/commit/b9d33d2d2ec359f25f3656c35a42dbabda2b8511) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tab` takes a `status` of `"idle"`, `"busy"` or `"failed"`, shown as a spinner or a warning icon in place of the close glyph until the tab is hovered.

- [#1027](https://github.com/JollyPixel/editor/pull/1027) [`77b25de`](https://github.com/JollyPixel/editor/commit/77b25de87c5e3c05f248336adc7722dc628cad2e) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tabs` gains `variant="line"`, a thin bar of segments, and a `jolly-tab-edit` event on double click or F2.

- [#1035](https://github.com/JollyPixel/editor/pull/1035) [`4421c8b`](https://github.com/JollyPixel/editor/commit/4421c8b06e9cfcb229a55b9dc2fd3455927ac1ed) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-tree` `dragOut`, a `TreeDragOut` hook that lets a row drag drop on a target outside the tree instead of reparenting.

- [#1004](https://github.com/JollyPixel/editor/pull/1004) [`e9ac1e6`](https://github.com/JollyPixel/editor/commit/e9ac1e683040f050fc92d1d5a4276548fc9140c4) Thanks [@fraxken](https://github.com/fraxken)! - Export `anchoredPosition`, add `PaneElement.chromeElement`, and add the `--jolly-scrim` and `--jolly-dialog-backdrop` theme colours for overlays.

- [#1045](https://github.com/JollyPixel/editor/pull/1045) [`695ee81`](https://github.com/JollyPixel/editor/commit/695ee81072bd90cae25c03e5e850ce214153278b) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-property-row`, `jolly-separator` and field descriptions follow `--jolly-field-inset-start`, so they stay aligned with field labels at any inset.

- [#938](https://github.com/JollyPixel/editor/pull/938) [`3e9603a`](https://github.com/JollyPixel/editor/commit/3e9603ad94b7a4751a13e7232651a584b93a75e2) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-layer-grid` (`LayerGrid`), a Godot-style grid of up to 32 numbered cells that edits a layer mask or, with `mode: "index"`, one index. Click toggles, drag paints.
  The facade builds it for a number with `view: "layers"`.

- [#1006](https://github.com/JollyPixel/editor/pull/1006) [`8b23ca1`](https://github.com/JollyPixel/editor/commit/8b23ca10136cc59275aa3ce407565af4fb3d9b31) Thanks [@fraxken](https://github.com/fraxken)! - Export `MenuSession`, `ContextMenuController` and `disableEntries`, which pair `jolly-context-menu` entries with the code that runs them.

- [#929](https://github.com/JollyPixel/editor/pull/929) [`2f1c4ad`](https://github.com/JollyPixel/editor/commit/2f1c4ad18ecb8ce413d3951899c6096af666e9fb) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-avatar`, shown in presence rows and tree nodes; peers can set an `avatar` image.

- [#905](https://github.com/JollyPixel/editor/pull/905) [`26b8b55`](https://github.com/JollyPixel/editor/commit/26b8b551d00aa70ea11b7b7e0097f70c1da43dc3) Thanks [@fraxken](https://github.com/fraxken)! - `formatCount` takes a unit (`formatCount(3, "voxel")` gives `"3 voxels"`). Add `peerBadges()` and the `SubscriptionController` Lit controller.

- [#928](https://github.com/JollyPixel/editor/pull/928) [`d4b3ad1`](https://github.com/JollyPixel/editor/commit/d4b3ad1a7cab4677c23f671e391ae95b2dffe860) Thanks [@fraxken](https://github.com/fraxken)! - Add `peerIdentity(username, peerId?)`, which builds a `PeerIdentity` with the color derived from its peer id.

- [#854](https://github.com/JollyPixel/editor/pull/854) [`e780033`](https://github.com/JollyPixel/editor/commit/e7800335b131d45645d4a62459684993d8b87af8) Thanks [@fraxken](https://github.com/fraxken)! - Faster large trees, drags, scrubbing and presence updates. `jolly-tree` gains a `virtual` mode, arrow-key focus and full ARIA tree attributes.

- [#980](https://github.com/JollyPixel/editor/pull/980) [`ceee3f6`](https://github.com/JollyPixel/editor/commit/ceee3f60b3422e54a0728ada8521c01c87b9f852) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-presence-stack`, a row of overlapping avatars. `jolly-avatar` is round by default with flat portrait avatars (`portrait` part replaces `glyph`).

- [#1001](https://github.com/JollyPixel/editor/pull/1001) [`dd36165`](https://github.com/JollyPixel/editor/commit/dd36165a7cc2a6f90dfcaf03442850d57a743d4d) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-search` and `searchable` panes that filter their tree rows, folders and fields by label.

- [#937](https://github.com/JollyPixel/editor/pull/937) [`4647e7d`](https://github.com/JollyPixel/editor/commit/4647e7dc2eeb6a9c331677fdc06440c4e049f556) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-spin-slider` (`SpinSlider`), a bounded number field with a thin range bar under the value: drag to scrub, click to type, press the bar to jump.
  The facade builds it for a bounded number with `view: "spin"`.

- [#972](https://github.com/JollyPixel/editor/pull/972) [`85641f5`](https://github.com/JollyPixel/editor/commit/85641f5459de96c87aea28ae1ec5ef564991a760) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tab` `modified` marks unsaved changes: a dot replaces the close glyph until the tab is hovered, exposed as the `modified` part and sized by `--jolly-tab-modified-size`.

- [#996](https://github.com/JollyPixel/editor/pull/996) [`c8bd1d3`](https://github.com/JollyPixel/editor/commit/c8bd1d34da241745911653c270f36f9b87de229e) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-toggle`, a boolean field that draws its label inside a filled box with an on/off switch at the end.
  The facade builds it for a boolean binding with `view: "toggle"`.

- [#859](https://github.com/JollyPixel/editor/pull/859) [`425cef9`](https://github.com/JollyPixel/editor/commit/425cef984d0c6e5bf06f99fa29e0282acb47350b) Thanks [@fraxken](https://github.com/fraxken)! - `TreeNode.collapsible: false` keeps a branch's children shown in `jolly-tree`, with no expand toggle.

- [#969](https://github.com/JollyPixel/editor/pull/969) [`9bbb3dd`](https://github.com/JollyPixel/editor/commit/9bbb3ddede95f64780d8a3b2865ea39178abc40b) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` indent guides connect rows to their parent, and a box toggle style is available. `jolly-avatar` can show an online dot. `TreePlacement.levelHasBranches` replaces `TreeSnapshot.hasBranches`.

- [#928](https://github.com/JollyPixel/editor/pull/928) [`c86b214`](https://github.com/JollyPixel/editor/commit/c86b214c710a64428fa251465f3bcd7984471a36) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` exposes each row swatch as the `swatch` part, so a page can space it from the label.

- [#895](https://github.com/JollyPixel/editor/pull/895) [`d3cc3ee`](https://github.com/JollyPixel/editor/commit/d3cc3ee8679f691f130274eadd074ca717e52346) Thanks [@fraxken](https://github.com/fraxken)! - Vector, quaternion and transform fields gain `axisStyle` to show the axis letter, and peer chips move to the end of the label.

### Patch Changes

- [#930](https://github.com/JollyPixel/editor/pull/930) [`86dbb95`](https://github.com/JollyPixel/editor/commit/86dbb95270aae8eb3cc89a76d518a51fe93faebf) Thanks [@fraxken](https://github.com/fraxken)! - Submenu chevrons point to the side their submenu opens on, and submenus line up with their item.

- [#977](https://github.com/JollyPixel/editor/pull/977) [`6b9daee`](https://github.com/JollyPixel/editor/commit/6b9daee5304c6bf06fd77086633e682d35640afc) Thanks [@fraxken](https://github.com/fraxken)! - Dialog body content stacks with a gap and slotted paragraphs and lists drop their block margins.
  `showPrompt` keeps the typed text in its field after blur.

- [#980](https://github.com/JollyPixel/editor/pull/980) [`3930fc1`](https://github.com/JollyPixel/editor/commit/3930fc1d7e43399788478c135d7e4e81140f66d4) Thanks [@fraxken](https://github.com/fraxken)! - Folder header actions are chips tinted by the pane tone, with full-tone icons and a red-tinted danger variant, instead of inverted blocks.

- [#1032](https://github.com/JollyPixel/editor/pull/1032) [`b762b50`](https://github.com/JollyPixel/editor/commit/b762b50ba6c24516b700c7c2673e19777a25c5f1) Thanks [@fraxken](https://github.com/fraxken)! - A `jolly-search` in a `jolly-folder` header matches the size and fill of the folder's button actions.
  `jolly-search` reads `--jolly-search-trigger-width`, `-height`, `-icon-size`, `-bg` and `-opacity` for its collapsed magnifier.

- [#945](https://github.com/JollyPixel/editor/pull/945) [`ef2c7fe`](https://github.com/JollyPixel/editor/commit/ef2c7fe37e1d532b745e6462c26bb9f650ccc875) Thanks [@fraxken](https://github.com/fraxken)! - Profiles and avatars update live for every room member, without reconnecting.

- [#980](https://github.com/JollyPixel/editor/pull/980) [`a314267`](https://github.com/JollyPixel/editor/commit/a31426763c1e8c41f5bb56d97a826c9ad5a2c41b) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-log` text shadow follows `color-scheme`, so the feed stays legible under the light theme.

- [#1036](https://github.com/JollyPixel/editor/pull/1036) [`bc29b43`](https://github.com/JollyPixel/editor/commit/bc29b4307c5a3b485f6b2006c11f4a832b73284b) Thanks [@fraxken](https://github.com/fraxken)! - `OrbitFlyCamera` "lock" mode zooms by a ratio per wheel notch (`pivotZoomStep`). Clicking a presence avatar no longer steals focus from the viewport.

- [#1038](https://github.com/JollyPixel/editor/pull/1038) [`c48eb65`](https://github.com/JollyPixel/editor/commit/c48eb652bfa73fd56580f861023e2651cfafd78c) Thanks [@fraxken](https://github.com/fraxken)! - Dialogs and popovers no longer nudge their text by a pixel when the open transition ends at a fractional position.

- [#930](https://github.com/JollyPixel/editor/pull/930) [`a75ee6d`](https://github.com/JollyPixel/editor/commit/a75ee6dc5ef94c274f0f3b69d8eeff73e018e495) Thanks [@fraxken](https://github.com/fraxken)! - A pane dropped on a group's tab strip now stays the shown tab instead of falling back to the first one.
  Drag drop zones no longer fade in when reduced motion is requested.

- [#896](https://github.com/JollyPixel/editor/pull/896) [`e1808f6`](https://github.com/JollyPixel/editor/commit/e1808f6a02cf3569d5838a601dcc0946d8fbb164) Thanks [@fraxken](https://github.com/fraxken)! - `PopoverController`: a click on the trigger of a hover-opened popover keeps it open instead of closing it, and pins it against hover closing.

- [#957](https://github.com/JollyPixel/editor/pull/957) [`f724870`](https://github.com/JollyPixel/editor/commit/f72487033a8df5e7077e37780082c72f7c99688a) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-spin-slider` uses its `label` as the accessible name of its spinbutton input.

- [#886](https://github.com/JollyPixel/editor/pull/886) [`5e9f29d`](https://github.com/JollyPixel/editor/commit/5e9f29d41de26d6bc738f36e8cb5f80b03a55e90) Thanks [@fraxken](https://github.com/fraxken)! - Fix dock tab labels staying hidden after widening a pane group.
  Measure expanded tabs so stretched tabs restore labels when space is sufficient.

- [#1082](https://github.com/JollyPixel/editor/pull/1082) [`84a0b61`](https://github.com/JollyPixel/editor/commit/84a0b61b324f2dacab6da416e4bcc8ac9e2b144f) Thanks [@fraxken](https://github.com/fraxken)! - Scrub handles shrink while dragging and show a dotted guide that stops at `min`/`max`.
- Updated dependencies [[`334fb9b`](https://github.com/JollyPixel/editor/commit/334fb9b31baf67b797f0f9564ac4f6be2c689e11), [`e91817e`](https://github.com/JollyPixel/editor/commit/e91817e4dc21e0f659340de5ab426cdec4d45067), [`35f9459`](https://github.com/JollyPixel/editor/commit/35f94598ed00f46dfd07152c752f8604d6ce436f), [`d866130`](https://github.com/JollyPixel/editor/commit/d86613035c5f949c9449ce152bd5a8bcd570bac5), [`09eabd6`](https://github.com/JollyPixel/editor/commit/09eabd676125ee69ac8e823815c62fd01b4feb5a), [`5af5621`](https://github.com/JollyPixel/editor/commit/5af5621e4223fb97ab38b22530a64c0884d52051), [`176b005`](https://github.com/JollyPixel/editor/commit/176b005c86d6d2e62e6d03780d26cf6f770e2650), [`f174add`](https://github.com/JollyPixel/editor/commit/f174addea4b885bd601976b7fd730a91a0b047c4), [`9123c45`](https://github.com/JollyPixel/editor/commit/9123c4578d791cb8f9d3749e56d2c8268ee87ec7), [`ef2c7fe`](https://github.com/JollyPixel/editor/commit/ef2c7fe37e1d532b745e6462c26bb9f650ccc875), [`12dca6e`](https://github.com/JollyPixel/editor/commit/12dca6e98be8b71f9ef8517edcc17d8e8520fb72), [`c141b45`](https://github.com/JollyPixel/editor/commit/c141b453ebd7191ee44bd98b74825e8b9570264e), [`02172bd`](https://github.com/JollyPixel/editor/commit/02172bd0a88a1db4612b76a41d78e424517f5ba0), [`9bcc044`](https://github.com/JollyPixel/editor/commit/9bcc044e1feaaed69f3344d17bff5b7e7f3ea797), [`c86b214`](https://github.com/JollyPixel/editor/commit/c86b214c710a64428fa251465f3bcd7984471a36), [`85641f5`](https://github.com/JollyPixel/editor/commit/85641f5459de96c87aea28ae1ec5ef564991a760), [`40e16a4`](https://github.com/JollyPixel/editor/commit/40e16a4ae92fdb94931b59e9ba80af52330b1bc4), [`27cff63`](https://github.com/JollyPixel/editor/commit/27cff63c507ae72b62c0299999590c839f2ac492), [`28dae7b`](https://github.com/JollyPixel/editor/commit/28dae7b8ef17f600128ba02cfe33436afadf1c92), [`5fbedf2`](https://github.com/JollyPixel/editor/commit/5fbedf27124e3deb38992f3b70592b9536d9223c), [`8323f7d`](https://github.com/JollyPixel/editor/commit/8323f7d1ac6ccb05c46407561cccf13a85098285), [`13c7153`](https://github.com/JollyPixel/editor/commit/13c7153fcd2cfded9e0f9be6536e0aae8440ba19), [`3d53ea9`](https://github.com/JollyPixel/editor/commit/3d53ea9ae1d62eed99cde3dd80a1c8831deedffb), [`a75ee6d`](https://github.com/JollyPixel/editor/commit/a75ee6dc5ef94c274f0f3b69d8eeff73e018e495), [`e646731`](https://github.com/JollyPixel/editor/commit/e646731d6968af9a58604f5b503950e73dfa9681), [`a1c9713`](https://github.com/JollyPixel/editor/commit/a1c9713eafcdf644030bd565c4e119b84e3cfea8), [`f20007a`](https://github.com/JollyPixel/editor/commit/f20007a1717a9b9bbab779489156c36451be38a0), [`695ee81`](https://github.com/JollyPixel/editor/commit/695ee81072bd90cae25c03e5e850ce214153278b), [`6b9daee`](https://github.com/JollyPixel/editor/commit/6b9daee5304c6bf06fd77086633e682d35640afc), [`e1e86cb`](https://github.com/JollyPixel/editor/commit/e1e86cb232b5e021d839a58b8b68013194308349), [`75902c5`](https://github.com/JollyPixel/editor/commit/75902c51ba6fb64d72d322e9bc73a80e8dcfbce2), [`1a9db4f`](https://github.com/JollyPixel/editor/commit/1a9db4f0e48b42c9f23e302e117f24fcd1211e66)]:
  - @jolly-pixel/network@6.0.0
  - @jolly-pixel/color@2.0.0

## 3.2.0

### Minor Changes

- [#834](https://github.com/JollyPixel/editor/pull/834) [`3795267`](https://github.com/JollyPixel/editor/commit/37952670b39501299cd97be272d1da1704f68c97) Thanks [@fraxken](https://github.com/fraxken)! - Add `AmbientThemeController`: `jolly-dialog` and `jolly-console` now follow page theme changes while open, including a switch to `auto`.

- [#837](https://github.com/JollyPixel/editor/pull/837) [`921c7a6`](https://github.com/JollyPixel/editor/commit/921c7a6ae7195ba5099b964416145865eff269e4) Thanks [@fraxken](https://github.com/fraxken)! - `ContextMenuItem` takes `intent: "danger"`, and `PopoverController.show()` places a popover before its first frame.
  Overlay popovers scale from their anchor; the context menu renders, places and focuses its items as `openAt` runs.

- [#838](https://github.com/JollyPixel/editor/pull/838) [`e1c4a2d`](https://github.com/JollyPixel/editor/commit/e1c4a2d163156a30dd89a432fd801eb23c4687c4) Thanks [@fraxken](https://github.com/fraxken)! - Add illustrated icons: `registerIcon(name, glyph, { viewBox })` draws a full-colour glyph on its own grid, read back with `iconViewBox()`, and `jolly-tree` gains `--jolly-tree-icon-size`.
  `AssetKindIcon` accepts `viewBox`.

- [#812](https://github.com/JollyPixel/editor/pull/812) [`f2182da`](https://github.com/JollyPixel/editor/commit/f2182da4d77756bf62bf2c12d4ca2a41fedd76ab) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-separator` gains an `actions` slot: slotted elements trail the rule on the same row, outside the `separator` role.

- [#838](https://github.com/JollyPixel/editor/pull/838) [`e1c4a2d`](https://github.com/JollyPixel/editor/commit/e1c4a2d163156a30dd89a432fd801eb23c4687c4) Thanks [@fraxken](https://github.com/fraxken)! - Add `--jolly-tab-close-size` and `--jolly-tab-close-icon-size` to `jolly-tabs`, and centre a tab label's cap height on its icon.

- [#774](https://github.com/JollyPixel/editor/pull/774) [`a54b8a8`](https://github.com/JollyPixel/editor/commit/a54b8a8bdf5597293fcb1a960ed35aeb0a57d603) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tabs` can be reorderable, and `jolly-tab` gains `icon`, `icon-only` and `fixed`. A collapsed `jolly-dock` stays visible as its resize handle.

- [#773](https://github.com/JollyPixel/editor/pull/773) [`6339aea`](https://github.com/JollyPixel/editor/commit/6339aea20bf9777054eec1e6cb828d40fe96c3cc) Thanks [@fraxken](https://github.com/fraxken)! - Add `activateOnDoubleClick` and `beginRename(id)` to `jolly-tree`, so a renamable tree can still open rows on double-click and rename from F2 or an action.

- [#821](https://github.com/JollyPixel/editor/pull/821) [`ad38d4e`](https://github.com/JollyPixel/editor/commit/ad38d4e8935e0a759c0d4f7add3771ab0543f9b0) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add `jolly-context-menu`, and `jolly-tree` emits `jolly-context-request` on right-click or Shift+F10. `MeshHighlight` can emphasize entries with `emphasize(ids)`.

- [#785](https://github.com/JollyPixel/editor/pull/785) [`10f797b`](https://github.com/JollyPixel/editor/commit/10f797bb711798024f7ed82ed6c615e12de54e3d) Thanks [@fraxken](https://github.com/fraxken)! - Add `requireSelection` to `jolly-tree`: empty-area clicks and Ctrl+click on the last selected row no longer clear the selection.

- [#815](https://github.com/JollyPixel/editor/pull/815) [`b691bbf`](https://github.com/JollyPixel/editor/commit/b691bbf91d44d5d5fa65d32165e6d0688d82e06a) Thanks [@fraxken](https://github.com/fraxken)! - Input layers can be dismissed, individually or all at once with `inputLayers.dismissAll()`. Add `adoptAmbientTheme()`.

- [#840](https://github.com/JollyPixel/editor/pull/840) [`1452db0`](https://github.com/JollyPixel/editor/commit/1452db0b72b073fbb4c5c46fd37dfe748da1e7f7) Thanks [@fraxken](https://github.com/fraxken)! - Export `THEME_MODES` and `DENSITIES`, the values of `ThemeMode` and `Density`.

- [#803](https://github.com/JollyPixel/editor/pull/803) [`ab4ad1a`](https://github.com/JollyPixel/editor/commit/ab4ad1a00b61463b39aaaae73644ca329898b8de) Thanks [@fraxken](https://github.com/fraxken)! - Remove `VoxelEngine`: `VoxelRenderer` exposes `document` and `view`, and greedy meshing is replaced by vertex pulling with optional Web Worker meshing. GPU memory is now reported in the metrics.

### Patch Changes

- [#812](https://github.com/JollyPixel/editor/pull/812) [`799d17c`](https://github.com/JollyPixel/editor/commit/799d17cd8d7732d84664b0109648fb353bd3ad0e) Thanks [@fraxken](https://github.com/fraxken)! - The `Pane` facade's `hidden` and `dispose()` now follow a floating pane into a dock, so a toggle key such as the metrics panel's keeps working once the pane is docked.

- [#837](https://github.com/JollyPixel/editor/pull/837) [`75d0d66`](https://github.com/JollyPixel/editor/commit/75d0d666a436bb8399fda93930da84c16b02f93a) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-toolbar` row now fills its host, so slotted controls can grow to take the free width.
- Updated dependencies [[`399e1e4`](https://github.com/JollyPixel/editor/commit/399e1e448a7cab33990ccb000c381ec266060de5), [`e206538`](https://github.com/JollyPixel/editor/commit/e2065388190abbe17facabbbe64fac562fa628de), [`8d33c94`](https://github.com/JollyPixel/editor/commit/8d33c9415c21955b94f3c294ceb347f733534787), [`1bbae1c`](https://github.com/JollyPixel/editor/commit/1bbae1ceddffa7431cbe9c711d41a3c401a5dc93), [`5d415e4`](https://github.com/JollyPixel/editor/commit/5d415e4f680fd90ba0ec3819b018baa5c59382fe), [`4a6ffd0`](https://github.com/JollyPixel/editor/commit/4a6ffd0841535389f5c61246cbf8d5b45d9f408e), [`71d300a`](https://github.com/JollyPixel/editor/commit/71d300a76e87200b52cb4a1e9394ce22793c2a8a), [`b520e7e`](https://github.com/JollyPixel/editor/commit/b520e7e37c000763a492f68635af528ca461a285)]:
  - @jolly-pixel/network@5.0.0
  - @jolly-pixel/color@1.1.1
  - @jolly-pixel/resize-handle@1.2.1

## 3.1.0

### Minor Changes

- [#739](https://github.com/JollyPixel/editor/pull/739) [`f7b4ec2`](https://github.com/JollyPixel/editor/commit/f7b4ec2fea370220bba2d2ca68f0cb570ed80fcf) Thanks [@fraxken](https://github.com/fraxken)! - Restyle the `jolly-dialog` header as a filled banner and add `icon`, `tone` and
  `intent` (`info`, `success`, `warning`, `danger`), also accepted by the dialog
  helpers. The backdrop now takes the hue of the header.

- [#739](https://github.com/JollyPixel/editor/pull/739) [`956a942`](https://github.com/JollyPixel/editor/commit/956a942bec3670dc9cb0a9714a3abe2843330688) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-dialog.confirmInline()`, which asks for a confirmation in the footer
  of the open dialog instead of stacking a second one.

- [#740](https://github.com/JollyPixel/editor/pull/740) [`566c46f`](https://github.com/JollyPixel/editor/commit/566c46f6a0ecab46dd1950f747a1fdb3e764d46a) Thanks [@fraxken](https://github.com/fraxken)! - Add `share-tone` to `jolly-dock`: every pane of the dock, both columns of a `double` one included, takes the tone of its first toned pane on screen.
  `jolly-pane` gains `ownTone`; `areaTone` now returns the shared tone inside such a dock.

- [#746](https://github.com/JollyPixel/editor/pull/746) [`60d0df3`](https://github.com/JollyPixel/editor/commit/60d0df3699f65c5dc38bff6a2458db1c2f05bee0) Thanks [@fraxken](https://github.com/fraxken)! - Export the facade builder types and add `addNote`, `addThemePreferences`,
  `addElement`, `DockFacade.query`, the `buttons` and `flags` binding views, and
  `FieldBinding` for Lit templates. Disposing a floating `Pane` now removes its
  `jolly-scope`.

- [#739](https://github.com/JollyPixel/editor/pull/739) [`267f172`](https://github.com/JollyPixel/editor/commit/267f172136cd77d1b16b67e3734ff068b65d2fb0) Thanks [@fraxken](https://github.com/fraxken)! - Add icon tones and toned panes that recolour their header, tabs and accents. Add `disabled` to `jolly-pane`.

- [#748](https://github.com/JollyPixel/editor/pull/748) [`54c361c`](https://github.com/JollyPixel/editor/commit/54c361c02b8f7ddf26cf71e0453f8f224566cffc) Thanks [@fraxken](https://github.com/fraxken)! - Own performance metrics in the runtime: a subsystem describes what it counts
  through the structural `MetricSource`, `runtime.metrics` registers it on one
  recorder, and `mountMetricsPanel()` builds a dockable readout from them.

- [#737](https://github.com/JollyPixel/editor/pull/737) [`94c4da8`](https://github.com/JollyPixel/editor/commit/94c4da893f24adfbf59d1031d3c3731c9b4ff567) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tab` gains a `badge` and an action button, and `jolly-tabs` gains a `list-end` slot and a `variant="skew"` look.

- [#722](https://github.com/JollyPixel/editor/pull/722) [`d6e1b5a`](https://github.com/JollyPixel/editor/commit/d6e1b5a976b4571d78051502df570e85d5b50cce) Thanks [@fraxken](https://github.com/fraxken)! - Add `promptPeerIdentity` and `GUEST_USERNAME`, plus `toPeerMetadata`, `readUsername`, `readPeerId` and `peerProfileColor` under `./network`.

- [#726](https://github.com/JollyPixel/editor/pull/726) [`2bb278b`](https://github.com/JollyPixel/editor/commit/2bb278b095453aa8bf1e66c4d5fb36b98a9647cb) Thanks [@fraxken](https://github.com/fraxken)! - Add `PeerRoster` and `PeerMarkTracker` to `@jolly-pixel/ui/network`, moved out of the voxel-map and voxel-model editors.

### Patch Changes

- [#713](https://github.com/JollyPixel/editor/pull/713) [`4ae4d68`](https://github.com/JollyPixel/editor/commit/4ae4d683df8328d306023260732c1efc787acd98) Thanks [@fraxken](https://github.com/fraxken)! - Fix the vertical `jolly-slider` padding: an unlabeled slider no longer gets a start-only inset,
  and the empty trailing slot no longer adds a gap below the lane.
- Updated dependencies [[`8d2c08f`](https://github.com/JollyPixel/editor/commit/8d2c08f484a8ab7b1ef055c6d45c8267f7c6fc6d), [`6321913`](https://github.com/JollyPixel/editor/commit/632191387a3708bbefaebfc8f59bf0c105c4f242), [`6321913`](https://github.com/JollyPixel/editor/commit/632191387a3708bbefaebfc8f59bf0c105c4f242)]:
  - @jolly-pixel/network@4.0.0

## 3.0.0

### Major Changes

- [#665](https://github.com/JollyPixel/editor/pull/665) [`25fd361`](https://github.com/JollyPixel/editor/commit/25fd361714e6bb55f8fa61f0404d85a055e245f7) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-pane-group`: docks store panes as tab groups, and a dragged pane joins a group when dropped on its header or tabs. `jolly-pane` gains an `icon`.

### Minor Changes

- [#678](https://github.com/JollyPixel/editor/pull/678) [`60bef9d`](https://github.com/JollyPixel/editor/commit/60bef9d4d51f63a269e31f26d1817399708f8b6a) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tab` can be closable and show a tooltip. Add the `catalogMaxContentBytes` option to change the create size cap.

- [#668](https://github.com/JollyPixel/editor/pull/668) [`ab65462`](https://github.com/JollyPixel/editor/commit/ab65462597390541cdb2bee98a7aa22dff562c69) Thanks [@fraxken](https://github.com/fraxken)! - Add `layout="wide"` to `jolly-color-picker`, and `hsvToHsl()`/`hslToHsv()` to `@jolly-pixel/color`.

- [#696](https://github.com/JollyPixel/editor/pull/696) [`2fbcaeb`](https://github.com/JollyPixel/editor/commit/2fbcaeb78ac80e4ce706ae66c2c6203513d439c4) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-dialog` can make its heading editable (`headingEditable`), and its header and footer get a tinted, density-aware chrome.

- [#682](https://github.com/JollyPixel/editor/pull/682) [`d8f9e21`](https://github.com/JollyPixel/editor/commit/d8f9e21ba3dfb92135c83f909e542b8cbe668fa7) Thanks [@fraxken](https://github.com/fraxken)! - Dialogs, the colour picker and control details fade and scale in and out, and reduced motion turns the transitions off.

- [#683](https://github.com/JollyPixel/editor/pull/683) [`c9c7379`](https://github.com/JollyPixel/editor/commit/c9c7379f0e9e1255eb1fb8f88bc660fec32c249a) Thanks [@fraxken](https://github.com/fraxken)! - Panes and the `Pane` facade accept `floatWidth` and `floatHeight` to size the window a pane opens in when dragged out of its dock.

- [#678](https://github.com/JollyPixel/editor/pull/678) [`60bef9d`](https://github.com/JollyPixel/editor/commit/60bef9d4d51f63a269e31f26d1817399708f8b6a) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-spinner`, an indeterminate busy indicator for work with no known
  duration, sized from `--jolly-spinner-size` and exported from the `feedback`
  entry alongside `jolly-progress`.

- [#684](https://github.com/JollyPixel/editor/pull/684) [`3b06ff8`](https://github.com/JollyPixel/editor/commit/3b06ff841b592848f538af79b60b75456d7d5842) Thanks [@fraxken](https://github.com/fraxken)! - Add `double` to `jolly-dock`, so a left or right dock can open a second column.

- [#656](https://github.com/JollyPixel/editor/pull/656) [`be5e8bf`](https://github.com/JollyPixel/editor/commit/be5e8bfa64d4a0b17dfac90ab37ec6e9208330d1) Thanks [@fraxken](https://github.com/fraxken)! - Add `inputLayers`: open dialogs and popovers claim key events, so viewport controls can ignore keys typed inside them through `Keyboard.addGuard()`.

- [#646](https://github.com/JollyPixel/editor/pull/646) [`2371afa`](https://github.com/JollyPixel/editor/commit/2371afaaff5dd986b36c3ea20a101146ec12b795) Thanks [@fraxken](https://github.com/fraxken)! - `MetricDefinition.palette` colours any metric, and numeric inputs share one entry behaviour.

- [#682](https://github.com/JollyPixel/editor/pull/682) [`15f358a`](https://github.com/JollyPixel/editor/commit/15f358a223cd8fc57d10b9a800a5b5b2edcb0268) Thanks [@fraxken](https://github.com/fraxken)! - Add `showChoice()`, a dialog helper that resolves the picked action value or `null`; `showConfirm()` now builds on it.

- [#644](https://github.com/JollyPixel/editor/pull/644) [`c1d08b8`](https://github.com/JollyPixel/editor/commit/c1d08b8ee5c6d196172c623b0906b10d1061ab40) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-tool-button`, a square rail button with an optional hover flyout, and a `vertical` orientation for `jolly-slider`.

- [#686](https://github.com/JollyPixel/editor/pull/686) [`73b40f6`](https://github.com/JollyPixel/editor/commit/73b40f63553c35fbda9fcd6cc6ed472a63cabebb) Thanks [@fraxken](https://github.com/fraxken)! - Add `icon-only` to `jolly-button-group`, and fix `jolly-tree` leaf rows so they highlight their full width.

- [#693](https://github.com/JollyPixel/editor/pull/693) [`6895753`](https://github.com/JollyPixel/editor/commit/6895753c6e09c43758357ee5997b981ce5c401ac) Thanks [@fraxken](https://github.com/fraxken)! - Rename `VoxelDebugger` to `VoxelInspector` (`engine.inspector`) and add block statistics such as `countBlocks()`. `jolly-tree` gains `TreeNode.detail` for muted trailing text.

### Patch Changes

- [#682](https://github.com/JollyPixel/editor/pull/682) [`bd77308`](https://github.com/JollyPixel/editor/commit/bd773087b83d357491bd56e0e3d60808f2ee5434) Thanks [@fraxken](https://github.com/fraxken)! - Dialog helpers now resolve on `jolly-close` instead of `jolly-cancel`, so on Escape they resolve after focus has returned to the opener.

- [#655](https://github.com/JollyPixel/editor/pull/655) [`bb3e894`](https://github.com/JollyPixel/editor/commit/bb3e89489f37e83b2435b3d41fa208e2e53aa3ad) Thanks [@fraxken](https://github.com/fraxken)! - Overlay docks stay click-through when page CSS sets `pointer-events`, and panes work inside a `pointer-events: none` layer.

- [#664](https://github.com/JollyPixel/editor/pull/664) [`271fba9`](https://github.com/JollyPixel/editor/commit/271fba955fe79253b972a13daf0419a696138788) Thanks [@fraxken](https://github.com/fraxken)! - Replace `SyncAdapter` with `CommandSync` and add `PresenceChannel`; presence set before `join()` travels with the join.

- [#677](https://github.com/JollyPixel/editor/pull/677) [`1e16c34`](https://github.com/JollyPixel/editor/commit/1e16c343d63da08745ad1fdeb12c3dd83364e573) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Fix `jolly-tree` selection and drag-and-drop: clicking empty space below the rows now deselects, dropping below the last row can land as its last child, and row hover/selection highlighting no longer bleeds into the toggle and grip buttons.
- Updated dependencies [[`d61e341`](https://github.com/JollyPixel/editor/commit/d61e341ffbe1f555237cf0b586d628bf5c94c82f), [`ab65462`](https://github.com/JollyPixel/editor/commit/ab65462597390541cdb2bee98a7aa22dff562c69), [`55a1230`](https://github.com/JollyPixel/editor/commit/55a12309b7e3d4a3c7ba7efc47766655abaf10f9), [`ae6293b`](https://github.com/JollyPixel/editor/commit/ae6293bf83ef24d0e91569994594a87221577ea2), [`271fba9`](https://github.com/JollyPixel/editor/commit/271fba955fe79253b972a13daf0419a696138788)]:
  - @jolly-pixel/network@3.0.0
  - @jolly-pixel/color@1.1.0

## 2.0.0

### Major Changes

- [#519](https://github.com/JollyPixel/editor/pull/519) [`a0f07ca`](https://github.com/JollyPixel/editor/commit/a0f07ca1f5d8ba66dd4819688602b51942036c1b) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/color`: a dependency-free CSS color parser, converter, formatter and
  deterministic palette, replacing `colorjs.io` and the duplicated color helpers across the editors.

- [#520](https://github.com/JollyPixel/editor/pull/520) [`a9a6ca8`](https://github.com/JollyPixel/editor/commit/a9a6ca8279097ff6e64a800f797a96ab21597e1b) Thanks [@fraxken](https://github.com/fraxken)! - Add presence and locking: a `PresenceSource` port, a `path` property claiming a field lock on focus, and `RoomPresenceSource` under the new `./network` subpath.

### Minor Changes

- [#521](https://github.com/JollyPixel/editor/pull/521) [`02bc332`](https://github.com/JollyPixel/editor/commit/02bc3329e46bf536727ad696140dc7d09ccccb92) Thanks [@fraxken](https://github.com/fraxken)! - Refactor voxel-map editor to use @jolly-pixel/ui components (+ diverses bug fixes)

- [#516](https://github.com/JollyPixel/editor/pull/516) [`66ee3e0`](https://github.com/JollyPixel/editor/commit/66ee3e0740bcf6ec96a507ad47c9d565a9750a48) Thanks [@fraxken](https://github.com/fraxken)! - Implement a new loop engine/workspace

- [#591](https://github.com/JollyPixel/editor/pull/591) [`014dbb0`](https://github.com/JollyPixel/editor/commit/014dbb0f4d5be9e3df8caefbbab47365f8a7fbf5) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-folder` and field rows read their insets from CSS properties, and folders can stay expanded and show danger actions.

- [#502](https://github.com/JollyPixel/editor/pull/502) [`db58ed4`](https://github.com/JollyPixel/editor/commit/db58ed4f87cd137eb7e3a0470e75febcbad5034b) Thanks [@fraxken](https://github.com/fraxken)! - Migrate pixel-art editors to use @jolly-pixel/ui

- [#570](https://github.com/JollyPixel/editor/pull/570) [`72b75c0`](https://github.com/JollyPixel/editor/commit/72b75c0e550e1dc261d9f86a6864b29e91cc3b8e) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-vector2` takes an `axes` pair, `"xy"`, `"xz"` or `"yz"`, and carries the
  chosen key through its value, glyph and axis colour.

- [#597](https://github.com/JollyPixel/editor/pull/597) [`cf4816d`](https://github.com/JollyPixel/editor/commit/cf4816dc112090f4b0e90d9c417e4817a8b2f956) Thanks [@fraxken](https://github.com/fraxken)! - Enter now activates a `jolly-dialog` default action: the `actions` element
  marked `data-default`, otherwise the last accent or danger one. `showConfirm()`
  opens with its confirm action focused, and `jolly-button` delegates focus.

- [#539](https://github.com/JollyPixel/editor/pull/539) [`3bde59b`](https://github.com/JollyPixel/editor/commit/3bde59b0a25d61653b3200849c64bf93c3d30c8d) Thanks [@fraxken](https://github.com/fraxken)! - Add opt-in inline renaming to `jolly-tree`: double-click or F2 edits a row
  label in place and emits `jolly-rename`.

- [#487](https://github.com/JollyPixel/editor/pull/487) [`71953e5`](https://github.com/JollyPixel/editor/commit/71953e5e7d63eddb44702d8ab8897536e27b363f) Thanks [@fraxken](https://github.com/fraxken)! - Add the DOM-free `StatsRecorder` API and the themeable, cycling `jolly-stats` performance HUD. Replace stats.js with the JollyPixel recorder and HUD, with optional mounting and top-corner placement.

- [#622](https://github.com/JollyPixel/editor/pull/622) [`2391a21`](https://github.com/JollyPixel/editor/commit/2391a213543812f357d99f25d3a7ba58e33a57f2) Thanks [@fraxken](https://github.com/fraxken)! - Add `jolly-log`, a capped feed of short status messages, with a DOM-free `LogQueue` owning the cap and the per-entry grace period.
  Wire it into the voxel-map viewport for peer joins, peer departures and camera mode changes.

- [#494](https://github.com/JollyPixel/editor/pull/494) [`9b87bfe`](https://github.com/JollyPixel/editor/commit/9b87bfe6de642aaf3ea9d25a09dd3b022bb8f8dc) Thanks [@fraxken](https://github.com/fraxken)! - Add math components (Vector2, Vector3, Vector4, Quaternion, Point2D etc)

- [#562](https://github.com/JollyPixel/editor/pull/562) [`19e1012`](https://github.com/JollyPixel/editor/commit/19e1012fa8b3260b38212a462a62addba8f1b5de) Thanks [@fraxken](https://github.com/fraxken)! - `addBinding` now dispatches vector, quaternion and point2d fields from a value's
  own axes, writing back component-wise so a bound `THREE.Vector3` keeps its
  identity. Adds `Pane` `labelWidth`, color `alpha`, vector monitors and
  `onFieldChange`.

- [#561](https://github.com/JollyPixel/editor/pull/561) [`8cce611`](https://github.com/JollyPixel/editor/commit/8cce611bbaa0b9e393834fc373b8aac81ae7f04f) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-floating` persists `hidden` with its geometry, and `Pane` takes a
  `storageKey` option pinning the namespace it persists under. The voxel-map
  performance HUD uses both, so `F3` and its fold survive a reload.

- [#477](https://github.com/JollyPixel/editor/pull/477) [`cd04886`](https://github.com/JollyPixel/editor/commit/cd048869b91af6a09ff56c73b8701b47fc13d78e) Thanks [@fraxken](https://github.com/fraxken)! - Add `CornerResizeHandle` for resizing both axes at once from a single pointer drag.

- [#595](https://github.com/JollyPixel/editor/pull/595) [`245bc85`](https://github.com/JollyPixel/editor/commit/245bc850a6f0798459b2e829ad99add3e0510c54) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-presence` rows can be `selectable`, and `PeerFrustumSync.poseOf()` gives a peer's camera pose. Peer frustums fade out up close.

- [#591](https://github.com/JollyPixel/editor/pull/591) [`eec5e52`](https://github.com/JollyPixel/editor/commit/eec5e52f462e33212e05f474e9ed44aee5a33a82) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-tree` takes an `acceptDrop` veto. Add `VoxelWorld.moveLayerTo()` to move a layer to an index.

- [#629](https://github.com/JollyPixel/editor/pull/629) [`444fba8`](https://github.com/JollyPixel/editor/commit/444fba8abd23c4407f84e3110c53fec1f3710496) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - `jolly-tree` drops before the first or past the last row move the node up its ancestors by horizontal position, and the tree adds an `indentGuides` option.

- [#614](https://github.com/JollyPixel/editor/pull/614) [`ac50655`](https://github.com/JollyPixel/editor/commit/ac50655063011ff4f1ec7bddd78a95ef77fd6f56) Thanks [@fraxken](https://github.com/fraxken)! - Add `TreeNode.badges`, a list of `{ color, title }` dots `jolly-tree` renders
  after a row label. The tree resolves neither field and emits nothing for a dot,
  so a consumer decides what one stands for (ADR-0030).

- [#486](https://github.com/JollyPixel/editor/pull/486) [`d89455e`](https://github.com/JollyPixel/editor/commit/d89455e2093dd644ee67debadd0d7177857a6a59) Thanks [@fraxken](https://github.com/fraxken)! - Implement <jolly-progress> and <jolly-loading> inside UI and use them in runtime

- [#585](https://github.com/JollyPixel/editor/pull/585) [`578fded`](https://github.com/JollyPixel/editor/commit/578fded23cd3e7a81b9a80d20f9571244398e633) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-folder` gains an `actions` slot for header buttons, and fields gain `--jolly-label-max-width`.

### Patch Changes

- [#537](https://github.com/JollyPixel/editor/pull/537) [`d9e0b8a`](https://github.com/JollyPixel/editor/commit/d9e0b8aa2edec5a0dc77f16d676e7daeb93be117) Thanks [@fraxken](https://github.com/fraxken)! - Export Vec2Like interface

- [#535](https://github.com/JollyPixel/editor/pull/535) [`939ac02`](https://github.com/JollyPixel/editor/commit/939ac022b35ae9cf5e0e1d3210731cee8fcbc32d) Thanks [@fraxken](https://github.com/fraxken)! - Drop the leading inset a field kept for a label it does not render. A field with
  an empty label now reflects `unlabeled` and gives its value the whole row, inset
  evenly on both edges.

- [#483](https://github.com/JollyPixel/editor/pull/483) [`b4a7046`](https://github.com/JollyPixel/editor/commit/b4a704691b17dfec6cafc637c757c937913632b4) Thanks [@fraxken](https://github.com/fraxken)! - Fix `jolly-floating` painting under static content before its first interaction, and `jolly-theme-preferences` reporting zero height to `Pane.occupiedSize()`, which threw off dock drop indicators.

- [#587](https://github.com/JollyPixel/editor/pull/587) [`4618512`](https://github.com/JollyPixel/editor/commit/46185125cdefbcc0dd821c82612afc13e2696aec) Thanks [@fraxken](https://github.com/fraxken)! - Add a `formatDecimal(value, decimals?)` monitor formatter, defaulting to one
  decimal. `formatMilliseconds` and `formatPercent` now build on it.

- [#568](https://github.com/JollyPixel/editor/pull/568) [`33cba8e`](https://github.com/JollyPixel/editor/commit/33cba8e750bdd4cac96f409c3cf310159f73ad20) Thanks [@AlexandreMalaj](https://github.com/AlexandreMalaj)! - Add scene selection outlines and highlight passes, with peer selection and hover shown over a network room. Fix `PropertyRow`'s `hidden` attribute doing nothing.

- [#483](https://github.com/JollyPixel/editor/pull/483) [`b4a7046`](https://github.com/JollyPixel/editor/commit/b4a704691b17dfec6cafc637c757c937913632b4) Thanks [@fraxken](https://github.com/fraxken)! - Fix `jolly-floating` not actually collapsing when the pane it holds folds — the window now shrinks to the pane's header instead of leaving empty space, and its height handles disable while folded.

- [#609](https://github.com/JollyPixel/editor/pull/609) [`bf18d36`](https://github.com/JollyPixel/editor/commit/bf18d36840b7be32ca239b865c7a21dab0510afb) Thanks [@fraxken](https://github.com/fraxken)! - Resolve the selected tab in `willUpdate` instead of `updated`, so a `value`
  assigned before the tabs are slotted survives the first render and Lit no
  longer warns about an update scheduled after an update completed.
- Updated dependencies [[`d6f6a22`](https://github.com/JollyPixel/editor/commit/d6f6a22e8d9a5644b1e27622aa00d5e1af594702), [`c9fa209`](https://github.com/JollyPixel/editor/commit/c9fa2090fc08b3151f107290459dbd050a584186), [`423db10`](https://github.com/JollyPixel/editor/commit/423db105df46e6ec7bb692beec0a37b1f9332fad), [`02b3b44`](https://github.com/JollyPixel/editor/commit/02b3b44814abf14c24bfea237afababa6ff8b09c), [`cd04886`](https://github.com/JollyPixel/editor/commit/cd048869b91af6a09ff56c73b8701b47fc13d78e), [`a9a6ca8`](https://github.com/JollyPixel/editor/commit/a9a6ca8279097ff6e64a800f797a96ab21597e1b)]:
  - @jolly-pixel/network@2.0.0
  - @jolly-pixel/resize-handle@1.2.0

## 1.0.1

### Patch Changes

- Updated dependencies [[`0d4d6e5`](https://github.com/JollyPixel/editor/commit/0d4d6e55d71d8416a160d067df9f4613a54ad263)]:
  - @jolly-pixel/resize-handle@1.1.0
