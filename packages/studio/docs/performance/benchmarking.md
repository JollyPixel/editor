# Benchmarking editor opens

How to measure what it costs to open an editor from the studio, what an open editor costs while it sits there, and how to A/B a change against either. The tools live in `packages/studio/perf/`, on top of the CDP recorder, page scripts and profile readers of `@jolly-pixel/cdp`, starting with [`perf/open/measure.ts`](../../perf/open/measure.ts); the latest results are in [Three.js editors, 9 December 2026](./three-editors-2026-12-09.md).

## What is measured

One measurement is one double-click on an asset row, timed until the editor frame settles. Every time is relative to the `dblclick` event in the shell:

- `ready`: the frame's `<html data-editor-state>` turns `ready`, the state the tab spinner waits for.
- `settled`: the end of the last long animation frame (over 50 ms) in the 4 s after `ready`. An editor can report `ready` and keep the main thread busy for another second; `settled` is when it stops.
- `busy before ready` and `busy after ready`: the summed duration of long animation frames on either side of `ready`. Same-origin frames share the shell's main thread, so the shell's observer sees the frames' work too.
- Boot steps: every `logger.step()` of `host.boot`, `host.session`, `editor.runtime` and the editor, read from the `<namespace>:<step>` User Timing measures the step records in the frame. No debug flag is needed. Steps run concurrently, so their durations overlap; read the `start` and `end` columns, not the sum.
- Transfer: the frame's Resource Timing entries (requests, transfer and decoded bytes) and the WebSocket bytes received after the click.
- Processes: the CPU time of Chrome's renderer, GPU and browser processes over the open and its settle time, as a percentage of one core, and on Windows how busy the GPU's 3D engine was for Chrome's GPU process (`ProcessUsage` of `@jolly-pixel/cdp`). `perf:summary` adds the `renderer CPU %`, `GPU process CPU %`, `browser CPU %`, `GPU 3D %` and `GPU all engines %` columns, the same as `perf:steady`. The shell and its same-origin editor frames share one renderer process. A `restart` open runs in a persistent context, which has no handle on its processes, and records none.

The page probe ([`perf/studio/pageProbe.ts`](../../perf/studio/pageProbe.ts)) is an init script, so it runs in the shell and in every editor frame before their own code. An open whose shell recorded no `dblclick`, or whose frame never reported `ready`, fails and is left out of the results instead of counting as 0 ms.

## Phases

Each phase changes which caches are warm:

| Phase | Browser process, GPU process | HTTP cache, storage | Page |
|---|---|---|---|
| `first` | fresh launch | empty | new shell |
| `cold` | warm (a `first` ran before) | empty, new context | new shell |
| `reload` | warm | warm | shell reloaded, editor never opened in it |
| `reopen` | warm | warm | same shell, tab closed and opened again |
| `restart` | fresh launch | warm, on disk | new shell in a restarted browser |

`restart` is a returning user: a persistent profile opens the editor once, the browser closes, and the open after the relaunch is measured. It is the only phase that keeps the disk caches (HTTP, V8 code cache, GPU shader cache) across a browser launch; the other phases run in Playwright contexts, which keep their caches in memory. The profiles live in `<tmp>/jolly-pixel-perf/<label>-<mode>-<editor>` and are reused by later runs, which open the editor again before the measured restart anyway. `--memory` does not support `restart`.

`first` includes one-off browser costs: the first WebGPU adapter in a fresh browser takes over a second, the first `AudioContext` a few hundred milliseconds. Users who already run Chrome pay them less often; read `cold` and `reload` for the cost of the studio itself.

Server rooms stay open for `roomGraceMs` (5 min) after the last peer leaves, so only the first open after a server start replays a room. Restart the server to measure a cold room.

The seed project has no scene, sound, model, script, environment or image. Before the first scene, script or environment open, the harness creates `New scene.scene.json`, `New script.ts` or `New environment.environment.json` from the New asset menu; before the first model open, it drops `packages/backend.three/examples/public/models/ToyCar.glb` (5.4 MB) on the Asset Browser; before the first texture open, it drops `packages/voxel-renderer/docs/images/shapes.jpg` (63 KB), as a dropped PNG becomes a pixel-art asset instead; before the first sound open, it drops `packages/editors/sound/assets/sounds/chime.ogg` on the Asset Browser. That path is gitignored: the sound dev server seeds a generated chime of about 1.6 s there, and a longer file put at the same path measures a longer decode. Online, the asset stays on the server for the next accounts; offline, every new context creates it again.

