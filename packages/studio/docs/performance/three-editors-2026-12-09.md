# Three.js editors, 9 December 2026

What it costs to open the six editors that draw with three.js (voxel-map, voxel-model, scene, model, environment, pixel-art), where a cold and a warm open spend their time, and how much CPU and GPU an open editor uses. Measured on `83fa12891` with the tools of [Benchmarking editor opens](./benchmarking.md).

## Summary

- An idle editor costs almost nothing: no editor renders while the pointer is away or resting on the canvas, and the GPU's 3D engine stays at 0%.
- Moving the pointer over the panels, without touching the canvas, renders the 3D view at 60 fps. That costs as much as orbiting the camera: 38 to 66% of the integrated GPU's 3D engine and about a third of a CPU core in Chrome's GPU process. Counting pointer moves only over the canvas brings it to zero (A/B below).
- A warm open (shell reloaded) takes 257 to 389 ms for the 3D editors, a cold open 402 to 554 ms, and the first open after a browser restart 322 to 485 ms.
- Waiting for the first frame drawn with compiled pipelines (the `compile` step) is the largest step of every 3D open: 129 to 223 ms on a warm or cold open, 56 to 120 ms after a restart, when Chrome's shader cache on disk is warm.
- A cold open starts running editor code about 60 ms later than a warm one (downloading and compiling the editor's scripts). The rest of the gap comes from a slower main thread during boot.
- Offline, voxel-map opens about 190 ms slower than online on a warm open: its blockset dependency takes 68 ms to load instead of 13, and `compile` takes 250 ms instead of 187.

## Measurement setup

- Windows 11 Pro 26300, Intel Core Ultra 9 285HX laptop with 32 GB, integrated Intel Graphics (Xe-LPG) only. The WebGPU adapter took 124 ms in a fresh browser before the runs and 120 ms after, so the machine stayed in its fast state.
- Playwright 1.65.0 with Chromium, headed, 1600 x 900 window at a device pixel ratio of 1. WebGPU runs through Dawn on Direct3D 12.
- Node.js 24.18, studio built with source maps and served by `perf/serve/build.ts` (in-memory back-end, socket compression off).
- Opens: `perf:open`, 3 runs of every phase, online and offline. Open editors: `steady/measure.ts`, 3 rounds of 6 s per scenario, offline.
- The harness now records the CPU time of Chrome's renderer, GPU and browser processes (`SystemInfo.getProcessInfo`) and, on Windows, the GPU engine time of Chrome's GPU process (`\GPU Engine(*)\Running Time`). CPU is given as a percentage of one core, GPU as the share of time the 3D engine was busy. The desktop compositor's own GPU time is not counted.

## Opening an editor

Median `ready` in ms after the double-click, online; `settled` in brackets when it differs:

| editor | first | cold | reload | reopen | restart |
| --- | --- | --- | --- | --- | --- |
| voxel-map | 629 | 552 | 380 | 432 | 462 |
| voxel-model | 634 | 551 | 372 (420) | 377 | 438 |
| scene | 441 | 421 | 272 | 309 | 354 |
| model | 518 | 554 | 389 (678) | 408 | 485 |
| environment | 433 | 402 | 257 | 278 | 322 |
| pixel-art | 212 (294) | 208 (215) | 127 | 133 | 195 (196) |

`first` pays the browser's own first-use costs (WebGPU adapter, Chrome's raster shaders). `restart` is the returning user: a browser relaunched on a profile that opened the editor before, with its HTTP, V8 and GPU shader caches on disk. Offline is within 30 ms of online except for voxel-map (568 against 380 ms on reload, 555 against 432 on reopen) and model's `settled`.

pixel-art draws its canvases in 2D and uses the GPU for 1% at most, so the rest of this report is about the other five.

### Where a 3D open spends its time

Boot steps of a voxel-map open, online, median ms after the click (steps overlap; read start and end):

| step | cold | reload | restart |
| --- | --- | --- | --- |
| `editor.runtime:catalog` (first editor code) | 124 to 129 | 65 to 69 | 116 to 121 |
| `editor.runtime:renderer` | 131 to 186 | 70 to 108 | 123 to 161 |
| `host.boot:session` | 167 to 216 | 83 to 109 | |
| `editor:scene` (first frame) | 228 to 280 | 120 to 147 | |
| `host.boot:ready` | 326 | 184 | |
| `editor:metrics` (Performance pane) | 281 to 451 | 148 to 257 | |
| `host.boot:compile` | 346 to 545 | 197 to 395 | 347 to 462 |

