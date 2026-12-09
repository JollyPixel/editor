# @jolly-pixel/ecs

## 1.1.0

### Minor Changes

- [#1381](https://github.com/JollyPixel/editor/pull/1381) [`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98) Thanks [@fraxken](https://github.com/fraxken)! - Add `Easing` (math, re-exported by ecs) to evaluate and edit easing curves stored as JSON, `@SceneProperty({ type: "Easing" })` behavior fields, and the `jolly-easing` field with its `jolly-easing-editor` curve editor in ui.

- [#1363](https://github.com/JollyPixel/editor/pull/1363) [`77cd509`](https://github.com/JollyPixel/editor/commit/77cd5098a278562aa5c195d67ba2cd55518dd8e9) Thanks [@fraxken](https://github.com/fraxken)! - Export `InstancePath` from the package root, so code that only reads or builds prefab instance ids can import it without bundling the rest of `Systems`.

- [#1391](https://github.com/JollyPixel/editor/pull/1391) [`f443210`](https://github.com/JollyPixel/editor/commit/f4432103d712201a77ea839aa9a00c898f7eadb6) Thanks [@fraxken](https://github.com/fraxken)! - Add `static` and `batch` render hints (`actor.render`) that skip transform updates and batch meshes sharing a material in Play. `MeshRenderer` and `TextRenderer` now share equal materials: change them through `configure`, not `threeMesh.material`.

- [#1384](https://github.com/JollyPixel/editor/pull/1384) [`49ce971`](https://github.com/JollyPixel/editor/commit/49ce971e19567af68ed544c31bbf2dac0735d7e8) Thanks [@fraxken](https://github.com/fraxken)! - Add actor templates to scene files: an actor with `template` takes the components and children of a template from the file's `templates` or another scene. `expandedSceneFile` expands a whole file, and `SceneInstance` can refresh and list template instances.

- [#1387](https://github.com/JollyPixel/editor/pull/1387) [`5e9d6c6`](https://github.com/JollyPixel/editor/commit/5e9d6c6f7b6dc71ecb682a54e3d330757b6e6e68) Thanks [@fraxken](https://github.com/fraxken)! - Add `SceneInstance.refreshAsset(assetId)` to build again every component whose slots reference an asset, including those whose definition built nothing while it loaded. `expandedComponent(id)` now also returns those waiting components.

### Patch Changes

- Updated dependencies [[`0fcff1c`](https://github.com/JollyPixel/editor/commit/0fcff1cfa1e4b55bd854152c272bdbf492ebeb98), [`8cbcd7a`](https://github.com/JollyPixel/editor/commit/8cbcd7a4008960a24c0f8200285066e90fb060f4), [`962efa3`](https://github.com/JollyPixel/editor/commit/962efa3af28c9266817c202552d0fb86efaa9c58)]:
  - @jolly-pixel/math@1.1.0
  - @jolly-pixel/loop@2.1.0

## 1.0.1

### Patch Changes

- Updated dependencies [[`ec79d3f`](https://github.com/JollyPixel/editor/commit/ec79d3f32c41f9c43ea81271e805fe48416e1d6a), [`5b2019f`](https://github.com/JollyPixel/editor/commit/5b2019f7ae2624255c6c2ac3ea510fe817005ac0), [`b7d2f82`](https://github.com/JollyPixel/editor/commit/b7d2f8249cb29ac71e78cb7e92730a2d818d567f), [`5494a67`](https://github.com/JollyPixel/editor/commit/5494a67d7495071378b5eae430d51ef034cb5c35), [`5ec2390`](https://github.com/JollyPixel/editor/commit/5ec2390787654fd01c32d016ab76ef9f083da4b3), [`b8d702d`](https://github.com/JollyPixel/editor/commit/b8d702d7da9e919b194ad25bdbca76aa86c95311)]:
  - @jolly-pixel/asset@5.0.0
  - @jolly-pixel/controls@4.1.0
  - @jolly-pixel/loop@2.0.0