The script editor opens several kinds of file, so it has more targets than one per editor. `script` is the `New script.ts` template and `shader` the `New shader.tsl.ts` template, both from the New asset menu. The others are dropped files that [`perf/studio/fixtures.ts`](../../perf/studio/fixtures.ts) builds from the repository at run time, so they only change when the sources they copy change: `script-ts-l` (`typed.ts`, 100 KB of `editors/script`, `assets/script` and `scripting` sources), `script-js-l` (`plain.js`, the same sources with their types stripped), `text-md` (`notes.md`, 20 KB of package READMEs and docs), `text-md-l` (`guide.md`, 100 KB of the same) and `text-json-l` (`data.json`, 100 KB of workspace `package.json` files).

## Running the matrix

Build every workspace and the studio shell, then serve the build with the in-memory back-end and accounts of `dev:e2e` on port 3004:

```bash
$ pnpm run build
$ cd packages/studio
$ pnpm exec vite build --sourcemap
$ node perf/serve/build.ts
```

Do not measure against `dev:e2e`: it serves every editor page from source through Vite, so a scene open makes about 250 requests for unbundled modules (24 MB decoded) instead of 75 to 82. `serve/build.ts` takes `--port` and `--shell` (another built `dist`), to serve a second variant next to the first. It leaves socket compression off, as the dev server does; `--compression` turns it on, as the hosted studio has it.

In a second terminal:

```bash
$ cd packages/studio
$ pnpm run perf:open --runs 6 --out perf-results/baseline.json
$ pnpm run perf:summary perf-results/baseline.json
$ pnpm run perf:summary perf-results/baseline.json --steps --phase reload
```

`perf:open` options:

- `--editors voxel-map,voxel-model,pixel-art,scene,sound,model,script,environment,texture` and `--modes online,offline`: what to open. The script editor's other targets (`shader`, `script-ts-l`, `script-js-l`, `text-md`, `text-md-l`, `text-json-l`) are listed by name too. Online registers a new account per context; offline opens `/?offline`.
- `--phases reopen,reload,cold,restart`: the phases measured after `first`, which always runs.
- `--runs 6`: repetitions. Each run shuffles modes and editors and launches a new browser per editor. A measurement's `run` is its repetition, and profile files end with it.
- `--label`: tags every measurement, for summaries that mix files.
- `--storage '{"key":"value"}'`: `localStorage` entries written before any page script runs.
- `--prefetch`: lets the shell download the editors' files ahead of the open. Without it, the harness turns the studio's "Prefetch editors" preference off: on the new account online, in `localStorage` offline.
- `--prewarm`: the shell requests a WebGPU adapter as soon as it loads.
- `--cpu 4`: CDP CPU throttling.
- `--scale 2`: the device pixel ratio of every page (default 1). Playwright emulates it, so a canvas draws `--scale` squared times the pixels in the same 1600 x 900 window; the screen does not need that ratio.
- `--network fast-4g`: CDP network throttling with the DevTools presets, `fast-4g` (9 Mbit/s, 165 ms) or `slow-4g` (1.6 Mbit/s, 563 ms), both at 90% of the nominal throughput. It starts after the shell's first load, so the shell's own load does not dominate the run; a `reload` reloads the shell throttled. On localhost, transfer size barely shows in `ready`; use it to measure what bytes cost. It delivers a large uncompressed WebSocket frame about ten times slower than the preset's throughput, so it cannot compare compressed and uncompressed frames; use the throttling proxy below for that.
- `--profile <dir>`: records a V8 CPU profile of each open.
- `--memory <dir>`: samples every allocation of each open, collected objects included, into a `.heapprofile`, and records a light trace for garbage collection on the renderer main thread. Each measurement gets `memory.allocatedMB`, `memory.minorGc` and `memory.majorGc` (count and ms; major includes incremental marking steps), and `perf:summary` adds their columns. The recording slows the open, so compare memory runs with memory runs only.
- `--headless`: avoid it. Headless Chromium renders with SwiftShader, which makes WebGPU and WebGL costs meaningless.

