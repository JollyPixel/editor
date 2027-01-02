# @jolly-pixel/desktop

## 0.3.0

### Minor Changes

- [#1573](https://github.com/JollyPixel/editor/pull/1573) [`e90e941`](https://github.com/JollyPixel/editor/commit/e90e94166ddda2ea83dddf56173714f88326a801) Thanks [@fraxken](https://github.com/fraxken)! - Duplicate an asset from the asset browser's menu, choosing for each companion, such as a voxel map's blockset, whether to copy it or share it with the original. `CatalogClient.duplicate()` does the same from code.

- [#1423](https://github.com/JollyPixel/editor/pull/1423) [`5a0d0c5`](https://github.com/JollyPixel/editor/commit/5a0d0c5b1acaa2c77c9aea10e9740ecd18fda01e) Thanks [@fraxken](https://github.com/fraxken)! - Export an asset as its own file, such as a README or a JSON file, from the asset browser's Export menu, next to the ZIP archive. `LoadedAssetKind` gains `parts`, the extensions of the part files a kind stores beside its content, empty when it keeps each asset in one file.

- [#1453](https://github.com/JollyPixel/editor/pull/1453) [`afbff07`](https://github.com/JollyPixel/editor/commit/afbff071838341da010f300ea7eaa56eff8e4d35) Thanks [@fraxken](https://github.com/fraxken)! - The studio's asset tree starts with every folder expanded and remembers the ones you collapse. A new "Tree options" button expands or collapses all of them at once.

- [#1494](https://github.com/JollyPixel/editor/pull/1494) [`f10e5f9`](https://github.com/JollyPixel/editor/commit/f10e5f9437db303c7ec4b547b88162638e560d44) Thanks [@fraxken](https://github.com/fraxken)! - Set a new blockset's default size in tiles with `blockset.defaultGrid`, which replaces `blockset.defaultSize` (pixels). A kind option the package no longer knows is ignored when a project opens, instead of failing it.

- [#1466](https://github.com/JollyPixel/editor/pull/1466) [`8bc8807`](https://github.com/JollyPixel/editor/commit/8bc88073c2d183375979872c7f24e67cd953801e) Thanks [@fraxken](https://github.com/fraxken)! - Set `overlay` on a camera to draw a HUD over a sky, and split screens and minimaps now show every camera. Viewports start at the bottom of the canvas: flip `y` if you had compensated, and add `label` and `overlay` to a custom `ThreeRenderComponent`.

- [#1539](https://github.com/JollyPixel/editor/pull/1539) [`444d1a3`](https://github.com/JollyPixel/editor/commit/444d1a3955710cc7bf662b19975442c0cd393d60) Thanks [@fraxken](https://github.com/fraxken)! - Windows now have a title bar of their own, with the app's icon, name and menu next to the window buttons. The studio header below it looks the same as in a browser, and only the title bar moves the window.

- [#1460](https://github.com/JollyPixel/editor/pull/1460) [`650aed6`](https://github.com/JollyPixel/editor/commit/650aed643a21138437dc063a1cac3ea6c9d0a6f5) Thanks [@fraxken](https://github.com/fraxken)! - The Docs tab has larger text, with buttons to change its size, and colored code blocks like the project README and Markdown previews. In Visual mode, a list or quote holding a code block or table opens as Markdown source, which keeps that block intact.

- [#1555](https://github.com/JollyPixel/editor/pull/1555) [`a4335f1`](https://github.com/JollyPixel/editor/commit/a4335f16701e8165cc249458903fe53f07ae03d7) Thanks [@fraxken](https://github.com/fraxken)! - `destroy()` on an actor is deferred, and never called on a component: clean up in `onDestroy()`. Read `live`, not `status`; give `findComponent()` a `scope` to search relatives; replace `ensureComponent()` with `addComponentAndGet()`; call `listen()` and `schedule()` only inside the component.

- [#1536](https://github.com/JollyPixel/editor/pull/1536) [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7) Thanks [@fraxken](https://github.com/fraxken)! - Follow components that come and go with `componentRef()`, `bindTo()` and `listen()`, pause a behavior whose `@Requires` components are missing (the scene inspector warns), clean up with `own()`, and look up `findComponent("RigidBody")`. Removed components stop receiving calls.

- [#1467](https://github.com/JollyPixel/editor/pull/1467) [`479f8b5`](https://github.com/JollyPixel/editor/commit/479f8b56787f8059f895761a2dc06017327a2af1) Thanks [@fraxken](https://github.com/fraxken)! - Run a world without a DOM or a GPU with `Systems.HeadlessWorld`, and read expanded prefabs through `SceneInstance.expansion`. A world now holds one scene: replace `appendScene()` with actors, and `ActorRegistry` in tests with `HeadlessWorld`.

- [#1448](https://github.com/JollyPixel/editor/pull/1448) [`caae86d`](https://github.com/JollyPixel/editor/commit/caae86d99005023cf9ae42e917d2dc3535b39159) Thanks [@fraxken](https://github.com/fraxken)! - Snap voxel-model drags and tune the steps from a toolbar popover; the Size tool moves only the side you pull. `TransformControls` takes `extent` and `snap.scaleGrid`, `snap.rotate` rounds the resulting angle, and `PopoverController` takes `keepWhileEditing`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`a1e2834`](https://github.com/JollyPixel/editor/commit/a1e2834489f4678452bdcd70c81be53fafee078a) Thanks [@fraxken](https://github.com/fraxken)! - Editor toolbar: a searchable asset breadcrumb, a History list, a read-only banner and one More actions menu. `jolly-dock-layout` zeroes `--jolly-edge-start`/`--jolly-edge-end` beside an expanded dock; `ContextMenuItem` takes a `shortcut`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`c67e349`](https://github.com/JollyPixel/editor/commit/c67e3493e503ee23ad3ec8bc176dd349a7a1cb2e) Thanks [@fraxken](https://github.com/fraxken)! - Scene, voxel-map and voxel-model view controls move to the editor toolbar. `ContextMenuItem` takes `checked`, `PopoverController` reports hover opens and calls `onPin`, and `--jolly-button-pressed-bg` styles a pressed `jolly-button`.

- [#1413](https://github.com/JollyPixel/editor/pull/1413) [`d23407e`](https://github.com/JollyPixel/editor/commit/d23407e57a2827ec72763d1b0cdf996f18225663) Thanks [@fraxken](https://github.com/fraxken)! - Open an editor in its own window by dragging its tab out, with Ctrl+Shift+O or from the asset browser. `jolly-tab` gains `detachable` and `detached`, and a busy tab draws a line: style `::part(loading)` instead of `::part(busy)`.

- [#1460](https://github.com/JollyPixel/editor/pull/1460) [`bf3b470`](https://github.com/JollyPixel/editor/commit/bf3b470a8805a5353b553571d22d105213e999ac) Thanks [@fraxken](https://github.com/fraxken)! - Edit Markdown in Visual mode as one continuous text, with a new toolbar and typed shortcuts such as `# ` and `- `; the link shortcut is now Ctrl+Shift+K. The README on Home has larger text, with buttons to change its size.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`42f7812`](https://github.com/JollyPixel/editor/commit/42f7812cecd3d88bb5ac3f7ac660fb4bbb1e9d86) Thanks [@fraxken](https://github.com/fraxken)! - A golem can now profile its owner's open editor, or their "Play with profiler" game, with the `profile_capture` and `profile_compare` tools, and answers from measured frame times, metrics and render passes.

- [#1435](https://github.com/JollyPixel/editor/pull/1435) [`12d9680`](https://github.com/JollyPixel/editor/commit/12d96804011683eb356a318310ba3c4450247167) Thanks [@fraxken](https://github.com/fraxken)! - A golem can now look at how an asset renders with the `render_snapshot` tool: the open editor as you see it, or a voxel model, voxel map or model framed from the iso, front, back, side or top view, several views in one labelled image.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`de0d860`](https://github.com/JollyPixel/editor/commit/de0d8600a5c09293902849ed6b762d53710b7f8e) Thanks [@fraxken](https://github.com/fraxken)! - In-eye now shows the pane tabs the watched person has active in the 3D editors.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`ce21a9e`](https://github.com/JollyPixel/editor/commit/ce21a9edb56e669f70925e075ecd37c266a2a49a) Thanks [@fraxken](https://github.com/fraxken)! - In-eye now follows a person's scroll in the script editor and their texture, pan, zoom and tool in the pixel-art editor, which gains a presence stack.

- [#1504](https://github.com/JollyPixel/editor/pull/1504) [`79932e4`](https://github.com/JollyPixel/editor/commit/79932e402fc8c97dd7260c1b09da20f2e8623eaa) Thanks [@fraxken](https://github.com/fraxken)! - In-eye now plays a sound along with the person watched in the sound editor, and follows their view and scroll in a Markdown file. Joining someone in a 3D editor also waits for their camera when it arrives late.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`9bb2c85`](https://github.com/JollyPixel/editor/commit/9bb2c858608ea504de00b468754f96b85f62dfe2) Thanks [@fraxken](https://github.com/fraxken)! - In-eye now shows the watched person's tool, selection and active item in the voxel map, scene, voxel model and terrain editors, and gives your own tool back when you stop.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`349c1a4`](https://github.com/JollyPixel/editor/commit/349c1a4a0e73d12d07bcef1c77a122f77710980d) Thanks [@fraxken](https://github.com/fraxken)! - Right-click a person's avatar in an editor to watch as them with In-eye: your studio follows their tabs, pages and camera, read-only, until you press Escape. An eye in the header shows who is watching you.

- [#1409](https://github.com/JollyPixel/editor/pull/1409) [`7feb392`](https://github.com/JollyPixel/editor/commit/7feb3928e4c0bbf170fe09f266170474e7922fac) Thanks [@fraxken](https://github.com/fraxken)! - Add `Welcome` and `lantern.greet()`: a first-visit dialog where the user picks how to start, from exploring alone to a full course of tours, now in the voxel-map editor. `lantern.reset()` starts it all over. Replace `Tour.followUp` with a welcome path listing tours in order.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`b1e88a6`](https://github.com/JollyPixel/editor/commit/b1e88a6c699336214249faefdcafa2148155c92c) Thanks [@fraxken](https://github.com/fraxken)! - Add an experimental Box3D physics engine, plus shape casts, overlaps, collision groups and contact points; ray casts now skip sensors. Custom backends must add `castShape()`, `overlapShape()` and `ContactEvent.touch`, and code using `RayHit` or `ActorRayHit` must use `CastHit` or `ActorCastHit`.

- [#1533](https://github.com/JollyPixel/editor/pull/1533) [`8fdaea3`](https://github.com/JollyPixel/editor/commit/8fdaea36d8487b2afc13cefe2f7b638fe5a1e7c5) Thanks [@fraxken](https://github.com/fraxken)! - Use a physics engine published by someone else: install its package in the project folder and select it in the game settings. To write one, export a `PHYSICS_BACKEND` and declare it under `jollypixel.physics` in `package.json`.

- [#1475](https://github.com/JollyPixel/editor/pull/1475) [`27a66c8`](https://github.com/JollyPixel/editor/commit/27a66c8d7dab1d798542fcfe65a96a83ca3dc7fb) Thanks [@fraxken](https://github.com/fraxken)! - Switch pixel-art tools with the letter shown in each tooltip, and hold Alt to pick a color while painting or filling (`canvas.shortcuts.pickHeld`). Picking no longer overwrites the selected palette color.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`42f7812`](https://github.com/JollyPixel/editor/commit/42f7812cecd3d88bb5ac3f7ac660fb4bbb1e9d86) Thanks [@fraxken](https://github.com/fraxken)! - While render passes are timed (the profiler's Passes tab is shown or a capture records), `runtime.stats` holds one metric per pass in the `Passes` group, so captures, summaries and comparisons include each pass. `RenderPasses.subscribeActive` tells when pass timing starts and stops.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`42f7812`](https://github.com/JollyPixel/editor/commit/42f7812cecd3d88bb5ac3f7ac660fb4bbb1e9d86) Thanks [@fraxken](https://github.com/fraxken)! - Recording "Play with profiler" now also captures the game's render passes and long frames. Use `CaptureRecorder.subscribeSpans` to hear each span a recording keeps, and `CaptureRecorder.record(during)` to record while a promise runs.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`6eca454`](https://github.com/JollyPixel/editor/commit/6eca45450c66577c121e4a031e4625179a3b22d2) Thanks [@fraxken](https://github.com/fraxken)! - Captures record frames, render passes and long tasks; read, summarize or compare them with `parseCapture` and `compareCaptures`, and download them with `downloadCaptureTrace`. Play can stream to the Debug tab. Read the heap metric as `heap`, in bytes, themed by `--jolly-stats-heap`.

- [#1565](https://github.com/JollyPixel/editor/pull/1565) [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e) Thanks [@fraxken](https://github.com/fraxken)! - Turn on Guests in Settings › Project › General to let people without an account watch a project and play its game. The people button in the studio header picks whose cursors and selections you see: everyone, members or only you.

- [#1422](https://github.com/JollyPixel/editor/pull/1422) [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582) Thanks [@fraxken](https://github.com/fraxken)! - Name the project's render and collision layers in Settings › Project › Game; the scene editor's layer grids show those names.

- [#1494](https://github.com/JollyPixel/editor/pull/1494) [`f10e5f9`](https://github.com/JollyPixel/editor/commit/f10e5f9437db303c7ec4b547b88162638e560d44) Thanks [@fraxken](https://github.com/fraxken)! - Set Rendering regions and the Single draw face limit per project in Settings › Project › Assets › Voxel map. `VoxelRenderer` reads them from `world.context.runtimeOptions.voxelmap`, which replaces `world.context.voxelRegions`. Add `kindOptionMeta` to describe a kind package option.

- [#1447](https://github.com/JollyPixel/editor/pull/1447) [`af6b3c8`](https://github.com/JollyPixel/editor/commit/af6b3c894aa1e1f5fbb3a26d4ddade5996ac630c) Thanks [@fraxken](https://github.com/fraxken)! - Edit the project README right from the home page, live with everyone who has it open, and edit Markdown files in the script editor's new Visual mode, which edits the rendered page; Source keeps the code beside its preview.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/profiler` (a bottom profiler dock in 3D editors), `jolly-figure` and strip `actions` on `jolly-pane-group`. Import `StatsRecorder` from it, replace `mountPanel()` with `mountProfiler({ target })`, and match metrics by `id`: labels changed and `RendererMetrics` drops `group`.

- [#1571](https://github.com/JollyPixel/editor/pull/1571) [`20b942b`](https://github.com/JollyPixel/editor/commit/20b942b39215e711ea925dd4f6b4f6edf451cc4a) Thanks [@fraxken](https://github.com/fraxken)! - Copy actors, folders or a component in the scene editor and paste them into any scene with `Ctrl+C` and `Ctrl+V` or the hierarchy menu. Duplicating a component now keeps its signal connections.

- [#1422](https://github.com/JollyPixel/editor/pull/1422) [`1602aea`](https://github.com/JollyPixel/editor/commit/1602aeaed50fd588bb6384ee38a000146d4c1582) Thanks [@fraxken](https://github.com/fraxken)! - Put actors on render layers with `actor.layers` and pick what cameras draw with `cullingMask` (every layer by default), also in the scene editor. Replace `layer: 3` with `layers: LayerMask.from([3])` and `enableLayer` with `applyLayers`.

- [#1497](https://github.com/JollyPixel/editor/pull/1497) [`4485d44`](https://github.com/JollyPixel/editor/commit/4485d441f1cd3dbb09ce8eeb808d9d31207b3a5e) Thanks [@fraxken](https://github.com/fraxken)! - Lock an actor or folder in the scene hierarchy to keep it and everything under it from being moved in the tree, selected by a click in the viewport or transformed there.

- [#1551](https://github.com/JollyPixel/editor/pull/1551) [`18a174c`](https://github.com/JollyPixel/editor/commit/18a174c99c937413ad24f9acd55ac74da70d5063) Thanks [@fraxken](https://github.com/fraxken)! - Picking a script in the scene editor also picks its only behavior, and the hierarchy and inspector warn when a Script component has no script or a missing behavior. Component definitions can call `context.assets.has(slot)`.

- [#1445](https://github.com/JollyPixel/editor/pull/1445) [`03f9398`](https://github.com/JollyPixel/editor/commit/03f9398efbe95b7753b39d9e0b9eb87c83bb15f5) Thanks [@fraxken](https://github.com/fraxken)! - Mark a behavior with `@EditorPreview()` to run it in the scene editor's viewport, such as a moving platform, with Play/Pause and Stop controls in the top bar. A previewed behavior reads `previewing` as `true`, and nothing it changes is saved.

- [#1548](https://github.com/JollyPixel/editor/pull/1548) [`e2a92cd`](https://github.com/JollyPixel/editor/commit/e2a92cda2d9a9b01be16fc697adade45712817e6) Thanks [@fraxken](https://github.com/fraxken)! - Script fields can refer to an actor or a component of the scene: declare one with `@SceneProperty({ type: "Actor" })` or `@SceneProperty({ type: Door })`, then pick its target in the scene editor's inspector.

- [#1558](https://github.com/JollyPixel/editor/pull/1558) [`f2ba666`](https://github.com/JollyPixel/editor/commit/f2ba666200c5c37c352f313a030ee538c36e7dd1) Thanks [@fraxken](https://github.com/fraxken)! - The Signals pane connects actors inside prefabs and templates, plays or stops audio sources, shows, hides or destroys actors, and shares a `SignalEvent` a script exports with the whole game. Persistent actors keep their connections across scenes.

- [#1482](https://github.com/JollyPixel/editor/pull/1482) [`4ffd985`](https://github.com/JollyPixel/editor/commit/4ffd985cc1a3b84a7e3b412f6a3f39ffe59bbe87) Thanks [@fraxken](https://github.com/fraxken)! - Scripts can import `@jolly-pixel/controls`, for its input types and for classes such as `InputCombination` and `AxisMap`.

- [#1570](https://github.com/JollyPixel/editor/pull/1570) [`9c44286`](https://github.com/JollyPixel/editor/commit/9c4428665798e1bbc63c3ad0adbc900607210fb3) Thanks [@fraxken](https://github.com/fraxken)! - Settings now has color theme, font, display, completion and hint options for the script editor. The editor also gains find and replace, go to line, and rebindable shortcuts to comment, move, duplicate and delete lines. Press Escape then Tab to move the focus out of the code.

- [#1553](https://github.com/JollyPixel/editor/pull/1553) [`6d324d1`](https://github.com/JollyPixel/editor/commit/6d324d1f6b6d05bdc414c2eed4895a48ac66854a) Thanks [@fraxken](https://github.com/fraxken)! - The scene inspector shows the properties, signals, methods and missing required components a script behavior inherits from a parent class of the same script, and recognizes renamed imports such as `SceneProperty as Prop`.

- [#1547](https://github.com/JollyPixel/editor/pull/1547) [`e07f317`](https://github.com/JollyPixel/editor/commit/e07f3170b0cc3734a13029ec8bf676b2e18efa48) Thanks [@fraxken](https://github.com/fraxken)! - Scripts can import `@jolly-pixel/loop` and pause, slow down or retime the game through `world.loop`, and `suspendWhenHidden` keeps a paused loop paused. The world of a custom `RuntimeBackend` must declare a writable `loop: GameLoop`.

- [#1563](https://github.com/JollyPixel/editor/pull/1563) [`20d413d`](https://github.com/JollyPixel/editor/commit/20d413d912771d6a801eaaeed59ec63ef8524d2b) Thanks [@fraxken](https://github.com/fraxken)! - Scripts can import `@jolly-pixel/math` and `@jolly-pixel/asset`, and the Docs tab has a book for each. A third-party physics engine can leave `@jolly-pixel/math` out of its bundle.

- [#1557](https://github.com/JollyPixel/editor/pull/1557) [`cd35b38`](https://github.com/JollyPixel/editor/commit/cd35b384c5305486d666ec3acf34f54fe0871130) Thanks [@fraxken](https://github.com/fraxken)! - Set the plane's horizontal and vertical segment counts and stand it upright in the shader preview. The editor remembers these settings for each shader.

- [#1479](https://github.com/JollyPixel/editor/pull/1479) [`82d53b6`](https://github.com/JollyPixel/editor/commit/82d53b62ff25f893202f91820f0917668d5c6718) Thanks [@fraxken](https://github.com/fraxken)! - Bind a mesh shader texture to a field another component provides, such as the blocks of a voxel map for a shoreline that follows the terrain. Code that calls `ComponentDefinition.create()` or `ComponentDefinitions.create()` itself must now pass `bindings` or `components`.

- [#1484](https://github.com/JollyPixel/editor/pull/1484) [`c0086b9`](https://github.com/JollyPixel/editor/commit/c0086b9ae354d07717ebb4d2d981109d5647100c) Thanks [@fraxken](https://github.com/fraxken)! - Add the editors a studio update brings to an existing project from Settings › Project › General, under Available editors.

- [#1452](https://github.com/JollyPixel/editor/pull/1452) [`cd54ed2`](https://github.com/JollyPixel/editor/commit/cd54ed242a56d3bd50c25c75d3408d99903ae785) Thanks [@fraxken](https://github.com/fraxken)! - Create and edit heightfield terrains in the studio. An existing project gets them from Settings › Project › General, under Available editors.

- [#1452](https://github.com/JollyPixel/editor/pull/1452) [`11555b5`](https://github.com/JollyPixel/editor/commit/11555b57c481e408a8662a1ecb27ad6267425899) Thanks [@fraxken](https://github.com/fraxken)! - Add a terrain to a scene with the Terrain component, in the scene editor and in games, with optional shadows and ground collision. A kind's `build` now receives an asset's stored parts when the asset is closed.

- [#1501](https://github.com/JollyPixel/editor/pull/1501) [`d1d8a60`](https://github.com/JollyPixel/editor/commit/d1d8a6092e961ac225af6e6c228055ec746d1b86) Thanks [@fraxken](https://github.com/fraxken)! - Right-click someone in the Users pane to list their open editors, join the one they are in, or watch as them with In-eye.

- [#1476](https://github.com/JollyPixel/editor/pull/1476) [`ea7082f`](https://github.com/JollyPixel/editor/commit/ea7082f8d9612dfc2c06dae92487cba545bb4ffa) Thanks [@fraxken](https://github.com/fraxken)! - Change the chunk size of an existing voxel map with `map.rechunk` in the editor console, or `world.rechunk()` in code. Loading a world now takes the chunk size it was saved with; call `world.rechunk()` after loading to keep yours.

- [#1472](https://github.com/JollyPixel/editor/pull/1472) [`2918517`](https://github.com/JollyPixel/editor/commit/29185176def299daad3bfbbc259b360d52950971) Thanks [@fraxken](https://github.com/fraxken)! - The voxel model editor's toolbar has a "Camera angle" menu that frames the model, or the selected block, from the front, back, left, right, top, bottom or a 3/4 view, also on Numpad 1, 3, 7 (Ctrl for the opposite side) and Numpad 0. F on an empty model now centres the camera on the origin.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`e2343e8`](https://github.com/JollyPixel/editor/commit/e2343e820e5160d335a258a3ee392489c1cc4cbd) Thanks [@fraxken](https://github.com/fraxken)! - The voxel-model editor toolbar gains Grid and Highlights buttons, to hide the ground grid or the selection, hover and peer outlines while checking a model.

- [#1488](https://github.com/JollyPixel/editor/pull/1488) [`1577327`](https://github.com/JollyPixel/editor/commit/1577327b8e60172de139eccfc3c9361696ca99e9) Thanks [@fraxken](https://github.com/fraxken)! - Hiding a block or folder in the voxel-model hierarchy now hides its UV regions on the texture too. Add `UVMap.hiddenIds` to keep UV regions from being drawn or picked on the canvas.

- [#1488](https://github.com/JollyPixel/editor/pull/1488) [`f3502de`](https://github.com/JollyPixel/editor/commit/f3502de5797188f0a09fbc372d1903c4c1012215) Thanks [@fraxken](https://github.com/fraxken)! - Lock a block or folder in the voxel-model hierarchy to keep it and everything under it from being moved in the tree, transformed, deleted or having its UV edited. Add `UVMap.lockedIds` and `UVMap.isLocked` to keep UV regions from being picked, moved, resized or reoriented on the canvas.

- [#1480](https://github.com/JollyPixel/editor/pull/1480) [`e48a8ea`](https://github.com/JollyPixel/editor/commit/e48a8ea598dd44d8780ef86ed8c71ae6babf6e54) Thanks [@fraxken](https://github.com/fraxken)! - Show a concept image behind a voxel model, from the button next to Camera angle. It needs the new "Reference image" right and stays out of exported games. A kind's `build` can declare its own `dependencies`, and `asset-server/client` exports `TEXTURE_ASSET` and `TEXTURE_KIND`.

- [#1444](https://github.com/JollyPixel/editor/pull/1444) [`9e32df2`](https://github.com/JollyPixel/editor/commit/9e32df20695fa66e3e37bc799c16c38a38928be5) Thanks [@fraxken](https://github.com/fraxken)! - Add voxel model editor shortcuts: Ctrl/⌘+D duplicates the selected block, Delete removes it, Esc clears the selection, F frames it (or the whole model), and 1–5 pick the Pos, Angle, Size, Pivot and Scale tools. Esc also clears the selection in the scene editor. All are rebindable in Settings.

- [#1566](https://github.com/JollyPixel/editor/pull/1566) [`d07ee55`](https://github.com/JollyPixel/editor/commit/d07ee55123d670d97c93ed8f54ad87972ccdec5f) Thanks [@fraxken](https://github.com/fraxken)! - Drag objects above or below their siblings in the voxel map editor's Layers tab. Use `world.objectLayers.reorderObject()` to change the saved order from code.

- [#1418](https://github.com/JollyPixel/editor/pull/1418) [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581) Thanks [@fraxken](https://github.com/fraxken)! - Voxel maps now collide as one smooth trimesh per chunk, so bodies no longer bump on block edges; a body starting inside a block falls through. Rapier trimeshes now smooth shared edges and, like Box3D, collide on front faces only. `computeOcclusionMask()` now accepts any `FacePlacement` iterable.

### Patch Changes

- [#1498](https://github.com/JollyPixel/editor/pull/1498) [`332a35c`](https://github.com/JollyPixel/editor/commit/332a35cfa331a128a6de22886ba70dfb307d11a4) Thanks [@fraxken](https://github.com/fraxken)! - The username in the studio header opens Settings › You › Account directly instead of a menu, and Sign out moves to that page.

- [#1521](https://github.com/JollyPixel/editor/pull/1521) [`cac31b7`](https://github.com/JollyPixel/editor/commit/cac31b71f806efaa27e4a5b91d030143868f97af) Thanks [@fraxken](https://github.com/fraxken)! - An admin who tries to delete an account is told that only the owner deletes accounts, instead of a message about transferring ownership.

- [#1499](https://github.com/JollyPixel/editor/pull/1499) [`e41df27`](https://github.com/JollyPixel/editor/commit/e41df2784796f3054a7ed040d7c4fcdeb3e55a7d) Thanks [@fraxken](https://github.com/fraxken)! - Settings › You › Account shows the profile as a card in your color with a role badge, changes the avatar from a click on it, and moves Sign out to its own Session section.

- [#1465](https://github.com/JollyPixel/editor/pull/1465) [`c536996`](https://github.com/JollyPixel/editor/commit/c5369968c22ac0adeb277da344ca6cfffc06c76e) Thanks [@fraxken](https://github.com/fraxken)! - Server owners can archive projects and restore or download them, and deleted projects stay restorable for 30 days. `Accounts.forgetRealm(id)` drops everything a removed project left in the accounts database.

- [#1423](https://github.com/JollyPixel/editor/pull/1423) [`e0c9277`](https://github.com/JollyPixel/editor/commit/e0c9277421528461ac2b52923cdfcd6f30a2bbf3) Thanks [@fraxken](https://github.com/fraxken)! - The asset browser keeps any extension the asset's kind supports when you create or rename an asset, so `config.json` is created as a JSON text file instead of `config.json.md`. Ending a name with the extension of another kind, such as `logo.png` for a text asset, is now refused.

- [#1450](https://github.com/JollyPixel/editor/pull/1450) [`a34efa3`](https://github.com/JollyPixel/editor/commit/a34efa30185c31b9f9af55d60e54fedefae97290) Thanks [@fraxken](https://github.com/fraxken)! - Reduce draw calls when editing voxel models built from boxes with the default surface.

- [#1553](https://github.com/JollyPixel/editor/pull/1553) [`22287cf`](https://github.com/JollyPixel/editor/commit/22287cf5c2bd5dc7a48072f427b830e4c078ddfe) Thanks [@fraxken](https://github.com/fraxken)! - `Camera3DControls` and `OrbitFlyCamera` (now `OrbitFlyControls`) are no longer cameras: add a `CameraComponent` beside them with the camera options, whose defaults differ (`addAudioListener`, `fov`, `far`). `scene.capture()` keeps changes made by code to audio, models and uniforms.

- [#1509](https://github.com/JollyPixel/editor/pull/1509) [`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c) Thanks [@fraxken](https://github.com/fraxken)! - Add `bindProperty` and `WritableKey`, optional command `args`, and `submit()` resolving to what it printed; tours close the studio console and `brush.size` rounds. List every value an enum variable can return in `enumValues`.

- [#1554](https://github.com/JollyPixel/editor/pull/1554) [`2503113`](https://github.com/JollyPixel/editor/commit/25031130e56ec0fb8c37c8107d2214a5f685e4dd) Thanks [@fraxken](https://github.com/fraxken)! - Opening or closing the command console with Ctrl+K no longer tilts the camera of the 3D editors.

- [#1412](https://github.com/JollyPixel/editor/pull/1412) [`09d67b3`](https://github.com/JollyPixel/editor/commit/09d67b3efe68c35c510fa5ffcc2e65ecc16f61af) Thanks [@fraxken](https://github.com/fraxken)! - Each release now lists its installers' SHA-256 checksums in a `SHA256SUMS` file.

- [#1561](https://github.com/JollyPixel/editor/pull/1561) [`8163e3c`](https://github.com/JollyPixel/editor/commit/8163e3c081e2bd826737a71f8f95123dac9e3d59) Thanks [@fraxken](https://github.com/fraxken)! - The log of the local server shows readable lines instead of JSON.

- [#1422](https://github.com/JollyPixel/editor/pull/1422) [`f431796`](https://github.com/JollyPixel/editor/commit/f431796938c3f29bc43808549e5d05817c85bee4) Thanks [@fraxken](https://github.com/fraxken)! - A right dock mirrors a left dock: fields and labels sit flush against its resize handle and stop a space short of the window edge. Add `--jolly-field-label-gap` to set the space before a field label.

- [#1482](https://github.com/JollyPixel/editor/pull/1482) [`baa4002`](https://github.com/JollyPixel/editor/commit/baa4002d9e9f5b42ad1bae864b907d9c0fbfba2d) Thanks [@fraxken](https://github.com/fraxken)! - The Docs tab has a Controls book, covering the keyboard, mouse, gamepad and touch input scripts read through `world.input`.

- [#1536](https://github.com/JollyPixel/editor/pull/1536) [`fd4c417`](https://github.com/JollyPixel/editor/commit/fd4c417a2ca81b4a2cf153a07f194740226ea75c) Thanks [@fraxken](https://github.com/fraxken)! - The ECS book of the Docs tab is shorter and focuses on writing a game, with a new Scene page.

- [#1460](https://github.com/JollyPixel/editor/pull/1460) [`946057b`](https://github.com/JollyPixel/editor/commit/946057b6a77c18c9fd8a17a168f80b43979a0b97) Thanks [@fraxken](https://github.com/fraxken)! - The book selector and page filter of the Docs tab line up with the pages listed below them.

- [#1415](https://github.com/JollyPixel/editor/pull/1415) [`2af409e`](https://github.com/JollyPixel/editor/commit/2af409e59ad869a1b267b9090f1ae8409da31764) Thanks [@fraxken](https://github.com/fraxken)! - Editors open faster: their code is compiled in the background while it loads.

- [#1483](https://github.com/JollyPixel/editor/pull/1483) [`1f6f75c`](https://github.com/JollyPixel/editor/commit/1f6f75c179458138e4b1d846906580ed45c209fd) Thanks [@fraxken](https://github.com/fraxken)! - The pixel-art tool rail now has the same gap on both sides of its buttons in the studio. Panes in a right dock, in the second column of a left dock or in a floating window read `--jolly-edge-start` as `--jolly-space-1`, even on a page that sets it to `0px`.

- [#1504](https://github.com/JollyPixel/editor/pull/1504) [`0c0a286`](https://github.com/JollyPixel/editor/commit/0c0a286973193417743bd30ae6954c6c044b84e4) Thanks [@fraxken](https://github.com/fraxken)! - In-eye keeps following a person's camera, tool and selection when they open an asset that another of their tabs already loads, such as a voxel map used by an open scene.

- [#1560](https://github.com/JollyPixel/editor/pull/1560) [`83caf95`](https://github.com/JollyPixel/editor/commit/83caf95b0539c15a43b5e2da780fd4927e21dfdc) Thanks [@fraxken](https://github.com/fraxken)! - In-eye now follows pan and zoom in Voxel Map's texture editor and scrolling in its block lists. Pixel Art keeps the watched view through resizing and restores your framing when you stop watching.

- [#1499](https://github.com/JollyPixel/editor/pull/1499) [`d8970f2`](https://github.com/JollyPixel/editor/commit/d8970f2643f57404ce4e0ff7fb77454a28767a62) Thanks [@fraxken](https://github.com/fraxken)! - Settings › Project › Game names render and collision layers from a layer grid: pick a layer, then edit its name. `jolly-layer-grid` underlines the cells that have a name.

- [#1500](https://github.com/JollyPixel/editor/pull/1500) [`95672c2`](https://github.com/JollyPixel/editor/commit/95672c2fa78e25a419725a4f67597f99a9cee178) Thanks [@fraxken](https://github.com/fraxken)! - A script's properties, behaviors and signals now update in the scene inspector as the script is edited, without reopening the scene.

- [#1506](https://github.com/JollyPixel/editor/pull/1506) [`f801f93`](https://github.com/JollyPixel/editor/commit/f801f933da72819431b83ac24b2d3c1842a756e5) Thanks [@fraxken](https://github.com/fraxken)! - The visual Markdown editor shows each peer's caret, name and selection, shared with the source view. A peer's caret in the code editor no longer jumps to the next line while that peer deletes at the end of a line.

- [#1549](https://github.com/JollyPixel/editor/pull/1549) [`03f1044`](https://github.com/JollyPixel/editor/commit/03f1044b31539007eeb9eead64936c65cb421868) Thanks [@fraxken](https://github.com/fraxken)! - Add a Points component to place named offsets in the scene viewport and share them between scripts with `points.get(name)`.

- [#1528](https://github.com/JollyPixel/editor/pull/1528) [`4a706db`](https://github.com/JollyPixel/editor/commit/4a706dbee8d55766d6d8741d3a6e7ac11702d202) Thanks [@fraxken](https://github.com/fraxken)! - OKHSV and OKHSL conversions keep saturated colors: deep blues no longer shift by up to 4 levels, so typing one RGB channel in the color picker leaves the others unchanged.

- [#1504](https://github.com/JollyPixel/editor/pull/1504) [`08bbe91`](https://github.com/JollyPixel/editor/commit/08bbe919772ab5f6e3cc39218d42e62e8dabbd54) Thanks [@fraxken](https://github.com/fraxken)! - The "Opened editors" popover of the studio opens beside the Users pane, level with the person's row, instead of over it. `jolly-context-request` of `jolly-tree` carries `row`, the row's viewport rectangle.

- [#1556](https://github.com/JollyPixel/editor/pull/1556) [`9ea23fb`](https://github.com/JollyPixel/editor/commit/9ea23fbf589d3a42ec823ee32c7558413be2d6aa) Thanks [@fraxken](https://github.com/fraxken)! - The studio asks for your password again before giving rights or deleting. Breaking: serve `POST confirm`, pass `confirm` to `AccountsRoster.join()`, and pass a confirm callback last to `AccountsRealm.invite()`, `Invitations.create()` and `AgentTokens.create()`.

- [#1416](https://github.com/JollyPixel/editor/pull/1416) [`ca3b774`](https://github.com/JollyPixel/editor/commit/ca3b774e1a475e589fad98305365a561400c251c) Thanks [@fraxken](https://github.com/fraxken)! - The texture size fields in the pixel-art bottom bar line up and sit evenly spaced from the separators.

- [#1468](https://github.com/JollyPixel/editor/pull/1468) [`0b3810f`](https://github.com/JollyPixel/editor/commit/0b3810f57ec3f21c08a2aa000c2e404098866a5a) Thanks [@fraxken](https://github.com/fraxken)! - Drawing on large textures and resizing the canvas are much smoother. Setting `texture` or `texture.init` now copies the source canvas instead of drawing into it: read the result from `textureCanvas()`.

- [#1411](https://github.com/JollyPixel/editor/pull/1411) [`852364b`](https://github.com/JollyPixel/editor/commit/852364bb5049d7c42dd889bfe25f4705e7010379) Thanks [@fraxken](https://github.com/fraxken)! - Number fields, sliders and points keep values inside `min`/`max` and can reach a bound off the step grid. Tree keyboard moves skip the moved branch's rows. OKHSL and OKHSV no longer give NaN at the ends of lightness.

- [#1564](https://github.com/JollyPixel/editor/pull/1564) [`838e065`](https://github.com/JollyPixel/editor/commit/838e065f1b8dfd4e66161b63194f75f3f22f1c5e) Thanks [@fraxken](https://github.com/fraxken)! - Hold `H` in the scene editor to temporarily hide the grid, selection highlights, helpers and editing handles.

- [#1549](https://github.com/JollyPixel/editor/pull/1549) [`40baccb`](https://github.com/JollyPixel/editor/commit/40baccb3e2de144bcb19e4754dfd69d29e54b138) Thanks [@fraxken](https://github.com/fraxken)! - Mark a Vector3 scene property with `gizmo: "point"` to place a destination in the scene viewport and edit it with snapping and undo.

- [#1564](https://github.com/JollyPixel/editor/pull/1564) [`a9a426a`](https://github.com/JollyPixel/editor/commit/a9a426aad5973b5f39ec92a134cd6e7e6e015e82) Thanks [@fraxken](https://github.com/fraxken)! - Focusing a physics body, camera, light or audio component in a scene hides the actor outline while its helper is visible. Toggle your own highlights in the toolbar and enable X-ray selection in Scene preferences to see outlines through other objects.

- [#1551](https://github.com/JollyPixel/editor/pull/1551) [`e50c74b`](https://github.com/JollyPixel/editor/commit/e50c74b963260cb10f46db1bbf89a281f00364ab) Thanks [@fraxken](https://github.com/fraxken)! - The scene inspector shows the label of layer and collision grids above the grid, which now takes the full width.

- [#1424](https://github.com/JollyPixel/editor/pull/1424) [`1eb90e6`](https://github.com/JollyPixel/editor/commit/1eb90e621762d243f216af56c51f07ac2d7cd343) Thanks [@fraxken](https://github.com/fraxken)! - Use `graph.batches.showSources()` to pick individual objects between batched frames. The scene editor now shares voxel model geometry, batches eligible actors and reports measured viewport draw calls.

- [#1564](https://github.com/JollyPixel/editor/pull/1564) [`c658dcc`](https://github.com/JollyPixel/editor/commit/c658dcc0314d90b1ad3d26e5f26617d02d8c0dd2) Thanks [@fraxken](https://github.com/fraxken)! - Use `SilhouetteRenderer` to outline a selection in screen space. Scene selections now follow the visible shape of combined models without drawing seams between blocks.

- [#1460](https://github.com/JollyPixel/editor/pull/1460) [`6e55da2`](https://github.com/JollyPixel/editor/commit/6e55da280a877a277fe4cf6a2666d7c0d16b7992) Thanks [@fraxken](https://github.com/fraxken)! - The script editor closes its completion list when you lose the right to edit the file, instead of letting you insert a completion the project then refuses.

- [#1551](https://github.com/JollyPixel/editor/pull/1551) [`55d8198`](https://github.com/JollyPixel/editor/commit/55d8198030b9e5587e77057932ff590af1cb5a08) Thanks [@fraxken](https://github.com/fraxken)! - `scene.capture()` saves the script and sounds of behaviors added by code, and an error in a previewed behavior no longer breaks the scene editor. `AssetCoordinator.findReference(value, type)` finds the asset a loaded value came from.

- [#1558](https://github.com/JollyPixel/editor/pull/1558) [`8791879`](https://github.com/JollyPixel/editor/commit/8791879edb4f717d5890f52d3c907e654f4315b7) Thanks [@fraxken](https://github.com/fraxken)! - The scene inspector only lists the properties a script declares, without a "New property" row. A saved value the script no longer declares is marked as undeclared, to rename or remove.

- [#1556](https://github.com/JollyPixel/editor/pull/1556) [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e) Thanks [@fraxken](https://github.com/fraxken)! - A refused WebSocket client can no longer crash the server, sign-in limits count an IPv6 /64 as one address, and share links follow their creator's role. Add `restricted` to `WebsocketTransport` and `AccountsRealm.revokeHolders(role)`.

- [#1496](https://github.com/JollyPixel/editor/pull/1496) [`7dafedf`](https://github.com/JollyPixel/editor/commit/7dafedf13ec395c483f09aa8c2c6acc8e5eaa757) Thanks [@fraxken](https://github.com/fraxken)! - The scrollbar of a long studio settings page now sits on the right edge of the card instead of beside the settings column.

- [#1444](https://github.com/JollyPixel/editor/pull/1444) [`0290092`](https://github.com/JollyPixel/editor/commit/029009273d4bc4a38b3e4ffd3d51928ef28806d5) Thanks [@fraxken](https://github.com/fraxken)! - A key that runs a `Keyboard` binding no longer reads as held until it is released, and `OrbitFlyControls` ignores its fly and look keys while Ctrl or Meta is held, so shortcuts such as Ctrl+Z no longer move the camera.

- [#1487](https://github.com/JollyPixel/editor/pull/1487) [`dec18bb`](https://github.com/JollyPixel/editor/commit/dec18bbbb710f9e6689585aaa7ff2f1ba3866294) Thanks [@fraxken](https://github.com/fraxken)! - `WebsocketTransport` now applies its compression `threshold`, 1024 bytes by default, so busy rooms no longer stall. A `CommandReconciler`'s `keys` must depend only on the command body, and `ServerConnection.receive` may return nothing: `await` it instead of chaining `.then`.

- [#1523](https://github.com/JollyPixel/editor/pull/1523) [`edab53e`](https://github.com/JollyPixel/editor/commit/edab53ee0c80def75e315995f326d301253d0db1) Thanks [@fraxken](https://github.com/fraxken)! - Dropping a sound file that cannot be read, uses an unsupported codec or holds no audio now says so, instead of failing with an internal error or creating an empty sound.

- [#1434](https://github.com/JollyPixel/editor/pull/1434) [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e) Thanks [@fraxken](https://github.com/fraxken)! - Peers no longer see a frozen copy of someone who reconnected or left. `PresenceChannel` gains `withdraw()`, and `PeerFrustumSync` gains `sharing`, turned off while an editor is hidden so its camera disappears for others.

- [#1431](https://github.com/JollyPixel/editor/pull/1431) [`08bd54a`](https://github.com/JollyPixel/editor/commit/08bd54a342d73d23a704463f1fc4f51cbe607d8e) Thanks [@fraxken](https://github.com/fraxken)! - Play now focuses the Debug tab, and "Play current scene" still replays the scene it was launched from while that tab is active.

- [#1554](https://github.com/JollyPixel/editor/pull/1554) [`5e32159`](https://github.com/JollyPixel/editor/commit/5e321598f5f254eb61c69c1d648a73960ffe4487) Thanks [@fraxken](https://github.com/fraxken)! - The terrain editor opens in seconds instead of staying on a black viewport for over a minute the first time, and closing its tab no longer freezes the browser.

- [#1508](https://github.com/JollyPixel/editor/pull/1508) [`89419dd`](https://github.com/JollyPixel/editor/commit/89419dd486314f62f5104d29156655eca5829869) Thanks [@fraxken](https://github.com/fraxken)! - Selecting and orbiting around a detailed mesh no longer stalls the viewport. `Grid` and `AnchorGizmo` cost less to draw; changing `showSection`, `showAxes` or `hideCellOnSection` on a `Grid` now recompiles its shader, so avoid animating them.

- [#1507](https://github.com/JollyPixel/editor/pull/1507) [`ec6d3b5`](https://github.com/JollyPixel/editor/commit/ec6d3b57351d6ec05f9c235cd5c53194659a0fb2) Thanks [@fraxken](https://github.com/fraxken)! - Draw thick lines with `StrokedLines` and `HaloLines`, and change gizmo appearance, grid extent and sky backdrop at runtime. `MeshHighlight` accepts `renderScene`, `visible` and `replaceTargets()`; `emphasize()` ignores unknown ids instead of throwing.

- [#1507](https://github.com/JollyPixel/editor/pull/1507) [`fc8510f`](https://github.com/JollyPixel/editor/commit/fc8510f9236359e3b43c409ea9c4c38130e04014) Thanks [@fraxken](https://github.com/fraxken)! - Orbiting around a selected object with a gizmo or a detailed outline is smoother: `TransformControls` now takes a single draw call per mode.

- [#1472](https://github.com/JollyPixel/editor/pull/1472) [`2918517`](https://github.com/JollyPixel/editor/commit/29185176def299daad3bfbbc259b360d52950971) Thanks [@fraxken](https://github.com/fraxken)! - `jolly-context-menu` has a `gap` property that sets its distance from its point or trigger, and `PopoverController` takes `gap` as a callback. The editor toolbar menus now sit as far from their button as the snapping popover.

- [#1450](https://github.com/JollyPixel/editor/pull/1450) [`a61bc04`](https://github.com/JollyPixel/editor/commit/a61bc0406b9e5751f481c24c3529081d11e8179e) Thanks [@fraxken](https://github.com/fraxken)! - Skip fully transparent selection highlights and texture ghosts when they have no effect on the viewport.

- [#1497](https://github.com/JollyPixel/editor/pull/1497) [`2e388b7`](https://github.com/JollyPixel/editor/commit/2e388b76c45349f06cae39613764c45ddceae32b) Thanks [@fraxken](https://github.com/fraxken)! - A locked `jolly-tree` row now shows a red lock and a faint red tint, and `TreeNode.locked` accepts `"inherited"` to mark a row locked by a row above it. The scene and voxel-model hierarchies show both.

- [#1473](https://github.com/JollyPixel/editor/pull/1473) [`756de2e`](https://github.com/JollyPixel/editor/commit/756de2e57aebae9da01c74e09941dde4cc1aa980) Thanks [@fraxken](https://github.com/fraxken)! - Axis letters of vector and quaternion fields now line up with their values.

- [#1445](https://github.com/JollyPixel/editor/pull/1445) [`f960654`](https://github.com/JollyPixel/editor/commit/f9606549d1c6d52a9b4b2f6aabaa5308f38347a6) Thanks [@fraxken](https://github.com/fraxken)! - Add a `"viewport"` value to `focusCanvas`: the canvas takes focus back from a clicked button when the pointer enters it. The 3D editors use it, so Space or Enter pressed over the view no longer presses the last clicked button again.

- [#1464](https://github.com/JollyPixel/editor/pull/1464) [`ed7a90b`](https://github.com/JollyPixel/editor/commit/ed7a90bb68e562922aaf53e6949fd214a50b201b) Thanks [@fraxken](https://github.com/fraxken)! - Draw chunk outlines together and color them by height to distinguish stacked chunks. Set `chunkBoundsColor` to use one color for all outlines. Raycasts now ignore the outlines.

- [#1455](https://github.com/JollyPixel/editor/pull/1455) [`aa28c74`](https://github.com/JollyPixel/editor/commit/aa28c743b7cf04f86b22ff060edbb26c806871b2) Thanks [@fraxken](https://github.com/fraxken)! - Set `rendering.singleDrawMaxFaces` to draw small opaque voxel meshes in one call. Studio lets you tune the limit separately for the voxel map preview and each Voxel Map scene component.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`016484b`](https://github.com/JollyPixel/editor/commit/016484bbc3d2427fc8fc063a3385d276fe75b8cd) Thanks [@fraxken](https://github.com/fraxken)! - Voxel-model blocks now pivot on their center of mass: a new cone pivots a quarter of its height above its base, and the pivot follows the block when you change its shape or size. Right-click a block and pick Center Pivot to move an existing cone's pivot there.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`b167632`](https://github.com/JollyPixel/editor/commit/b167632b1a70a8e72267180a9b99bdabdba6eeaa) Thanks [@fraxken](https://github.com/fraxken)! - The voxel-model Duplicate dialog colors its X, Y and Z mirror toggles red, green and blue, like the transform gizmo, and lines X up with the other two.

- [#1443](https://github.com/JollyPixel/editor/pull/1443) [`de60804`](https://github.com/JollyPixel/editor/commit/de60804d4a4cb7a428d568d591a6cc7903cc90e9) Thanks [@fraxken](https://github.com/fraxken)! - Duplicating a flipped voxel-model block, such as one imported from a `.csmodel`, now keeps its flip, and a mirrored duplicate lands exactly opposite instead of upside down or off its pivot.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`ee96648`](https://github.com/JollyPixel/editor/commit/ee96648b8d284c6419b3ce73b860fdcaca9bc06c) Thanks [@fraxken](https://github.com/fraxken)! - The voxel-model editor no longer lists Pyramid as its own shape: pick Cone and set Sides to 4. Existing pyramids now show as cones.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`6a1d166`](https://github.com/JollyPixel/editor/commit/6a1d166516cb30b56d3309d04d315a4d7772c2ce) Thanks [@fraxken](https://github.com/fraxken)! - Resizing a voxel-model block now moves its UV net with it for anyone allowed to transform blocks, as changing its shape already did, without also needing the UV permission.

- [#1441](https://github.com/JollyPixel/editor/pull/1441) [`9addde5`](https://github.com/JollyPixel/editor/commit/9addde5a2af605f0e3b985b71876581541c9aef2) Thanks [@fraxken](https://github.com/fraxken)! - Resizing a voxel-model block now resizes its UV faces to match, keeping the same pixels per voxel, and undoes in one step. Golems resize blocks the same way with the new `resizeBlocks` intent.

- [#1566](https://github.com/JollyPixel/editor/pull/1566) [`a572e49`](https://github.com/JollyPixel/editor/commit/a572e49ae7ec2e4a962a1ff9fb5b4101d43f55d1) Thanks [@fraxken](https://github.com/fraxken)! - Set `TreeNode.iconColor` to customize individual tree icons. The voxel map editor now shows each object's color in the Layers tab.

- [#1490](https://github.com/JollyPixel/editor/pull/1490) [`bc9983b`](https://github.com/JollyPixel/editor/commit/bc9983bc37f70073ec64966882f4fe7d8a92e6b9) Thanks [@fraxken](https://github.com/fraxken)! - Voxel writes now emit a single compact `"voxels-patched"` command; `"voxel-set"`, `"voxel-removed"` and their bulk forms are gone. Pass a `VoxelPatch` built with `VoxelPatchBuilder` to `patchVoxels()`. An asset kind's `commands.upcast` also receives the state being replayed.

- [#1464](https://github.com/JollyPixel/editor/pull/1464) [`2171665`](https://github.com/JollyPixel/editor/commit/2171665f2012886ede9627b122df7c83c09fb7e7) Thanks [@fraxken](https://github.com/fraxken)! - Show glow as soon as linked materials load in the voxel map editor, without needing to toggle the grid or another view setting.

- [#1464](https://github.com/JollyPixel/editor/pull/1464) [`510bc00`](https://github.com/JollyPixel/editor/commit/510bc000f7d0f2d22efcfd01f81a025c0f4ac32a) Thanks [@fraxken](https://github.com/fraxken)! - Reuse shadows while navigating small voxel maps in the editor. Larger maps keep camera-following shadows.

- [#1569](https://github.com/JollyPixel/editor/pull/1569) [`e405c79`](https://github.com/JollyPixel/editor/commit/e405c798b7ed637cf9dcf19d919bfde2bfc3917d) Thanks [@fraxken](https://github.com/fraxken)! - In the voxel map editor, placing a flipped ramp against a ramp’s underside now builds below it. Aiming at the slope still lets you join complementary ramps.

- [#1456](https://github.com/JollyPixel/editor/pull/1456) [`5e0ac30`](https://github.com/JollyPixel/editor/commit/5e0ac3045c9b762a8cc2e57469de02b2de4630dd) Thanks [@fraxken](https://github.com/fraxken)! - Group neighbouring voxel chunks with `rendering.regions` to reduce draw calls without changing saved maps. Choose the project's layout in Settings › Project › Game for the editors, Play and exports, or override it per scene component.
- Updated dependencies [[`cac31b7`](https://github.com/JollyPixel/editor/commit/cac31b71f806efaa27e4a5b91d030143868f97af), [`c536996`](https://github.com/JollyPixel/editor/commit/c5369968c22ac0adeb277da344ca6cfffc06c76e), [`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c), [`a4335f1`](https://github.com/JollyPixel/editor/commit/a4335f16701e8165cc249458903fe53f07ae03d7), [`1ffd38a`](https://github.com/JollyPixel/editor/commit/1ffd38a252f6563f188bfdba36b782d7a607bdb7), [`74119c4`](https://github.com/JollyPixel/editor/commit/74119c47272d9dcd41076dcc4a0b6de2a04aa03c), [`1de3fd8`](https://github.com/JollyPixel/editor/commit/1de3fd874e77322b068e31f883a93237b992504e), [`2c63e6a`](https://github.com/JollyPixel/editor/commit/2c63e6a1f3812b58f3330442ee2e0890b69c672d), [`9ea23fb`](https://github.com/JollyPixel/editor/commit/9ea23fbf589d3a42ec823ee32c7558413be2d6aa), [`28549d1`](https://github.com/JollyPixel/editor/commit/28549d1dfccafa0cc3ce26340325edc68515fcc1), [`27a66c8`](https://github.com/JollyPixel/editor/commit/27a66c8d7dab1d798542fcfe65a96a83ca3dc7fb), [`0b3810f`](https://github.com/JollyPixel/editor/commit/0b3810f57ec3f21c08a2aa000c2e404098866a5a), [`4995d9c`](https://github.com/JollyPixel/editor/commit/4995d9cff85c181b198f9e2e3368229fef36e79e), [`f10e5f9`](https://github.com/JollyPixel/editor/commit/f10e5f9437db303c7ec4b547b88162638e560d44), [`7ed6529`](https://github.com/JollyPixel/editor/commit/7ed652997bb5a6e8c9094720fa6fb1484e09fefb), [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41), [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a), [`c816927`](https://github.com/JollyPixel/editor/commit/c8169279724302e76b099d1b5378d1f55e9a7e3e), [`dec18bb`](https://github.com/JollyPixel/editor/commit/dec18bbbb710f9e6689585aaa7ff2f1ba3866294), [`82d53b6`](https://github.com/JollyPixel/editor/commit/82d53b62ff25f893202f91820f0917668d5c6718), [`a985b14`](https://github.com/JollyPixel/editor/commit/a985b1402633a99216bd75f741bc6c9d9c833c08), [`3f43d85`](https://github.com/JollyPixel/editor/commit/3f43d85d030cad0f712d9873873402e8b743ec1e), [`4ea2034`](https://github.com/JollyPixel/editor/commit/4ea20344d0220116e48288a573aa0c543ff8819d), [`c61bd46`](https://github.com/JollyPixel/editor/commit/c61bd46ee462e2e222fe5a1b42219ac1544805f8), [`6a1d166`](https://github.com/JollyPixel/editor/commit/6a1d166516cb30b56d3309d04d315a4d7772c2ce), [`ed7a90b`](https://github.com/JollyPixel/editor/commit/ed7a90bb68e562922aaf53e6949fd214a50b201b), [`aa28c74`](https://github.com/JollyPixel/editor/commit/aa28c743b7cf04f86b22ff060edbb26c806871b2), [`669c095`](https://github.com/JollyPixel/editor/commit/669c095c273925a6b877a843a1aa36ed4c5952bc), [`ea7082f`](https://github.com/JollyPixel/editor/commit/ea7082f8d9612dfc2c06dae92487cba545bb4ffa), [`1577327`](https://github.com/JollyPixel/editor/commit/1577327b8e60172de139eccfc3c9361696ca99e9), [`f3502de`](https://github.com/JollyPixel/editor/commit/f3502de5797188f0a09fbc372d1903c4c1012215), [`d07ee55`](https://github.com/JollyPixel/editor/commit/d07ee55123d670d97c93ed8f54ad87972ccdec5f), [`bc9983b`](https://github.com/JollyPixel/editor/commit/bc9983bc37f70073ec64966882f4fe7d8a92e6b9), [`5e0ac30`](https://github.com/JollyPixel/editor/commit/5e0ac3045c9b762a8cc2e57469de02b2de4630dd), [`5073099`](https://github.com/JollyPixel/editor/commit/5073099069bcc258cebf501715bc1773dd7af581), [`d45958f`](https://github.com/JollyPixel/editor/commit/d45958f40879afb184c130d9f858646395b724a4)]:
  - @jolly-pixel/accounts@3.0.0
  - @jolly-pixel/utils@1.2.0
  - @jolly-pixel/voxel.renderer@10.0.0
  - @jolly-pixel/network@8.1.0
  - @jolly-pixel/pixel-draw.renderer@9.2.0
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
  - @jolly-pixel/asset.terrain@0.1.0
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
  - @jolly-pixel/editor.terrain@0.1.0
  - @jolly-pixel/editor.texture@0.1.0
  - @jolly-pixel/editor.voxel-map@1.2.0
  - @jolly-pixel/editor.voxel-model@1.0.3
  - @jolly-pixel/preferences@1.0.0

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
