# Performance

Goal: 60 FPS without dropped frames in Noise World at 1024 × 1024, on the
integrated Intel GPU of the development laptop, with a 1925 × 1105 canvas.

Measure every change with the [frame benchmark](./BENCHMARK.md#frame-benchmark)
on the orbit flight. A still camera looks fine while turning the view drops
frames, so never judge a change from the start view.

Before blaming the renderer for a slow example, rebuild what the examples load
from `dist/`: `pnpm --filter "@jolly-pixel/voxel.renderer^..." run build`.
Stale engine and loop builds once dropped Noise World from 70 to 21 FPS.

## Where it stands

Measured on 2026-12-01, median of 4 runs:

| Measure | Value |
|---|---:|
| GPU frame p50 / p90 / p99 | 8.99 / 10.12 / 15.77 ms |
| Scene pass | 5.63 ms |
| Shadow redraw | 5.25 ms |
| Frame interval p50 / p95, vsync off | 10.39 / 15.15 ms |

With vsync, Noise World holds 60 FPS without a dropped frame. In place so far:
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

## Translucent draw from a list

`VoxelTransparencyPassNode` draws its translucent pass with a second
`render()` call, which walks, culls and sorts the whole scene again. If that
walk shows up in a profile, draw from a list of the blended chunk meshes
instead. A separate `THREE.Scene` gets its own lights node, so check first
that the shadow maps do not render a second time.

## Coarser meshes for distant chunks

With an 8-chunk view distance, the ring between 4 and 8 chunks covers three
quarters of the visible ground, and its faces span a few pixels each. A
half-resolution mesh past a configurable distance divides those faces by
about 4.

- Mesh each far chunk with one voxel per 2 × 2 × 2 cells in the workers, on
  top of the existing far-tile averaging.
- Hide the cracks at the boundary between resolutions with skirts.
- Colliders, raycasts and the inspector keep the full-resolution data.
- Breaking: a new `range` option, and far chunks no longer show single-voxel
  detail.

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