Duration of the `compile` step, online, in ms:

| editor | first | cold | reload | reopen | restart |
| --- | --- | --- | --- | --- | --- |
| voxel-map | 281 | 201 | 187 | 223 | 120 |
| voxel-model | 227 | 191 | 179 | 181 | 97 |
| scene | 153 | 142 | 134 | 129 | 56 |
| model | 148 | 147 | 170 | 171 | 83 |
| environment | 191 | 183 | 142 | 145 | 110 |

Chrome traces of each open show where that time goes:

- Every open in a Playwright context compiles its WGSL again: 20 shader modules for voxel-map (about 210 ms of DXC compiles on worker threads, plus 4 on the GPU process main thread for 30 to 46 ms), 26 plus 18 for model with the ToyCar loaded (540 ms on workers, 90 ms on the GPU main thread). Playwright contexts keep no shader cache across a reload; the `restart` column, where the cache lives on disk, is what a returning user sees, and its `compile` is half as long.
- In a fresh browser, Chrome also links about 40 ANGLE programs for its own raster shaders (`Program::MainLinkLoadEvent::wait`, 142 ms in the scene trace, 252 ms in voxel-map's). That is a once-per-browser cost.
- On the renderer main thread, the first editor frame is one task of 90 to 150 ms (three.js builds its node materials, the editor draws its panels), and each frame during `compile` takes 30 to 55 ms.
- A CPU profile of a warm voxel-map open finds the main thread busy for about 350 of its 494 ms, spread out: three.js 36 ms, Lit and `@jolly-pixel/ui` about 40 ms, `BlockAlphaModes` scanning the blockset's transparency through `coveredPixels` 12 ms, theme-token reads forcing a style recalc (`getPropertyValue` from `resolveThemeToken` in `JollyField`, `PixelDrawPanel` and `Stats`) 17 ms. No single change removes much of it.
- `editor:metrics` runs 100 to 170 ms, but its own work is under 1 ms (`mountPanel` in the profile): the step waits behind the frames of the boot.
- After `ready`, model keeps the main thread busy for about 250 ms on a warm open: `GLTFLoader` and three.js node builds for the model, as `ready` does not wait for the model to show.

## An open editor

Medians of three rounds, offline, 6 s per scenario. `renders/s` counts WebGPU frames of the editor.

The CPU columns of this report are too high. `ProcessUsage` counted about a second of CPU before its window started, so the CPU of a 6 s scenario is over-counted by about a sixth, and `hover` also carries the end of the render burst woken by the pointer's arrival. [Recommendation 1.3](./three-editors-2026-12-09-recommendations.md) has the fix and corrected figures. `renders/s` and `GPU 3D %` are not affected.

| editor | scenario | renders/s | renderer CPU % | GPU process CPU % | GPU 3D % |
| --- | --- | --- | --- | --- | --- |
| voxel-map | away | 0 | 7.1 | 2.7 | 0 |
| voxel-map | hover | 0 | 10.3 | 8.6 | 0 |
| voxel-map | orbit | 60 | 27.4 | 30.3 | 57.9 |
| voxel-map | panels | 60 | 22.9 | 34.0 | 57.3 |
| voxel-model | away | 0 | 6.2 | 2.6 | 0 |
| voxel-model | orbit | 60 | 27.4 | 34.8 | 40.2 |
| voxel-model | panels | 60 | 25.5 | 37.9 | 41.1 |
| scene | away | 0 | 5.6 | 2.5 | 0 |
| scene | orbit | 60 | 25.9 | 34.3 | 37.8 |
| scene | panels | 60 | 21.0 | 35.5 | 38.3 |
| model | away | 0 | 6.3 | 2.6 | 0 |
| model | orbit | 60 | 21.6 | 29.3 | 65.9 |
| model | panels | 60 | 18.2 | 28.0 | 66.2 |
| environment | away | 0 | 5.8 | 2.6 | 0 |
| environment | orbit | 60 | 22.7 | 30.9 | 50.6 |
| environment | panels | 60 | 20.9 | 33.6 | 49.9 |
| pixel-art | orbit | 0 | 8.4 | 8.1 | 6.4 |
| pixel-art | panels | 0 | 6.5 | 2.4 | 0 |

- Rendering at 60 fps costs Chrome's GPU process more CPU (28 to 38% of a core) than the editor's own renderer process (18 to 27%): Dawn validates and encodes every frame's commands there.
- At a device pixel ratio of 1, the 3D engine is 38 to 66% busy at 60 fps. The runtime caps the pixel ratio at 2. Measured at 2x, voxel-map, model and environment drop to 56-58 renders/s while orbiting ([recommendation 1.2](./three-editors-2026-12-09-recommendations.md)).
- Hovering the canvas without moving renders nothing. Its 6 extra points of GPU process CPU over `away` were a measurement artifact, since fixed: at rest, `hover` costs what `away` costs.

### The pointer over the panels

With render on demand, `watchPageActivity` (`packages/runtime/src/session/watchPageActivity.ts`) wakes the loop on every `pointermove` of the editor's document, and the loop then stays awake for `idleDelay` (2 s). The `panels` scenario nudges the pointer every 400 ms over a part of the frame with no canvas, so the 3D view never sleeps.

The variant `bench:canvas-pointermove` ([patch](./three-editors-2026-12-09.patch)) counts a `pointermove` only when its target is the canvas; every other event still wakes the loop. Four interleaved runs (control, flag, flag, control), medians:

| editor | scenario | variant | renders/s | renderer CPU % | GPU process CPU % | GPU 3D % |
| --- | --- | --- | --- | --- | --- | --- |
| voxel-map | panels | control | 60 | 25.9 | 32.8 | 58.1 |
| voxel-map | panels | flag | 0 | 7.3 | 3.5 | 0.3 |
| scene | panels | control | 60 | 22.4 | 32.1 | 37.9 |
| scene | panels | flag | 0 | 6.0 | 2.8 | 0 |
| model | panels | control | 60 | 21.4 | 28.1 | 65.2 |
| model | panels | flag | 0 | 6.6 | 2.7 | 0 |
| voxel-map | orbit | control | 60 | 26.0 | 31.2 | 57.0 |
| voxel-map | orbit | flag | 60 | 27.2 | 30.9 | 57.1 |

Orbiting is unchanged in all three editors. The risk is correctness, not cost: a panel that changes the 3D view on hover alone (a hierarchy row that highlights its actor, for example) and relies on the page-wide wake instead of invalidating the world would show a stale view until the next click or key.

## Recommendations

[What could be done](./three-editors-2026-12-09-recommendations.md) groups every lead by subject (rendering while open, booting, voxel-map's block library, measuring), with a suggested order. In short:

1. Wake the render loop on pointer moves over the canvas only. It removes the full-rate rendering, and up to two thirds of the GPU, while someone works in the panels. First check that every hover effect that changes the 3D view invalidates the world. Effort: small change in `watchPageActivity`, plus an audit of hover handlers in the five 3D editors.
2. Shorten `compile` by starting pipeline compiles before the first frame waits for them. It is the largest step of every open and is mostly GPU-process time, so main-thread work cannot hide it. The census of 26 November found every compiled pipeline drawn, so compiling fewer pipelines is not an option. Starting them during session and mount is still unmeasured.
3. Make voxel-map's offline blockset load as fast as online: 68 against 13 ms for `host.session:dependency`, and a longer `compile` behind it. Not yet profiled.
4. Read theme tokens once per boot instead of once per field and panel, and cache `BlockAlphaModes` transparency per blockset image: together about 30 ms of a warm voxel-map open's main thread.
5. ~~Find why the GPU process spends 6 points more CPU while the pointer rests on a canvas that does not render.~~ A measurement artifact, fixed in the harness.

## Files

- [`three-editors-2026-12-09.patch`](./three-editors-2026-12-09.patch) adds the `bench:canvas-pointermove` flag to `watchPageActivity`. It is measurement scaffolding and applies to `83fa12891`; rebuild `@jolly-pixel/runtime` and the studio shell after applying it.
- [`perf/probes/libraryPaint.ts`](../../perf/probes/libraryPaint.ts) times voxel-map's block library paints.
- The raw results stay in the gitignored `perf-results/`: `open-2026-12-09.json`, `steady-2026-12-09.json`, `ab-panels-2026-12-09/`, `traces-2026-12-09/` and `profiles-2026-12-09/`.
