# Performance

Goal: 60 FPS without dropped frames in Noise World at 1024 × 1024 with the
maximum view distance of 24 chunks, on the integrated Intel GPU of the
development laptop, with a 1925 × 1105 canvas. A 2048 × 2048 world must hold
the same view without hitches.

Measure every change with the [frame benchmark](./BENCHMARK.md#frame-benchmark)
on the orbit flight. A still camera looks fine while turning the view drops
frames, so never judge a change from the start view.

Before blaming the renderer for a slow example, rebuild what the examples load
from `dist/`: `pnpm --filter "@jolly-pixel/voxel.renderer^..." run build`.
Stale engine and loop builds once dropped Noise World from 70 to 21 FPS.

## Where it stands

Measured on 2026-12-01 with the default 8-chunk view, median of 4 runs:

| Measure | Value |
|---|---:|
| GPU frame p50 / p90 / p99 | 8.99 / 10.12 / 15.77 ms |
| Scene pass | 5.63 ms |
| Shadow redraw | 5.25 ms |
| Frame interval p50 / p95, vsync off | 10.39 / 15.15 ms |

With vsync, Noise World holds 60 FPS without a dropped frame at that view. In
place so far:
one frame target per frame in `backend.three`, a sun shadow that follows the
camera and redraws at most 4 times a second, static chunk matrices, cheaper
distant tile averaging, chunk faces drawn by direction from indirect
records, and one translucent draw in `VoxelTransparencyPassNode`, with the
opaque texels of blended blocks drawn in the base pass.

With blended water (`--params "water=blend"`), that last change took the GPU
frame p50 from 12.61 to 10.49 ms and p90 from 14.64 to 12.80 ms (2026-12-03,
median of 3 runs).

The scene pass is bound by vertex work: shrinking the canvas to 58% of its
pixels only saves 18% of it. Every face runs 4 vertex invocations with about
10 texture fetches each, so the steps below cut the number of faces sent to the
GPU before making any of them cheaper.

## At the maximum view distance

Measured on 2026-12-03 with `--params "view=24"`, before coarse meshes,
median of 2 runs:

| Measure | 1024 × 1024 | 2048 × 2048 |
|---|---:|---:|
| Frame interval p50 / p95, vsync off | 14.76 / 32.27 ms | 27.17 / 45.88 ms |
| GPU frame p50 / p90 | 17.54 / 25.62 ms | 25.22 / 28.95 ms |
| Scene pass, median | 13.39 ms, 2222 draws | 22.83 ms, 3810 draws |
| Shadow redraw | 6.33 ms, 1259 draws | 5.72 ms, 1162 draws |

The 2048 world is the harder case for the same view distance: the orbit
stays 512 units from the edge there, so every direction shows the whole
24-chunk disc, while at 1024 half the views run off the map. Variations of the
1024 run, one change each:

- At 1280 × 720, 44% of the pixels, the scene pass median only drops from
  13.39 to 10.73 ms. Still vertex bound.
- `far=4`, flat tiles from 4 chunks instead of 14, drops it to 9.84 ms:
  textured shading of the ring between 4 and 14 chunks costs about 3.5 ms.
- `shadows=0` takes GPU p50 to 16.31 ms and leaves 14% of the frames over 1.5
  times the median. The slow frames come from the view direction, not from
  shadow redraws.
- `traa=0` takes GPU p50 to 13.08 ms, but the frame interval p50 only to
  14.30 ms.

Counted on the CPU over the 1024 world, from a camera on the orbit, the
24-chunk view holds 5.0 M faces in 1863 chunks, and 70% of the faces lie past
8 chunks.

## Coarser meshes for distant chunks

`range.coarseDistances` draws distant chunks at half and quarter resolution.
Noise World turns it on by default with `coarse=8,16`; `coarse=0` turns it
off. Measured on 2026-12-03 with `--params "view=24&coarse=8,16"` against
`coarse=0`, median of 3 runs:

| Measure | 1024, full | 1024, coarse | 2048, full | 2048, coarse |
|---|---:|---:|---:|---:|
| Frame interval p50 / p95 | 14.08 / 31.67 ms | 10.74 / 17.68 ms | 27.93 / 45.72 ms | 12.31 / 32.35 ms |
| GPU frame p50 / p90 | 15.94 / 25.74 ms | 9.70 / 11.89 ms | 25.15 / 30.39 ms | 11.05 / 18.04 ms |
| Scene pass, median | 14.59 ms, 2321 draws | 7.09 ms, 743 draws | 22.50 ms, 3809 draws | 7.88 ms, 1076 draws |
| Shadow redraw | 6.07 ms, 1259 draws | 5.59 ms, 1065 draws | 5.93 ms, 1162 draws | 5.34 ms, 997 draws |
| Frames over 1.5 × median | 22.5% | 8.5% | 10.3% | 22.3% |

- At 1024 the scene pass halves and GPU p90 falls under 12 ms. Frame p95 is
  still 17.68 ms, so the goal is not met yet.
- At 2048 the scene pass falls by two thirds, but slow frames do not: GPU p90
  is 18 ms while frame p95 is 32 ms, so they come from the CPU. Coarse
  reselection walks every chunk entry each time the focus crosses a chunk, and
  nodes rebuild during the flight; profile both before changing either.
- Headless, a `flush()` of the 1024 world takes 1.2 to 1.5 s without
  coarse levels and 1.8 to 1.9 s with them. In the browser that work runs on the mesh workers.

### How it works

- A node of level L covers 2^L chunks along each axis with `chunkSize` cells
  along each axis, each 2^L voxels wide. Its mesh is a `PulledChunkMesh`
  scaled by 2^L, built on the main thread or in the workers.
- `CoarseChunks` picks a level per chunk column from the xz distance between
  `focus` and the node centre, with half a chunk of hysteresis. Nodes build
  once the chunk queue is empty, and a node hides the chunks it covers only
  once it is installed. Chunk meshes stay built for raycasts and colliders.
- A coarse face repeats its tile 2^L times, so it keeps its texel size and
  stays textured up to `farDistance`.
- Coarse meshes have no block light or tile blending. Ambient occlusion comes
  from the coarse grid.

### Sampling

- A cell is filled when more than half of its voxels are, or when a full
  column stands on a filled voxel, which keeps tree trunks.
- A layer that covers the cell's footprint without reaching its top is drawn
  on the cell below. Filling its own cell instead raised Noise World's
  one-voxel water by a voxel, and the step showed as a line across every lake
  where near and coarse water met. A step down from the camera's side faces
  away and is never drawn.
- A cell takes the most common block of its highest filled voxels, ties going
  to the lowest block ID. A node samples its own cells in one pass and a
  neighbour's border cells one at a time; an order-dependent vote let the two
  disagree across node borders.

### Cracks

The camera always sits inside the finer region, so the faces of the finer
side at a boundary face away from it. On the coarse side, skirts keep a culled
side face on the node's outer boundary when a vacant cell lies within 2 cells
above the cell across it.

### Known approximations

- Coarse water sits up to 2^L − 1 voxels below the real surface.
- Beaches and slopes step 2^L voxels at a time.
- A node can reach up to one node past the view distance.

## Greedy faces for flat tiles

A face drawn with a flat tile colour can merge with its neighbours in the same
plane when they share the block and ambient occlusion, without any visible
change. Merging by block alone, the 24-chunk view keeps 44% of its faces, and
16% on top of coarse meshes. A merged face needs its size, which the two-word
face layout has no room for. With coarse meshes the 1024 scene pass is down
to 7.1 ms, so fix the slow frames first and weigh a third word after.

## Shadow redraws

A redraw costs about 6 ms in one frame, and still 5.3 to 5.6 ms with coarse
meshes, which is a dropped frame with vsync once the scene pass fills the
rest. Two ways to make it cheaper: caster-only geometry with faces merged by occupancy, or a
second shadow map for the far half of the box that redraws less often.

## Translucent draw from a list

`VoxelTransparencyPassNode` draws its translucent pass with a second
`render()` call, which walks, culls and sorts the whole scene again. If that
walk shows up in a profile, draw from a list of the blended chunk meshes
instead. A separate `THREE.Scene` gets its own lights node, so check first
that the shadow maps do not render a second time.

## GPU-driven chunks

The last structural step for large views. Today each chunk is a three.js mesh:
the CPU spends about a quarter of a frame on per-object work
(`renderObject`, matrix updates, frustum tests), and the GPU switches
pipeline 256 times for 415 draws.

- Keep every chunk's faces in one storage buffer with a per-chunk record.
- A compute pass culls chunks against the frustum and face ranges against the
  camera, then writes indirect draw arguments (`geometry.setIndirect` exists in
  three.js 0.187). Occlusion culling against the previous depth can follow.
- The terrain becomes a few draws per pass, for the main view and the shadow
  map alike.
- Breaking: `ChunkMeshStore` and `PulledChunkMesh` objects disappear from the
  scene graph. Raycasts, colliders and the inspector wireframe already rebuild
  geometry on the CPU, so they keep working from the chunk data.

Do this only if coarser meshes leave too little headroom at the target
resolution. Chunks already draw from indirect records sorted by face
direction; the compute pass would write those records instead of the CPU.

Steps 1 and 2, one `ChunkBatch` per material drawn from indirect records,
were built on 2026-12-03 and live on the `voxel-gpu-driven-chunks` branch.
They cut the CPU per frame from 9.66 to 2.03 ms at 1024 with `view=24`, but
flight stalls doubled the hitches and a still camera renders slower, with GPU
work that no timed pass covers. Explain both there before going further.

## Meshing

Measured on 2026-12-03 with the headless `mesh-build` bench on the 1024
world, 32-voxel chunks, one thread, minimum of runs alternated with the
previous mesher:

| Build | Before | After |
|---|---:|---:|
| Ambient occlusion 0.75 | 4.60 s | 3.00 s |
| Ambient occlusion off | 2.95 s | 2.09 s |

The packed faces are byte-identical. Face culling was 2.1 s of 3.0 s: every
face asked each layer for its neighbour, decoded it and resolved its
occlusion. The mesher now fills a byte per cell of the padded chunk box from
the chunk stores, with the sides that cell hides from any neighbour, and
culls from it. The same pass fills the ambient occlusion memo, which used to
resolve each cell on first use. Merged voxels, misaligned layers and the
cells around the chunk keep the full check. Reading the 8 occlusion samples
through a step table gained nothing and was dropped.

In the browser the faster mesher alone did not shorten a rebuild: each
worker held 2 jobs of about 1.4 ms and sat idle 0.8 s of 2.1 s while the main
thread rendered a frame. Workers now hold 12 jobs, about a 60 FPS frame of
work. Against the coarse-mesh commit, a 1024 rebuild with `view=24` and 4
workers meshes in 1.18 to 1.26 s instead of 2.33 to 2.36 s, and the orbit
flight holds 60 FPS with vsync on both. Noise World also generates its
terrain on the main thread, 2.5 to 3.6 s at 1024.
