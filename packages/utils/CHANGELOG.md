# @jolly-pixel/utils

## 1.2.0

### Minor Changes

- [#1509](https://github.com/JollyPixel/editor/pull/1509) [`9515840`](https://github.com/JollyPixel/editor/commit/95158405de776f04204d67ef4b060b983d6e9a7c) Thanks [@fraxken](https://github.com/fraxken)! - Add `bindProperty` and `WritableKey`, optional command `args`, and `submit()` resolving to what it printed; tours close the studio console and `brush.size` rounds. List every value an enum variable can return in `enumValues`.

- [#1426](https://github.com/JollyPixel/editor/pull/1426) [`7a6e878`](https://github.com/JollyPixel/editor/commit/7a6e8786a2c1613dc761fe3d3e3797bccf584d41) Thanks [@fraxken](https://github.com/fraxken)! - Add `@jolly-pixel/profiler` (a bottom profiler dock in 3D editors), `jolly-figure` and strip `actions` on `jolly-pane-group`. Import `StatsRecorder` from it, replace `mountPanel()` with `mountProfiler({ target })`, and match metrics by `id`: labels changed and `RendererMetrics` drops `group`.

- [#1541](https://github.com/JollyPixel/editor/pull/1541) [`1e32c6e`](https://github.com/JollyPixel/editor/commit/1e32c6e4eb9c9ea03a3653559bdf5782abc40d2a) Thanks [@fraxken](https://github.com/fraxken)! - Add `ObjectAssetSource`, for assets in an S3-like service, and `mapConcurrently`, which limits parallel work. `AssetServer` retries failed writes, seeds only a project with an empty event log, and with `reconcile.onStart: "once"` skips comparing files on later starts.

## 1.1.1

### Patch Changes

- [#1286](https://github.com/JollyPixel/editor/pull/1286) [`f711a5f`](https://github.com/JollyPixel/editor/commit/f711a5ff57a7d3513f7d2edb9a469b1f08884b25) Thanks [@fraxken](https://github.com/fraxken)! - Republish with npm provenance.

## 1.1.0

### Minor Changes

- [#1208](https://github.com/JollyPixel/editor/pull/1208) [`f5350de`](https://github.com/JollyPixel/editor/commit/f5350de576d82af8592928a4456f43702befff26) Thanks [@fraxken](https://github.com/fraxken)! - Asset-server exports `TEXTURE_EXTENSIONS`, the extension to MIME type table of the built-in texture kind.
  Utils adds `fileExtension(path)`, the lowercased extension of the last path segment.

- [#1235](https://github.com/JollyPixel/editor/pull/1235) [`a2e6a27`](https://github.com/JollyPixel/editor/commit/a2e6a27dc11dedbd444ea7698158f320f1cb4402) Thanks [@fraxken](https://github.com/fraxken)! - Add `DialogRequest`, `jolly-rail-group`, `jolly-message`, `jolly-fields`, `createExamplePane()` and ten built-in icons. Add `pickFiles()` to `@jolly-pixel/utils/dom`.

- [#1234](https://github.com/JollyPixel/editor/pull/1234) [`90c9692`](https://github.com/JollyPixel/editor/commit/90c9692fc0508e2b784c097ed119090bfe07e850) Thanks [@fraxken](https://github.com/fraxken)! - Move shared helpers such as `delay`, `withTimeout`, `DeepReadonly` and `sha256Hex` into `@jolly-pixel/utils`.

### Patch Changes

- [#1193](https://github.com/JollyPixel/editor/pull/1193) [`f998437`](https://github.com/JollyPixel/editor/commit/f998437cc19077ec578beaf254cc826407e378f5) Thanks [@fraxken](https://github.com/fraxken)! - `decodeBase64` skips its validation regex when `Uint8Array.fromBase64` exists and lets the strict native decoder reject malformed text, which saves 40 to 80 ms on a 7 MB model snapshot in Chrome.

- [#1200](https://github.com/JollyPixel/editor/pull/1200) [`974ed36`](https://github.com/JollyPixel/editor/commit/974ed36053e2e6aab2a71cbc7e47e3e0fcb77f58) Thanks [@fraxken](https://github.com/fraxken)! - `Teardown.defer` runs the step at once when the teardown has already run, instead of dropping it.
