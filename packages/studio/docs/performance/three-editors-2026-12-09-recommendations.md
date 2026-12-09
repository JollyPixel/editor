# Three.js editors: what could be done, 9 December 2026

The measurements behind each item are in [Three.js editors, 9 December 2026](./three-editors-2026-12-09.md). Times are medians of warm opens online unless a line says otherwise; "cold" is a new browser context, "restart" a browser relaunched on a profile with its caches on disk. Effort is a rough size: small is a day or less, medium a few days, large a week or more.

Item 1.1 is measured, as the A/B of the report. Everything else is a lead, with the number that points at it.

## 1. Rendering while an editor is open

### 1.1 Render on pointer moves over the canvas only

Moving the mouse over the panels renders the 3D view at 60 fps, because `watchPageActivity` (`packages/runtime/src/session/watchPageActivity.ts`) wakes the loop on every `pointermove` of the document and `idleDelay` keeps it awake for 2 s. That costs as much as orbiting: 38 to 66% of the GPU's 3D engine and about a third of a core in Chrome's GPU process, in voxel-map, voxel-model, scene, model and environment.

- Do: count `pointermove` only when its target is the canvas. Keep `pointerdown`, `wheel`, keys, drops and resizes page-wide.
- Measured: panels 60 → 0 renders/s, GPU 3D 38-65% → 0, GPU process CPU 28-33% → 3%, renderer CPU 21-26% → 6-7%. Orbit unchanged.
- Before merging: audit the hover handlers of the five editors. A hover that changes the 3D view (for example a hierarchy row that highlights its actor) must call `world.invalidate()` instead of relying on the page-wide wake.
- Effort: small change, small to medium audit.

### 1.2 Check the cost on a 2x display

Every number of the report was taken at a device pixel ratio of 1. The runtime caps it at 2, so on a 2x display the viewport draws four times the pixels. Orbiting already keeps the integrated GPU 58% busy in voxel-map and 66% in model at 1x.

- Do: run `steady/measure.ts` with a Playwright `deviceScaleFactor` of 2 before deciding anything else about GPU cost. If frames drop, an adaptive pixel ratio while the camera moves (`ThreeRenderer` already has an `adaptivePixelRatio` option) is the first lever.
- Effort: small for the measurement (a harness flag), medium for adaptive resolution in editors.

### 1.3 The GPU process works while the pointer rests on a canvas

Hovering a canvas without moving renders nothing, yet Chrome's GPU process uses about 6 points more CPU than with the pointer away (8-9% against 2.5%), in every 3D editor.

- Do: take a Chrome trace of the `hover` scenario and look at the GPU process (cursor updates, compositor frames from a CSS `:hover` style, an overlay redrawn by the runtime).
- Effort: small to find, unknown to fix.

## 2. Booting an editor

### 2.1 Start pipeline compiles earlier

The `compile` step, waiting for the first frame drawn with compiled pipelines, is the longest step of every 3D open: voxel-map 187 ms, voxel-model 179, environment 142, scene 134, model 170 on a warm open; 56 to 120 ms after a restart, when Chrome's shader cache on disk is warm. A voxel-map open compiles 20 shader modules with DXC on GPU process workers, and 4 on the GPU main thread for 30 to 46 ms. The census of 26 November found every compiled pipeline drawn, so the lever is when they compile, not how many.

- Do: create the editor's known materials (viewport passes, grid, gizmos) and call `renderer.compileAsync` on them as soon as the renderer exists (`editor.runtime:renderer` ends at about 108 ms), while the session and the mount run. Then the first frame finds most pipelines ready instead of starting them.
- Measure with `perf/probes/pipelineCensus.ts` (pipeline creation against `boot:compile`) and an A/B on `perf:open`, reading the `restart` phase too: it is what a returning user gets.
- Effort: medium per editor; start with voxel-map, which has the longest step.

### 2.2 Cut the main-thread work of the first frames

During a warm voxel-map open the main thread is busy for about 350 of 494 ms. The largest pieces, all in the boot window:

- `BlockAlphaModes.staleIn` scans every block's texture pixels for transparency (`coveredPixels` in `pixel-draw.renderer`): 28 ms. Cache the result per blockset image version, or compute it once in a worker when the image changes.
- The texture tab builds its pixel-art panels and canvases at boot (`TextureEditor.#reconcileTabs` → `PixelDrawPanel.addTexture`): 16 ms. Build it the first time the tab shows.
- Theme tokens read through `getComputedStyle` in `JollyField`, `PixelDrawPanel` and `Stats` force style recalculations: 17 ms. Read each token once per theme change in `@jolly-pixel/ui` and share it.

Together about 60 ms of a 350 ms busy main thread. The first frame stays one task of 90 to 150 ms in which three.js builds node materials; 2.1 moves part of that earlier.

- Effort: small to medium each; they are independent.

### 2.3 Find why offline voxel-map opens slower

Offline, voxel-map's warm open took 568 ms against 380 online over three runs, while the other editors stay within 30 ms of online. Over those runs, `host.boot:launch` started about 45 ms later, `host.session:dependency` (the blockset) took 68 ms against 13, and `compile` took 250 against 187. A later single profiled run showed the dependency at 17 ms and an idle main thread before `launch`, so the cause is not the shell's CPU.

- Do: trace an offline and an online open side by side (`perf/open/trace.ts --mode offline --warm`, then `--mode online`) and compare the frame's network and IndexedDB waits before `launch`.
- Effort: small to find.

### 2.4 Decide what `ready` means for model

Model reports `ready` before the glTF is parsed and shown: on a reload the main thread stays busy for about 250 ms after it (`GLTFLoader` and node material builds), and `settled` comes 230 to 290 ms after `ready`. The studio's tab spinner stops while the model is not there yet.

- Do: either wait for the first frame with the model before `ready`, or show a loading state in the viewport until it is drawn.
- Effort: small; a product choice.

## 3. Voxel-map's block library

The library now shows cached thumbnails, compiles its previews before capturing and draws on demand. A warm open reads nothing back; a cold open captures the visible cells once, one readback per cell.

### 3.1 One readback per batch

- Do: render every due cell into one target with a viewport per cell (clear the whole target once, since WebGPU `clear()` ignores the scissor), and read it back with one `mapAsync` instead of one per cell.
- Gain: fewer GPU copies and map callbacks on a cold open or after an atlas edit. It does not remove the wait behind the viewport's compile.
- Effort: medium; `CellCaptures` ordering and the lifted-block ghost need to follow.

## 4. Measuring

- `perf:open` warm phases (`reload`, `reopen`) run in Playwright contexts, which keep no shader cache, so their `compile` is about twice what a returning user sees. Read `restart` for that user, and keep A/B on both.
- The harness now records renderer, GPU process and browser CPU and the GPU 3D engine (Windows). Add a `--scale 2` flag to `perf:open` and `steady/measure.ts` for item 1.2.
- `perf/probes/libraryPaint.ts` gives the library's timeline (canvas created, captures by frame, readback waits, drawn pixels per cell).

## Suggested order

1. 1.1, after the hover audit: the largest saving of the report, on every 3D editor, for a small change.
2. 2.1 on voxel-map: the longest boot step, measured with the census probe.
3. 2.2's items one by one, each small.
4. 1.2's measurement at 2x, before any other GPU work.
