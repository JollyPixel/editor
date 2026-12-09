# Three.js editors: what could be done, 9 December 2026

The measurements behind each item are in [Three.js editors, 9 December 2026](./three-editors-2026-12-09.md). Times are medians of warm opens online unless a line says otherwise; "cold" is a new browser context, "restart" a browser relaunched on a profile with its caches on disk. Effort is a rough size: small is a day or less, medium a few days, large a week or more.

Items 1.1 (the A/B of the report), 1.2 and 1.3 are measured. Everything else is a lead, with the number that points at it.

## 1. Rendering while an editor is open

### 1.1 Render on pointer moves over the canvas only

Moving the mouse over the panels renders the 3D view at 60 fps, because `watchPageActivity` (`packages/runtime/src/session/watchPageActivity.ts`) wakes the loop on every `pointermove` of the document and `idleDelay` keeps it awake for 2 s. That costs as much as orbiting: 38 to 66% of the GPU's 3D engine and about a third of a core in Chrome's GPU process, in voxel-map, voxel-model, scene, model and environment.

- Do: count `pointermove` only when its target is the canvas. Keep `pointerdown`, `wheel`, keys, drops and resizes page-wide.
- Measured: panels 60 → 0 renders/s, GPU 3D 38-65% → 0, GPU process CPU 28-33% → 3%, renderer CPU 21-26% → 6-7%. Orbit unchanged.
- Before merging: audit the hover handlers of the five editors. A hover that changes the 3D view (for example a hierarchy row that highlights its actor) must call `world.invalidate()` instead of relying on the page-wide wake.
- Effort: small change, small to medium audit.
- Decision: parked. Short bursts of rendering after activity are accepted: `idleDelay` keeps the loop awake on purpose, as sleeping too soon gave a bad experience. Several people can work in the same editor, so the renderer must not pause while others work.

### 1.2 The cost on a 2x display

Measured with `steady/measure.ts --scale 2` against `--scale 1`, 3 rounds of 6 s per scenario, offline, on `517893a76`. The pixel ratio is emulated by Playwright in the same 1600 x 900 window, so the viewport canvas draws four times the pixels (2392 x 1636 for voxel-map) but the desktop compositor still presents a 1x window. Medians while orbiting:

| editor | scale | renders/s | worst frame ms | renderer CPU % | GPU process CPU % | GPU 3D % |
| --- | --- | --- | --- | --- | --- | --- |
| voxel-map | 1x | 60.1 | 17 | 23.8 | 24.9 | 48.5 |
| voxel-map | 2x | 56.1 | 34 | 21.9 | 25.6 | 76.0 |
| voxel-model | 1x | 60.1 | 18 | 21.5 | 24.6 | 33.3 |
| voxel-model | 2x | 60.1 | 17 | 18.5 | 22.5 | 70.3 |
| scene | 1x | 60.1 | 18 | 19.4 | 24.8 | 31.5 |
| scene | 2x | 60.1 | 17 | 18.4 | 22.0 | 71.5 |
| model | 1x | 60.1 | 17 | 21.1 | 24.7 | 55.7 |
| model | 2x | 57.1 | 34 | 24.1 | 26.2 | 73.6 |
| environment | 1x | 60.1 | 18 | 19.0 | 25.0 | 42.6 |
| environment | 2x | 57.8 | 34 | 21.8 | 27.2 | 70.1 |

- At 2x, voxel-map, model and environment miss 2 to 4 frames a second while orbiting, in every round: the worst frame takes two or three vsyncs (34 to 49 ms). voxel-model and scene hold 60.
- The cost is on the GPU. The 3D engine goes from 31-56% to 70-78% busy, while the CPU of the renderer and GPU processes stays within 3 points of 1x: the frame is GPU-bound at 2x on this integrated GPU.
- An idle editor costs the same at 2x as at 1x (`away` and `hover`: renderer 5%, GPU process 2%, GPU 3D 0).
- Do: an adaptive pixel ratio while the camera moves (`ThreeRenderer` already has an `adaptivePixelRatio` option), in voxel-map, model and environment first. It lowers the cost of each frame without rendering less often, so the view keeps following the other people in the room.
- Effort: medium.

### 1.3 The GPU process while the pointer rests on a canvas

Resolved: there is no such cost. The 6 points came from the harness. `ProcessUsage` read the CPU times, then waited about a second for the first GPU counter sample, and started its clock after that wait. In `hover`, that second held the end of the 2 s `idleDelay` that the pointer's arrival had woken. The renders were not counted, because frame pacing started later. With the CPU snapshot taken after the wait (fixed in `@jolly-pixel/cdp`), `hover` costs what `away` costs in every 3D editor: renderer 4.6-5.7%, GPU process 2.0-2.3%. A Chrome trace of both scenarios had already shown the same work on every thread.

The same skew inflated every CPU column of the report by about a second over 6 s. The orbit figures above are measured with the fix. The `panels` A/B compared control and flag under the same skew, so its conclusion holds.

## 2. Booting an editor

### 2.1 Keep the studio's 3D previews across shell reloads

After a shell reload, the studio's 3D preview of the opened model (`AssetRenderer`) parses the glTF a second time and renders it for about 55 ms, on the main thread the editor is still using. `AssetPreviewCache` keeps those previews in memory only.

- Do: keep rendered previews in IndexedDB, keyed by asset and revision, as voxel-map's block thumbnails are, or render them only once the opened editor has settled.
- Effort: small to medium.

## 3. Voxel-map's block library

A cold open, or an atlas edit, captures the visible cells with one readback per cell.

### 3.1 One readback per batch

- Do: render every due cell into one target with a viewport per cell (clear the whole target once, since WebGPU `clear()` ignores the scissor), and read it back with one `mapAsync` instead of one per cell.
- Gain: fewer GPU copies and map callbacks on a cold open or after an atlas edit. It does not remove the wait behind the viewport's compile.
- Effort: medium; `CellCaptures` ordering and the lifted-block ghost need to follow.

## 4. Measuring

- `perf:open` warm phases (`reload`, `reopen`) run in Playwright contexts, which keep no shader cache, so their `compile` is about twice what a returning user sees. Read `restart` for that user, and keep A/B on both.
- `--scale 2` sets the device pixel ratio of `perf:open` and `steady/measure.ts`; `steady/measure.ts --trace <dir>` records a Chrome trace per scenario.
- `perf/probes/libraryPaint.ts` gives the library's timeline (canvas created, captures by frame, readback waits, drawn pixels per cell).

## Suggested order

1. 1.2's adaptive pixel ratio while the camera moves, in voxel-map, model and environment: the only measured case where an editor drops frames.
2. 2.1's preview cache in the studio shell.

1.1 is parked and 1.3 needs no work.
