# Benchmarks

## Noise-world benchmark

Use the `/noise-world/` example (`pnpm --filter @jolly-pixel/voxel.renderer dev`)
to measure the renderer under load. It builds a heightmap world from layered
simplex noise (continents, ridged mountains, domain warp) and reports two
separate costs: voxel writes via `placeVoxel` and chunk meshing for dirty chunks.

It is configurable from the query string:

```text
/noise-world/?size=1024&chunk=32&seed=42
```

| Param | Default | Effect |
|---|---:|---|
| `size` | `512` | World width/depth in voxels (`size²` columns) |
| `chunk` | `32` | `chunkSize`; trades draw calls against rebuild cost |
| `seed` | `1337` | Terrain seed; the same seed always yields the same world |
| `workers` | `2` up to 512, `4` above | Mesh workers, capped at `hardwareConcurrency - 1`; `0` meshes on the main thread |
| `view` | `8` | View distance in chunks; `0` draws every chunk |
| `far` | `14` | Distance in chunks past which tiles draw flat colours; `0` never |
| `coarse` | `8,16` | `range.coarseDistances`, comma separated; `0` draws every chunk in full |
| `flight` | off | `1` flies the camera around the map once meshing ends (also `[O]`) |
| `traa` | on | `0` starts without temporal antialiasing |
| `shadows` | on | `0` starts without sun shadows |
| `minification` | `average` | `nearest` starts with nearest far tiles |

The examples dev server sends `Cross-Origin-Opener-Policy` and
`Cross-Origin-Embedder-Policy` headers, which mesh workers need for
`SharedArrayBuffer`.

The orbit flight circles the map center at a quarter of its size, 110 units
up, at 60 units per second, while the view swings left and right and tilts.
It turns the camera the way a player looks around, which a still camera
hides: shadow redraws, chunks entering the view, and frustum changes. Once the
first build is meshed the page sets `data-meshed="true"` on `<html>`.

## Frame benchmark

`frame.bench.ts` opens Noise World in headed Chrome on the real GPU, waits
for `data-meshed`, flies the orbit and records every frame. Each render pass
gets a GPU timestamp query, so the report splits the GPU frame by pass:

```bash
node bench/frame.bench.ts
node bench/frame.bench.ts --compare D:/jpb/packages/voxel-renderer
node bench/frame.bench.ts --params "traa=0&shadows=0" --vsync
node bench/frame.bench.ts --params "water=blend"
```

| Option | Default | Effect |
|---|---:|---|
| `--size` | `1024` | World size |
| `--seconds` | `10` | Recorded flight per run |
| `--warmup` | `3` | Seconds flown before recording |
| `--runs` | `3` | Runs per workspace; the summary takes the median |
| `--resolution` | `1920x1080` | Browser window size |
| `--no-flight` | | Records the still start camera |
| `--vsync` | off | Keeps vsync; without it the frame rate is uncapped |
| `--params` | | Extra Noise World query string |
| `--compare` | | Another `voxel-renderer` workspace to A/B against |
| `--passes` | `6` | Passes listed per workspace |

Each workspace gets its own `vite` process, and runs alternate between them.
For an A/B, check out the baseline in a worktree, install it, build the
packages the examples load from `dist/`, and copy the current
`examples/noise-world` into it so both sides fly the same path.

The GPU columns sum the pass timestamps of each frame. The CPU columns time
the main thread inside animation frame callbacks; they include any wait for
the GPU to release a canvas texture, so a GPU-bound run reads high there too. They stay within about
2% between two runs of the same code, while frame intervals move more because
they include shadow redraws and CPU work. Hitches count frames longer than
1.5 times the median.

## Headless benchmark

The browser HUD is only a sanity check; Vite's checker inflates timings. Run
headless instead:

```bash
pnpm run bench
pnpm run bench --workers 8
pnpm run bench:compare
```

`--workers N` meshes in N `worker_threads` ticked at 60 fps; `main thread` then
reports the event loop busy time instead of the flush duration. `--ao 0.75`
meshes with ambient occlusion, as Noise World does; it is off by default, and
it adds about half to the meshing time.

Use the minimum of three runs when comparing numbers, since single runs can
drift a lot on a throttled machine.

## Block light and frame benchmarks

```bash
pnpm run bench:light --size 256 --lights 300
pnpm run bench:render --size 256 --lights 400 --resolution 1024
pnpm run bench:render --webgpu
pnpm run bench:render --webgpu --lights 0 --regions world
```

`block-light.bench.ts` times the CPU side of block light on a stone floor with
scattered lights and pillars: first and full relight, texture fill, falloff
switch, single edits and the idle update. `--tint` sets the light colour. A
coloured light relights on a falloff switch; a white one only rewrites its
textures.

Use `--regions off` and `--regions world` with identical options to compare
per-chunk and grouped geometry. Start with `--lights 0` because chunk-local
light textures exclude their meshes from grouping.

`render.bench.ts` reports the frame time of a lit map in headless Chrome (WebGL
by default, `--webgpu` for WebGPU), with and without block light, glass and the
glow pass. Three only advances its node frame inside the animation loop, so the
bench page swaps `requestAnimationFrame` for an unthrottled one. The numbers
are throughput, not latency, and only compare between runs on the same
machine.
