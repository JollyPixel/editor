# Measuring the studio

How to measure what opening, using or editing in an editor costs, and how to A/B a
change. To compare two versions of the code, go to [A/B a change](#ab-a-change).

Run every command from `packages/studio`. The defaults of a script's flags are in
its `parseArgs` call.

## Rules

- Measure a build served by `serve/build.ts`, never `dev:e2e`: that one serves
  editor pages unbundled, about 250 requests for a scene instead of 80.
- Compare variants inside one interleaved run, never two runs taken at different
  times. Laptop speed drifts: one warm open went from 870 to 350 ms over an
  evening.
- Keep the browser window visible. A hidden or minimized window stops
  `requestAnimationFrame`, and the editors never reach their first frame.
- Do not pass `--headless`: it renders with SwiftShader, so WebGPU and WebGL costs
  mean nothing.
- Do not build or run tests while a measurement runs.
- Compare `--memory` runs only with other `--memory` runs: the recording slows the
  open.

## Serve the build

```bash
$ pnpm -w run build
$ pnpm exec vite build --sourcemap
$ node perf/serve/build.ts
```

It serves port 3004 with in-memory back-end and accounts. `--port` and `--shell`
(another built `dist`) serve a second variant beside the first. `--compression`
turns socket compression on, as on the hosted studio.

Rooms stay open 5 minutes after the last peer leaves, so only the first open after a
server start replays a room. Restart the server to measure a cold one.

## A/B a change

1. Put the change behind a `localStorage` flag that defaults to off, so both variants
   run the same bundle. Keep it as a patch and `git apply` it to the main checkout.
2. [Build and serve](#serve-the-build).
3. Write a plan, in `perf-results/plan.json`:

   ```json
   {
     "editors": ["voxel-map", "scene"],
     "modes": ["online", "offline"],
     "phases": ["cold", "reload"],
     "variants": [
       { "label": "control" },
       { "label": "change", "storage": { "bench:my-change": "1" } }
     ]
   }
   ```

4. Run it and compare with the control:

   ```bash
   $ pnpm run perf:ab --plan perf-results/plan.json --rounds 5 --out perf-results/ab.json
   $ pnpm run perf:summary perf-results/ab.json --control control
   ```

5. `git apply -R` the patch.

Each round runs every variant, and the next one reverses the order. With five rounds,
treat differences under about 50 ms on `ready` as noise. Read the p90 as well: a stall
that hits only some opens moves it and not the median.

Run `perf/probes/firstUse.ts` before and after a session. If its numbers moved, the
machine did too: do not compare absolute times across the runs.

A variant takes a `label` and any of:

- `storage`: `localStorage` entries. Offline, they can also set editor preferences,
  such as `jolly-pixel:preferences:voxel-model`.
- `prefetch`: the shell downloads the editors before the open. Off by default, when
  the harness turns the "Prefetch editors" preference off.
- `prewarm`: the shell requests a WebGPU adapter as it loads.
- `base`: another studio URL.

Use `base` with a second server for what a browser flag cannot switch:

- A server-side change: read an environment variable, and start each server with its
  own value.
- Two commits: build the other one in a worktree and serve its `dist` with `--shell`.
  Keep the worktree path short on Windows.

## Measure editor opens

```bash
$ pnpm run perf:open --runs 6 --out perf-results/baseline.json
$ pnpm run perf:summary perf-results/baseline.json --steps --phase reload
```

One measurement is a double-click on an asset row. Times start at that `dblclick`:

- `ready`: the editor reports ready and the tab spinner stops.
- `settled`: the end of the last long animation frame (over 50 ms) in the 4 s after
  `ready`. An editor can be ready and keep the main thread busy.
- `busy before ready` and `busy after ready`: summed long animation frames, shell and
  frames together.
- Boot steps, with `--steps`: the `logger.step()` measures of the host and editor.
  They run concurrently, so read `start` and `end`, not the sum.
- Requests, transferred and decoded bytes, and WebSocket bytes received.
- CPU of Chrome's renderer, GPU and browser processes as a percentage of one core,
  and GPU engine use on Windows. A `restart` records none.

An open that never reports `ready` fails and is left out of the results.

### Phases

`first` always runs. The others are chosen with `--phases`:

| Phase | Browser | HTTP cache, storage | Page |
|---|---|---|---|
| `first` | fresh launch | empty | new shell |
| `cold` | warm | empty, new context | new shell |
| `reload` | warm | warm | shell reloaded, editor never opened in it |
| `reopen` | warm | warm | same shell, tab closed and opened again |
| `restart` | fresh launch | warm, on disk | new shell in a restarted browser |

`first` includes one-off browser costs, such as over a second for the first WebGPU
adapter. Read `cold` and `reload` for the cost of the studio itself. `restart` is a
returning user, and the only phase that keeps the disk caches (HTTP, V8 code, GPU
shaders) across a launch. `--memory` does not support it.

### Targets

`--editors` takes `voxel-map`, `voxel-model`, `pixel-art`, `scene`, `sound`, `model`,
`script`, `environment` and `texture`. The script editor also has `shader`,
`script-ts-l`, `script-js-l`, `text-md`, `text-md-l` and `text-json-l`, where `-l` is
100 KB. [`studio/fixtures.ts`](./studio/fixtures.ts) builds these files from the
repository's sources, so they change when those do.

The harness creates or drops the assets the seed project lacks. The sound one,
`packages/editors/sound/assets/sounds/chime.ogg`, is gitignored: the sound dev server
generates it, and a longer file at that path measures a longer decode.

### Flags

`perf:ab` takes these too:

- `--cpu 4`: CPU throttling.
- `--scale 2`: device pixel ratio. A canvas draws the square of it in pixels.
- `--network fast-4g` or `slow-4g`: throttles after the shell's first load. It slows
  large WebSocket frames far below the preset, so use a
  [throttled link](#throttled-links) to compare frame sizes.
- `--settle`: how long to watch after `ready`, in ms.
- `--profile <dir>`: a V8 CPU profile per open.
- `--memory <dir>`: a `.heapprofile` per open, collected objects included, and the
  garbage collections.

`perf:open` alone takes `--runs`, `--modes`, `--label` and one variant as flags:
`--storage '{"key":"value"}'`, `--prefetch`, `--prewarm` and `--base`.

`perf:summary` reads only results of kind `open`. Add `"kind": "open"` to a file
written before results had a kind.

### Throttled links

A TCP proxy that delays HTTP and WebSocket bytes alike:

```bash
$ node perf/serve/throttle.ts --listen 3024 --target 3004 --mbps 8.1 --rtt 165
```

Put one in front of each server and point each variant's `base` at its proxy. Read
`reopen` and `reload` for room timings, as `first` and `cold` include the downloads.
Run one unthrottled round against each server first: uploading the model or sound
asset through the proxy can exceed the 30 s timeout.

## Measure the shell's boot

```bash
$ pnpm run perf:boot --rounds 8 --variants baseline=http://localhost:3005/,change=http://localhost:3004/
```

It times, from navigation start, when the header, Home, Play, the kind filter and the
first asset row show. `--reload` measures a second load with warm caches. On localhost
requests take about a millisecond: use throttled links to see what they cost.

## Measure an open editor

```bash
$ node perf/steady/measure.ts --mode online --rounds 3 --seconds 5
```

Four scenarios per editor: `away` (pointer off the canvas), `hover` (pointer at rest on
it), `orbit` (middle-button drag) and `panels` (pointer moving outside the canvas). Each
records main-thread and script time, allocations, garbage collection, frame pacing and
process CPU.

`wakes` counts the renders that came more than 100 ms after the previous one, and
`idle %` is the share of time in those gaps. `--trace <dir>` records a Chrome trace
instead of the heap profile, which leaves the allocation columns empty.

## Measure typing

```bash
$ node perf/edit/measure.ts --rounds 3 --out perf-results/edit.json
$ node perf/edit/measure.ts --plan perf-results/edit-plan.json --out perf-results/edit.json
$ node perf/edit/summarize.ts perf-results/edit.json --control control
```

Runs `type`, `enter`, `paste`, `undo`, `caret` and `scroll` in order on one document of
the script editor. Latency goes from the input event to the frame it caused, paint
included. Read the p95 and max of `undo`: history groups typing, so most presses undo
nothing.

An edit plan has `variants` with a `label`, `storage` and `base`, and optionally
`editors`, `modes` and `scenarios`. The summary totals every User Timing measure of a
scenario, so a patch can wrap a cost in `performance.measure` to see it. `--profile`,
`--memory` and `--trace` record one file per scenario. Do not combine the last two.

`packages/editors/script/bench/keystroke.bench.ts` times the same work in Node.

## Find where the time goes

| Question | Command |
|---|---|
| Which code uses the CPU | `pnpm run perf:open --runs 1 --phases reload --profile <dir>`, then `node perf/analyze/profile.ts <file>` |
| What allocates | the same with `--memory <dir>`, on the `.heapprofile` |
| What the main thread waits for, GPU process included | `node perf/open/trace.ts --editor voxel-model --warm`, then `node perf/analyze/trace.ts <file>` |
| What the server does | `node perf/serve/profile.ts --seconds 240 --heap` |
| What an editor downloads, by package | `node perf/analyze/bundle.ts --editors scene` |
| How much of each chunk runs | `node perf/open/coverage.ts --editors scene` |
| What a first WebGPU, audio or canvas use costs | `node perf/probes/firstUse.ts` |
| Sync against async pipeline compiles | `node perf/probes/pipelineCompile.ts` |
| Which pipelines an editor builds, and when | `node perf/probes/pipelineCensus.ts --editors scene` |
| When the block library paints | `node perf/probes/libraryPaint.ts --warm` |

- `analyze/profile.ts` prints self time by package, file and function.
  `--stacks "getContext|setSize"` prints the callers of matching functions and
  `--inclusive` their total time. `--from` and `--until` keep a window, in ms from just
  before the click. A native call waiting on the GPU process counts as self time of the
  function that made it.
- `serve/profile.ts` replaces `serve/build.ts` on port 3004: stop that one, then run
  `perf:open --modes online` in a second terminal.
- `analyze/bundle.ts` reads each editor's own build. Run
  `pnpm exec vite build --sourcemap` in the editor's folder first.
- `open/coverage.ts` also says which chunks carry V8's compile hint. A hinted chunk is
  compiled whole, so keep the hint on chunks most of which run.