The browser window must stay visible: a hidden or minimized window stops `requestAnimationFrame`, and the editors never reach their first frame.

Results files carry a `kind`: `open` for `perf:open` and `perf:ab`, `steady` for `steady/measure.ts`. `perf:summary` reads `open` files only. Given a folder, it skips the files of another kind; given a file of another kind, or a file written before `kind` existed, it stops with an error. Add `"kind": "open"` to an older `perf:open` file to summarize it again.

## A/B protocol

Laptop speed drifts with power and thermal state, so never compare two runs taken at different times. Compare variants inside one interleaved run:

```bash
$ pnpm run perf:ab --plan perf-results/plan.json --rounds 4 --out perf-results/ab.json
$ pnpm run perf:summary perf-results/ab.json --control control
```

[`perf/open/ab.ts`](../../perf/open/ab.ts) runs one round of every variant, then the next round in reverse order, so a slow period hits every variant alike. A measurement's `run` is its round, and profile files end with it. Every measurement of the run goes to the one `--out` file, written after each open. `--headless`, `--cpu`, `--network`, `--settle`, `--profile` and `--memory` mean the same as for `perf:open`. `--control` prints each median with its difference to the control. With five rounds, treat differences under about 50 ms on `ready` as noise, and read the p90 column too: a stall that hits only some opens moves the p90 and not the median.

Drift between runs can be large: in October 2026 the same warm open went from about 870 to 350 ms over one evening. Run `perf/probes/firstUse.ts` before and after a session; if its numbers moved, report each A/B with the state it ran in and do not compare absolute times across runs.

A plan file lists the `editors`, `modes` and follow-up `phases` as arrays, plus its `variants`. It is validated before the first browser starts. A variant has a `label` and any of:

- `storage`: `localStorage` entries: the `bench:*` flags of an experiment patch, and offline the editor preferences, such as `jolly-pixel:preferences:voxel-model` for glow and environment.
- `prefetch`: the shell downloads the editors ahead of the open, as `--prefetch` does.
- `prewarm`: shell-side WebGPU warm-up.
- `base`: another studio URL, to compare two servers.

### Testing a code change

Put the change behind a `localStorage` flag that defaults to off, so control and variant run the same bundle. Apply the patch to the main checkout, rebuild the changed workspaces and the studio shell, serve it, run `perf:ab`, then `git apply -R` the patch:

```bash
$ git apply packages/studio/docs/performance/three-editors-2026-12-09.patch
$ pnpm run build
$ cd packages/studio
$ pnpm exec vite build --sourcemap
$ node perf/serve/build.ts
```

A server-side change can read a flag or an environment variable instead, with a second server on another port and a variant whose `base` points at it. Socket compression already has one:

```bash
$ node perf/serve/build.ts --port 3014 --compression
```

To compare two commits, build the other commit's shell in a worktree and serve it with `--shell`. On Windows keep the worktree path short, as deep scratch paths exceed `MAX_PATH` during the build.

[`three-editors-2026-12-09.patch`](./three-editors-2026-12-09.patch) holds the experiments of the [9 December report](./three-editors-2026-12-09.md). It is measurement scaffolding, not a fix to merge, and applies to `83fa12891`.

Do not build or run tests while a measurement runs.

### Throttled links

[`perf/serve/throttle.ts`](../../perf/serve/throttle.ts) is a TCP proxy that delays every byte, HTTP and WebSocket alike, as one link of `--mbps` (default 8.1) and `--rtt` milliseconds (default 165, the `fast-4g` figures). Put one in front of each server and point the variant's `base` at the proxy:

```bash
$ node perf/serve/throttle.ts --listen 3024 --target 3004
```

Unlike `--network`, it treats compressed and uncompressed frames alike. It throttles from the first request, so `first` and `cold` include the shell and editor downloads; read `reopen` and `reload` for room timings.

Seed each server before a throttled run, by one round of an unthrottled variant against it: the first model or sound open on a server uploads its asset, and through the proxy that upload alone can exceed the harness's 30 s timeout.

## Opening the shell

[`perf/boot/measure.ts`](../../perf/boot/measure.ts) times the shell's own load, before any editor opens. It runs on the same build and server as `perf:open`:

```bash
$ pnpm run perf:boot --rounds 8 --variants baseline=http://localhost:3005/,change=http://localhost:3004/
```

An init script polls the shell on every animation frame and records, from navigation start, when each part first shows: `header` (the header actions), `home` (the Home tab), `play` (the Play button, disabled or not), `kinds` (the kind filter's buttons) and `tree` (the first asset row). The seed project has no default scene, so `play` only shows while the shell loads, then hides.

Options: `--modes online,offline`, `--rounds 5`, `--variants label=url,...` (rounds alternate their order), `--reload` (measures a second load in the same context, with warm caches and a seeded offline project) and `--headless`. A boot that never shows its header, Home tab and tree within 30 s is logged and left out. On localhost the requests the shell makes before its tree take about a millisecond; put a [throttling proxy](#throttled-links) in front of each server to see what they cost.

## Editing a file

[`perf/edit/measure.ts`](../../perf/edit/measure.ts) measures what typing costs in the script editor, once the editor has opened and settled. It runs on the same build and server as `perf:open`:

```bash
$ node perf/edit/measure.ts --rounds 3 --out perf-results/edit.json
$ node perf/edit/measure.ts --plan docs/performance/script-editor-2026-11-11.json --rounds 3 --control control
$ node perf/edit/summarize.ts perf-results/edit.json --control control
```

Each editor of a round gets a new browser. The caret goes to the end of the line in the middle of the file, then these scenarios run in order on the same document:

- `type`: Enter, then `--keys` characters of a code comment at 35 ms intervals.
- `enter`: `--keys` presses of Enter, 60 ms apart. Enter goes through the editor's own key handling (auto-indent), not the textarea's.
- `paste`: five pastes of the file's first 4 KB, 400 ms apart. A paste is one `insertFromPaste` input event, the way Ctrl+V delivers it; Playwright's `insertText` would fire one event per line.
- `undo`: `--keys` presses of Ctrl+Z. History groups typing, so most presses of a 60-key run undo nothing; read the p95 and max columns.
- `caret`: `--keys` presses of the down arrow.
- `scroll`: `--keys` mouse wheel steps of 240 px over the code.

A scenario's latency is the time from each input event's `timeStamp` to a task queued after the next animation frame, so it covers the handlers, the render and the paint that the key caused (`startInputLatency` of `@jolly-pixel/cdp`, installed in the editor frame). The summary gives the p50, p95 and max of those latencies, how many went over 50 ms, main-thread, script, layout and style time per input from the CDP metrics, long animation frames, and WebSocket bytes sent. Every User Timing measure the page records during a scenario is totalled in a second table, so an experiment patch can wrap the costs it wants to see in `performance.measure`. Online, the harness puts the original text back at the end, so later rounds start from the same document.

Options: `--editors` (default every script editor target), `--modes` (default `offline`), `--scenarios`, `--keys 60`, `--rounds 3`, `--cpu`, `--profile <dir>` (a V8 CPU profile per scenario, read with `analyze/profile.ts`), `--memory <dir>` (heap profile and GC per scenario, adds MB and GC columns), `--trace <dir>` (a Chrome trace per scenario, with the categories of [Chrome traces](#chrome-traces); `Layout` events carry `dirtyObjects` and `totalObjects`; not with `--memory`, which traces GC through the same browser), `--label`, `--storage` and `--base` for a one-variant run, or `--plan` for an A/B. An edit plan lists `editors`, `modes`, `scenarios` and `variants`; a variant has a `label`, `storage` and `base`. Rounds alternate the variant order, as `perf:ab` does.

`packages/editors/script/bench/keystroke.bench.ts` times the same per-keystroke work in Node for 12 and 100 KB of TypeScript, Markdown and JSON: highlighting, line splitting, `TextEdit.between` and `marked`. Run it with `node bench/keystroke.bench.ts` from the script editor's folder.

## Finding where the time goes

### CPU profiles

The studio build of [Running the matrix](#running-the-matrix) has source maps, so profiles resolve to source files and packages. The studio serves the editor pages it builds from `/assets/`, and the profile reader resolves those through the studio's own maps. [`analyze/bundle.ts`](#bundles) reads each editor's own build instead:

```bash
$ cd packages/editors
$ for editor in voxel-map voxel-model pixel-art scene sound model script environment texture; do (cd $editor && pnpm exec vite build --sourcemap); done
```

Record and read a profile:

```bash
$ pnpm run perf:open --runs 1 --modes online --phases reload --profile perf-results/profiles
$ node perf/analyze/profile.ts perf-results/profiles/<file>.cpuprofile --top 30
$ node perf/analyze/profile.ts <file> --stacks "getContext|setSize" --depth 12
$ node perf/analyze/profile.ts <file> --from 100 --until 700
$ node perf/analyze/profile.ts <file> --inclusive "createControls|createRoomEnvironment"
```

It prints self time by package, file and function. `--stacks` prints the callers of matching functions; `--inclusive` prints the total time spent under each matching function, its callees included; `--from`/`--until` keep the samples of one window, in milliseconds from the start of the profile (just before the click). A native call that waits on the GPU process, such as `getContext`, `setSize` or a WebGL `getParameter`, shows as self time of the JavaScript function that made it.

The same script reads the `.heapprofile` files of `--memory`, `steady/measure.ts` and `serve/profile.ts --heap`, and then prints allocated bytes instead of time. `--from`/`--until` do not apply to them.

### An open editor

```bash
$ node perf/steady/measure.ts --mode online --rounds 3 --seconds 5
$ node perf/steady/measure.ts --editors voxel-model --storage '{"bench:no-environment":"1"}'
```

Opens each editor in a new browser, waits as long as `perf:open` settles, then measures four scenarios of `--seconds` each: `away` (pointer off the canvas), `hover` (pointer resting at the center of the largest canvas of the frame), `orbit` (middle-button drag in circles) and `panels` (pointer nudged every 400 ms over a corner of the frame that has no canvas). Each scenario records main-thread and script time from the CDP `Performance` metrics, allocations with collected objects, garbage collection, and `requestAnimationFrame` pacing in the frame. It also counts the frame's WebGPU renders (`getCurrentTexture` calls): `wakes` is the number of renders that came more than 100 ms after the previous one, and `idle %` is the share of the scenario spent in those gaps. The same process columns as an open's give the CPU of the renderer, GPU and browser processes and the GPU 3D engine's busy time over the scenario, each scenario waiting about a second for the first GPU counter sample before it starts. Without WebGPU in the browser there is nothing to count, so the scenario fails instead of reporting zero renders. It prints a table of medians and writes `--out` (default `perf-results/steady.json`) and one `.heapprofile` per scenario into `--profiles`. `--scenarios`, `--editors`, `--mode`, `--storage` and `--base` select what runs. `--scale 2` sets the device pixel ratio, as for `perf:open`. `--trace <dir>` records a Chrome trace of each scenario, with the categories of [Chrome traces](#chrome-traces), instead of the heap profile, so the allocation and GC columns stay empty.

The process columns start with the scenario, after the pointer has reached its place. A pointer that arrives over the editor wakes the render loop for its `idleDelay` (2 s), and that frame tail falls before the window: `hover` measures a pointer at rest, not the arrival.

### The server

```bash
$ node perf/serve/profile.ts --seconds 240 --heap
```

Starts the hosted `JollyServer` in-process on port 3004 with the in-memory back-end and accounts of `dev:e2e` (`vite/e2eBackend.ts`), and CPU-profiles it for `--seconds` through the Node inspector; `--heap` also samples its allocations. Build the studio shell first (`pnpm exec vite build`), stop `dev:e2e`, and run `perf:open --modes online` against it in a second terminal. The profile lands in `--out` (default `perf-results/server.cpuprofile`); node frames resolve to their workspace package without source maps.

### Chrome traces

A CPU profile cannot see the GPU process. When the main thread is idle while a step waits, take a trace:

```bash
$ node perf/open/trace.ts --editor voxel-model --warm
$ node perf/analyze/trace.ts perf-results/traces/voxel-model-warm.json
```

`--warm` opens the editor once and reloads the shell before tracing. `--mode` (`offline` by default), `--base`, `--storage` and `--settle` mean the same as for `perf:open`, and the browser launches with the same flags. Boot steps show as User Timing measures in the trace. The analysis prints self time per event on the renderer and GPU main threads, the pipeline and shader compiles (`APICreateRenderPipeline`, `CompileShaderDXC`, `Program::MainLinkLoadEvent::wait`), the synchronous waits of the page on the GPU process (`CommandBufferProxyImpl::WaitForGetOffset`), the main-thread tasks over 15 ms after the click, and the garbage collection pauses on the renderer main thread. Open the same file in the DevTools Performance panel for the full picture.

### Probes

Small pages that isolate one browser cost:

```bash
$ node perf/probes/firstUse.ts
$ node perf/probes/pipelineCompile.ts --pipelines 24 --rounds 6
$ node perf/probes/pipelineCensus.ts --editors voxel-map,scene --out perf-results/pipelines.json
$ node perf/probes/libraryPaint.ts --mode online --warm --rounds 3
```

- `firstUse`: WebGPU adapter and device, `AudioContext`, WebGL and 2D canvas creation, in a fresh browser, in a new iframe, and in a new studio shell document.
- `pipelineCompile`: N WebGPU render pipelines created with `createRenderPipeline` against `createRenderPipelineAsync`.
- `pipelineCensus`: opens each editor (after a first open and a shell reload, unless `--cold`) with `GPUDevice` and `setPipeline` wrapped in every frame of the page. For each document that built a pipeline, it prints the pipelines and shader modules, the editor's `boot:compile` step, and the pipelines drawn by the end of that step, created by then but not drawn, and created after, grouped by the material in three.js's pipeline label. `--out` keeps every pipeline's creation, ready and first-use times next to the page's User Timing measures. `--mode`, `--settle`, `--storage` and `--base` work as for `perf:open`.
- `libraryPaint`: opens voxel-map (after a first open and a shell reload with `--warm`) with `putImageData`, `drawImage`, `copyTextureToBuffer`, `GPUBuffer.mapAsync`, `crypto.subtle.digest`, `createImageBitmap` and `indexedDB.open` wrapped in the editor frame. It prints, from the click, when the block library's canvas was created, the frames in which its readback copies were issued, how long each readback waited, the time and drawn pixel count of every cell it painted (`cached` for a thumbnail drawn from the cache), and when each thumbnail cache step started and how long it took. A cell with 0 drawn pixels was rendered before its pipelines existed. `--warm` runs the measured open in the context of the first one, so it reads the thumbnails that open stored. `--rounds`, `--mode`, `--settle`, `--storage` and `--base` work as for `perf:open`.

### Bundles

```bash
$ node perf/analyze/bundle.ts --editors voxel-map,voxel-model,pixel-art,scene,sound,model,script,environment,texture
```

Needs the source-map build. Without `--editors`, it reads voxel-map, voxel-model and pixel-art. Prints, per editor, the eager chunks (the entry plus its `modulepreload` links) raw, gzip and brotli, and their bytes by package, then the lazy chunks. Bytes the minifier emits without a mapping show as `(unmapped)`.

### Chunk coverage

```bash
$ node perf/open/coverage.ts --editors voxel-map,scene,pixel-art
```

Opens each editor in a new browser, from a shell that has not loaded it, and records which functions of each chunk run during the open and `--settle`. A chunk the shell ran before the open counts only the functions the open ran, so its share is a floor. Prints the `--top` largest chunks with the share of their bytes that ran, least and most across the editors that loaded them, and whether the build gives them V8's compile hint. A hinted chunk is compiled whole, so keep the hint on chunks most of which run. `--mode`, `--settle` and `--base` work as for `perf:open`; every chunk's numbers per editor go to `--out` (default `perf-results/coverage.json`).

## Environment of the 9 December 2026 run

- Windows 11 Pro 26200, Intel Core Ultra 9 285HX laptop with 32 GB, integrated Intel Graphics (Xe-LPG) only.
- Playwright 1.65.0 with Chromium 158.0.8127.18, headed. WebGL runs through ANGLE on Direct3D 11, WebGPU through Dawn on Direct3D 12.
- Node.js 24.18, studio built from `83fa12891` and served by `perf/serve/build.ts`.
